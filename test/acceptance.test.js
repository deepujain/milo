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
