// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';import assert from 'node:assert/strict';import {prSignals,checkSummary} from '../public/pr-status.js';
test('incomplete sync rows render while waiting for the first GitHub head',async()=>{
 const {prStatus,watchReport,prWorkflowStatus}=await import('../public/pr-status.js');
 const pr={state:'OPEN',id:'partial'};
 assert.equal(prStatus(pr).key,'none');
 assert.equal(prWorkflowStatus(pr).key,'queued');
 assert.ok(watchReport({...pr,watch:{runsOn:'cloud'}}).watching);
});

test('CI keeps skipped, pending, failed and absent evidence distinct',()=>{assert.equal(checkSummary([]).label,'Not reported');assert.equal(checkSummary([{conclusion:'SKIPPED',status:'COMPLETED'}]).label,'Skipped');assert.equal(checkSummary([{status:'IN_PROGRESS'}]).label,'Running');assert.equal(checkSummary([{state:'ERROR'},{state:'SUCCESS'}]).label,'Failed');});
test('CodeRabbit is independent of CI and old review is not current approval',()=>{const s=prSignals({headRefOid:'new',statusCheckRollup:[{context:'CodeRabbit',state:'SUCCESS'},{name:'Tests',status:'IN_PROGRESS'}],reviews:[{author:{login:'coderabbitai'},state:'APPROVED',commit:{oid:'old'}}]});assert.equal(s.ci.label,'Running');assert.equal(s.codeRabbit.label,'Check passed');assert.equal(s.codeRabbit.reviewLabel,'Review on earlier commit');assert.equal(s.codeRabbit.reviewCurrent,false);});
test('a closed PR with recorded upstream credit counts as landed',async()=>{const {landed,landedAt,currentPRStatus}=await import('../public/pr-status.js');const pr={state:'CLOSED',mergedAt:null,closedAt:'2026-10-12T08:50:11Z',acceptance:{kind:'maintainer-comment'}};assert.equal(landed(pr),true);assert.equal(landedAt(pr),pr.closedAt);assert.equal(landed({...pr,acceptance:null}),false);assert.equal(landedAt({...pr,acceptance:null}),null);assert.equal(currentPRStatus(pr).label,'Merged');});

test('a PR into a non-default branch names its issues in the description, since GitHub links none there',async()=>{
 const {linkedIssues}=await import('../public/pr-status.js');
 const issues=(number,body,extra={})=>linkedIssues({number,repo:'acme/widget',body,...extra}).map(i=>`${i.kind} #${i.number}`);
 assert.deepEqual(issues(1,'Fixes #12\nCloses https://github.com/acme/widget/issues/13'),['closes #12','closes #13']);
 assert.deepEqual(issues(2,'This advances the inventory portion of #21. More remains.'),['advances #21']);
 assert.deepEqual(issues(3,'This is the provider slice of #31.\nAdvances #32.\nRelated to #33.'),['advances #31','advances #32','advances #33']);
 assert.deepEqual(issues(4,'CI failed #41 on Linux, so #42 stays open.'),[],'a bare number is not a link');
 assert.deepEqual(issues(5,'Fixes https://github.com/other/repo/issues/51 and #5\n<!-- Fixes #52 -->\n```\nFixes #53\n```'),[],'other repositories, the PR itself, comments and code do not count');
 assert.deepEqual(issues(6,'Fixes #61',{closingIssuesReferences:[{number:62,url:'u'}]}),['closes #62'],'GitHub links win when it has them');
 assert.equal(linkedIssues({number:7,repo:'acme/widget',body:'Fixes #71'})[0].fromBody,true);
 assert.deepEqual(issues(8,'Refs #81. Advances #82.',{refPRs:[81]}),['advances #82'],'a #number that is a pull request is not an issue');
});
