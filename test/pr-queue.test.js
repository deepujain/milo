// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {queuePlan,enqueue,drainQueue,stopQueue} from '../lib/pr-queue.js';
import {bulkStep,agentStateKey} from '../public/pr-status.js';

const projects=[{id:'a',repo:'o/a'},{id:'b',repo:'o/b'}];
const pr=(id,repo,extra={})=>({id,number:Number(id.slice(1)),repo,state:'OPEN',...extra});

test('a budget-held serial item does not prevent an eligible priority item from starting',async()=>{
 const queue={serial:true,items:[{prId:'held',command:'goal',status:'queued'},{prId:'priority',command:'goal',status:'queued'}]};
 const calls=[];let stopped=false;
 await drainQueue(queue,{held:i=>i.prId==='held',start:async i=>{calls.push(i.prId);return {id:'run'};},post:async()=>{},finished:()=>true,full:()=>false,save(){},wait:async()=>{stopped=true;},stopping:()=>stopped});
 assert.deepEqual(calls,['priority']);assert.equal(queue.items[0].status,'queued');
});

test('a PR queue plans one Repair or Goal per open tracked PR and skips watched or busy ones',()=>{
 const prs=[pr('p1','o/a'),pr('p2','O/B'),pr('p3','o/a',{watch:true}),pr('p4','o/a'),pr('p5','o/x'),pr('p6','o/a',{state:'CLOSED'})];
 const runs=[{status:'running',prIds:['p4']}];
 const items=queuePlan({items:[{prId:'p1',command:'goal'},{prId:'p2',command:'repair'},{prId:'p3',command:'goal'},{prId:'p4',command:'goal'}],publish:true},{prs,projects,runs});
 assert.deepEqual(items.map(i=>[i.prId,i.projectId,i.command,i.status]),[['p1','a','goal','queued'],['p2','b','repair','queued'],['p3','a','goal','skipped'],['p4','a','goal','skipped']]);
 assert.equal(items[0].publish,true);assert.equal(items[0].fullAccess,false);
 assert.throws(()=>queuePlan({items:[{prId:'p1',command:'launch'}]},{prs,projects}),/needs Repair, a close/);
 assert.equal(queuePlan({items:[{prId:'p1',command:'close'}],publish:true},{prs,projects})[0].publish,undefined,'a comment has no push setting');
 assert.throws(()=>queuePlan({items:[{prId:'p5',command:'goal'}]},{prs,projects}),/tracked project/);
 assert.throws(()=>queuePlan({items:[{prId:'p6',command:'goal'}]},{prs,projects}),/open PRs/);
 assert.throws(()=>queuePlan({items:[{prId:'p1',command:'goal'},{prId:'p1',command:'repair'}]},{prs,projects}),/twice/);
 assert.throws(()=>queuePlan({items:[]},{prs,projects}),/between 1/);
 const chosen=queuePlan({items:[{prId:'p1',command:'goal'},{prId:'p2',command:'close'}],standing:'pr-lifecycle'},{prs,projects});
 assert.equal(chosen[0].standing,'pr-lifecycle','every fix in the batch carries the chosen standing instructions');
 assert.equal(chosen[1].standing,undefined,'a comment has none');
 assert.equal(queuePlan({items:[{prId:'p1',command:'goal'}],standing:''},{prs,projects})[0].standing,undefined,'empty means each project\'s default');
});

test('the queue starts what fits, waits on busy refusals, fails others, and takes new PRs while it works',async()=>{
 let running=0;const started=[];
 const busy=m=>Object.assign(new Error(m),{busy:true});
 const queue=enqueue(null,queuePlan({items:['p1','p2','p3','p4'].map(prId=>({prId,command:'goal'}))},{prs:['p1','p2','p3','p4','p5'].map(id=>pr(id,'o/a')),projects}));
 const start=async item=>{if(item.prId==='p3')throw new Error('Contributions paused.');if(running>=2)throw busy('limit');running++;started.push(item.prId);return {id:`r-${item.prId}`};};
 let waits=0;
 await drainQueue(queue,{start,full:()=>running>=2,save:()=>{},stopping:()=>false,wait:async()=>{waits++;if(waits===1){running=0;enqueue(queue,[{prId:'p5',number:5,command:'repair',status:'queued'},{prId:'p4',number:4,command:'goal',status:'queued'}]);}else running=0;}});
 assert.deepEqual(started,['p1','p2','p4','p5'],'two at a time, in order, then the PR added while it waited');
 assert.equal(queue.items.find(i=>i.prId==='p3').status,'failed');assert.match(queue.items.find(i=>i.prId==='p3').reason,/paused/);
 assert.equal(queue.items.filter(i=>i.prId==='p4').length,1,'a PR already waiting is not added twice');
 assert.equal(queue.items.find(i=>i.prId==='p1').runId,'r-p1');
});

test('stopping leaves started runs alone and marks only waiting PRs',()=>{
 const queue={items:[{prId:'a',status:'started'},{prId:'b',status:'queued'}]};
 assert.equal(stopQueue(queue),1);assert.deepEqual(queue.items.map(i=>i.status),['started','stopped']);
 assert.equal(stopQueue(null),0);
});

test('each PR gets the command its next step needs, and nothing when the step is someone else\'s',()=>{
 const fail=[{name:'t',status:'COMPLETED',conclusion:'FAILURE'}];
 assert.equal(bulkStep({state:'OPEN',headRefOid:'h',statusCheckRollup:fail})?.kind,'fix','CI failures');
 assert.equal(bulkStep({state:'OPEN',headRefOid:'h',mergeable:'CONFLICTING'})?.kind,'fix','conflicts');
 const base={state:'OPEN',headRefOid:'h'},key=agentStateKey(base);
 const closing=bulkStep({...base,agentNext:{next:'close',by:7,head:'h',key,runId:'r'}});
 assert.equal(closing?.kind,'close');assert.match(closing.ask.key,/^close:/);
 assert.equal(bulkStep({...base,agentNext:{next:'close',by:7,head:'h',key,runId:'r'},asks:{[closing.ask.key]:{at:'x'}}})?.kind,'fix','a close already posted is not offered again; a repair still is');
 assert.equal(bulkStep({...base,reviewDecision:'REVIEW_REQUIRED',reviewRequests:[{login:'r'}]})?.kind,'fix','waiting on a reviewer, it can still be repaired on request');
 assert.equal(bulkStep({...base,statusCheckRollup:fail},{owner:'warpspeed',running:true,action:'repair'}),null,'already running');
 assert.equal(bulkStep({...base,watch:true,statusCheckRollup:fail}),null,'watched');
});

test('one agent in sequence takes each step in order and waits for each fix to finish',async()=>{
 const prs=['p1','p2','p3','p4'].map(id=>pr(id,'o/a'));
 const queue=enqueue(null,queuePlan({items:[{prId:'p1',command:'goal'},{prId:'p2',command:'ask'},{prId:'p3',command:'close'},{prId:'p4',command:'repair'}]},{prs,projects}),{serial:true});
 const log=[];let done=new Set();
 await drainQueue(queue,{
  start:async item=>{log.push(`start ${item.prId}`);return {id:item.prId};},
  post:async item=>{log.push(`post ${item.prId}`);if(item.prId==='p3')throw Object.assign(new Error('No longer recommended.'),{skip:true});return {url:'u'};},
  finished:item=>done.has(item.runId),full:()=>false,save:()=>{},stopping:()=>false,
  wait:async()=>{log.push('wait');done=new Set(queue.items.filter(i=>i.runId).map(i=>i.runId));},
 });
 assert.deepEqual(log,['start p1','wait','post p2','post p3','start p4','wait'],'each step waits for the fix before it');
 assert.deepEqual(queue.items.map(i=>i.status),['done','done','skipped','done']);
 assert.equal(enqueue(queue,[],{serial:false}).serial,false,'a finished sequence gives way to a new queue');
 const busy={serial:true,items:[{prId:'x',status:'started'}]};
 assert.throws(()=>enqueue(busy,[],{serial:false}),/already waiting/,'a parallel batch cannot start beside a sequence still working');
 assert.equal(enqueue(busy,[{prId:'y',status:'queued'}],{serial:true}),busy,'more PRs join the sequence');
});

test('in parallel, comments post while every agent slot is busy',async()=>{
 const prs=['p1','p2'].map(id=>pr(id,'o/a'));
 const queue=enqueue(null,queuePlan({items:[{prId:'p1',command:'goal'},{prId:'p2',command:'ask'}]},{prs,projects}));
 let free=false;const log=[];
 await drainQueue(queue,{start:async item=>{log.push(`start ${item.prId}`);return {id:'r'};},post:async item=>{log.push(`post ${item.prId}`);},finished:()=>true,
  full:()=>!free,save:()=>{},stopping:()=>false,wait:async()=>{free=true;}});
 assert.deepEqual(log,['post p2','start p1']);
});

test('a quiet PR nobody has been asked to review offers a review ask to a contributor',async()=>{
 const {maintainerAsk,nextAction}=await import('../public/pr-status.js');
 const r=pr=>({...pr,readiness:{state:'handoff',detail:'Every applicable gate passed on this head. Human review is next.',head:'h',key:agentStateKey(pr),at:'2026-10-03T00:00:00Z'}});
 const quiet=r({state:'OPEN',headRefOid:'h',reviewDecision:'REVIEW_REQUIRED',updatedAt:'2026-09-01T00:00:00Z'});
 assert.equal(nextAction(quiet).label,'Await a reviewer');
 assert.equal(maintainerAsk(quiet,Date.parse('2026-10-10'))?.title,'Ask for a review');
 assert.equal(bulkStep(quiet,nextAction(quiet))?.kind,'ask');
 assert.equal(maintainerAsk({...quiet,updatedAt:'2026-10-09T00:00:00Z'},Date.parse('2026-10-10')),null,'not before the PR has been quiet a while');
});
