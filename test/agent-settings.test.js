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
 assert.deepEqual(PROVIDER_AGENTS,{openai:'codex',anthropic:'claude',grok:'cursor',perplexity:'perplexity',devin:'devin'});
 for(const stage of ['build','repair']){
  assert.match(CLAUDE_RECOMMENDED[stage],/^claude-opus-5-5-xhigh$/);
  assert.match(GROK_RECOMMENDED[stage],/^cursor-grok-4\.6-xhigh$/);
  assert.ok(CODEX_RECOMMENDED[stage]);
 }
 for(const id of Object.values(GROK_RECOMMENDED))assert.match(id,/^cursor-grok-/);
 assert.deepEqual(claudeChoice({},'repair'),{model:'claude-opus-5-5',effort:'xhigh'});
 assert.deepEqual(claudeChoice({claudeModels:{triage:'claude-opus-5-5-low'}},'triage'),{model:'claude-opus-5-5',effort:'low'});
 assert.equal(claudeModel('claude-opus-5-5-ultra'),null);
 assert.throws(()=>updateClaudeModels({},{build:'gpt-6.2-sol'}),/supported Claude model/);
 const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
 assert.match(server,/if\(agent==='codex'\)\{s\.codexModels=\{\.\.\.CODEX_RECOMMENDED\};s\.codexEffort=CODEX_WRITE_EFFORT;\}/);
 assert.match(server,/await setGrokDefault/);
});

test('a project override runs that project on its own provider, for every run that knows its project',()=>{
 const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
 const projectAgent=/const projectAgent=[^\n]+/.exec(server)[0];
 const store={state:{settings:{agent:'claude',projectProviders:{'nvidia--nemoclaw':'grok','nvidia--nemoclaw--v1':'grok'}}}};
 const pick=new Function('store','PROVIDER_AGENTS','selectedAgent',`${projectAgent};return projectAgent;`)(store,{openai:'codex',anthropic:'claude',grok:'cursor'},s=>s.agent);
 assert.equal(pick('nvidia--nemoclaw'),'cursor');assert.equal(pick('nvidia--nemoclaw--v1'),'cursor');assert.equal(pick('pytorch--pytorch'),'claude');assert.equal(pick(''),'claude');
 for(const call of [/runAgent\(data\.agent,agentStage\(spec\),spec\.scope\[0\]\?\.id\);/,/return runAgent\(agent,agentStage\(spec\),spec\.scope\[0\]\?\.id\);/,/runAgent\(undefined,action==='fix'\?'repair':'review',prProject\(pr\)\?\.id\)/,/runAgent\(undefined,'shepherd',prProject\(pr\)\?\.id\),dir=/])assert.match(server,call);
 assert.match(server,/store\.state\.settings\.projectProviders=next;/);
});

function settingsFixture(){
 const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
 const section=(start,end)=>app.slice(app.indexOf(start),app.indexOf(end,app.indexOf(start)));
 const source=[
  section('const AGENT_NAMES=','const EFFORT_NAMES='),
  section('const WORKER_POOL_DEFAULT=','// Herdr'),
  section('let settingDialog=','const testKeys='),
  'const actions={',section(' agentChoice:t=>',' tidyRun:'),section(' poolMode:t=>',' poolPlanReset:'),'};',
  section('const changes={',"document.addEventListener('input'"),
  'return actions;'
 ].join('\n');
 const state={settings:{agent:'codex',workerPool:{mode:'day',schedule:true}},projects:[{id:'a',name:'Alpha'}]};
 const requests=[],messages=[],pending=Promise.withResolvers();
 const cancel={},apply={};
 let change,draws=0;
 const dialog={setAttribute(){},querySelectorAll:()=>[cancel,apply],showModal(){this.open=true;},close(){this.open=false;},remove(){}};
 const document={createElement:()=>dialog,body:{append(){}},addEventListener:(event,fn)=>{if(event==='change')change=fn;}};
 const deps={state,document,changeAutomation(){},changeRSISetting(){},esc:String,render:()=>draws++,toast:(...args)=>messages.push(args),factoryCache:new Map(),
  api:(path,data)=>{requests.push({path,data});return pending.promise;}};
 const actions=Function(...Object.keys(deps),source)(...Object.values(deps));
 const input=(name,props)=>change({target:{dataset:{change:name},getAttribute:()=>null,closest:selector=>({querySelector:()=>({textContent:selector==='.setting-row'?'Alpha':'Anthropic'})}),...props}});
 return {state,actions,input,dialog,cancel,apply,requests,pending,messages,draws:()=>draws};
}

test('provider changes require confirmation and reselecting the current provider preserves custom models',async()=>{
 const f=settingsFixture();
 f.actions.providerChoice({dataset:{value:'openai'}});
 assert.ok(!f.dialog.open);
 const switchProvider=()=>f.actions.providerChoice({dataset:{value:'anthropic'}});
 switchProvider();assert.match(f.dialog.innerHTML,/Anthropic.*recommended/);
 f.cancel.onclick();assert.equal(f.dialog.open,false);
 switchProvider();f.dialog.oncancel({preventDefault(){}});
 assert.deepEqual(f.requests,[]);
 switchProvider();const save=f.apply.onclick();
 assert.deepEqual(f.requests,[{path:'/api/settings',data:{provider:'anthropic'}}]);
 f.pending.resolve({agent:'claude'});await save;
 assert.equal(f.state.settings.agent,'claude');
});

test('a delayed worker switch saves exactly once and can be hidden during the request',async()=>{
 const f=settingsFixture(),mode=value=>f.actions.poolMode({dataset:{value},textContent:value});
 mode('day');assert.ok(!f.dialog.open);
 mode('night');assert.match(f.dialog.innerHTML,/12 agents/);assert.deepEqual(f.requests,[]);
 const save=f.apply.onclick();assert.equal(f.apply.textContent,'Saving…');assert.ok(f.apply.disabled);
 f.cancel.onclick();assert.equal(f.dialog.open,false);
 mode('auto');assert.ok(f.dialog.open);await f.apply.onclick();
 assert.deepEqual(f.requests,[{path:'/api/settings',data:{workerPool:{mode:'night'}}}]);
 f.pending.resolve({workerPool:{mode:'night'}});await save;
 assert.equal(f.dialog.open,false);assert.equal(f.state.settings.workerPool.mode,'night');
});

test('schedule and model inputs display saved values while awaiting confirmation and submit only the reviewed change',async()=>{
 for(const [name,props,body] of [
  ['poolSchedule',{type:'checkbox',checked:false},{workerPool:{schedule:false}}],
  ['poolDayAgents',{type:'number',value:'5',validity:{valid:true}},{workerPool:{dayAgents:5}}],
  ['projectProvider',{id:'project-provider-a',value:'anthropic'},{projectProvider:{project:'a',provider:'anthropic'}}],
  ['agentModel',{id:'agent-model',value:'cursor-grok-4.6-high'},{model:'cursor-grok-4.6-high'}],
  ['codexStageModel',{id:'codex-model-repair',value:'m'},{codexModels:{repair:'m'}}]
 ]){
  const f=settingsFixture();f.input(name,props);
  assert.ok(f.dialog.open);assert.equal(f.draws(),1);
  if(name==='agentModel')assert.match(f.dialog.innerHTML,/every stage.*Testing/s);
  if(name==='projectProvider')assert.match(f.dialog.innerHTML,/Alpha.*Anthropic/);
  f.cancel.onclick();assert.deepEqual(f.requests,[]);
  f.input(name,props);const save=f.apply.onclick();
  assert.deepEqual(f.requests,[{path:'/api/settings',data:body}]);
  f.pending.reject(new Error('Save failed'));await save;
  assert.deepEqual(f.messages,[['Save failed','error']]);assert.equal(f.dialog.open,false);
  assert.equal(f.state.settings.workerPool.schedule,true);
 }
});
