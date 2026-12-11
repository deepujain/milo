// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {assessRepair,feedbackDigest} from '../lib/review-evidence.js';
import {nextAction,currentPRStatus} from '../public/pr-status.js';
function fixture(){
 const pr={repo:'org/repo',number:1,headRefOid:'new',author:{login:'author'},state:'OPEN',reviewDecision:'CHANGES_REQUESTED'};
 const reviews=[{id:1,user:{login:'reviewer'},state:'CHANGES_REQUESTED',submitted_at:'2026-01-01',body:'Fix this'}];
 const comments=[{id:2,user:{login:'reviewer'},created_at:'2026-01-01',body:'Finding'}, {id:3,user:{login:'author'},in_reply_to_id:2,created_at:'2026-01-02',body:'Fixed'}];
 const receipt={repo:pr.repo,number:1,head:'new',allFindingsAddressed:true,proof:['focused regression'],feedback:[reviews[0],comments[0]].map(r=>({id:r.id,digest:feedbackDigest(r)})),replies:[{id:3,parent:2,digest:feedbackDigest(comments[1])}]};
 return {pr,reviews,comments,receipt};
}
test('exact-head repair receipt changes owner without changing GitHub status',()=>{
 const f=fixture(),reviewRepair=assessRepair(f.pr,f.reviews,f.comments,f.receipt);
 const pr={...f.pr,evidence:{head:'new',reviewRepair:{...reviewRepair,head:'new'}}};
 assert.equal(nextAction(pr).owner,'Maintainer');assert.equal(currentPRStatus(pr).label,'Queued');assert.match(currentPRStatus(pr).detail,/Repairs are verified for this head/);assert.equal(pr.reviewDecision,'CHANGES_REQUESTED');
 pr.statusCheckRollup=[{conclusion:'FAILURE'}];assert.equal(nextAction(pr).label,'Investigate CI failures');
});
test('new or edited reviewer feedback restores repair action',()=>{
 for(const edited of [false,true]){const f=fixture();if(edited)f.comments[0].body+=' More';else f.comments.push({id:4,user:{login:'reviewer'},created_at:'2026-01-03',body:'Still wrong'});
 const reviewRepair=assessRepair(f.pr,f.reviews,f.comments,f.receipt);assert.equal(reviewRepair.state,'new-feedback');assert.equal(nextAction({...f.pr,evidence:{head:'new',reviewRepair:{...reviewRepair,head:'new'}}}).action,'repair');assert.equal(currentPRStatus({...f.pr,evidence:{head:'new',reviewRepair:{...reviewRepair,head:'new'}}}).label,'Queued');}
});
test('new commit, passing checks or author reply is not proof',()=>{
 const f=fixture();assert.equal(assessRepair(f.pr,f.reviews,f.comments,null).state,'unknown');f.receipt.head='old';assert.equal(assessRepair(f.pr,f.reviews,f.comments,f.receipt).state,'unknown');
});
test('deleted reply and later requested review cannot be treated as addressed',()=>{
 const f=fixture();assert.equal(assessRepair(f.pr,f.reviews,f.comments.slice(0,1),f.receipt).state,'unknown');f.reviews.push({...f.reviews[0],id:9,submitted_at:'2026-01-03'});assert.equal(assessRepair(f.pr,f.reviews,f.comments,f.receipt).state,'new-feedback');
});

test('the same classification applies to arbitrary repositories, not example PRs',()=>{
 for(const repo of ['apache/spark','pytorch/pytorch','someone/new-project']){
  const f=fixture();f.pr.repo=repo;f.pr.number=918;f.receipt.repo=repo;f.receipt.number=918;
  const reviewRepair={...assessRepair(f.pr,f.reviews,f.comments,f.receipt),head:'new'};
  assert.equal(currentPRStatus({...f.pr,evidence:{head:'new',reviewRepair}}).label,'Queued');
  assert.match(currentPRStatus(f.pr).detail,/nothing confirms/);
  assert.equal(nextAction(f.pr).label,'Check fixes against the review');
  const actionable={...f.pr,reviews:[{state:'CHANGES_REQUESTED',author:{login:'reviewer'},commit:{oid:'new'}}]};
  assert.equal(currentPRStatus(actionable).label,'Queued');
  assert.equal(nextAction(actionable).action,'repair');
  assert.match(currentPRStatus({...f.pr,evidence:{head:'old',reviewRepair}}).detail,/nothing confirms/);
 }
});
test('missing review commit cannot assert current-head actionable feedback',()=>{
 const f=fixture();f.pr.reviews=[{state:'CHANGES_REQUESTED',author:{login:'reviewer'}}];
 assert.match(currentPRStatus(f.pr).detail,/nothing confirms/);
});
