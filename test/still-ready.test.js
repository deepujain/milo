// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {prWorkflowStatus,agentStateKey} from '../public/pr-status.js';
const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');

test('the Ready for review box requires current gates and excludes closed, draft and held PRs',()=>{
 const state={monitor:{prs:{p:{state:'waiting'}}}};
 const ready=p=>prWorkflowStatus(p,{entry:state.monitor.prs[p.id]}).key==='ready';
 const pr={id:'p',state:'OPEN',isDraft:false,headRefOid:'h',statusCheckRollup:[]};
 pr.readiness={head:'h',key:agentStateKey(pr),state:'handoff'};
 assert.equal(ready(pr),true);
 state.monitor.prs.p.state='held';assert.equal(ready(pr),false);
 assert.equal(ready({...pr,readiness:{head:'old',state:'handoff'}}),false);
 state.monitor.prs.p.state='waiting';assert.equal(ready({...pr,isDraft:true}),false);assert.equal(ready({...pr,state:'MERGED'}),false);
});

test('upstream failures keep their reason under a canonical queued state',()=>{
 const p={state:'OPEN',headRefOid:'h',statusCheckRollup:[{name:'unit',status:'COMPLETED',conclusion:'FAILURE'}]};
 const status=prWorkflowStatus(p,{entry:{state:'waiting',owner:'upstream',reason:'The same test fails on main. Waiting for #42.'}});
 assert.equal(status.label,'Queued');assert.match(status.detail,/fails on main/);
 assert.match(app,/badge\(status\[0\]\.toUpperCase\(\)\+status\.slice\(1\),workflow\.tone\)/);
});

test('the PR table shows a local tooling blocker ahead of an earlier upstream wait',()=>{
 assert.match(app,/const localBlock=end\?\.kind==='blocked'&&run\.prNext\?\.\[pr\.number\]\?\.outcome==='tooling';/);
 assert.match(app,/wait=!working&&!saved&&!localBlock&&upstreamWait\(pr,/);
 assert.match(app,/const status=workflow.label/);
 assert.doesNotMatch(app,/localBlock\?'Repair blocked'/);
});

test('readiness re-reads a head with a station still running before the two-hourly safety reads',()=>{
 assert.match(server,/\['draft-running','review-running'\]\.includes\(pr\.readiness\.state\)\?2:3;/);
});
