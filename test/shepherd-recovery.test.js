// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import {preparationRecovery} from '../lib/agent-preparation.js';
import {hostPublicationBlocked,signerMissing} from '../lib/git-hooks.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import * as monitor from '../lib/monitor.js';
import {commandSpec} from '../lib/commands.js';
import {preparedPrerequisite,savedRepairCommit,publicationHookBlocker} from '../public/live-journey.js';
import {prerequisiteSignature,legacyPublicationVerification,savedReviewNeedsRepair,savedRepairSignature,savedPublicationHold} from '../lib/goal.js';
import {nextAction,agentStateKey,prWorkflowStatus} from '../public/pr-status.js';

const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
const head='a'.repeat(40),commit='b'.repeat(40);
const pr={id:'p',number:7,repo:'o/r',state:'OPEN',headRefOid:head,isDraft:false,statusCheckRollup:[]};
const completed={id:'old',kind:'command',action:'goal',status:'completed',prIds:['p'],scope:['o/r'],permissions:{publish:true,merge:false},goal:{end:{kind:'blocked',head},rounds:[]}};

function carry(state){
 const calls=[];
 const context={enabled:()=>true,store:{state,save(){}},existingPRsOnly:()=>state.settings?.priorityRepairOnly&&state.settings.priorityRepairScope==='all',shuttingDown:false,preparedPrerequisite,prerequisiteSignature,savedRepairCommit,publicationHookBlocker,
  legacyPublicationVerification,savedReviewNeedsRepair,savedRepairSignature,savedPublicationHold,hostPublicationBlocked,signerMissing,maintainerRole:async()=>'maintain',
  SANDBOX_BLOCK:/sandbox/,CARRY_DAY:864e5,CARRY_MAX:3,
  startCommand:async(data,batch,opts)=>{calls.push({data,opts});return {id:'new'};},broadcast(){},event(){}};
 vm.runInNewContext(server.slice(server.indexOf('async function carryOnGoals('),server.indexOf('setInterval(() => { void carryOnGoals();'))+'\nglobalThis.invoke=carryOnGoals;',Object.assign(context,{preparationRecovery,advisorStrategyPlan:monitor.advisorStrategyPlan}));
 return {calls,invoke:context.invoke};
}

test('a fixed host preparation failure recovers without another diagnosis and preserves authority',async()=>{
 const last=structuredClone(completed);last.carriedOn=true;last.permissions.fullAccess=false;
 last.prNext={7:{outcome:'tooling',next:'retry-repair',owner:'you',reason:'The prescribed worktree path resolves to the external TimeMachine volume, so the required internal-SSD replay could not start.'}};
 const state={prs:[pr],projects:[{id:'project',repo:pr.repo}],runs:[last],monitor:{pausedProjects:['project']}};
 const c=carry(state);await c.invoke();assert.equal(c.calls.length,0);
 state.monitor.pausedProjects=[];await c.invoke();assert.equal(c.calls.length,1);
 const {data}=c.calls[0];assert.equal(data.target,'project');assert.deepEqual(Array.from(data.prIds),['p']);assert.equal(data.publish,true);assert.equal(data.merge,false);assert.equal(data.fullAccess,false);
 assert.match(data.continuationMessage,/host preparation bug is fixed/);
 state.runs.unshift({...last,id:'new',agentPreparationVersion:1,preparationRecovery:'host-preparation-v1:old'});
 await c.invoke();assert.equal(c.calls.length,1,'the same blocked result after the new preparation cannot loop');
});

test('a pre-agent fetch race recovers even when earlier model continuations used the daily cap',async()=>{
 const last={...structuredClone(completed),status:'failed',prHeads:{p:head},carriedOn:true,error:`Command failed: git -C /external/checkout fetch --quiet origin main\nerror: cannot lock ref 'refs/remotes/origin/main': is at ${head} but expected ${commit}`};
 delete last.goal;
 const state={prs:[pr],projects:[{id:'project',repo:pr.repo}],runs:[last,...Array.from({length:3},(_,i)=>({...completed,id:'prior-'+i,carriedFrom:'older',startedAt:new Date().toISOString()}))]};
 const c=carry(state);await c.invoke();assert.equal(c.calls.length,1);
 assert.equal(c.calls[0].data.publish,true);assert.equal(c.calls[0].data.merge,false);
 assert.equal(state.runs[0].carriedOn,true);
});

test('exhausted prerequisite publication transfers ownership back to bounded Shepherd diagnosis',async()=>{
 const last=structuredClone(completed);
 last.prNext={7:{outcome:'upstream',next:'wait-upstream',reason:'The separate prerequisite remains unpublished after review.',prerequisite:{commit}}};
 last.prerequisiteRecovery={key:prerequisiteSignature(pr,{commit})};
 const state={prs:[pr],runs:[last],projects:[{id:'project',repo:'o/r'}]};
 const c=carry(state);await c.invoke();
 assert.equal(c.calls.length,0,'the exhausted operation is not blindly repeated');
 assert.equal(last.publicationNeedsDiagnosis,true,'a stalled publication must retain a recovery owner');
 const cls=monitor.classify({pr,runs:[last],role:'maintain'});
 assert.equal(monitor.nudgePlan({cls}).act,'diagnose');
 state.monitor={pausedProjects:['project']};delete last.publicationNeedsDiagnosis;
 await c.invoke();assert.equal(last.publicationNeedsDiagnosis,undefined,'paused projects remain untouched');
});

test('a typed saved-object failure reaches diagnosis without bypassing commit verification',async()=>{
 const last=structuredClone(completed);
 last.goal.end={kind:'blocked',head,publication:commit,publicationCode:'saved-object',reason:'The exact reported commit could not be found in a verified checkout for this PR.'};
 last.prNext={7:{outcome:'local',next:'wait-review',localCommit:commit,reason:'The host must recover this saved repair before review.'}};
 const c=carry({prs:[pr],runs:[last],projects:[{id:'project',repo:'o/r'}]});await c.invoke();
 assert.equal(c.calls.length,0);assert.equal(last.publicationNeedsDiagnosis,true);
 assert.equal(monitor.nudgePlan({cls:monitor.classify({pr,runs:[last]})}).act,'diagnose');
});

test('a generic legacy verification receipt receives one guarded verification turn, then diagnosis',async()=>{
 const last=structuredClone(completed);
 last.goal.end={kind:'blocked',head,publication:commit,reason:'Saved repair bbbbbbbbbbbb. Milo could not verify the saved commit, its signature, or the expected remote branch state for publication.'};
 last.prNext={7:{outcome:'local',next:'wait-review',localCommit:commit,reason:'The signed candidate awaits publication.'}};
 const c=carry({prs:[pr],runs:[last],projects:[{id:'project',repo:'o/r'}]});await c.invoke();
 assert.equal(c.calls.length,1);assert.match(c.calls[0].opts.savedPublication.key,/^verify-remote:/);
 last.savedRepairRecovery=c.calls[0].opts.savedPublication.key;
 await c.invoke();assert.equal(c.calls.length,1);assert.equal(last.publicationNeedsDiagnosis,true);
});

test('a changed publication blocker on an unchanged head is a new diagnosis problem',()=>{
 const last=structuredClone(completed);
 last.publicationNeedsDiagnosis=true;
 last.goal.end={kind:'blocked',head,publication:commit,reason:'The exact candidate is missing from its checkout.'};
 last.prNext={7:{outcome:'local',next:'retry-repair',localCommit:commit,reason:'The candidate could not be located.'}};
 const before=monitor.classify({pr,runs:[last]});
 last.goal.end.reason='The candidate is recovered; its independent review requested a code correction.';
 const after=monitor.classify({pr,runs:[last]});
 assert.notEqual(before.key,after.key);
 const looks=Array.from({length:4},()=>({head,key:before.key,at:new Date().toISOString()}));
 assert.equal(monitor.lookHold({looks},head,Date.now(),after.key),null);
});

test('a service restart clears interrupted diagnosis flags and refunds their retry holds',()=>{
 const at=new Date().toISOString();
 const entry={diagnosing:true,hold:'Read allowance used',retryAt:at,looks:[{at,head,runId:'diagnosis'}]};
 const state={monitor:{checking:true,prs:{p:entry}},runs:[{id:'diagnosis',kind:'nudge',status:'running',prIds:['p'],startedAt:at}]};
 const start=server.indexOf("for(const r of store.state.runs)if(r.kind==='nudge'&&r.status==='running')");
 vm.runInNewContext(server.slice(start,server.indexOf('setInterval(()=>{void monitorTick()',start)),{store:{state,save(){}},reconcileMonitorLooks:monitor.reconcileMonitorLooks});
 assert.equal(state.runs[0].status,'interrupted');
 assert.equal(entry.diagnosing,undefined);assert.equal(state.monitor.checking,undefined);
 assert.equal(entry.looks.length,0);assert.equal(entry.retryAt,undefined);assert.equal(entry.hold,undefined);
});

test('a full-length grounded direction reaches Repair without a prefix exceeding the launch limit',async()=>{
 const start=server.indexOf("const run=await startCommand({command:'goal',target,prIds:[pr.id],prUrls:''");
 const statement=server.slice(start,server.indexOf(';',start)+1);
 const AsyncFunction=Object.getPrototypeOf(async function(){}).constructor;
 const invoke=new AsyncFunction('startCommand','target','pr','last','d','advisorNudge','savedRepairContext','cls','only','recovery',statement+'return run;');
 const direction='Read the current review and preserve the signed candidate. '+ 'x'.repeat(3920)+' Publish only after guarded validation.';
 const d=monitor.parseMonitor('```milo-monitor\n'+JSON.stringify({action:'goal',direction})+'\n```');
 assert.equal(d.direction.length,4000);
 await invoke(async data=>{assert.equal(data.origin,'auto');assert.equal(data.direction,d.direction);assert.ok(data.direction.length<=4000);return{id:'accepted'};},'project',pr,completed,d,null,monitor.savedRepairContext,{},pr.id,true);
});

test('Shepherd spends one strategy on two identical Advisor stops and wakes only on new evidence',()=>{
 const url='https://github.com/o/r/actions/runs/7/attempts/2',gate={name:'PR Advisor',url,attempt:2,status:'completed',conclusion:'failure'};
 const current={...pr,baseRefOid:commit,baseRefName:'main',author:{login:'contributor'},evidence:{head,linked:[gate]}};
 const ended=(id,date)=>({...completed,id,startedAt:`2026-11-${date}T11:00:00Z`,finishedAt:`2026-11-${date}T12:00:00Z`,
  goal:{end:{...completed.goal.end,reviewGate:url,reason:'The Advisor needs a same-hardware scenario.'}}});
 const before=[ended('second','28'),ended('first','27')];
 const plan=(patch={},runs=before,entry)=>monitor.advisorStrategyPlan({pr:{...current,...patch},runs,entry});
 assert.equal(plan({},before.slice(1)),null);
 assert.equal(plan({statusCheckRollup:[{name:'Unit tests',status:'COMPLETED',conclusion:'FAILURE'}]}),null);
 assert.equal(plan({evidence:{head,linked:[gate,{...gate,name:'Another gate'}]}}),null);
 assert.equal(plan({evidence:{head,linked:[{...gate,missingArtifact:true}]}}),null);
 const different=structuredClone(before);
 different[1].goal.end.reviewGate=url.replace('/2','/1');
 assert.equal(plan({},different),null);
 const historical=before.map((r,i)=>({...r,goal:{end:{kind:'blocked',head,reason:'PR Advisor stays red on required hardware.'}},
  prNext:{7:{outcome:'blocked',next:'wait-maintainer',reason:`Hardware boundary described by worker ${i}`}}}));
 assert.equal(plan({},historical).act,'strategy','the same engine finding can have different report wording');
 const strategy=plan();
 assert.equal(strategy.act,'strategy');
 const direction=monitor.advisorStrategyDirection(strategy.gate);
 for(const phrase of ['same hardware','prerequisite PR','Decision, Reason, Placement and Validation','existing permissions'])assert.ok(direction.includes(phrase));
 const ran={...ended('strategy','29'),advisorStrategy:strategy.evidence};
 const runs=[ran,...before];
 assert.equal(plan({},runs).act,'hold');
 assert.equal(plan({evidence:{head,linked:[]}},runs).act,'hold','an unavailable read is not new evidence');
 assert.equal(plan({evidence:{head,linked:[{...gate,attempt:3,status:'queued'}]}},runs).act,'hold','wait for a rerun result');
 const comment={author:{login:'reviewer'},createdAt:'2026-11-30T00:00:00Z'};
 for(const patch of [
  {baseRefOid:'new-base'},
  {baseRefOid:'new-base',evidence:{head,linked:[]}},
  {comments:[comment]},
  {comments:[{...comment,author:current.author}]},
  {reviews:[{author:comment.author,submittedAt:comment.createdAt}]},
  {evidence:{head,linked:[{...gate,attempt:3}]}},
 ]){
  const wake=plan(patch,runs);
  assert.equal(wake.act,'nudge');
  assert.equal(plan(patch,runs,{advisorEvidence:wake.evidence}).act,'hold');
 }
 const moved={headRefOid:'new-head'},wake=plan(moved,runs);
 assert.equal(wake.act,'nudge','an advanced head wakes repair');
 const followed={...ended('wake','30'),advisorNudge:wake.evidence};
 assert.equal(plan(moved,[followed,...runs],{advisorEvidence:wake.evidence}),null,'a new-head follow-up returns to ordinary monitoring');
 assert.equal(plan({comments:[{...comment,author:{login:'github-actions[bot]'}}]},runs).act,'hold');
});

test('an Advisor run at its cap does not trigger an ordinary carry-on',async()=>{
 const last={...completed,permissions:{publish:false,markReady:false,fullAccess:false},finishedAt:new Date().toISOString(),
  advisorStrategy:{head,base:'',branch:'',human:'',attempts:[]},goal:{end:{kind:'cap',head}}};
 const c=carry({prs:[pr],runs:[last],projects:[{id:'project',repo:pr.repo,draftExitOptIn:true}]});
 await c.invoke();
 assert.equal(c.calls.length,0);
});

test('Advisor continuations cannot acquire implicit Goal publication or draft-exit authority',()=>{
 const start=server.indexOf(' const spec=hourly?');
 const end=server.indexOf(' const rsiWorker=',start);
 assert.ok(start>=0&&end>start);
 const spec=new Function('data','commandSpec','store','registry','waited','advisorStrategy','advisorNudge','hourly',server.slice(start,end)+'\nreturn spec;');
 const store={state:{projects:[{id:'project',repo:pr.repo,name:'Project',draftExitOptIn:true}],prs:[{...pr,url:'https://github.com/o/r/pull/7'}]}};
 const input={command:'goal',target:'project',prIds:[pr.id],publish:false,markReady:false};
 assert.equal(spec(input,commandSpec,store,'',null,null,null).publish,true,'ordinary Goals keep their existing defaults');
 for(const [waited,strategy,nudge] of [[null,{},null],[null,null,{}],[{advisorStrategy:{},permissions:input},null,null]]){
  const result=spec(input,commandSpec,store,'',waited,strategy,nudge);
  assert.equal(result.publish,false);
  assert.equal(result.markReady,false);
 }
 const publishing=spec({...input,publish:true},commandSpec,store,'',null,{},null);
 assert.equal(publishing.publish,true);
 assert.equal(publishing.markReady,false);
 const approvalWait={goal:{approvalWait:{markReady:true}},permissions:{publish:false,fullAccess:false}};
 const resumed=spec({...input,publish:true,markReady:true,fullAccess:true},commandSpec,store,'',approvalWait,null,null);
 for(const key of ['publish','markReady','fullAccess'])assert.equal(resumed[key],false,key);
});

test('retry holds expire at the first available rolling allowance, without raising the cap',()=>{
 const now=Date.parse('2026-11-27T05:00:00Z');
 const looks=Array.from({length:5},(_,i)=>({head,key:'k',at:new Date(now-(5-i)*3600000).toISOString()}));
 const hold=monitor.lookHold({looks},head,now,'k');
 assert.equal(hold.retryAt,new Date(now+20*3600000).toISOString());
 assert.equal(monitor.lookHold({looks},head,Date.parse(hold.retryAt),'k'),null);
 assert.equal(monitor.lookHold({looks},head,now,'new-problem'),null);
 const headLooks=[...looks.slice(0,4).map(l=>({...l,key:'other'})),...looks.slice(1).map(l=>({...l,at:new Date(now-3600000).toISOString()}))];
 const both=monitor.lookHold({looks:headLooks},head,now,'k');
 assert.equal(both.retryAt,new Date(now+23*3600000).toISOString(),'both per-head and per-problem allowances must be available');
});

test('a ready automation summary cannot place a current human-owned handoff in the dashboard RFR bucket',()=>{
 const p={...pr,readiness:{head,state:'handoff',detail:'Every automated check passed.'}};
 p.readiness.key=agentStateKey(p);
 const state={monitor:{prs:{p:{state:'waiting',owner:'you',reason:'Complete the required personal author declaration.'}}}};
 const ready=p=>prWorkflowStatus(p,{entry:state.monitor.prs[p.id]}).key==='ready';
 assert.equal(ready(p),false);
 state.monitor.prs.p.owner='reviewers';assert.equal(ready(p),true,'an ordinary reviewer wait remains RFR');
 state.monitor.prs.p.state='held';assert.equal(ready(p),false,'a retry hold is not review readiness');
});

test('saved publication failures recheck the exact refs once, with no authority expansion',async()=>{
 for(const code of ['base-unverified','unowned-rebase','identity-unverified','base-moved','ref-unavailable','saved-object']){
  const last=structuredClone(completed);
  last.prHeads={p:head};
  Object.assign(last.goal.end,{publication:commit,publicationCode:code});
  last.prNext={7:{outcome:'local',next:'retry-repair',localCommit:commit,reason:'Validation timed out.'}};
  const state={prs:[pr],runs:[last],projects:[{id:'project',repo:'o/r'}],syncStatus:{retryAt:new Date(Date.now()+60000).toISOString()}};
  const c=carry(state);
  await c.invoke();assert.equal(c.calls.length,0,'do not consume a retry during API backoff');
  delete state.syncStatus;
  await c.invoke();assert.equal(c.calls.length,1);
  const {data,opts}=c.calls[0];
  assert.equal(opts.savedPublication.commit,commit);assert.equal(data.merge,false);
  last.savedRepairRecovery=opts.savedPublication.key;
  await c.invoke();assert.equal(c.calls.length,1);assert.equal(last.publicationNeedsDiagnosis,true);
 }
 assert.equal(legacyPublicationVerification({publicationCode:'publication-authority'}),'');
 assert.equal(legacyPublicationVerification({publicationCode:'published-head',reason:'Expected and actual SHA differ.'}),'');
 assert.ok(legacyPublicationVerification({publicationCode:'published-head',reason:'Saved repair abc1234. The fork changed during upstream verification.'}));

});

test('an approval arriving during dispatch clears the pending repair instead of queuing a worker retry',()=>{
 const start=server.indexOf('if(err.diskHold){e.looks=e.looks.filter',server.indexOf('run.monitorNudge=diag.id'));
 const stop=server.indexOf('e.error=String(err.message||err).slice',start);
 assert.ok(start>0&&stop>start);
 const e={looks:[1],pendingRepair:{action:'goal'},retryAt:'old',hold:'old'},diag={};
 const err={busy:true,workflowApproval:true,message:'CI needs maintainer approval.'};
 vm.runInNewContext('do{'+server.slice(start,stop)+'}while(false)',{err,e,diag,look:1,closeDiag(){}});
 assert.equal(e.owner,'maintainer');
 assert.equal(e.state,'waiting');
 assert.equal(e.pendingRepair,undefined);
 assert.equal(e.retryAt,undefined);
 assert.equal(e.looks.length,0);
 assert.equal(diag.waitReason,'ci-approval');
});

test('recovery rechecks the selected PR immediately before reserving a worker',()=>{
 const start=server.indexOf('  if(savedPublication){',server.indexOf('await diskAdmission.reserve(diskRunId'));
 const stop=server.indexOf('  // A maintainer gate',start);
 assert.ok(start>0&&stop>start);
 const check=current=>vm.runInNewContext(server.slice(start,stop),{selected:pr,savedPublication:{head},busyError:Error,store:{state:{prs:[current]}}});
 check(pr);
 for(const change of [{state:'CLOSED'},{headRefOid:commit},{watch:{runsOn:'cloud'}},{id:'other'}])
  assert.throws(()=>check({...pr,...change}),/changed before recovery/);
});
