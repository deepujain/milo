// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {executionRecord,reconcileExecutions,claimExecutions,executionBatch,dueExecutions,deferExecution,EXECUTION_POLL_MS} from '../lib/pr-execution.js';
import {currentExecution} from '../public/pr-execution.js';
import {reviewGate} from '../public/readiness.js';
import {recordReadyHead} from '../lib/domain.js';
import {autoTestIdle} from '../lib/testing.js';
import {nextAction,agentStateKey,campaignReady,prWorkflowStatus} from '../public/pr-status.js';
import {createStore} from '../lib/store.js';

const now=Date.parse('2026-11-30T20:00:00Z'),head='a'.repeat(40);
const pr=()=>({id:'p',repo:'o/r',number:7,url:'https://github.com/o/r/pull/7',state:'OPEN',headRefOid:head,observedAt:new Date(now).toISOString(),baseRefOid:'b'.repeat(40),baseRefName:'main',mergeable:'MERGEABLE',isDraft:false,statusCheckRollup:[{name:'test',conclusion:'FAILURE',status:'COMPLETED'}]});
const run=()=>({id:'worker',kind:'command',action:'goal',status:'running',prIds:['p'],scope:['o/r'],startedAt:new Date(now-60000).toISOString(),agentExecuting:true,goal:{state:'working'}});
const stateFor=p=>({prs:[p],runs:[],monitor:{prs:{}}});

test('old refreshes cannot starve saved work, and a busy pool still refreshes evidence',()=>{
 const items=['refresh','refresh','poll','diagnose','publish','recover','continue'].map((action,id)=>({
  id,state:'OPEN',execution:{state:'scheduled',action,retryAt:new Date(now-100+id).toISOString()}
 }));
 const batch=opts=>executionBatch(items,{limit:3,reads:2,now,...opts}).map(p=>p.id);
 assert.deepEqual(batch({}),[4,5,6,0,1]);
 assert.deepEqual(batch({limit:0}),[0,1]);
 assert.deepEqual(batch({reads:0,limit:1,rank:p=>p.id===5?0:1}),[5]);
 items[4].execution.retryAt=new Date(now+1).toISOString();
 assert.deepEqual(batch({canDiagnose:false}),[5,6,0,1]);
 assert.deepEqual(batch({}),[5,6,0,1,3]);
});

test('urgent reads and oldest overdue work share a tight read budget across tiers',()=>{
 const items=[0,1,2].map(id=>({...pr(),id,statusCheckRollup:id===2?pr().statusCheckRollup:[],
  execution:{state:'scheduled',action:'refresh',retryAt:new Date(now-100+id).toISOString()}}));
 const read=(opts={})=>executionBatch(items,{limit:0,reads:1,rank:p=>p.id===1?0:1,now,...opts}).map(p=>p.id);
 assert.deepEqual(read(),[2]);
 assert.deepEqual(read({preferUrgent:false}),[0]);
 assert.deepEqual(read({reads:2}),[2,0]);
 items[2].execution.lastAttemptAt=new Date(now-100).toISOString();
 assert.deepEqual(read(),[0]);
 assert.deepEqual(read({reads:0}),[]);
});

test('a current handoff cannot hide a separate failed build, approval gate, conflict or pending check',()=>{
 const p=pr(),refresh=()=>{p.readiness={head,key:agentStateKey(p),state:'handoff'};};
 p.evidence={head,workflows:[{name:'Deploy',status:'completed',conclusion:'action_required'}]};
 refresh();
 assert.equal(nextAction(p).action,'repair');
 assert.equal(executionRecord({pr:p,now}).state,'scheduled');
 assert.equal(campaignReady(p),false);
 assert.ok(reviewGate(p));
 assert.equal(autoTestIdle(p,{entry:{state:'waiting',owner:'reviewers'}}),false);
 assert.equal(recordReadyHead(p,head,false),false);
 p.statusCheckRollup=[];refresh();
 assert.equal(executionRecord({pr:p,now}).state,'external');
 p.evidence.workflows=[];p.mergeStateStatus='DIRTY';refresh();
 assert.equal(nextAction(p).action,'repair');
 assert.equal(executionRecord({pr:p,now}).state,'scheduled');
 p.mergeStateStatus='CLEAN';p.statusCheckRollup=[{name:'Build',status:'IN_PROGRESS'}];refresh();
 assert.notEqual(executionRecord({pr:p,now}).state,'ready');
 assert.ok(reviewGate(p));
 p.statusCheckRollup=[{name:'Build',status:'COMPLETED',conclusion:'SUCCESS'}];refresh();
 assert.equal(executionRecord({pr:p,now}).state,'ready');
 assert.equal(reviewGate(p),'');assert.equal(recordReadyHead(p,head,false),true);
 assert.equal(campaignReady(p),true);assert.equal(autoTestIdle(p),true);
});

test('a saved publication authority denial stays external even when the published head conflicts',()=>{
 const p={...pr(),mergeable:'CONFLICTING'};
 const r={...run(),status:'completed',permissions:{publish:true},goal:{end:{kind:'blocked',head,base:p.baseRefOid,
  publication:'c'.repeat(40),publicationCode:'publication-authority',reason:'GitHub refused branch write access.'}}};
 const parked=executionRecord({pr:p,runs:[r],now});
 assert.equal(parked.state,'external');assert.equal(parked.action,'none');assert.equal(parked.owner,'maintainer');
 assert.notEqual(executionRecord({pr:{...p,baseRefOid:'new-base'},runs:[r],now}).state,'external');
});

test('every actionable PR has a durable deadline, and repeated UI reads cannot move it away',()=>{
 const p=pr(),state=stateFor(p);
 assert.equal(reconcileExecutions({state,now}),1);assert.equal(p.execution.state,'scheduled');
 assert.equal(p.execution.action,'diagnose');assert.equal(p.execution.retryAt,new Date(now).toISOString());
 reconcileExecutions({state,now:now+30000});assert.equal(p.execution.retryAt,new Date(now).toISOString());
 assert.deepEqual(dueExecutions(state.prs,now).map(p=>p.id),['p']);
 assert.equal(nextAction(p).fromExecution,true);assert.equal(nextAction(p).owner,'Milo');
 const key=p.execution.key;deferExecution(p,{key,reason:'No worker slot',now});
 reconcileExecutions({state,now:now+1});assert.equal(dueExecutions(state.prs,now+1).length,0);
 assert.equal(dueExecutions(state.prs,now+EXECUTION_POLL_MS).length,1);
 assert.equal(deferExecution(p,{key:'obsolete',now}),false,'a stale action cannot defer a new one');
});

test('live handles and persisted claims prevent duplicates, while an orphaned handle is recovered after restart',async()=>{
 const p=pr(),state=stateFor(p),live=new Set(['worker']);
 claimExecutions([p],{runId:'worker',live,now});
 assert.throws(()=>claimExecutions([p],{runId:'duplicate',live,now}),e=>e.busy);
 state.runs=[run()];reconcileExecutions({state,live,now});
 assert.equal(p.execution.state,'running');assert.equal(p.execution.runId,'worker');
 const dir=await mkdtemp(join(tmpdir(),'ws-execution-'));
 try{
  const store=createStore(dir);Object.assign(store.state,state);store.save();store.flush();
  const restored=createStore(dir);reconcileExecutions({state:restored.state,live:new Set(),now:now+1000});
  assert.equal(restored.state.prs[0].execution.state,'scheduled');
  assert.equal(restored.state.runs[0].status,'interrupted');
  claimExecutions(restored.state.prs,{runId:'recovered',live:new Set(),now:now+1000});
  assert.equal(restored.state.prs[0].execution.runId,'recovered');restored.flush();
 }finally{await rm(dir,{recursive:true,force:true});}
});

test('quota reset, disk pressure, drive reconnection and explicit pause have distinct recovery paths',()=>{
 const p=pr(),state=stateFor(p);let context=()=>({hold:{kind:'quota',message:'Quota exhausted',until:new Date(now+60000).toISOString()}});
 reconcileExecutions({state,context,now});assert.equal(p.execution.blocker,'quota');assert.equal(dueExecutions(state.prs,now).length,0);
 context=()=>({});reconcileExecutions({state,context,now:now+60000});assert.equal(dueExecutions(state.prs,now+60000).length,1);
 for(const kind of ['storage','disk']){
  p.executionHold={kind,head,reason:'Resource is unavailable'};reconcileExecutions({state,now});
  assert.equal(p.execution.state,'scheduled');assert.equal(p.execution.owner,'milo');assert.equal(p.execution.blocker,kind);
  delete p.executionHold;reconcileExecutions({state,now:now+1});assert.equal(p.execution.blocker,undefined);assert.equal(p.execution.action,'diagnose');
 }
 reconcileExecutions({state,context:()=>({hold:{kind:'paused',message:'User paused this project'}}),now});
 assert.equal(p.execution.state,'paused');assert.equal(dueExecutions(state.prs,now+864e5).length,0);
 reconcileExecutions({state,now:now+1});assert.equal(p.execution.state,'scheduled');
});

test('new heads, bases and review feedback invalidate the same shared status record',()=>{
 const p=pr();p.execution=executionRecord({pr:p,now});assert.ok(currentExecution(p));
 for(const change of [{headRefOid:'c'.repeat(40)},{baseRefOid:'c'.repeat(40)},{comments:[{id:1,author:{login:'reviewer'},body:'Please fix this',createdAt:new Date(now).toISOString()}]}]){
  const changed={...p,...change};assert.equal(currentExecution(changed),null);
  assert.equal(nextAction(changed).fromExecution,undefined);
 }
});

test('a model hand-back is not external evidence, but current-head workflow approval is',()=>{
 const p=pr(),r={...run(),status:'completed',finishedAt:new Date(now-1000).toISOString(),goal:{state:'done',end:{kind:'blocked',owner:'maintainer',head,reason:'Ask someone'}}};
 p.agentNext={head,key:agentStateKey(p),next:'wait-maintainer',owner:'maintainer',reason:'Need help'};
 let e=executionRecord({pr:p,runs:[r],now});assert.equal(e.state,'scheduled');assert.equal(e.owner,'milo');
 p.evidence={head,workflows:[{name:'CI',conclusion:'action_required',status:'completed'}]};
 e=executionRecord({pr:p,runs:[r],now});assert.equal(e.state,'scheduled','an unrelated failed job still needs repair');
 p.statusCheckRollup=[];
 e=executionRecord({pr:p,runs:[r],now});assert.equal(e.state,'external');assert.equal(e.owner,'maintainer');assert.equal(e.evidence,p.url);
});

test('hosted waits keep their existing Goal; saved publication and interrupted conversations remain host actions',()=>{
 const p=pr(),r=run();r.agentExecuting=false;r.goal={state:'waiting',waitingFor:'CI is running'};
 let e=executionRecord({pr:p,runs:[r],live:new Set([r.id]),now});assert.equal(e.state,'waiting');assert.equal(e.runId,r.id);
 assert.equal(dueExecutions([{...p,execution:e}],now+864e5).length,0,'the existing Goal owns its polling');
 r.status='interrupted';r.resumeGoal=true;
 e=executionRecord({pr:p,runs:[r],now});assert.equal(e.action,'continue');
});

test('a failed startup is actionable when readiness waits on checks that have not started',()=>{
 const p=pr();p.statusCheckRollup=[];
 p.readiness={head,key:agentStateKey(p),state:'review-running',detail:'Waiting on post-promotion checks.',at:new Date(now-10000).toISOString()};
 const r={...run(),status:'failed',agentExecuting:false,phase:'Starting Codex',prHeads:{p:head},finishedAt:new Date(now-1000).toISOString(),error:'Command failed: git -C /external/project/checkout fetch --quiet --no-tags origin main\n'};
 let e=executionRecord({pr:p,runs:[r],now});
 assert.equal(e.state,'scheduled');assert.equal(e.owner,'milo');assert.equal(e.action,'diagnose');
 assert.match(e.reason,/last Goal failed/);
 p.execution=e;
 assert.ok(dueExecutions([p],now).length,'Shepherd can recover it without waiting for a nonexistent CI run');
 p.statusCheckRollup=[{name:'test',status:'IN_PROGRESS'}];
 p.readiness.key=agentStateKey(p);
 e=executionRecord({pr:p,runs:[r],now});
 assert.equal(e.state,'waiting');assert.equal(e.owner,'ci','an actual hosted check remains a valid wait');
});

test('policy changes hold new dispatch while preserving truthful ownership of an existing worker',()=>{
 const p=pr(),r=run(),state={...stateFor(p),runs:[r]},context=()=>({hold:{kind:'paused',message:'User paused new work'}});
 reconcileExecutions({state,live:new Set([r.id]),context,now});
 assert.equal(p.execution.state,'running');assert.equal(p.execution.runId,r.id);
 assert.equal(nextAction(p).action,null);
 reconcileExecutions({state,context,now:now+1});assert.equal(p.execution.state,'paused');
 assert.equal(nextAction(p).action,null);
});

test('missing in-process handles converge after the lease and do not erase a worker still preparing',()=>{
 const p=pr(),r={...run(),startedAt:new Date(now-600000).toISOString()},state={...stateFor(p),runs:[r]};
 reconcileExecutions({state,live:new Set([r.id]),now});assert.equal(r.status,'running');
 reconcileExecutions({state,now:now+1});assert.equal(r.status,'interrupted');assert.equal(r.agentExecuting,false);
 assert.equal(p.execution.state,'scheduled');assert.equal(dueExecutions(state.prs,now+1).length,1);
});

test('qualified readiness retains the UI handoff action, while a failed check immediately restores Repair',()=>{
 const p=pr();p.statusCheckRollup=[];p.reviewDecision='REVIEW_REQUIRED';
 p.readiness={head:p.headRefOid,key:agentStateKey(p),state:'handoff',at:new Date(now).toISOString(),detail:'All applicable gates passed.'};
 const state=stateFor(p);reconcileExecutions({state,now});
 assert.equal(p.execution.state,'ready');assert.equal(nextAction(p).label,'Await a reviewer');assert.equal(nextAction(p).action,'request-review');assert.equal(nextAction(p).fromReadiness,true);
 p.statusCheckRollup=[{name:'test',status:'COMPLETED',conclusion:'FAILURE'}];
 assert.equal(currentExecution(p),null);reconcileExecutions({state,now:now+1});assert.equal(p.execution.state,'scheduled');
});

test('a command timeout has a separate recovery from a manual stop, despite prior diagnosis cooldowns',async()=>{
 const p=pr(),r={...run(),status:'stopped',finishedAt:new Date(now-5000).toISOString(),permissions:{publish:true,markReady:true,fullAccess:false,merge:false},prHeads:{p:head}};
 const record=(patch={},extra={})=>executionRecord({pr:{...p,...patch},runs:[r],now,entry:{retryAt:new Date(now+3600000).toISOString()},...extra});
 assert.equal(record().state,'paused');
 r.boundStop={kind:'timeout',cmd:'prek run mypy --log-file /private/file',minutes:30};
 const next=record();
 assert.equal(next.state,'scheduled');assert.equal(next.action,'recover');assert.equal(next.runId,r.id);
 assert.equal(Date.parse(next.retryAt),now);assert.doesNotMatch(next.reason,/private|explicitly/);
 assert.equal(record({watch:true}).state,'paused');
 assert.equal(record({state:'CLOSED'}).state,'done');
 assert.equal(record({observedAt:null}).action,'refresh');
 assert.equal(record({}, {hold:{kind:'paused',message:'Paused'}}).state,'paused');
 assert.equal(record({statusCheckRollup:[{name:'build',status:'IN_PROGRESS'}]}).state,'waiting');
 assert.equal(record({statusCheckRollup:[],reviewDecision:'CHANGES_REQUESTED'}).action,'recover');
 assert.notEqual(record({headRefOid:'new'}).action,'recover');
 r.carriedOn=true;assert.notEqual(record().action,'recover');
});

test('recovery retries admission and hands the saved work to a single PR Goal with no new authority',async()=>{
 const {recoverTimedOutRepair}=await import('../lib/pr-execution.js');
 const p=pr(),r={...run(),status:'stopped',finishedAt:new Date(now-1000).toISOString(),boundStop:{kind:'timeout',cmd:'zsh -c private',minutes:30},permissions:{publish:true,markReady:false,fullAccess:false,merge:true},prHeads:{p:head},goal:{end:{kind:'blocked',owner:'maintainer',head,reason:'Waiting on other checks'}}};
 const action=p.execution=executionRecord({pr:p,runs:[r],now});
 const options={pr:p,previous:r,project:{id:'project'},action};
 await assert.rejects(recoverTimedOutRepair({...options,start:async()=>{throw Error('Busy');}}),/Busy/);
 assert.equal(r.carriedOn,undefined);
 let starts=0;
 const start=async(data,batch,opts)=>{
  starts++;assert.deepEqual(data.prIds,['p']);assert.equal(data.command,'goal');
  assert.equal(data.target,'project');assert.equal(data.markReady,false);assert.equal(data.merge,false);
  assert.equal(data.fullAccess,false);assert.equal(opts.requireOpenPR,true);assert.equal(opts.timeoutRecovery,r);
  assert.match(data.continuationMessage,/Do not repeat/);assert.doesNotMatch(data.continuationMessage,/private/);
  return {id:'next'};
 };
 await recoverTimedOutRepair({...options,start});await recoverTimedOutRepair({...options,start});
 assert.equal(starts,1);
});

test('a denied rerun needs a maintainer only for the same failed attempt with no other work',async()=>{
 const {prStatus,prWorkflowStatus}=await import('../public/pr-status.js');
 const p=pr(),url='https://github.com/o/r/actions/runs/123/job/1';
 p.statusCheckRollup[0].detailsUrl=url;
 const r={...run(),status:'completed',finishedAt:new Date(now-1000).toISOString(),goal:{end:{kind:'blocked',head,deniedReruns:['123']}}};
 const record=()=>executionRecord({pr:p,runs:[r],now});
 p.execution=record();
 assert.equal(p.execution.blocker,'rerun-denied');
 assert.equal(prStatus(p).key,'approval');assert.equal(prWorkflowStatus(p).key,'approval');
 assert.equal(record().owner,'maintainer');
 p.mergeable='CONFLICTING';assert.notEqual(record().state,'external');p.mergeable='MERGEABLE';
 p.reviewDecision='CHANGES_REQUESTED';assert.notEqual(record().state,'external');delete p.reviewDecision;
 p.statusCheckRollup.push({name:'other',status:'COMPLETED',conclusion:'FAILURE'});
 assert.notEqual(record().state,'external');p.statusCheckRollup.pop();
 p.statusCheckRollup[0].detailsUrl=url.replace('123','456');assert.notEqual(record().state,'external');
 p.statusCheckRollup[0].detailsUrl=url;p.statusCheckRollup[0].completedAt=new Date(now).toISOString();
 assert.notEqual(record().state,'external');
 delete p.statusCheckRollup[0].completedAt;delete r.goal.end.deniedReruns;
 r.goal.end.reason='GitHub did not accept the failed-job retry on aaaaaaa. network failure';
 assert.notEqual(record().state,'external');
 r.goal.end.reason='GitHub did not accept the failed-job retry on aaaaaaa. run 123 cannot be rerun; Must have admin rights to Repository.';
 assert.equal(record().blocker,'rerun-denied');
});

test('an interrupted repair recovers the last matching publication once without crossing a stop or a new head',async()=>{
 const {recoverTimedOutRepair,interruptedPublication}=await import('../lib/pr-execution.js');
 const p=pr(),commit='c'.repeat(40);
 const r={...run(),status:'failed',timedOut:'max',permissions:{publish:true},prHeads:{p:head},finishedAt:new Date(now-1000).toISOString()};
 const source={...r,id:'older',status:'completed',startedAt:new Date(now-120000).toISOString(),goal:{end:{kind:'blocked',head,publication:commit}},prNext:{7:{outcome:'local',localCommit:commit}}};
 const runs=[r,source],record=()=>executionRecord({pr:p,runs,now});
 for(const timeout of ['max','idle']){r.timedOut=timeout;assert.equal(record().action,'recover');}
 const action=p.execution=record(),saved=interruptedPublication(p,r,runs);
 assert.equal(saved.commit,commit);
 const lost={...r,goal:{savedPublication:{head,commit}}};
 assert.equal(interruptedPublication(p,lost,[]).commit,commit);
 assert.equal(interruptedPublication(p,{...lost,goal:{savedPublication:{head:'stale',commit}}},[]),undefined);
 assert.equal(interruptedPublication(p,{...lost,prNext:{7:{outcome:'pushed'}}},[]),undefined);
 assert.equal(interruptedPublication(p,r,[...runs,{savedRepairRecovery:saved.key}]),undefined);
 assert.equal(interruptedPublication(p,r,[{...source,status:'stopped'}]),undefined);
 assert.equal(interruptedPublication(p,r,[{...source,permissions:{publish:false}}]),undefined);
 assert.equal(interruptedPublication({...p,headRefOid:'changed'},r,runs),undefined);
 await recoverTimedOutRepair({pr:p,action,previous:r,runs,project:{id:'o'},start:async(data,batch,opts)=>{
  assert.equal(data.merge,false);assert.equal(opts.requireOpenPR,true);assert.equal(opts.savedPublication.commit,commit);return {id:'new'};
 }});
 assert.equal(r.carriedOn,true);assert.notEqual(record().action,'recover');
 r.carriedOn=false;r.validationRecovery=true;assert.notEqual(record().action,'recover');
});

test('a testing lease survives a dashboard refresh without being counted as repair',async()=>{
 const {prWorkflowStatus}=await import('../public/pr-status.js');
 const {repairExecution}=await import('../public/shepherd-state.js');
 for(const intent of ['testing','testing-proof']){
  const p=pr(),owner={...run(),intent,action:'repair',phase:'Agent running'};
  p.execution=executionRecord({pr:p,runs:[owner],live:new Set([owner.id]),now});
  assert.equal(repairExecution(owner),false);
  assert.equal(prWorkflowStatus(p).key,'testing');
  assert.equal(prWorkflowStatus(p,{run:owner}).key,'testing');
 }
});

test('an unpublished local change survives a workflow approval wait and a timeout',async()=>{
 const {prWorkflowStatus}=await import('../public/pr-status.js');
 const p={...pr(),statusCheckRollup:[],readiness:{head,rows:[{state:'blocked',id:'ok-to-test'}]},
  agentNext:{head,outcome:'local',localCommit:'c'.repeat(40),owner:'you',next:'retry-repair'}};
 const r={...run(),status:'failed',timedOut:'max',permissions:{publish:true},prHeads:{p:head}};
 p.execution=executionRecord({pr:p,runs:[r],now});
 assert.equal(p.execution.action,'recover');
 assert.equal(prWorkflowStatus(p).key,'queued');
 p.agentNext.localCommit=head;
 assert.equal(executionRecord({pr:p,runs:[r],now}).state,'external');
 assert.equal(prWorkflowStatus(p).key,'approval');
});

test('publication takes the next slot in its tier without starving overdue continuations',()=>{
 const work=['recover','continue','publish'].map((action,id)=>({id,state:'OPEN',execution:{state:'scheduled',action,retryAt:new Date(now-1000+id).toISOString()}}));
 const first=rank=>executionBatch(work,{now,limit:1,reads:0,rank})[0].id;
 assert.equal(first(),2);
 assert.equal(first(p=>p.id===1?0:1),1);
 work[0].execution.retryAt=new Date(now-31*60000).toISOString();
 assert.equal(first(),0);
});

test('three unchanged repair rounds stop automatic work but leave GitHub observation and manual repair available',async()=>{
 const {prKey,nudgePlan,repairLoopHold}=await import('../lib/monitor.js');
 const p={...pr(),mergeable:'CONFLICTING'},key=prKey(p,{kind:'blocked'});
 const finishedAt=new Date(now-1000).toISOString(),turn={head,signature:'merge conflict with the base',ended:finishedAt};
 const last={...run(),origin:'auto',status:'completed',finishedAt,prHeads:{p:head},
  goal:{round:3,rounds:[turn,{by:'milo',head,signature:'rerun'},turn],end:{head,kind:'blocked',reason:'Worker registration failed'}}};
 const entry={nudges:[{key:key+'|publication:saved:diagnostic',runId:last.id,at:finishedAt}]};
 const args={pr:p,entry,runs:[last],loopLimit:3,now};
 const e=executionRecord(args);
 assert.equal(e.blocker,'repair-loop');
 assert.equal(prWorkflowStatus({...p,execution:e}).key,'paused');
 assert.equal(e.action,'poll');
 assert.equal(e.uiAction,'repair');
 const timed={...last,status:'failed',timedOut:'idle',permissions:{publish:true}};
 const held=executionRecord({...args,runs:[timed]});
 assert.equal(held.blocker,'repair-loop');
 assert.equal(held.runId,undefined);
 assert.equal(dueExecutions([{...p,execution:held}],Date.parse(held.retryAt)).length,1);
 assert.equal(e.owner,'milo');
 assert.equal(nudgePlan({...args,cls:{state:'stalled',key}}).loopBroken,true);
 assert.equal(executionRecord({...args,live:new Set([last.id]),runs:[{...last,status:'running'}]}).state,'running');
 assert.equal(repairLoopHold({...args,loopLimit:0}),undefined);
 assert.equal(repairLoopHold({...args,loopLimit:4}),undefined);
 assert.equal(repairLoopHold({...args,now:now+86400000}),undefined);
 for(const patch of [{headRefOid:'other'},{mergeable:'MERGEABLE'},{statusCheckRollup:[]},
  {reviews:[{author:{login:'reviewer'},submittedAt:finishedAt,state:'CHANGES_REQUESTED'}]}]){
  assert.equal(repairLoopHold({...args,pr:{...p,...patch}}),undefined);
 }
 for(const patch of [{prResults:[{prId:p.id,pushed:1}]},{status:'interrupted'},
  {goal:{...last.goal,rounds:[turn,{...turn,interrupted:true}]}},{goal:{...last.goal,rounds:[turn,{...turn,signature:'different'}]}}]){
  assert.equal(repairLoopHold({...args,runs:[{...last,...patch}]}),undefined);
 }
});

test('scheduled repair continuations count even when they bypassed Shepherd diagnosis',async()=>{
 const {prKey}=await import('../lib/monitor.js');
 const p=pr(),state=stateFor(p);
 state.settings={workerPool:{loopBreakerLimit:3}};
 state.runs=[0,1,2].map(i=>({...run(),id:String(i),repairKey:prKey(p),origin:'auto',status:'completed',
  startedAt:new Date(now-(i+1)*120000).toISOString(),finishedAt:new Date(now-(i+1)*60000).toISOString(),
  goal:{end:{head,kind:'blocked'},rounds:[]}}));
 reconcileExecutions({state,now});
 assert.equal(p.execution.blocker,'repair-loop');
 assert.equal(dueExecutions([p],now).length,0);
 state.settings.workerPool.loopBreakerLimit=0;
 reconcileExecutions({state,now});
 assert.equal(p.execution.action,'diagnose');
 state.settings.workerPool.loopBreakerLimit=3;
 state.runs[1].origin='page';
 reconcileExecutions({state,now});
 assert.equal(p.execution.action,'diagnose','a manual retry starts a fresh streak');
});

test('a local registration upgrade releases only an old registration loop and preserves ordinary holds',async()=>{
 const {prKey,repairLoopHold}=await import('../lib/monitor.js');
 const p={...pr(),mergeable:'CONFLICTING'},key=prKey(p);
 const finishedAt=new Date(now-3600000).toISOString();
 const blocked={...run(),status:'completed',repairKey:key,finishedAt,
  goal:{end:{kind:'blocked',head,reason:'Milo worker registration failed with EPERM before tests ran.'}}};
 const entry={key,hold:'Auto-repair paused (loop breaker): 1 attempt',retryAt:new Date(now+3600000).toISOString()};
 const args={pr:p,runs:[blocked],entry,loopLimit:1,now};
 assert.equal(repairLoopHold(args),undefined);
 const resumed=executionRecord(args);
 assert.equal(resumed.state,'scheduled');
 assert.equal(Date.parse(resumed.retryAt),now);
 const external={...blocked,commandMailboxVersion:1};
 assert.equal(repairLoopHold({...args,runs:[external]}),undefined);
 const tried={...external,commandMailboxVersion:2};
 assert.equal(executionRecord({...args,runs:[tried]}).blocker,'repair-loop');
 assert.equal(repairLoopHold({...args,loopLimit:2,runs:[tried,blocked]}).loopBroken,true);
 for(const reason of ['CI failed','Git push failed with EPERM','Worker registration failed']){
  const other={...blocked,goal:{end:{...blocked.goal.end,reason}}};
  assert.equal(repairLoopHold({...args,runs:[other]}).loopBroken,true);
 }
});

test('a verified read-only repair gets one timely retry without resetting loop or daily limits',async()=>{
 const {prKey,repairLoopHold,nudgePlan,NUDGES_PER_DAY}=await import('../lib/monitor.js');
 const p={...pr(),mergeable:'CONFLICTING'},key=prKey(p),finishedAt=new Date(now-5000).toISOString();
 const blocked={...run(),status:'completed',repairKey:key,finishedAt,commandMailboxVersion:2,
  permissions:{fullAccess:true,publish:true},codexSandbox:'read-only',
  goal:{end:{kind:'blocked',head,reason:'Git could not create index.lock: operation not permitted'}}};
 const nudge={key,runId:blocked.id,at:finishedAt};
 const entry={nudges:[nudge],retryAt:new Date(now+3600000).toISOString()};
 const args={pr:p,runs:[blocked],entry,loopLimit:1,now,cls:{key,last:blocked,state:'stalled'}};
 assert.equal(repairLoopHold(args),undefined);
 assert.equal(nudgePlan(args).act,'diagnose');
 const old=executionRecord({...args,runs:[{...blocked,codexSandbox:undefined}],loopLimit:0});
 assert.ok(Date.parse(old.retryAt)>now);
 const next=executionRecord({...args,pr:{...p,execution:old}});
 assert.equal(next.state,'scheduled');
 assert.equal(Date.parse(next.retryAt),now);
 assert.equal(nudgePlan({...args,entry:{nudges:Array(NUDGES_PER_DAY).fill(nudge)}}).act,'skip');
 assert.equal(nudgePlan({...args,cls:{...args.cls,state:'waiting',approval:true}}).act,'skip');
 const retry={...blocked,id:'next',codexSandbox:undefined,permissions:{fullAccess:false}};
 assert.equal(repairLoopHold({...args,runs:[retry,blocked],loopLimit:2}).loopBroken,true);
 const other={...blocked,goal:{end:{kind:'blocked',head,reason:'CI failed'}}};
 assert.equal(repairLoopHold({...args,runs:[other]}).loopBroken,true);
});

test('repeated malformed approval responses back off without losing the saved repair',async()=>{
 const {publicationProgressKey,repairLoopHold}=await import('../lib/monitor.js');
 const p=pr(),failed=i=>({...run(),id:String(i),agent:'codex',status:'completed',finishedAt:new Date(now-i*60000).toISOString(),
  repairProgressKey:publicationProgressKey(p),goal:{end:{head,kind:'blocked',reason:'Invalid hook payload'}}});
 const args={pr:{...p,baseRefOid:'advanced'},runs:[failed(1),failed(2)],loopLimit:3,now};
 assert.match(repairLoopHold(args).why,/approval service/);
 assert.equal(repairLoopHold({...args,runs:[failed(1)]}),undefined);
 assert.equal(repairLoopHold({...args,now:now+30*60000}),undefined);
 assert.equal(repairLoopHold({...args,pr:{...p,headRefOid:'changed'}}),undefined);
});

test('automatic publication counts real attempts across local rewrites, new bases and successive Goals',async()=>{
 const {publicationProgressKey,publicationLoopHold,repairLoopHold}=await import('../lib/monitor.js');
 const p=pr(),progressKey=publicationProgressKey(p);
 const turn=i=>({head,progressKey,signature:'publish saved repair '+i,publicationStarted:new Date(now-i*60000).toISOString(),
  publication:{head,repo:p.repo,number:p.number,commit:String(i).repeat(40),base:'main-'+i}});
 const prior=(id,rounds)=>({...run(),id,status:'completed',finishedAt:new Date(now-1000).toISOString(),
  goal:{rounds,end:{kind:'blocked',publication:'saved',head}}});
 const a=prior('one',[turn(3)]),b=prior('two',[turn(2),turn(1)]);
 const args={pr:{...p,baseRefOid:'new-base'},runs:[b,a],loopLimit:3,now};
 assert.equal(repairLoopHold(args).loopBroken,true);
 assert.equal(executionRecord(args).blocker,'repair-loop');
 assert.equal(publicationLoopHold({...args,active:b}).loopBroken,true);
 const rendered={...p,readiness:{rows:[{id:'findings',state:'passed',tally:0}]}};
 assert.equal(publicationLoopHold({...args,pr:rendered}).loopBroken,true);
 assert.equal(publicationLoopHold({...args,pr:{...rendered,readinessFacts:{threads:{unresolved:1}}}}),undefined);
 assert.equal(publicationLoopHold({...args,active:{...b,origin:'page'}}),undefined);
 assert.equal(publicationLoopHold({...args,loopLimit:0}),undefined);
 assert.equal(publicationLoopHold({...args,now:now+86400000}),undefined);
 for(const patch of [{headRefOid:'published'},{statusCheckRollup:[{...p.statusCheckRollup[0],conclusion:'SUCCESS'}]},
  {comments:[{author:{login:'member'},createdAt:new Date(now).toISOString(),body:'Please fix the parser.'}]}])
  assert.equal(publicationLoopHold({...args,pr:{...p,...patch}}),undefined);
 for(const patch of [{interrupted:true},{publicationStarted:undefined},{local:true},{by:'milo'}]){
  const inactive=prior('two',[{...turn(2),...patch},turn(1)]);
  assert.equal(publicationLoopHold({...args,runs:[inactive,a]}),undefined);
 }
});

test('Stop pauses an active repair immediately and across restart while cleanup is still running',async()=>{
 const {classify,STOP_HOLD_MS}=await import('../lib/monitor.js');
 const p={...pr(),observedAt:null},stoppedAt=new Date(now-2000).toISOString();
 const r={...run(),status:'stopped',stoppedAt,startedAt:new Date(now-86400000).toISOString()};
 const record=(current,extra={})=>executionRecord({pr:p,runs:[current],now,...extra});
 assert.equal(record(r,{live:new Set([r.id])}).label,'Repair paused');
 assert.equal(record({...r,finishedAt:new Date(now).toISOString()}).retryAt,new Date(Date.parse(stoppedAt)+STOP_HOLD_MS).toISOString());
 assert.equal(record({...r,stoppedAt:undefined,lastActivityAt:stoppedAt}).state,'paused');
 assert.equal(classify({pr:p,runs:[r],now}).state,'held');
 assert.equal(record(r,{now:now+STOP_HOLD_MS}).action,'refresh');
 const retry={...run(),id:'manual',origin:'page'};
 assert.equal(record(r,{runs:[retry,r],live:new Set([retry.id])}).state,'running');
});
