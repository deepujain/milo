// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {idleRuns,noProgress,noProgressPrompt} from '../lib/pr-progress.js';

const pr={id:'p',number:7,url:'https://github.com/o/r/pull/7',state:'OPEN',headRefOid:'aaaaaaa1'};
const run=(action,x,extra={})=>({action,status:'completed',startedAt:'2026-10-0'+(extra.d||1),prResults:x?[{prId:'p',...x}]:[],...extra});

test('Reload, Repair and Goal runs on the same head with nothing pushed count as no progress',()=>{
  const runs=[run('status',{head:'aaaaaaa1'},{d:5}),run('goal',{headBefore:'aaaaaaa1',headAfter:'aaaaaaa1',pushed:0},{d:4}),run('repair',{headBefore:'aaaaaaa1',headAfter:'aaaaaaa1'},{d:3}),run('repair',{headBefore:'0000000',headAfter:'aaaaaaa1',pushed:1},{d:2})];
  assert.equal(idleRuns(runs,pr).length,3);
  const s=noProgress(runs,pr);
  assert.deepEqual([s.runs,s.since,s.head],[3,'2026-10-03','aaaaaaa1']);
});

test('a moved head, a push, or a different head between runs ends the streak; other actions are ignored',()=>{
  assert.equal(idleRuns([run('status',{head:'b'}),run('status',{head:'a'}),run('status',{head:'a'})],pr).length,1,'the author pushed between runs');
  assert.equal(idleRuns([run('status',{head:'a'}),run('repair',{pushed:2})],pr).length,1);
  assert.equal(idleRuns([run('status',{head:'a'}),run('status',{head:'a'},{intent:'explain'}),run('learn',{}),run('status',null,{issueTask:'discover'})],pr).length,1);
  assert.equal(noProgress([run('status',{head:'a'}),run('status',{head:'a'})],pr),null,'two runs are not enough');
  assert.equal(noProgress([run('status',{head:'a'}),run('status',{head:'a'}),run('status',{head:'a'})],{...pr,state:'CLOSED'}),null);
});

test('the prompt asks for a closing comment draft only, never a post or a close',()=>{
  assert.equal(noProgressPrompt([]),'');
  const p=noProgressPrompt([{number:7,runs:4,since:'2026-09-20T00:00:00Z',head:'aaaaaaa1'}]);
  assert.match(p,/#7 \(4 runs since 2026-09-20 on aaaaaaa\)/);
  assert.match(p,/Proposed closing comment for #<number>/);
  assert.match(p,/Do not post it, close the PR, or name or @-mention the user/);
});
