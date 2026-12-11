// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {benchCases,roundPrompt,replayPrompt,addedLines,fixScore,splitDiff,benchSummary} from '../lib/benchmark.js';

const at=m=>new Date(Date.parse('2026-11-03T10:00:00Z')+m*6e4).toISOString();

test('a case is the last agent round on a head whose push led the Goal to ready for review',()=>{
 const prs=[{id:'p',number:7,repo:'o/r',url:'u'}];
 const runs=[
  {id:'a',prIds:['p'],goal:{end:{kind:'rfr',head:'h3'},rounds:[
   {round:1,head:'h1',signature:'checks, cli-tests',at:at(0)},
   {round:2,head:'h1',signature:'coderabbitai[bot]:review',at:at(10)},
   {round:3,head:'h2',signature:'rerun failed jobs on h2: cli-tests',at:at(20)},
   {round:4,head:'h2',signature:'local review of h2',local:true,at:at(25)},
   {round:5,head:'h2',signature:'merge conflict with the base',at:at(30)},
   {round:6,head:'h2',signature:'E2E fails only on this PR: lane',at:at(40)}]}},
  {id:'b',prIds:['p'],goal:{end:{kind:'stuck',head:'h9'},rounds:[{round:1,head:'h8',signature:'checks',at:at(50)}]}},
  {id:'c',prIds:['p'],agent:'cursor',goal:{end:{kind:'rfr',head:'h9'},rounds:[{round:1,head:'h8',signature:'checks',at:at(60)}]}}
 ];
 const cs=benchCases(runs,prs);
 assert.deepEqual(cs.map(c=>[c.round,c.kind,c.head,c.fixHead]),[[6,'e2e','h2','h3'],[2,'review','h1','h2']]);
 assert.equal(cs[0].id,'a:6');
});

test('the round\'s request is read from its run log',()=>{
 const log=`[2026-11-03T10:00:00.000Z] prompt\nfirst turn\n\n[2026-11-03T10:01:00.000Z] message\nWARP SPEED GOAL, round 2 of 12. not a prompt\n\n[2026-11-03T10:02:00.000Z] prompt\nWARP SPEED GOAL, round 2 of 12. Same PR.\nFix cli-tests.\n\n[2026-11-03T10:03:00.000Z] message\ndone\n`;
 assert.equal(roundPrompt(log,2),'WARP SPEED GOAL, round 2 of 12. Same PR.\nFix cli-tests.');
 assert.equal(roundPrompt(log,3),null);
 const p=replayPrompt({url:'https://github.com/o/r/pull/7',head:'abcdef123'},'Fix it.');
 assert.match(p,/scratch checkout of https:\/\/github\.com\/o\/r\/pull\/7 at commit abcdef1/);assert.match(p,/Do not commit, push, comment/);assert.match(p,/<<<\nFix it\.\n>>>/);
});

test('a replay is scored on the files and added lines it shares with the real fix',()=>{
 const truth=addedLines(new Map([['a.js','@@\n-old\n+const x = 1;\n+return x;\n+}'],['b.md','+Some doc line']]));
 assert.deepEqual(truth.get('a.js'),['const x = 1;','return x;'],'lone brackets match anything, so they do not count');
 assert.deepEqual(fixScore(truth,truth),{score:1,files:1,lines:1,truthFiles:2,replayFiles:2});
 const half=addedLines(new Map([['a.js','+const x = 1;\n+return y;']]));
 assert.deepEqual(fixScore(truth,half),{score:0.44,files:0.5,lines:0.4,truthFiles:2,replayFiles:1},'one of three lines against one of two: 2×1/5');
 assert.equal(fixScore(truth,new Map()).score,0);
 const diff='diff --git a/a.js b/a.js\nindex 1..2\n--- a/a.js\n+++ b/a.js\n@@ -1 +1 @@\n-old\n+const x = 1;\ndiff --git a/new.txt b/new.txt\nnew file mode 100644\n--- /dev/null\n+++ b/new.txt\n@@ -0,0 +1 @@\n+hello there\n';
 assert.deepEqual([...addedLines(splitDiff(diff))],[['a.js',['const x = 1;']],['new.txt',['hello there']]]);
});

test('a benchmark sums cost against correctness per configuration',()=>{
 const s=benchSummary([{config:'high',effort:'high',score:1,usd:2,mins:4},{config:'high',effort:'high',score:0.5,usd:null,mins:6},{config:'xhigh',effort:'xhigh',error:'exited 1'}]);
 assert.deepEqual(s.map(x=>[x.config,x.done,x.failed,x.score,x.usdPerCase,x.minsPerCase]),[['high',2,0,0.75,2,5],['xhigh',0,1,null,null,null]]);
});
