// SPDX-License-Identifier: Apache-2.0
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {createRouter,quotaFailure,recordHandoff} from '../lib/dispatch-routing.js';
import {updateQuotaSettings} from '../public/quota-policy.js';
import {bindContinuation} from '../lib/resume-request.js';
import {captureHandoff,handoffPrompt as checkpointPrompt} from '../lib/worker-handoff.js';

const projects=[{id:'p',repo:'example/repo'}];
function fixture(){
 const state={settings:{agent:'codex',routing:{mode:'failover',agents:['claude','cursor']}},runs:[]};
 const failures={},probes=[],clock={now:Date.now()},accounts={};
 const worker=(agent,stage)=>({agent,label:agent,model:agent+'-'+stage,effort:'high'});
 const routes=createRouter({state:()=>state,primary:()=>state.settings.agent,worker,now:()=>clock.now,
  health:agent=>failures[agent],connected:async agent=>{probes.push(agent);return accounts[agent]||{connected:true};}});
 const request={projects,stage:'repair',preferred:worker('codex','repair')};
 const select=(extra={})=>routes.select({...request,...extra});
 return {state,routes,request,select,accounts,clock,probes,failures};
}

test('quota routing honors explicit pins, manual priority holds and the provider allowlist',async()=>{
 const {state,routes,select,probes,failures}=fixture();
 assert.equal((await select()).agent,'codex');
 failures.codex={kind:'quota'};
 assert.equal((await select({pinned:true})).agent,'codex');
 state.settings.projectProviders={p:'openai'};
 assert.equal(routes.alternative(projects),false);
 delete state.settings.projectProviders;
 state.settings.quotaProtection=updateQuotaSettings(state.settings,{conserve:true},['p'],'codex');
 assert.equal(routes.alternative(projects),false);
 assert.equal(await select({attempted:['codex']}),null);
 assert.deepEqual(probes,[]);
 delete state.settings.quotaProtection;
 state.settings.routing.agents=['claude'];
 assert.equal((await select()).model,'claude-repair');
 assert.deepEqual(probes,['claude']);
 assert.equal(await select({attempted:['codex','claude']}),null);
});
test('failed sign-ins are cached briefly, quota cooldown survives a fresh decision and full access is respected',async()=>{
 const {select,accounts,clock,probes,routes,state}=fixture();
 routes.exhaust('codex');
 accounts.claude={connected:true,verified:false};
 state.settings.cursorWriteBlocked=true;
 assert.equal(await select({fullAccess:true}),null);
 assert.equal((await select()).agent,'cursor');
 assert.deepEqual(probes,['claude','cursor']);
 routes.exhaust('cursor');
 assert.equal(routes.alternative(projects),false);
 delete accounts.claude;
 clock.now+=61000;
 assert.equal((await select()).agent,'claude');
 clock.now+=30*60000;
 assert.equal((await select()).agent,'codex');
});
test('a changed routing policy while signing in invalidates an in-flight selection',async()=>{
 for(const change of ['off','pin','primary']){
  const {select,routes,accounts,state}=fixture();
  const wait=Promise.withResolvers();
  accounts.claude=wait.promise;
  routes.exhaust('codex');
  const pending=select();
  await Promise.resolve();
  if(change==='off')state.settings.routing.mode='off';
  if(change==='pin')state.settings.projectProviders={p:'openai'};
  if(change==='primary')state.settings.agent='cursor';
  wait.resolve({connected:true});
  assert.equal(await pending,null);
 }
});
test('quota handoff excludes unrelated failures and remote runs',()=>{
 for(const error of ['Usage limit reached',"You've hit your usage limit",'insufficient_quota']){
  assert.equal(quotaFailure({error}),true);
  for(const key of ['remote','timedOut','screenEnough','spendStop','quotaHold'])assert.equal(quotaFailure({error,[key]:true}),false);
 }
 for(const error of ['GitHub API rate limit exceeded','invalid_prompt: usage limit reached','authentication required','check failed','timeout'])
  assert.equal(quotaFailure({error}),false);
});

const source=readFileSync(new URL('../server.js',import.meta.url),'utf8');
const turn=source.slice(source.indexOf('   const attempted=new Set();'),source.indexOf('   const providerTurn=async'));
test('the repair turn changes provider once, carries verified work and never reuses another thread',async()=>{
 for(const scenario of ['quota','structured','queued','stop','lost','pause','all exhausted']){
  const {state,routes,request,accounts}=fixture(),worker={...request.preferred},calls=[];
  const run={...worker,threadId:'private',output:'private text',status:'running',permissions:{publish:false},checkpoint:{stage:'checks'}};
  run.checkpoint.handoff=captureHandoff({run,trees:[{name:'pr-7',head:'b'.repeat(40),dirty:true,changes:1}]});
  let owned=true;
  const context={worker,run,allowRouting:true,shuttingDown:false,owns:()=>owned,routes,routeRequest:request,stage:'repair',
   store:{state,save(){}},spec:{scope:projects},assertAutomation(){},assertDriver(){},assertAwake(){},addProgress(){},broadcast(){},
   bindContinuation,recordHandoff,quotaFailure,checkpointPrompt,prompt:'Original request',command:text=>text,
   useAgent:async next=>Object.assign(worker,next),
   providerTurn:async c=>{
    calls.push(worker.agent);
    if(calls.length===1||scenario==='all exhausted'){
     if(scenario==='queued')throw Object.assign(Error('Usage limit reached'),{providerQuota:true});
     run.error='Usage limit reached';
     return scenario==='structured'?0:1;
    }
    if(scenario==='structured'){
     assert.equal(c.publicationRound.round,2);
     assert.equal(c.publication,true);
     assert.match(c.text,/Current round/);
     c=c.text;
    }else assert.match(c,/Original request/);
    assert.match(c,/pr-7 at b{40} \(1 local change\)/);
    assert.doesNotMatch(c,/private/);
    assert.equal(run.threadId,undefined);assert.equal(run.output,'');
    assert.equal(run.permissions.publish,false);
    return 0;
   }};
  accounts.claude={get connected(){
   if(scenario==='stop')run.status='stopped';
   if(scenario==='lost')owned=false;
   if(scenario==='pause')state.monitor={pausedProjects:['p']};
   return true;
  }};
  context.first=scenario==='structured'?{roundTask:{prompt:'Current round',publication:true},publicationRound:{round:2}}:{};
  context.fresh=(text,next,options)=>({text,publication:options.publication});
  const code=await vm.runInNewContext(turn+'\nturn(first,"start")',context);
  if(['stop','lost','pause'].includes(scenario)){assert.deepEqual(calls,['codex']);assert.equal(run.handoffs,undefined);}
  else if(scenario==='all exhausted'){assert.equal(code,1);assert.deepEqual(calls,['codex','claude','cursor']);}
  else {assert.equal(code,0);assert.deepEqual(calls,['codex','claude']);assert.equal(run.handoffs.length,1);}
 }
});
