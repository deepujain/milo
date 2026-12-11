// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {askOf,askVerdict,askDue,ASK_EVERY_MS} from '../lib/issue-asks.js';

const me='contributor';
const c=(login,body,createdAt)=>({author:{login},body,createdAt});
const issue=(o={})=>({number:7,state:'OPEN',assignees:[],comments:[],closedByPullRequestsReferences:[],...o});
const asked='2026-11-19T10:00:00Z';

test('an ask is the account\'s own comment asking to take the issue',()=>{
 assert.equal(askOf([c(me,'Thanks for the report.','2026-11-18T00:00:00Z')],me),null);
 assert.equal(askOf([c('someone',"I'd like to take this.",asked)],me),null,'only the account asks');
 assert.deepEqual(askOf([c(me,"I'd like to take item 1. Could a maintainer assign it to me?",asked)],me),{askedAt:asked,url:''});
 assert.equal(askOf([c(me,'I can take the Inspect AI side of this if it is still available.',asked)],me).askedAt,asked);
});

test('assigned to the account starts the build; taken, closed or superseded drops it; anything else waits',()=>{
 assert.equal(askVerdict({issue:issue({assignees:[{login:me}]}),me,askedAt:asked}).state,'assigned');
 assert.equal(askVerdict({issue:issue({state:'CLOSED',stateReason:'NOT_PLANNED'}),me,askedAt:asked}).reason,'#7 was closed as not planned.');
 assert.equal(askVerdict({issue:issue({assignees:[{login:'other'}]}),me,askedAt:asked}).reason,'#7 is assigned to other.');
 assert.equal(askVerdict({issue:issue({closedByPullRequestsReferences:[{number:12}]}),me,askedAt:asked}).state,'dropped','another PR open for it');
 assert.equal(askVerdict({issue:issue({closedByPullRequestsReferences:[{number:12}]}),me,askedAt:asked,mine:[12]}).state,'waiting','the account\'s own PR does not drop it');
 assert.equal(askVerdict({issue:issue({comments:[c('maint','This is superseded by #20.','2026-11-19T12:00:00Z')]}),me,askedAt:asked}).state,'dropped');
 assert.equal(askVerdict({issue:issue({comments:[c('maint','Someone is already working on it.','2026-11-19T12:00:00Z')]}),me,askedAt:asked}).state,'dropped');
 assert.equal(askVerdict({issue:issue({comments:[c('maint','This is superseded by #20.','2026-11-18T12:00:00Z')]}),me,askedAt:asked}).state,'waiting','a reply before the ask is not an answer to it');
 const q=askVerdict({issue:issue({comments:[c('maint','Can you share more detail first?','2026-11-19T12:00:00Z')]}),me,askedAt:asked});
 assert.equal(q.state,'waiting');assert.equal(q.replied,true);
 assert.equal(askVerdict({issue:issue({comments:[c('github-actions[bot]','This is a duplicate of #3.','2026-11-19T12:00:00Z')]}),me,askedAt:asked}).state,'waiting','a bot does not answer for the maintainers');
 assert.equal(askVerdict({issue:issue(),me,askedAt:asked,now:Date.parse(asked)+31*864e5}).reason,'Nobody assigned #7 in the 30 days since the ask.');
});

test('a waiting ask is read every half hour, an assigned one until its build starts, a dropped one never',()=>{
 const now=Date.parse('2026-11-20T10:00:00Z');
 assert.ok(askDue({state:'waiting'},now));
 assert.ok(!askDue({state:'waiting',checkedAt:new Date(now-ASK_EVERY_MS+1000).toISOString()},now));
 assert.ok(askDue({state:'assigned'},now));
 assert.ok(!askDue({state:'assigned',started:{at:'x'}},now));
 assert.ok(!askDue({state:'dropped'},now));
});

test('Shepherd watches the asks: a drop feeds triage, an assignment reopens or continues the account\'s PR, else launches',()=>{
 const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
 assert.match(server,/\(store\.state\.droppedIssues\|\|=\{\}\)\[a\.url\]=\{at:a\.resolvedAt,number:a\.number,reason:v\.reason\}/);
 assert.match(server,/if\(reopen\)\{await rawGh\(\['pr','reopen',String\(pr\.number\),'-R',pr\.repo\]\);/);
 assert.match(server,/startCommand\(\{command:'launch',target:project\.id,issueTask:'implement',issueUrls:\[a\.url\],publish:true,merge:false\}\)/);
 assert.match(server,/const skip=topUpSkip\(project,store\.state\.prs\);if\(skip\)/,'a launch waits for a free slot');
});
