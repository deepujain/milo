import {test} from 'node:test';import assert from 'node:assert/strict';import {nextAction} from '../public/pr-status.js';
test('review required belongs to reviewer; unverified requested changes retain uncertainty',()=>{
 assert.equal(nextAction({state:'OPEN',reviewDecision:'REVIEW_REQUIRED'}).owner,'Reviewer / maintainer');
 assert.equal(nextAction({state:'OPEN',reviewDecision:'CHANGES_REQUESTED'}).action,'status');
});
test('failed CI still needs investigation while waiting for review',()=>{const advice=nextAction({state:'OPEN',reviewDecision:'REVIEW_REQUIRED',statusCheckRollup:[{name:'tests',status:'COMPLETED',conclusion:'FAILURE'}]});assert.equal(advice.owner,'You');assert.equal(advice.label,'Investigate CI failures');});
test('earlier CodeRabbit findings and missing evidence do not assert current repair needs',()=>{const advice=nextAction({state:'OPEN',reviewDecision:'REVIEW_REQUIRED',headRefOid:'new',reviews:[{author:{login:'coderabbitai'},state:'CHANGES_REQUESTED',commit:{oid:'old'}}]});assert.equal(advice.owner,'Reviewer / maintainer');assert.equal(nextAction({state:'OPEN',error:'offline'}).owner,'Unknown');});
test('approval-gated exact-head workflows override passing summary checks',()=>{
 const pr={state:'OPEN',headRefOid:'current',statusCheckRollup:[{name:'CLA',conclusion:'SUCCESS'}],evidence:{head:'current',workflows:[{status:'completed',conclusion:'action_required'}]}};
 assert.equal(nextAction(pr).owner,'Maintainer');assert.equal(nextAction(pr).label,'Approve CI workflows');
 pr.evidence.head='old';assert.notEqual(nextAction(pr).label,'Approve CI workflows');
});
test('clean draft asks the user to mark it ready instead of rerunning an agent',()=>{
 const advice=nextAction({state:'OPEN',isDraft:true,mergeable:'MERGEABLE',reviewDecision:'REVIEW_REQUIRED',statusCheckRollup:[{name:'check-approval',conclusion:'SKIPPED'},{name:'DCO',conclusion:'SUCCESS'}]});
 assert.equal(advice.owner,'You');assert.equal(advice.label,'Mark ready for review');assert.equal(advice.action,null);assert.match(advice.detail,/leaves drafts as drafts/);
});
test('requested reviewers are recognized even when reviewDecision is empty',()=>{assert.equal(nextAction({state:'OPEN',reviewDecision:'',reviewRequests:[{login:'owner'}]}).owner,'Reviewer / maintainer');});
