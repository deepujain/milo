// SPDX-License-Identifier: Apache-2.0
import test from 'node:test';
import assert from 'node:assert/strict';
import {awakeRepairTargets,snoozePR,reconcileSnooze} from '../lib/pr-snooze.js';
import {reconcileExecutions,claimExecutions,dueExecutions} from '../lib/pr-execution.js';
import {mergePR} from '../lib/domain.js';
import {queuePlan} from '../lib/pr-queue.js';
import {repairDemand} from '../lib/worker-pool.js';
import {prWorkflowStatus,currentExecution} from '../public/pr-status.js';

const now=Date.parse('2026-04-01T12:00:00Z');
const fixture=()=>({id:'abc',number:42,url:'https://github.com/example/milo/pull/42',
 repo:'example/milo',state:'OPEN',headRefOid:'first',updatedAt:'2026-04-01T11:30:00Z',
 statusCheckRollup:[{name:'lint',conclusion:'FAILURE'},{name:'unit',conclusion:'SUCCESS'}]});

test('a project repair skips only snoozed, watched, closed and other authors’ PRs',()=>{
 const author={login:'Sam'},held={...fixture(),author,snooze:{mode:'activity'}};
 const open={state:'OPEN',author,url:'https://github.com/example/milo/pull/7'};
 assert.equal(awakeRepairTargets([open],'sam'),null);
 assert.deepEqual(awakeRepairTargets([held,open,{...open,watch:true},{...open,author:{login:'other'}},{...open,state:'MERGED'}],'sam'),[open.url]);
 assert.deepEqual(awakeRepairTargets([held,open],''),[]);
});

test('timed snooze survives restart and activity, gates claims, queues and borrowing, and expires exactly once',()=>{
 for(const hours of [1,6,24]){
  const pr=fixture(),state={prs:[pr],runs:[],projects:[{id:'repo',repo:pr.repo}]};
  snoozePR(state,pr,hours+'h',now);
  const restarted=JSON.parse(JSON.stringify(state)),saved=restarted.prs[0];
  saved.headRefOid='second';
  const expiry=now+hours*3600000;
  reconcileExecutions({state:restarted,now:expiry-1});
  assert.equal(currentExecution(saved).blocker,'snooze');
  assert.equal(prWorkflowStatus(saved).label,'Snoozed');
  assert.equal(repairDemand(saved),0);
  assert.deepEqual(dueExecutions([saved],expiry-1),[]);
  assert.throws(()=>claimExecutions([saved],{runId:'late'}),/Wake/);
  assert.equal(queuePlan({items:[{prId:'abc',command:'repair'}]},restarted)[0].status,'skipped');
  reconcileExecutions({state:restarted,now:expiry});
  assert.equal(saved.snooze,undefined);
  assert.equal(dueExecutions([saved],expiry).length,1);
  assert.ok(repairDemand(saved));
  assert.equal(reconcileSnooze(saved,expiry+1),false);
 }
});

test('GitHub activity ignores reordered or partial polls, health changes and local notes',()=>{
 for(const change of [
  {headRefOid:'different'}, {updatedAt:'2026-04-01T12:01:00Z'}, {reviewDecision:'APPROVED'},
  {comments:[{createdAt:'2026-04-01T12:03:00Z'}]}, {reviews:[{submittedAt:'2026-04-01T12:01:00Z'}]},
  {statusCheckRollup:[{name:'lint',conclusion:'SUCCESS'}]}, {state:'MERGED'}
 ]){
  const pr=fixture();
  snoozePR({},pr,'activity',now);
  pr.statusCheckRollup.reverse();
  Object.assign(pr,{observedAt:new Date(now+10000).toISOString(),agentNext:{reason:'local'},signalPending:true});
  assert.equal(reconcileSnooze(pr,now+10000),false);
  assert.equal(reconcileSnooze({...pr,checksIncomplete:true,statusCheckRollup:[]},now+20000),false);
  Object.assign(pr,change);
  assert.equal(reconcileSnooze(pr,now+240000),true);
  assert.equal(pr.snooze,undefined);
 }
});

test('wake preserves project holds and stale reads cannot restore or remove snooze',()=>{
 const pr=fixture(),state={prs:[pr],runs:[]};
 snoozePR(state,pr,'activity',now);
 const stale={...pr};
 assert.equal(mergePR(pr,{snooze:null}).snooze,pr.snooze);
 snoozePR(state,pr,'wake',now);
 assert.equal(mergePR(pr,stale).snooze,undefined);
 reconcileExecutions({state,now,context:()=>({hold:{kind:'paused',message:'Project paused'}})});
 assert.equal(pr.execution.reason,'Project paused');
 assert.equal(pr.execution.state,'paused');
});

test('a snooze cannot interrupt an active or queued owner or override watch only',()=>{
 const pr=fixture();
 assert.throws(()=>snoozePR({runs:[{prId:pr.id,status:'running'}]},pr,'1h'),/Stop/);
 assert.throws(()=>snoozePR({prQueue:{items:[{prId:pr.id,status:'queued'}]}},pr,'1h'),/Stop/);
 assert.throws(()=>snoozePR({},{...pr,watch:true},'1h'),/managed/);
 assert.throws(()=>snoozePR({},pr,'7d'),/Choose/);
});
