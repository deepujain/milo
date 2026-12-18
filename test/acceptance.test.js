// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {directCredit,matchingCommit} from '../lib/acceptance.js';
import {summarizePR,canCelebrate} from '../lib/domain.js';
const pr={state:'CLOSED',mergedAt:null,url:'https://github.com/apache/spark/pull/1'};
test('Spark credit requires trusted merge evidence, not closure, LGTM or congratulations',()=>{
 const comment={author_association:'MEMBER',html_url:pr.url+'#issuecomment-1',body:'**Merge Summary:**\n- merged into master https://github.com/apache/spark/commit/abcdef123\nPosted by merge_spark_pr.py'};
 assert.ok(directCredit('apache/spark',pr,[comment]));
 assert.equal(directCredit('apache/spark',pr,[{...comment,author_association:'CONTRIBUTOR'}]),null);
 for(const body of ['LGTM','Congratulations on your first contribution!','Not merging to master.','> Merging to master','We should consider merging to master'])assert.equal(directCredit('apache/spark',pr,[{...comment,body}]),null);
 assert.ok(directCredit('apache/spark',pr,[{...comment,body:'+1, LGTM. Merging to master/4.x.'}]));
 assert.equal(directCredit('apache/spark',{...pr,state:'OPEN'},[comment]),null);
});
test('PyTorch merged label is scoped to closed PyTorch PRs',()=>{
 const p={...pr,labels:[{name:'Merged'}]};assert.ok(directCredit('pytorch/pytorch',p));assert.equal(directCredit('apache/spark',p),null);assert.equal(directCredit('pytorch/pytorch',{...p,state:'OPEN'}),null);
});
test('Salvage requires matching name, email and subject',()=>{
 const c={commit:{author:{name:'Example',email:'example@example.com'},message:'Fix lifecycle\n\nDetails'}};
 assert.ok(matchingCommit([c],[c]));assert.equal(matchingCommit([c],[{commit:{...c.commit,author:{name:'Other',email:'example@example.com'}}}]),false);
});
test('Credit is displayed without fabricating native state or historical celebration',()=>{
 const accepted={...pr,acceptance:{kind:'label'}};assert.equal(summarizePR(accepted).status,'Merged upstream');assert.equal(accepted.state,'CLOSED');assert.equal(canCelebrate({state:'OPEN'},accepted),false);
});

import {landingEvidence,needsLandingCheck} from '../lib/acceptance.js';
import {mergePR} from '../lib/domain.js';
import {landed,landedAt} from '../public/pr-status.js';
import {executionRecord} from '../lib/pr-execution.js';
import {classify} from '../lib/monitor.js';
import {prMetrics} from '../lib/metrics.js';
import {shepherdEntry} from '../public/shepherd-state.js';

const closed={...pr,id:'test',number:7,repo:'org/project',title:'Fix export',author:{login:'dev'},headRefOid:'a'.repeat(40),
 baseRefName:'main',url:'https://github.com/org/project/pull/7',closedAt:'2026-12-17T14:10:00Z'};
const closer={oid:'b'.repeat(40),message:'Fix export\nPull Request resolved: '+closed.url,
 repository:{nameWithOwner:closed.repo},author:{user:{login:'dev'}}};
const rowFor=(commit,createdAt='2026-12-17T14:10:01Z')=>({...closed,timelineItems:{nodes:[{createdAt,closer:commit}]}});
async function verify(row,compare={status:'BEHIND',aheadBy:0}){
 const result=await landingEvidence([closed],async args=>{
  const query=args.at(-1);
  if(query.includes('timelineItems'))return JSON.stringify({data:{p0:{pullRequest:row}}});
  assert.match(query,/ref\(qualifiedName:"refs\/heads\/main"\)/);
  return JSON.stringify({data:{p0:{ref:{compare}}}});
 });
 return result.get(closed);
}
test('a closing commit on the base counts for squash, rebased and unchanged heads',async()=>{
 for(const commit of [closer,{...closer,message:'Fix export (#7)'},{...closer,oid:closed.headRefOid,message:'v2'}]){
  const credit=await verify(rowFor(commit));
  assert.equal(credit.kind,'closing-commit');
  assert.equal(credit.url,'https://github.com/org/project/commit/'+commit.oid);
 }
 assert.ok(await verify(rowFor(closer),{status:'IDENTICAL',aheadBy:0}));
});
test('a mention, wrong author, revert, unrelated repo or stale event cannot turn a close into a merge',async()=>{
 for(const change of [{message:'Closes #7'},{author:{user:{login:'other'}}},{message:'Revert '+closer.message},{repository:{nameWithOwner:'fork/project'}}])
  assert.equal(await verify(rowFor({...closer,...change})),null);
 assert.equal(await verify(rowFor(null)),null);
 assert.equal(await verify(rowFor(closer,'2026-12-16T14:10:00Z')),null);
 assert.equal(await verify(rowFor(closer),{status:'DIVERGED',aheadBy:1}),null);
 assert.equal(await verify({...rowFor(closer),baseRefName:'other'}),undefined);
 assert.equal(await verify(rowFor(closer),null),undefined);
});
test('a partial GraphQL failure leaves only the affected PR unchecked',async()=>{
 const second={...closed,number:8};
 const result=await landingEvidence([closed,second],async()=>{
  throw Object.assign(new Error('partial'),{stdout:JSON.stringify({data:{p0:{pullRequest:rowFor(null)},p1:null},errors:[{path:['p1','pullRequest']}]})});
 });
 assert.equal(result.get(closed),null);
 assert.equal(result.has(second),false);
});
test('evidence survives a stale history read, expires on reopen and updates every terminal view',async()=>{
 const acceptance=await verify(rowFor(closer)),old={...closed,execution:executionRecord({pr:closed})};
 const credited=mergePR({...old,acceptance,landingCheckedAt:closed.closedAt},{...closed,acceptance:null});
 assert.ok(landed(credited));
 assert.equal(landedAt(credited),closed.closedAt);
 assert.equal(credited.mergedAt,null);
 assert.equal(needsLandingCheck(credited),false);
 assert.equal(classify({pr:credited}).state,'landed');
 assert.equal(executionRecord({pr:credited}).label,'Merged');
 assert.equal(shepherdEntry({runs:[]},credited).state,'landed');
 const metrics=prMetrics(credited,[{prIds:[closed.id],agentStartedAt:closed.closedAt,startedAt:closed.closedAt,finishedAt:closed.closedAt}]);
 assert.equal(metrics.landed,true);
 assert.equal(metrics.closedUnmerged,false);
 const reopened=mergePR(credited,{state:'OPEN',updatedAt:'2026-12-17T15:00:00Z',closedAt:null});
 assert.equal(reopened.acceptance,undefined);
 assert.equal(reopened.landingCheckedAt,undefined);
 assert.equal(landed(reopened),false);
});
test('fresh closes are rechecked for delayed evidence, historical negatives settle',()=>{
 const time=Date.parse(closed.closedAt);
 const checked={...closed,landingCheckedAt:closed.closedAt};
 assert.equal(needsLandingCheck(closed,time),true);
 assert.equal(needsLandingCheck(checked,time+60000),false);
 assert.equal(needsLandingCheck(checked,time+300000),true);
 assert.equal(needsLandingCheck({...checked,landingCheckedAt:new Date(time+3600000).toISOString()},time+86400000),false);
});
