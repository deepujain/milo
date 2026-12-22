// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {goalDecision} from '../lib/goal.js';
import {classify,answerDirection,humanCommentsAfter,humanReviewsAfter,nudgePlan,prKey} from '../lib/monitor.js';
import {unansweredPeople,prWorkflowStatus} from '../public/pr-status.js';

const head='223dc6774636258a2f85e3b0be1c7d717e67cfb3';
const green={__typename:'CheckRun',name:'unit',status:'COMPLETED',conclusion:'SUCCESS'};
const offer={author:{login:'wujingyue'},createdAt:'2026-11-18T00:57:00Z',url:'https://github.com/o/r/pull/1#issuecomment-1',body:'Do you need help to get this reviewed?'};
const pr=(comments=[offer])=>({state:'OPEN',number:1,repo:'o/r',headRefOid:head,isDraft:false,author:{login:'me'},statusCheckRollup:[green],comments,reviews:[]});
const ready={next:'wait-review',owner:'reviewer',reason:'done'};

test('a person\'s comment the author has not answered is found; bots and answered ones are not',()=>{
 assert.deepEqual(unansweredPeople(pr()).map(c=>c.login),['wujingyue']);
 assert.deepEqual(unansweredPeople(pr([offer,{author:{login:'me'},createdAt:'2026-11-18T01:00:00Z',body:'Yes please'}])),[]);
 assert.deepEqual(unansweredPeople(pr([{author:{login:'kubernetes-prow'},createdAt:'2026-11-18T01:00:00Z',body:'hi'},{author:{login:'copy-pr-bot'},createdAt:'2026-11-18T01:00:00Z',body:'hi'}])),[]);
});

test('Repair answers an unanswered comment before calling the PR ready, and stops on you if it still has no reply',()=>{
 const d=goalDecision({entry:ready,pr:pr(),round:2});
 assert.equal(d.resume,true);assert.match(d.message,/wujingyue/);assert.match(d.message,/Name nothing internal/);
 const again=goalDecision({entry:ready,pr:pr(),round:3,rounds:[{signature:d.signature}]});
 assert.equal(again.stop,'blocked');assert.equal(again.owner,'you');
 assert.equal(goalDecision({entry:ready,pr:pr([]),round:2}).stop,'rfr');
});

test('a completed reply turn waits for GitHub conversation consistency before handing back',()=>{
 const now=Date.parse('2026-11-26T18:55:00Z'),signature='answer wujingyue on '+head.slice(0,7);
 const args={entry:ready,pr:pr(),round:3,rounds:[{signature,ended:new Date(now-1000).toISOString()}],now};
 assert.equal(goalDecision(args).wait,true,'a stale conversation read does not create an immediate false blocker');
 const reply={author:{login:'me'},createdAt:'2026-11-26T18:54:31Z',body:'Addressed, thanks.'};
 assert.equal(goalDecision({...args,pr:pr([offer,reply])}).stop,'rfr','visible replies clear the wait immediately');
 assert.equal(goalDecision({...args,now:now+5*60000}).stop,'blocked','a reply that never appears is not waited for forever');
 assert.equal(goalDecision({...args,rounds:[{signature,interrupted:true}]}).resume,true,'an interrupted reply remains unfinished work');
});

test('Shepherd does not accept a ready ending while a person waits for a reply',()=>{
 const run={action:'goal',status:'completed',finishedAt:'2026-11-18T01:41:00Z',goal:{end:{kind:'rfr',head,reason:'green'}}};
 const c=classify({pr:pr(),runs:[run]});
 assert.equal(c.state,'stalled');assert.match(c.reason,/wujingyue commented and has no reply yet/);
});

test('a Goal that hands off to maintainers or reviewers does not leave a person unanswered either',()=>{
 const run={action:'goal',status:'completed',finishedAt:'2026-11-18T01:41:00Z',goal:{end:{kind:'blocked',owner:'maintainer',head,reason:'workflows wait for approval'}}};
 const c=classify({pr:pr(),runs:[run]});
 assert.equal(c.state,'stalled');assert.match(c.key,/\|unanswered$/);assert.equal(c.open[0].login,'wujingyue');
 assert.equal(classify({pr:pr([]),runs:[run]}).state,'waiting');
});

test('on a project that takes no AI-written replies, an unanswered comment waits on you instead of looping Repairs',()=>{
 const run={action:'goal',status:'completed',finishedAt:'2026-11-18T01:41:00Z',goal:{end:{kind:'blocked',owner:'maintainer',head,reason:'workflows wait for approval'}}};
 const c=classify({pr:pr(),runs:[run],quiet:true});
 assert.equal(c.state,'waiting');assert.equal(c.owner,'you');assert.match(c.reason,/the reply is yours/);assert.equal(c.open,undefined);
});

test('a ready ending beside workflow runs held for approval waits on maintainers, not reviewers',()=>{
 const run={action:'goal',status:'completed',finishedAt:'2026-11-18T01:41:00Z',goal:{end:{kind:'rfr',head,reason:'green'}}};
 const p={...pr([]),parkedRuns:{head,ids:[],names:[],approval:['Lint','pull']}};
 const c=classify({pr:p,runs:[run]});
 assert.equal(c.state,'waiting');assert.equal(c.owner,'maintainer');assert.equal(c.approval,true);assert.match(c.reason,/approve the CI workflows/);
 assert.equal(classify({pr:pr([]),runs:[run]}).owner,'reviewers');
});

test('the answer direction quotes the comment and keeps replies plain and internal-free',()=>{
 const d=answerDirection(unansweredPeople(pr()));
 assert.match(d,/@wujingyue/);assert.match(d,/Do you need help/);assert.match(d,/Name nothing internal/);
});

test('a reviewer who tested the change and asks other people to approve CI does not restart Repair',()=>{
 const request='@lead @owner, would one of you be able to approve the CI run and take a look?';
 const good="I've tested this end to end in Docker against a real database and it's good from my side. ";
 const p={...pr([{...offer,body:good+request}]),parkedRuns:{head,approval:['CI']}};
 const run={action:'goal',status:'completed',finishedAt:'2026-11-17T01:00:00Z',goal:{end:{kind:'blocked',owner:'maintainer',head}}};
 assert.deepEqual(unansweredPeople(p),[]);
 assert.equal(classify({pr:p,runs:[run]}).approval,true);
 assert.equal(prWorkflowStatus(p).key,'approval');
 for(const body of [good+request.replace('@owner','@Me'),request+' Please fix the test.',
  'This is broken. '+request,'I tested this but it failed. '+request,'@lead can you fix CI?']){
  p.comments[0].body=body;
  assert.equal(unansweredPeople(p).length,1,body);
  assert.equal(classify({pr:p,runs:[run]}).state,'stalled',body);
 }
 p.comments[0].body=request;p.statusCheckRollup=[{...green,conclusion:'FAILURE'}];
 assert.equal(classify({pr:p,runs:[run]}).state,'stalled');
});

test('a parked head ignores superseded reviews and requests directed only to CI approvers',async()=>{
 const {approvalRepairPending}=await import('../lib/goal.js');
 const {nudgePlan}=await import('../lib/monitor.js');
 const run={action:'goal',status:'completed',finishedAt:'2026-11-17T01:00:00Z',goal:{approvalWait:{head},end:{kind:'blocked',owner:'maintainer',head}}};
 const p=pr([{...offer,body:'Could a maintainer approve the CI run for this one?'}]);
 p.reviews=[{author:offer.author,state:'COMMENTED',submittedAt:offer.createdAt},{author:offer.author,state:'APPROVED',submittedAt:'2026-11-19T01:00:00Z'}];
 const read=()=>classify({pr:p,runs:[run]});
 assert.deepEqual(unansweredPeople(p),[]);
 assert.equal(approvalRepairPending(p),false);
 assert.equal(read().approval,true);
 assert.equal(nudgePlan({cls:read()}).act,'skip');
 p.comments.push({...offer,body:'Could a maintainer approve CI and can you fix the test?'});
 assert.equal(read().state,'stalled');
 assert.equal(approvalRepairPending(p),true);
 p.comments=[];
 p.reviews.push({state:'CHANGES_REQUESTED',author:offer.author,commit:{oid:head},submittedAt:'2026-11-20T01:00:00Z'});
 assert.equal(read().state,'stalled','fresh changes requested after approval must reopen repair');
 p.reviews.pop();
 p.readiness={head,rows:[{id:'findings',state:'failed',reason:'An unresolved thread'}]};
 assert.equal(read().state,'stalled');
 delete p.readiness;
 p.mergeable='CONFLICTING';
 assert.equal(read().state,'stalled');
});

test('merge-queue bot accounts are not people waiting on an answer',()=>{
 const bot=login=>({author:{login},createdAt:'2026-11-18T01:00:00Z',body:'### Merge started'});
 assert.deepEqual(unansweredPeople(pr([bot('pytorchmergebot'),bot('pytorchbot')])),[]);
 assert.deepEqual(humanCommentsAfter(pr([bot('pytorchmergebot'),bot('pytorchbot')]),0),[]);
});

test('an automated PR reviewer gh reports without [bot] is not a person waiting on a reply',()=>{
 const review={author:{login:'pytorch-pr-review'},state:'COMMENTED',submittedAt:'2026-11-18T01:00:00Z',body:'Findings (2)'};
 assert.deepEqual(unansweredPeople({...pr([]),reviews:[review]}),[]);
 assert.deepEqual(humanReviewsAfter({...pr([]),reviews:[review]},0),[]);
 assert.deepEqual(unansweredPeople({...pr([]),reviews:[{...review,author:{login:'albanD'}}]}).map(x=>x.login),['albanD']);
});

test('review scheduling and acknowledgements do not reopen approval or start a live turn',()=>{
 const last={action:'goal',finishedAt:'2026-11-17T00:00:00Z',goal:{end:{kind:'blocked',owner:'maintainer',head}}};
 for(const body of ['@author Thanks, aviad will review it tomorrow.','@reviewer will review your pr today. \nThank you!',
   'Thanks for contributing! I will look into it shortly.','Looks good!','I’ll review this PR today.']){
  const p={...pr([{...offer,body}]),parkedRuns:{head,approval:['build']}};
  assert.deepEqual(unansweredPeople(p),[],body);
  assert.equal(prKey(p),prKey({...p,comments:[]}));
  for(const quiet of [true,false]){
   const cls=classify({pr:p,runs:[last],quiet});
   assert.equal(cls.approval,true,body);
   assert.equal(nudgePlan({cls}).act,'skip');
  }
  const activity=[{kind:'comment',author:'member',body}];
  assert.equal(goalDecision({pr:pr([]),entry:ready,activity,round:1}).stop,'rfr',body);
 }
});

test('a reply-only question on a restricted project waits for the author even before the first Goal',()=>{
 const last={action:'goal',finishedAt:'2026-11-17T00:00:00Z',goal:{end:{kind:'rfr',head}}};
 for(const runs of [[],[last]]){
  const cls=classify({pr:pr(),runs,quiet:true});
  assert.equal(cls.personalReply,true);
  assert.equal(nudgePlan({cls}).act,'skip');
 }
 const activity=[{kind:'comment',author:'member',body:offer.body}];
 const decision=goalDecision({pr:pr(),entry:ready,activity,round:1,reviewRepliesAllowed:false});
 assert.equal(decision.stop,'blocked');
 assert.equal(decision.owner,'you');
 assert.equal(goalDecision({pr:pr(),entry:ready,round:1,reviewRepliesAllowed:false}).owner,'you');
});

test('a mixed review, CI failure, conflict or change request still gets code work on a restricted project',()=>{
 const last={action:'goal',finishedAt:'2026-11-17T00:00:00Z',goal:{end:{kind:'rfr',head}}};
 const body='Thanks, Pat will review it tomorrow. Please add an upgrade note.';
 for(const p of [pr([{...offer,body}]),{...pr(),mergeable:'CONFLICTING'},
  {...pr(),statusCheckRollup:[{...green,conclusion:'FAILURE'}]},
  {...pr(),reviews:[{author:{login:'member'},submittedAt:offer.createdAt,state:'CHANGES_REQUESTED',body:'Looks good!'}]}]){
  const cls=classify({pr:p,runs:[last],quiet:true});
  assert.equal(cls.state,'stalled',cls.reason);
  assert.equal(cls.open,undefined);
 }
 for(const a of [{kind:'review',state:'COMMENTED',body},{kind:'review',state:'CHANGES_REQUESTED',body:'Thanks!'},
   {kind:'comment',path:'src/widget',body:'What about this?'}]){
  assert.ok(goalDecision({pr:pr([]),entry:ready,activity:[{...a,author:'member'}],round:1,reviewRepliesAllowed:false}).resume);
 }
});
