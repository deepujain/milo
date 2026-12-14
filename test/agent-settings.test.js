// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

test('focused Activity shows the assigned model directly beneath its title',()=>{
 const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
 assert.match(app,/<div class="agent-focus-title"><strong>[^\n]+?<\/strong><div>\$\{modelChip\(focus\)\}<\/div>/);
 const source=/function runModelName\(run\)\{[\s\S]*?\n\}/.exec(app)[0]+'\n'+/function modelChip\(run\)\{[\s\S]*?\n\}/.exec(app)[0];
 const chip=new Function('connections','AGENT_NAMES','esc','icon','modelLabel','claudeLabel','perplexityLabel',source+'return modelChip;')({codex:{models:[{id:'gpt-6.3-astra',label:'GPT-6.3 Astra'}]}},{codex:'Codex'},s=>String(s),()=>'',s=>s,s=>s,s=>s);
 assert.match(chip({agent:'codex',model:'gpt-6.3-astra',status:'running',phase:'Preparing project guidance'}),/GPT-6.3 Astra/);
 const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
 assert.match(server,/const made=waited\?null:\{id:diskRunId,agent:worker.agent,model:worker.model,effort:worker.effort,/,'identity is available before asynchronous preparation finishes');
});

test('provider selection stays available before or after a failed connection check',()=>{
 const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
 const rows=app.slice(app.indexOf('function agentRows(){'));
 const source=/const choice=\(\[id,name,agent\]\)=>[^\n]+/.exec(rows)[0];
 const providers=[['openai','OpenAI','codex'],['anthropic','Anthropic','claude'],['grok','Grok','cursor']];
 for(const current of ['codex','claude','cursor'])for(const connections of [{},{codex:{connected:false},claude:{connected:false},cursor:{connected:false}}]){
  const choice=new Function('selectedAgent','AGENT_NAMES','connections','esc',source+'return choice;')(()=>current,{codex:'Codex',claude:'Claude Code',cursor:'Grok Build'},connections,s=>s);
  for(const p of providers){
   const html=choice(p);
   assert.doesNotMatch(html,/disabled/);
   assert.match(html,new RegExp(`data-do="providerChoice" data-value="${p[0]}" aria-pressed="${current===p[2]}"`));
  }
 }
});

test('each provider runs its own agent and puts every stage on its recommended model, Build and Repair at extra high',async()=>{
 const {CLAUDE_RECOMMENDED,GROK_RECOMMENDED,CODEX_RECOMMENDED,claudeChoice,claudeModel,updateClaudeModels}=await import('../lib/agent-models.js');
 const {PROVIDER_AGENTS}=await import('../lib/agent-runtime.js');
 assert.deepEqual(PROVIDER_AGENTS,{openai:'codex',anthropic:'claude',grok:'cursor',perplexity:'perplexity'});
 for(const stage of ['build','repair']){
  assert.match(CLAUDE_RECOMMENDED[stage],/^claude-opus-5-5-xhigh$/);
  assert.match(GROK_RECOMMENDED[stage],/^gemini-4-neon-xhigh$/);
  assert.ok(CODEX_RECOMMENDED[stage]);
 }
 for(const id of Object.values(GROK_RECOMMENDED))assert.match(id,/^gemini-/);
 assert.deepEqual(claudeChoice({},'repair'),{model:'claude-opus-5-5',effort:'xhigh'});
 assert.deepEqual(claudeChoice({claudeModels:{triage:'claude-opus-5-5-low'}},'triage'),{model:'claude-opus-5-5',effort:'low'});
 assert.equal(claudeModel('claude-opus-5-5-ultra'),null);
 assert.throws(()=>updateClaudeModels({},{build:'gpt-6.2-sol'}),/supported Claude model/);
 const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
 assert.match(server,/if\(agent==='codex'\)\{s\.codexModels=\{\.\.\.CODEX_RECOMMENDED\};s\.codexEffort=CODEX_WRITE_EFFORT;\}/);
 assert.match(server,/cursorModel:GROK_RECOMMENDED\[k\]/);
});

test('a project override runs that project on its own provider, for every run that knows its project',()=>{
 const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
 const projectAgent=/const projectAgent=[^\n]+/.exec(server)[0];
 const store={state:{settings:{agent:'claude',projectProviders:{'nvidia--nemoclaw':'grok','nvidia--nemoclaw--v1':'grok'}}}};
 const pick=new Function('store','PROVIDER_AGENTS','selectedAgent',`${projectAgent};return projectAgent;`)(store,{openai:'codex',anthropic:'claude',grok:'cursor'},s=>s.agent);
 assert.equal(pick('nvidia--nemoclaw'),'cursor');assert.equal(pick('nvidia--nemoclaw--v1'),'cursor');assert.equal(pick('pytorch--pytorch'),'claude');assert.equal(pick(''),'claude');
 for(const call of [/runAgent\(hostRun\(spec\)\?'codex':data\.agent,agentStage\(spec\),spec\.scope\[0\]\?\.id\);/,/return runAgent\(agent,agentStage\(spec\),spec\.scope\[0\]\?\.id\);/,/runAgent\(undefined,action==='fix'\?'repair':'review',prProject\(pr\)\?\.id\)/,/runAgent\(undefined,'shepherd',prProject\(pr\)\?\.id\),dir=/,/projectAgent\(spec\.scope\?\.\[0\]\?\.id\)==='cursor'/])assert.match(server,call);
 assert.match(server,/store\.state\.settings\.projectProviders=next;/);
});
