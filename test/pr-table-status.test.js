// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';import assert from 'node:assert/strict';
import {prStatus,agentStateKey,approvalHeld,prSignals,nextAction,maintainerApprovalRequired,projectChecks} from '../public/pr-status.js';

const head='a'.repeat(40);
const passing=[{__typename:'CheckRun',name:'test',workflowName:'CI',status:'COMPLETED',conclusion:'SUCCESS',startedAt:'2026-12-01T00:00:00Z'}];
const handedOff=pr=>{pr.readiness={head,state:'handoff',detail:'Every gate passed on this head. Human review is next.',rows:[]};pr.readiness.key=agentStateKey(pr);return pr;};
const open=extra=>({state:'OPEN',url:'https://github.com/o/r/pull/1',repo:'o/r',number:1,headRefOid:head,mergeable:'MERGEABLE',isDraft:false,statusCheckRollup:passing,...extra});

test('a change request whose follow-up answers it on this head awaits re-review; an unanswered one still asks for changes',()=>{
 const addressed={head,ci:{},workflows:[],reviewRepair:{head,state:'addressed'}};
 assert.equal(prStatus(handedOff(open({reviewDecision:'REVIEW_REQUIRED'}))).label,'Ready for review');
 const s=prStatus(handedOff(open({reviewDecision:'CHANGES_REQUESTED',evidence:addressed})));
 assert.equal(s.label,'Awaiting re-review');
 assert.match(s.detail,/has not re-reviewed/);
 const open1=prStatus(open({reviewDecision:'CHANGES_REQUESTED',evidence:{head,ci:{},workflows:[],reviewRepair:{head,state:'unknown'}}}));
 assert.equal(open1.label,'Changes requested');
 assert.doesNotMatch(open1.detail,/pushed/,'an unconfirmed follow-up is not described as done');
 assert.equal(prStatus(open({reviewDecision:'CHANGES_REQUESTED',evidence:{...addressed,reviewRepair:{head:'b'.repeat(40),state:'addressed'}}})).label,'Changes requested','evidence of another head does not count');
});

test('a draft is a draft unless a maintainer must act first, as the approval tab counts it',()=>{
 const pr=open({isDraft:true,draftExitTried:{head,permissionDenied:true,reason:'GitHub refused draft promotion: no permission to mark it ready.'}});
 const s=prStatus(pr);
 assert.equal(s.label,'Maintainer Approval Required');
 assert.match(s.detail,/refused draft promotion/);
 const held=open({isDraft:true,statusCheckRollup:[],evidence:{head,ci:{},workflows:[{name:'CI',status:'completed',conclusion:'action_required'}]}});
 assert.equal(prStatus(held).label,'Maintainer Approval Required');
 assert.equal(prStatus(open({isDraft:true})).label,'Draft');
 assert.equal(prStatus(open({isDraft:true})).detail,'The PR is still a draft.');
});

test('an approved PR whose checks were all skipped shows Approved, not No checks',()=>{
 const skipped=['analyze','capture','apply','record-error'].map(name=>({__typename:'CheckRun',name,workflowName:'Autofix',status:'COMPLETED',conclusion:'SKIPPED'}));
 const s=prStatus(open({reviewDecision:'APPROVED',statusCheckRollup:skipped}));
 assert.equal(s.label,'Approved');
 assert.equal(s.tone,'green');
 assert.equal(prStatus(open({reviewDecision:'APPROVED'})).label,'Approved');
 assert.equal(prStatus(open({reviewDecision:'APPROVED',mergeable:'CONFLICTING'})).label,'Merge conflict');
});

test('fork runs GitHub ended unapproved after 30 days are not failed checks and no longer await approval',()=>{
 const ended=['Label rerun','CI','Nix flake check','Docker Build, Test, and Publish'].map(name=>({name,status:'completed',conclusion:'failure'}));
 const pr=open({statusCheckRollup:[],evidence:{head,ci:{},workflows:ended},parkedRuns:{head,ids:[],names:[],approval:ended.map(w=>w.name)}});
 assert.equal(approvalHeld(pr),false);
 const s=prStatus(pr);
 assert.equal(s.label,'No checks');
 assert.match(s.detail,/4 workflow runs on the current head never started/);
 assert.equal(prStatus({...pr,parkedRuns:null}).label,'Checks failed','a failed run never held for approval is a real failure');
 const waiting=open({statusCheckRollup:[],evidence:{head,ci:{},workflows:[{name:'CI',status:'completed',conclusion:'action_required'}]}});
 assert.equal(approvalHeld(waiting),true);
 assert.equal(prStatus(waiting).label,'Maintainer Approval Required');
 assert.equal(approvalHeld({...pr,evidence:null}),true);
});

test('run evidence newer than the parked approval list decides whether CI still awaits approval',()=>{
 const parkedRuns={head,ids:[],names:[],approval:['pull','Lint']};
 const deleted=open({statusCheckRollup:[],evidence:{head,ci:{},observedAt:'2026-12-07T14:52:28Z',workflows:[]},parkedRuns});
 assert.equal(approvalHeld(deleted),false,'a parked list with no time loses to evidence on the head');
 assert.equal(prStatus(deleted).label,'No checks');
 assert.equal(approvalHeld({...deleted,parkedRuns:{...parkedRuns,at:'2026-12-07T15:00:00Z'}}),true,'a newer parked list still holds');
 assert.equal(approvalHeld({...deleted,parkedRuns:{...parkedRuns,at:'2026-12-07T14:00:00Z'}}),false);
});

test('workflows awaiting approval show Maintainer Approval Required even when another readiness row is stale',()=>{
 const workflows=[{name:'CI',status:'completed',conclusion:'action_required'},{name:'PR Title',status:'completed',conclusion:'startup_failure'}];
 const pr=open({evidence:{head,ci:{},workflows}});
 pr.readiness={head,state:'blocked',rows:[{id:'coderabbit',kind:'review-tool',state:'stale'},{id:'checks:ci',kind:'checks',state:'blocked'}]};pr.readiness.key=agentStateKey(pr);
 assert.equal(prStatus(pr).label,'Maintainer Approval Required');
});

test('open review findings on this head ask for changes before an E2E run waits for approval',()=>{
 const workflows=[{name:'E2E',status:'completed',conclusion:'action_required'}];
 const pr=open({evidence:{head,ci:{},workflows}});
 pr.readiness={head,state:'blocked',rows:[{id:'findings',kind:'findings',state:'failed'},{id:'checks:ci',kind:'checks',state:'blocked'}]};pr.readiness.key=agentStateKey(pr);
 const s=prStatus(pr);
 assert.equal(s.label,'Changes requested');
 assert.match(s.detail,/findings on this head/);
 pr.readiness.head='b'.repeat(40);
 assert.equal(prStatus(pr).label,'Maintainer Approval Required','findings read on another head do not count');
});

test('a failed check still wins over a ready handoff and over an approval',()=>{
 const failed=[{__typename:'CheckRun',name:'lint',workflowName:'CI',status:'COMPLETED',conclusion:'FAILURE'}];
 assert.equal(prStatus(handedOff(open({statusCheckRollup:failed,reviewDecision:'APPROVED'}))).label,'Checks failed');
});

test('when approval history is gone, zero-check workflows expiring at 30 days need a maintainer restart',()=>{
 const run={name:'CI',status:'completed',conclusion:'failure',attempt:1,startedAt:'2026-11-03T03:21:39Z',updatedAt:'2026-12-03T03:21:40Z'};
 const pr=open({statusCheckRollup:[],evidence:{head,workflows:[run,{...run,name:'Docker'}]},parkedRuns:{head,approval:[]},
  readiness:{head,rows:[{kind:'checks',state:'missing',id:'checks:ci'}]}});
 assert.equal(approvalHeld(pr),false);
 assert.equal(prSignals(pr).ci.failed,0);
 assert.equal(prStatus(pr).label,'Maintainer Approval Required');
 assert.match(prStatus(pr).detail,/restart CI/);
 assert.equal(nextAction(pr).label,'Restart CI');
 assert.equal(maintainerApprovalRequired(pr).kind,'ci-expired');
 assert.equal(projectChecks(pr)[0].status,'expired');
 assert.equal(prStatus({...pr,evidence:{...pr.evidence,head:'old'}}).key,'none');
 assert.equal(prStatus({...pr,mergeable:'CONFLICTING'}).key,'conflict');
 assert.equal(prStatus({...pr,checksIncomplete:true}).key,'failed');
 assert.equal(prStatus({...pr,statusCheckRollup:[{...passing[0],conclusion:'FAILURE'}]}).key,'failed');
 assert.equal(prStatus({...pr,statusCheckRollup:passing}).key,'passed');
 for(const patch of [{attempt:2},{jobs:{total:1}},{updatedAt:'2026-11-03T03:22:00Z'},{updatedAt:'2026-12-05T03:22:00Z'}]){
  const mixed={...pr,evidence:{head,workflows:[run,{...run,name:'test',...patch}]}};
  assert.equal(prStatus(mixed).key,'failed');
  assert.equal(prSignals(mixed).ci.failed,1);
 }
});
