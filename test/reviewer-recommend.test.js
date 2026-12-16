// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {addReviewers} from '../lib/review-rule.js';
import {recommendReviewers,reviewGate} from '../public/readiness.js';

const head='a'.repeat(40);
const pr=(o={})=>({state:'OPEN',isDraft:false,headRefOid:head,author:{login:'me'},reviewRequests:[],reviews:[],readiness:{state:'handoff',head},...o});

test('recommended reviewers: GitHub first, recent approvers fill to two, nobody asked twice',()=>{
 assert.deepEqual(recommendReviewers({pr:pr(),suggested:['me','alice','renovate[bot]'],recent:[{login:'bob',approvals:4},{login:'carol',approvals:2}]}),['alice','bob']);
 const asked=pr({reviewRequests:[{login:'alice'}],reviews:[{state:'APPROVED',author:{login:'bob'}}]});
 assert.deepEqual(recommendReviewers({pr:asked,suggested:['alice','bob'],recent:[{login:'carol'}]}),['carol'],'already asked or approved is skipped, and one more fills to two');
 assert.deepEqual(recommendReviewers({pr:pr({reviewRequests:[{login:'x'},{login:'y'}]}),suggested:['alice']}),[],'two asked already');
 assert.deepEqual(recommendReviewers({pr:pr(),suggested:['alice'],configured:['prekshivyas','rsliter']}),['alice'],'a saved list never overrides a recommendation');
 assert.deepEqual(recommendReviewers({pr:pr(),configured:['me','rsliter']}),['rsliter'],'the saved list only when nothing is recommended, never the author');
 assert.deepEqual(recommendReviewers({pr:pr(),suggested:['a1','a2','a3'],max:6,fill:false}),['a1','a2','a3'],'the dialog lists every candidate');
});

test('reviewers are asked only once the PR reached ready for review on its head',()=>{
 assert.equal(reviewGate(pr()),'');
 assert.match(reviewGate(pr({isDraft:true})),/draft/);
 assert.match(reviewGate(pr({state:'CLOSED'})),/not open/);
 assert.match(reviewGate(pr({readiness:{state:'handoff',head:'b'.repeat(40)}})),/this head/);
 assert.match(reviewGate(pr({readiness:{state:'review-running',head,detail:'Waiting on CI.'}})),/Not ready for review yet\. Waiting on CI\./);
 assert.match(reviewGate(pr({readiness:{state:'blocked',head,detail:'CI: failed.'}})),/Not ready/);
 assert.match(reviewGate(pr({readiness:{state:'handoff',head,rereview:['bob']}})),/Changes were requested/);
 assert.equal(reviewGate(pr({readiness:{state:'handoff',head,rereview:['bob'],replied:'u'}})),'','answered change requests may be re-requested');
});

test('every reviewer request goes through the gate and the one recommendation helper',()=>{
 const server=readFileSync(new URL('../server.js',import.meta.url),'utf8'),app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
 assert.equal((server.match(/--add-reviewer/g)||[]).length,2,'the dialog endpoint and the review rule');
 assert.match(server,/await addReviewers\(gh,pr,add\)/,'Shepherd uses the shared GitHub helper');
 assert.match(server,/const not=reviewGate\(pr\);if\(not\)return json\(res,409,\{error:not\}\);/,'the request-review endpoint refuses a PR not ready for review');
 assert.match(server,/async function reviewTick[\s\S]*?const not=reviewGate\(pr\);[\s\S]*?who=await recommendFor\(pr,rule\.reviewers\)/,'the review rule');
 assert.match(server,/async function monitorReviewAction[\s\S]*?const add=\(approval\|\|reviewGate\(pr\)\?\[\]:await recommendFor\(pr\)/,'Shepherd asks only recommended reviewers, and only when ready');
 assert.doesNotMatch(server,/d\.reviewers\)\?d\.reviewers/,'Shepherd no longer requests the reviewers its diagnosis named');
 assert.match(server,/suggestMemo\(`\$\{pr\.repo\}#\$\{pr\.number\}@\$\{pr\.headRefOid\}`/,'GitHub suggestions are cached per PR head');
 assert.equal((server.match(/suggest:suggestedFor/g)||[]).length,2,'readiness reads share that cache');
 assert.match(app,/const notReady=reviewGate\(/);
 assert.match(app,/\$\{denied\|\|notReady\?'disabled':''\}/,'the dialog keeps Request review disabled until the PR is ready');
});

test('Shepherd asks reviewers only on a ready PR, while a workflow approval ask still goes out', ()=>{
  const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
  assert.match(server,/const held=approval\?'':reviewGate\(pr\)\|\|reviewNoteHeld\(\{pr,entry:e\}\);if\(held\)\{monitorLog/);
  assert.match(server,/const comment=manual\?'':approval\?reviewPingComment\(\{pr,kind:'approval'\}\)/,'an approval ask uses the fixed note, not free text');
  assert.match(server,/p\.kind==='approval'&&\(p\.head===pr\.headRefOid\|\|Date\.now\(\)-\(Date\.parse\(p\.at\)\|\|0\)<REVIEW_PING_AFTER_MS\)\)\)\{e\.waitKey=cls\.key;/,'once per head, and two days apart across heads');
  assert.match(server,/if\(ask\.kind!=='approval'&&reviewGate\(live\)\)return;/);
});

test('Shepherd reads held workflow runs once per head, beside whatever checks the head shows', ()=>{
  const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
  assert.match(server,/\(pendingChecks\(pr\)\.length\|\|pr\.parkedRuns\?\.head!==pr\.headRefOid\)\)await parkStatuses\(pr,gh\)/);
});

test('Airflow Shepherd requests a reviewer without posting its generated note',async()=>{
 const {manualGitHubMessages,githubCommentProblem,policyLabels}=await import('../lib/policy.js');
 const {readFile}=await import('node:fs/promises');
 const source=await readFile(new URL('../server.js',import.meta.url),'utf8');
 const fn=source.slice(source.indexOf('async function monitorReviewAction'),source.indexOf('async function monitorAskReview'));
 const writes=[],entry={pingDraft:{text:'A saved note'}};
 const review=new Function('addReviewers','repoProject','heldPolicy','manualGitHubMessages','githubCommentProblem','localReference','reviewGate','reviewNoteHeld','recommendFor','gh','monitorLog','event',`${fn}\nreturn monitorReviewAction;`)(addReviewers,()=>null,policyLabels,manualGitHubMessages,githubCommentProblem,()=>null,()=>'',()=>'',async()=>['reviewer'],async args=>{writes.push(args);},()=>{},()=>{});
 await review({}, {repo:'apache/airflow',number:42,headRefOid:'a',author:{login:'author'}},entry,{key:'review'},{comment:'Generated note',why:'Awaiting review.'});
 assert.deepEqual(writes,[['pr','edit','42','-R','apache/airflow','--add-reviewer','reviewer']]);
 assert.equal(entry.pingDraft,undefined);
 assert.equal(entry.state,'waiting');
});
