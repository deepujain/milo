// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {askOf,askDue,ASK_EVERY_MS} from '../lib/issue-asks.js';
import * as policy from '../lib/issue-asks.js';
import {freeSlots} from '../lib/top-up.js';
import {issueBlocker} from '../lib/automation-precheck.js';

const me='contributor';
const c=(login,body,createdAt)=>({author:{login},body,createdAt});
const issue=(o={})=>({number:7,state:'OPEN',assignees:[],comments:[],closedByPullRequestsReferences:[],...o});
const asked='2026-11-19T10:00:00Z';
const askVerdict=input=>policy.askVerdict({now:Date.parse(asked)+864e5,...input});

test('an ask is the account\'s own comment asking to take the issue',()=>{
 assert.equal(askOf([c(me,"I'd like to pick this up.",asked)],me).askedAt,asked);
 assert.equal(askOf([c(me,'Thanks for the report.','2026-11-18T00:00:00Z')],me),null);
 assert.equal(askOf([c('someone',"I'd like to take this.",asked)],me),null,'only the account asks');
 assert.deepEqual(askOf([c(me,"I'd like to take item 1. Could a maintainer assign it to me?",asked)],me),{askedAt:asked,url:''});
 assert.equal(askOf([c(me,'I can take the Inspect AI side of this if it is still available.',asked)],me).askedAt,asked);
});

test('assigned to the account starts the build; taken, closed or superseded drops it; anything else waits',()=>{
 assert.equal(askVerdict({issue:issue({state:'CLOSED',assignees:[{login:me}]}),me,askedAt:asked}).state,'dropped');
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

test('assignment scan restores automatic drops, preserves manual drops and dispatches earliest deadlines once',async()=>{
 const repo='owner/project',project={id:'p',repo,provider:'github',contributionLimit:3};
 const url=n=>'https://github.com/'+repo+'/issues/'+n;
 const rows=[1,2,3,4,5,6].map(number=>({number,state:'open',repository_url:'https://api.github.com/repos/'+repo,
  updated_at:asked,assignees:[{login:'maint'},{login:me}]}));
 const reason='Assigned to maint',asks={[url(1)]:{state:'dropped',reason,askedAt:asked,resolvedAt:asked}};
 const droppedIssues={[url(1)]:{at:asked,reason},[url(3)]:{at:asked}};
 const state={projects:[project],settings:{},droppedIssues,prs:[],runs:[{id:'active',issueTask:'implement',issueUrls:[url(4)],status:'running',scope:[repo]}]};
 const m={asks,asksScanAt:new Date().toISOString()},launched=[];
 let full=true;
 const deps={...policy,enabled:()=>true,shuttingDown:false,backgroundReads:()=>true,store:{state,save(){}},monitorState:()=>m,
  githubIdentity:async()=>me,projectAutomationHeld:()=>false,rawGh:async()=>JSON.stringify([{items:rows.slice(0,1)},{items:rows.slice(1)}]),
  gh:async args=>{
   const number=Number(args[2]);
   return JSON.stringify({...rows[number-1],state:number===5?'CLOSED':'OPEN',labels:number===6?[{name:'needs:triage'}]:[],
    comments:[c('maint','@'+me+' Please open a PR before '+(number===2?29:30)+' December.',asked)]});
  },issueBlocker,freeSlots,topUpSkip:()=>'',workerCount:()=>full?3:0,maxAgents:()=>3,
  startCommand:async data=>{launched.push(data.issueUrls[0]);return {id:'build'};},
  monitorLog(){},broadcast(){},cleanDiagnostic:s=>s};
 const source=readFileSync(new URL('../server.js',import.meta.url),'utf8').split('let asksBusy=false;')[1].split('setInterval(')[0];
 const tick=new Function(...Object.keys(deps),'let asksBusy=false;'+source+';return issueAsksTick;')(...Object.values(deps));
 await tick();
 assert.deepEqual(launched,[]);
 assert.equal(asks[url(1)].waitingForWorker,true);
 assert.equal(droppedIssues[url(1)],undefined);
 assert.ok(droppedIssues[url(3)]);
 assert.equal(asks[url(4)].started.run,'active');
 assert.match(asks[url(6)].reason,/needs:triage/);
 full=false;
 for(const a of Object.values(asks))a.checkedAt=new Date(Date.now()-120000).toISOString();
 await tick();
 assert.deepEqual(launched,[url(2),url(1)]);
 m.assignedScanAt=null;
 await tick();
 assert.equal(launched.length,2);
});

test('Shepherd watches the asks: a drop feeds triage, an assignment reopens or continues the account\'s PR, else launches',()=>{
 const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
 assert.match(server,/\(store\.state\.droppedIssues\|\|=\{\}\)\[a\.url\]=\{at:a\.resolvedAt,number:a\.number,reason:v\.reason\}/);
 assert.match(server,/if\(reopen\)\{await rawGh\(\['pr','reopen',String\(pr\.number\),'-R',pr\.repo\]\);/);
 assert.match(server,/startCommand\(\{command:'launch',target:project\.id,issueTask:'implement',issueUrls:\[a\.url\],publish:true,merge:false\}\)/);
 assert.match(server,/const skip=topUpSkip\(project,store\.state\.prs\);if\(skip\)/,'a launch waits for a free slot');
});
