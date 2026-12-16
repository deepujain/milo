// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {landedForImprove,autoFixes,engineQueue,weeklyFixes,weeklyDue,WEEKLY_MAX} from '../lib/improve.js';
import {selfApplyPrompt} from '../lib/run-archive.js';

const now=Date.parse('2026-11-03T12:00:00Z'),ago=h=>new Date(now-h*36e5).toISOString();
const since=Date.parse(ago(100));

test('a PR is improved once it lands, if Warp Speed worked on it, one run at a time and a few a day',()=>{
 const prs=[{id:'a',number:1,state:'MERGED',mergedAt:ago(5)},{id:'b',number:2,state:'CLOSED',closedAt:ago(2)},{id:'c',number:3,state:'OPEN'},
  {id:'d',number:4,state:'MERGED',mergedAt:ago(200)},{id:'e',number:5,state:'MERGED',mergedAt:ago(1)},{id:'f',number:6,state:'MERGED',mergedAt:ago(3)}];
 const runs=[{prIds:['a'],agentStartedAt:ago(9)},{prIds:['b'],agentStartedAt:ago(9)},{prIds:['c'],agentStartedAt:ago(9)},{prIds:['d'],agentStartedAt:ago(300)},
  {prIds:['f'],agentStartedAt:ago(9)},{prIds:['f'],intent:'self-improve',startedAt:ago(2)}];
 assert.deepEqual(landedForImprove({prs,runs,since,now}).map(p=>p.number),[1,2],'oldest landing first; open, before-since, unworked and improved PRs are left out');
 assert.deepEqual(landedForImprove({prs,runs:[...runs,{autoImprove:'land',status:'running',startedAt:ago(1)}],since,now}),[],'one automatic run at a time');
 const today=Array.from({length:4},()=>({intent:'self-improve',autoImprove:'land',status:'completed',startedAt:ago(3)}));
 assert.deepEqual(landedForImprove({prs,runs:[...runs,...today],since,now}),[],'at most four a day');
 assert.deepEqual(landedForImprove({prs,runs:[...runs,...today.slice(0,3)],since,now}).map(p=>p.number),[1]);
 const applications=Array.from({length:20},()=>({intent:'self-apply',autoImprove:'project',status:'completed',startedAt:ago(3)}));
 assert.deepEqual(landedForImprove({prs,runs:[...runs,...applications],since,now}).map(p=>p.number),[1,2],'per-project application batches cannot starve future analysis');
 assert.deepEqual(landedForImprove({prs,runs:[...runs,{prIds:['e'],intent:'self-improve',agentStartedAt:ago(1)}],since,now}).map(p=>p.number),[1,2],'a Self-improve run is not work on the PR');
});

test('guidance fixes that pay off are selected separately from the global engine queue',()=>{
 const findings=[{fix:'engine',problem:'p',proposal:'x',savesMins:90},{fix:'library',problem:'small',proposal:'x',savesMins:2},
  {fix:'project',problem:'big',proposal:'x',savesMins:40},{fix:'library',problem:'tokens',proposal:'x',savesTokens:50000},{fix:'project',problem:'',proposal:'x',savesMins:99}];
 assert.deepEqual(autoFixes(findings).map(f=>f.problem),['big','tokens']);
 assert.equal(autoFixes(Array.from({length:9},(_,i)=>({fix:'project',problem:`p${i}`,proposal:'x',savesMins:10+i}))).length,5);
 assert.deepEqual(engineQueue([{pr:7,findings},{pr:7,findings}]).map(f=>[f.pr,f.problem]),[[7,'p']],'one PR\'s finding once');
});

test('the weekly pass hands over findings from several PRs, in turn, and never the same one twice',()=>{
 const f=(cause,saves)=>({fix:'project',cause,problem:cause,proposal:'fix',savesMins:saves});
 const entries=[{pr:1,url:'u1',at:ago(48),findings:[f('one a',5),f('one b',50),{fix:'engine',problem:'e',proposal:'x'}]},{pr:2,url:'u2',at:ago(24),findings:[f('two a',9)]},{pr:3,url:'u3',at:ago(24*40),findings:[f('old',99)]}];
 const w=weeklyFixes(entries,{now});
 assert.deepEqual(w.fixes.map(x=>x.problem),['one b','two a','one a']);
 assert.deepEqual(w.fixes.map(x=>x.evidence),['#1','#2','#1']);
 assert.equal(w.anchor.pr,2);
 assert.deepEqual(weeklyFixes(entries,{now,applied:w.keys}).fixes,[],'applied findings are not handed over again');
 assert.deepEqual(weeklyFixes([entries[0]],{now}).fixes,[],'one PR alone cannot show a cause recurring');
 const many=Array.from({length:4},(_,i)=>({pr:i,at:ago(1),findings:Array.from({length:5},(_,j)=>f(`c${i}-${j}`,j))}));
 assert.equal(weeklyFixes(many,{now}).fixes.length,WEEKLY_MAX);
 assert.equal(weeklyDue({},now),true);assert.equal(weeklyDue({weeklyAt:ago(24)},now),false);assert.equal(weeklyDue({weeklyAt:ago(24*8)},now),true);
});

test('automatic fixes say nobody reviewed them, and the weekly pass applies only what recurred',()=>{
 const pr={url:'https://github.com/o/r/pull/1'},fixes=[{fix:'project',problem:'p',proposal:'q'}];
 assert.match(selfApplyPrompt(pr,'/k',fixes),/the user read the Self-improve findings/);
 assert.match(selfApplyPrompt(pr,'/k',fixes,'land'),/Warp Speed picked these fixes on its own from the Self-improve findings[\s\S]*Nobody reviewed these/);
 const weekly=selfApplyPrompt(pr,'/k',fixes,'weekly');
 assert.match(weekly,/came back, in substance, on two or more of these PRs/);assert.match(weekly,/Commit the change signed[^.]*\. Do not push\./);
 const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
 assert.match(server,/autoImprove:hourly\?'hourly':\(spec\.selfImprove\|\|spec\.selfApply\)&&\['land','weekly','prune','project'\]\.includes\(data\.autoImprove\)/);
 assert.match(server,/setInterval\(\(\)=>void improveTick\(\)/);
});

test('a PR closed for its approach teaches the adapter first, a superseded one teaches nothing, and branch lines learn too',async()=>{
 const {selfImprovePrompt}=await import('../lib/run-archive.js');
 const closed=selfImprovePrompt('/d',{url:'https://github.com/o/r/pull/9',number:9,state:'CLOSED'},'/ws');
 assert.match(closed,/Closed as superseded or duplicate, or because the fix landed elsewhere, is normal overlap: say so and add no closed-approach finding/);
 assert.match(closed,/add one closed-approach finding that quotes the maintainer's reason/);
 assert.doesNotMatch(selfImprovePrompt('/d',{url:'u',number:9,state:'MERGED'},'/ws'),/closed-approach finding/);
 const [first]=autoFixes([{kind:'stalemate',fix:'project',problem:'p',proposal:'q',savesMins:40},{kind:'closed-approach',fix:'project',problem:'Worked around another component',proposal:'Fix at the owner',savesMins:0}]);
 assert.equal(first.problem,'Worked around another component','kept with no minutes estimated, and applied first');
 assert.match(readFileSync(new URL('../server.js',import.meta.url),'utf8'),/for\(const project of orderProjects\(store\.state\.projects,store\.state\)\.filter\(p=>!p\.contributionPaused&&!projectAutomationHeld\(p\)\)\)\{[\s\S]{0,120}if\(!project\.branchOf&&cfg\.memory/);
});
