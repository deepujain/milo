// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {watchReport,prGroup,groupPRs} from '../public/pr-status.js';

const pr=checks=>({id:'a',number:12889,url:'https://github.com/o/r/pull/12889',state:'OPEN',headRefOid:'h',watch:{since:'2026-10-09T00:00:00Z'},statusCheckRollup:checks});

test('a watched PR reports its checks exactly, with running and failing names',()=>{
 const w=watchReport(pr([{name:'lint',conclusion:'SUCCESS',status:'COMPLETED'},{name:'e2e',status:'IN_PROGRESS'},{name:'unit',conclusion:'FAILURE',status:'COMPLETED',detailsUrl:'https://x/unit'},{name:'docs',conclusion:'SKIPPED',status:'COMPLETED'}]));
 assert.equal(w.label,'CI: 1 failed');
 assert.deepEqual(w.failing,[{name:'unit',url:'https://x/unit'}]);
 assert.deepEqual(w.running.map(c=>c.name),['e2e']);
 assert.match(w.detail,/Failing: unit\. Running: e2e\./);
 assert.equal(w.action,null,'Warp Speed never proposes an action on a watched PR');
 assert.equal(watchReport(pr([{name:'lint',conclusion:'SUCCESS'},{name:'e2e',status:'QUEUED'}])).label,'1/2 passed · 1 running');
 assert.equal(watchReport(pr([{name:'lint',conclusion:'SUCCESS'},{name:'docs',conclusion:'SKIPPED'}])).label,'All 1 checks passed');
 assert.equal(watchReport(pr([])).label,'No checks reported yet');
 const gated={...pr([{name:'e2e',status:'IN_PROGRESS'}]),evidence:{head:'h',linked:[{name:'Advisor after CI PR #12889 head h base b gate true',status:'completed',conclusion:'failure',url:'https://x/advisor'}]}};
 assert.deepEqual(watchReport(gated).failing,[{name:'PR Review Advisor',url:'https://x/advisor'}],'a failed linked gate is named, not just counted');
 const e2e={...pr([{name:'lint',conclusion:'SUCCESS'}]),evidence:{head:'h',dispatched:[
  {label:'Selected E2E: a, b +3',status:'in_progress',jobs:{failed:20}},{label:'Inference: native',status:'completed',conclusion:'failure',jobs:{failed:3}},
  {label:'Exact staging',status:'completed',conclusion:'success',jobs:{failed:0}},{label:'Selected E2E: c',status:'in_progress',jobs:{failed:0}}]}};
 const r=watchReport(e2e);
 assert.match(r.label,/2 E2E runs failed/,'a run still going with failed jobs counts as failed');
 assert.deepEqual(r.running.map(c=>c.name),['Selected E2E: c']);
});

test('watched PRs get their own group, never Needs you',()=>{
 assert.equal(prGroup(watchReport(pr([{name:'unit',conclusion:'FAILURE'}])),{ask:{title:'x'}}),'watching');
 const groups=groupPRs([pr([])],{next:watchReport});
 assert.deepEqual(groups.map(g=>g.id),['you','motion','watching','waiting']);
 assert.equal(groups.find(g=>g.id==='watching').rows.length,1);
});

test('the server refuses Warp Speed writes on watched PRs and keeps project-wide agents off them',async()=>{
 const server=await readFile(new URL('../server.js',import.meta.url),'utf8');
 assert.match(server,/const watchedPRs=spec\.readOnly\?\[\]:store\.state\.prs\.filter\(p=>p\.watch&&specPRIds\.includes\(p\.id\)&&!\(spec\.testing&&testsHere\(p\)\)\)/,'only the before and after test of a PR driven elsewhere runs here');
 assert.match(server,/\(\?:ready\|request-review\|rerun-gate\|comment\)\$\/\.exec\(url\.pathname\);\n\s*if\(handsOff&&/);
 assert.match(server,/'\\nHands off: '/);
 assert.match(server,/\.sort\(\(a,b\)=>\(b\.watch\?1:0\)-\(a\.watch\?1:0\)\)/,'watched PRs are refreshed first');
 assert.match(server,/async function startRun\(pr, action\) \{[\s\S]{0,300}if \(pr\.watch\) throw/,'per-PR runs refuse watched PRs');
 assert.match(server,/!watched\.has\(i\.url\)/,'automatic reviews skip watched PRs');
});
