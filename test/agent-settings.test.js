import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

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
 assert.deepEqual(PROVIDER_AGENTS,{openai:'codex',anthropic:'claude',grok:'cursor'});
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
