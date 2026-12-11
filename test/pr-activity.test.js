// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {prRunActivity} from '../public/run-progress.js';
const pr={id:'a',number:12,url:'https://github.com/org/repo/pull/12'};
test('batch activity excludes shared and other PR narration',()=>{
 const run={prIds:['a','b'],progress:[{text:'Starting all PRs\n\nPR #12: CI passed\n\nPR #123: blocked\n\nComparing #12 and #123'}]};
 assert.deepEqual(prRunActivity(run,pr).logs.map(x=>x.text),['PR #12: CI passed']);
 assert.equal(prRunActivity(run,{...pr,id:'c'}),null);
});
test('single PR run retains its unlabelled logs',()=>{
 assert.equal(prRunActivity({prIds:['a'],output:'Checking CI'},pr).logs[0].text,'Checking CI');
});
test('batch report keeps this PR column of a readiness matrix',()=>{
 const report='# Matrix\n\n| Category | [#12](https://github.com/org/repo/pull/12) | [#123](https://github.com/org/repo/pull/123) |\n| --- | --- | --- |\n| RFR Status | ❌ Not RFR: draft | ✅ Ready |\n\nComparing #12 and #123\n\n- #12 head `abc`';
 const run={prIds:['a','b'],status:'completed',report};
 assert.equal(prRunActivity(run,pr).report,'| Category | [#12](https://github.com/org/repo/pull/12) |\n| --- | --- |\n| RFR Status | ❌ Not RFR: draft |\n\n- #12 head `abc`');
 assert.equal(prRunActivity(run,{...pr,id:'b',number:123}).report,'| Category | [#123](https://github.com/org/repo/pull/123) |\n| --- | --- |\n| RFR Status | ✅ Ready |');
});
test('a project run covers the open PRs of its repository while running and the PRs it refreshed after',()=>{
 const open={...pr,repo:'Org/Repo',state:'OPEN'},other={...open,id:'z',number:9,repo:'org/else'};
 const running={action:'repair',command:'Warp Speed repair Repo',scope:['org/repo'],prIds:[],status:'running',output:'PR #12: CI passed'};
 assert.ok(prRunActivity(running,open));assert.equal(prRunActivity(running,other),null);
 assert.equal(prRunActivity(running,{...open,state:'MERGED'}),null);
 const done={...running,status:'completed',prResults:[{prId:'a',status:'refreshed'}],report:'| Category | [#12](https://github.com/org/repo/pull/12) | [#13](https://github.com/org/repo/pull/13) |\n| --- | --- | --- |\n| RFR | ✅ | ❌ |'};
 assert.equal(prRunActivity(done,open).report,'| Category | [#12](https://github.com/org/repo/pull/12) |\n| --- | --- |\n| RFR | ✅ |');
 assert.equal(prRunActivity(done,{...open,id:'b',number:13}),null,'a PR the run did not refresh');
 assert.equal(prRunActivity({...done,issueTask:'discover'},open),null,'Launch tasks are not PR runs');
});
test('old batch run matches exact URL and never assigns unrelated logs',()=>{
 const run={command:pr.url+' https://github.com/org/repo/pull/123',output:'Fetching all status'};
 assert.equal(prRunActivity(run,pr).logs.length,0);
 assert.equal(prRunActivity(run,{...pr,id:'b',url:pr.url+'4'}),null);
});
