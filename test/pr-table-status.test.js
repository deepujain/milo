import test from 'node:test';import assert from 'node:assert/strict';
import {prStatus,agentStateKey,approvalHeld} from '../public/pr-status.js';

const head='a'.repeat(40);
const passing=[{__typename:'CheckRun',name:'test',workflowName:'CI',status:'COMPLETED',conclusion:'SUCCESS',startedAt:'2026-12-01T00:00:00Z'}];
const handedOff=pr=>{pr.readiness={head,state:'handoff',detail:'Every gate passed on this head. Human review is next.',rows:[]};pr.readiness.key=agentStateKey(pr);return pr;};
const open=extra=>({state:'OPEN',url:'https://github.com/o/r/pull/1',repo:'o/r',number:1,headRefOid:head,mergeable:'MERGEABLE',isDraft:false,statusCheckRollup:passing,...extra});

test('a reviewer change request on GitHub shows Changes requested even after Starfighter addressed it',()=>{
 const addressed={head,ci:{},workflows:[],reviewRepair:{head,state:'addressed'}};
 assert.equal(prStatus(handedOff(open({reviewDecision:'REVIEW_REQUIRED'}))).label,'Ready for review');
 const pr=handedOff(open({reviewDecision:'CHANGES_REQUESTED',evidence:addressed}));
 const s=prStatus(pr);
 assert.equal(s.label,'Changes requested');
 assert.match(s.detail,/has not re-reviewed/);
});

test('a draft is a draft, and keeps why GitHub refused to mark it ready',()=>{
 const pr=open({isDraft:true,draftExitTried:{head,permissionDenied:true,reason:'GitHub refused draft promotion: no permission to mark it ready.'}});
 const s=prStatus(pr);
 assert.equal(s.label,'Draft');
 assert.match(s.detail,/refused draft promotion/);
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

test('a failed check still wins over a ready handoff and over an approval',()=>{
 const failed=[{__typename:'CheckRun',name:'lint',workflowName:'CI',status:'COMPLETED',conclusion:'FAILURE'}];
 assert.equal(prStatus(handedOff(open({statusCheckRollup:failed,reviewDecision:'APPROVED'}))).label,'Checks failed');
});
