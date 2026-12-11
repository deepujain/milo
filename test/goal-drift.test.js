// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {goalDecision,touchedLines,scopeDrift,DRIFT_ROUNDS} from '../lib/goal.js';

const advisor=(k,findings)=>({name:'PR Review Advisor',status:'completed',conclusion:'failure',url:`https://github.com/o/r/actions/runs/${100+k}`,updatedAt:'2026-10-28T00:00:00Z',blockers:{count:findings.length||1},specialists:{total:3,passed:2,outputs:{docs:{findings}}}});
const p1=(path,line)=>({title:'Finding',severity:'P1',...(path?{path}:{}),...(line?{line}:{})});
/* Plays a Goal head by head: each step is the head a round pushed, its added lines, the Advisor's findings on it and
   what the change before it added. Returns the step the Goal stopped on, or -1, and that decision. */
function play({start,steps}){
 const rounds=[];
 for(const [k,s] of steps.entries()){
  const head=`${k}`.repeat(40),pr={state:'OPEN',isDraft:false,headRefOid:head,statusCheckRollup:[{__typename:'CheckRun',name:'unit',status:'COMPLETED',conclusion:'SUCCESS',completedAt:'2026-10-28T00:00:00Z'}],...(s.size==null?{}:{additions:s.size})};
  const d=goalDecision({entry:{outcome:'pushed',next:'wait-review'},pr,round:k+2,rounds,gates:(s.gates||['advisor']).map(()=>advisor(k,s.findings)),touched:s.touched??null,startSize:start});
  if(!d.resume)return {at:k,d};
  rounds.push({round:k+1,head,signature:d.signature,drift:d.drift,at:'2026-10-28T01:00:00Z',ended:'2026-10-28T01:30:00Z'});
 }
 return {at:-1};
}
const added=(path,a,b)=>({[path]:[[a,b]]});
const cases=[
 {name:'the PR grows every round and each round\'s findings land on the text the round before added',stop:2,start:47,steps:[
  {size:99,touched:added('docs/guide.md',10,60),findings:[p1('docs/guide.md',20),p1('docs/guide.md',41),p1('docs/index.md',3)]},
  {size:170,touched:added('docs/guide.md',61,130),findings:[p1('docs/guide.md',70),p1('docs/guide.md',99)]},
  {size:186,touched:added('docs/guide.md',131,146),findings:[p1('docs/guide.md',140)]},
  {size:284,touched:{'docs/new-page.md':null},findings:[p1('docs/new-page.md',12)]}]},
 {name:'findings converge on pre-existing code while the size stays put',stop:-1,start:47,steps:[
  {size:52,touched:added('src/a.ts',10,15),findings:[p1('src/old.ts',400),p1('src/old.ts',410)]},
  {size:55,touched:added('src/a.ts',16,18),findings:[p1('src/old.ts',400)]},
  {size:57,touched:added('src/a.ts',19,20),findings:[p1('src/old.ts',412)]},
  {size:58,touched:added('src/a.ts',21,21),findings:[p1('src/old.ts',420)]}]},
 {name:'a growing PR whose findings sit on pre-existing code is still repaired',stop:-1,start:40,steps:[
  {size:90,touched:added('src/new.ts',1,50),findings:[p1('src/old.ts',300)]},
  {size:150,touched:added('src/new.ts',51,110),findings:[p1('src/old.ts',310)]},
  {size:220,touched:added('src/new.ts',111,180),findings:[p1('src/old.ts',320)]}]},
 {name:'the PR grows once, then stabilizes, with findings on its own new text',stop:-1,start:47,steps:[
  {size:200,touched:added('docs/guide.md',1,153),findings:[p1('docs/guide.md',20)]},
  {size:204,touched:added('docs/guide.md',154,157),findings:[p1('docs/guide.md',155)]},
  {size:206,touched:added('docs/guide.md',158,159),findings:[p1('docs/guide.md',158)]},
  {size:207,touched:added('docs/guide.md',160,160),findings:[p1('docs/guide.md',160)]}]},
 {name:'no size data for the heads',stop:-1,start:null,steps:[
  {touched:added('docs/guide.md',10,60),findings:[p1('docs/guide.md',20)]},
  {touched:added('docs/guide.md',61,130),findings:[p1('docs/guide.md',70)]},
  {touched:added('docs/guide.md',131,146),findings:[p1('docs/guide.md',140)]},
  {touched:null,findings:[p1('docs/guide.md',150)]}]},
 {name:'findings cannot be placed and the PR more than triples',stop:2,blind:true,start:47,steps:[
  {size:99,findings:[]},{size:170,findings:[]},{size:186,findings:[p1()]}]},
 {name:'findings cannot be placed and the PR only doubles and a half',stop:-1,start:100,steps:[
  {size:130,findings:[]},{size:170,findings:[]},{size:250,findings:[]}]},
];
for(const c of cases)test(`scope drift: ${c.name}`,()=>{
 const {at,d}=play(c);
 assert.equal(at,c.stop);
 if(c.stop<0)return;
 assert.equal(d.stop,'blocked');assert.equal(d.owner,'you');
 assert.match(d.reason,/^Scope is growing each round and new findings land on text the last round added/);
 assert.match(d.reason,/PR Review Advisor blocked 0000000, 1111111, 2222222 while the PR grew from 47 to 99 to 170 to 186 added lines\. Narrow the PR or give direction/);
 assert.equal(/could not place the findings/.test(d.reason),Boolean(c.blind));
});

test('scope drift needs the same gate on every head and a full window of recorded heads',()=>{
 const o=(head,size,gates,fresh=1)=>({head,drift:{size,gates,fresh}});
 assert.ok(scopeDrift([o('a',99,['Advisor']),o('b',170,['Advisor']),o('c',186,['Advisor'])],47));
 assert.equal(scopeDrift([o('a',99,['Advisor']),o('b',170,['Other']),o('c',186,['Advisor'])],47),null);
 assert.equal(scopeDrift([o('b',170,['Advisor']),o('c',186,['Advisor'])],47),null);
 assert.equal(scopeDrift([{head:'a'},o('b',170,['Advisor']),o('c',186,['Advisor'])],47),null,'a round from before facts were recorded');
 assert.equal(scopeDrift([o('a',99,['Advisor']),o('b',170,['Advisor'],0.5),o('c',186,['Advisor'])],47),null,'half the findings is not most');
 assert.equal(DRIFT_ROUNDS,3);
});

test('touchedLines reads the new-side lines a patch adds',()=>{
 const patch='@@ -1,3 +1,5 @@\n keep\n+one\n+two\n keep\n-gone\n+three\n@@ -20,2 +22,3 @@\n keep\n+four\n\\ No newline at end of file';
 assert.deepEqual(touchedLines([{filename:'a.md',patch},{filename:'big.bin'}]),{'a.md':[[2,3],[5,5],[23,23]],'big.bin':null});
 assert.deepEqual(touchedLines(null),{});
});
