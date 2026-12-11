// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import { readFileSync } from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {issuePool,poolPrompt,withBlank,BLANK_REASON,invitedLabels,labelQueries,mergeIssues,trendEpics} from '../lib/issue-pool.js';
import {commandPrompt} from '../lib/commands.js';

test('triage skips issues assigned to others and screens the rest, keeping linked PRs as overlap hints',()=>{
  const repo={id:'gateway-api',owner:{login:'kubernetes-sigs'},name:'gateway-api'};
  const list=[
    {number:1,assignees:[{login:'mikemorris'}]},
    {number:2,assignees:[{login:'MonaLisa'}]},
    {number:3,assignees:[],closedByPullRequestsReferences:[{number:9,repository:repo},{number:7,repository:{owner:{login:'fork'},name:'gateway-api'}}]},
    {number:4,assignees:[]}];
  const pool=issuePool(list,'monalisa','kubernetes-sigs/gateway-api');
  assert.deepEqual(pool,{listed:4,assigned:1,hasPR:0,checkedBefore:0,candidates:[{number:4,linked:[]},{number:3,linked:[9]},{number:2,linked:[]}],blank:[],skipped:[{number:1,title:'',why:'assigned',who:['mikemorris']}]});
  const text=poolPrompt(pool);
  assert.match(text,/listed 4 open issues/);assert.match(text,/1 are assigned to other contributors: skip them/);
  assert.match(text,/#4, #3 \(linked PR #9\), #2/);assert.doesNotMatch(text,/#1\b/);
  const spec={issueTask:'discover',scope:[{repo:'kubernetes-sigs/gateway-api'}],prs:[],issueUrls:[]};
  assert.match(commandPrompt(spec,'/r',{pool}),/Screen only these 3 candidates, in the order listed: newest first/);
  assert.match(commandPrompt(spec,'/r'),/Skip issues assigned to other contributors without screening them/);
});

test('triage screens invited issues first, held ones last, and finds invited ones past the newest thousand',()=>{
  const at=d=>`2026-10-${d}T00:00:00Z`,L=(...n)=>n.map(name=>({name}));
  const list=[
    {number:10,createdAt:at(20),assignees:[],labels:L('triaged')},
    {number:11,createdAt:at(21),assignees:[],labels:L('needs-triage','good first issue')},
    {number:3,createdAt:at(2),assignees:[],labels:L('actionable')},
    {number:4,createdAt:at(3),assignees:[],labels:[],milestone:{title:'2.10'}},
    {number:12,createdAt:at(22),assignees:[],labels:L('missing actionable issue')}];
  const pool=issuePool(list,'me','o/r');
  assert.deepEqual(pool.candidates.map(c=>c.number),[4,3,10,12,11],'invited newest first, then the rest, then held');
  assert.deepEqual(pool.candidates[0].invited,['milestone 2.10']);assert.deepEqual(pool.candidates[1].invited,['actionable']);
  const text=poolPrompt(pool);
  assert.match(text,/the 2 a maintainer opened to contributors by a label or milestone first, then the rest, and last the 2 a label holds/);
  assert.match(text,/#3 \(invited: actionable\)/);assert.match(text,/An invitation label or milestone is the maintainer acceptance the accepted gate looks for/);
  assert.deepEqual(invitedLabels(['good first issue','actionable','missing actionable issue','help wanted','triaged','not ready']),['good first issue','actionable','help wanted']);
  const qs=labelQueries(Array.from({length:30},(_,i)=>`good first issue ${i}`));
  assert.ok(qs.length>1&&qs.every(q=>q.length<=240&&q.startsWith('no:assignee label:')));
  assert.deepEqual(mergeIssues([{number:1,title:'a'}],[{number:1,title:'b'},{number:2}]),[{number:1,title:'a'},{number:2}]);
});

test('triage screens QA labelled issues before everything else: test blockers, then release blockers, then QA filed',()=>{
  const at=d=>`2026-10-${d}T00:00:00Z`,L=(...n)=>n.map(name=>({name}));
  const list=[
    {number:1,createdAt:at(25),assignees:[],labels:L('good first issue')},
    {number:2,createdAt:at(1),assignees:[],labels:L('NV QA')},
    {number:3,createdAt:at(2),assignees:[],labels:L('NV QA','Recommended Blocker')},
    {number:4,createdAt:at(3),assignees:[],labels:L('NV QA','QA Test Blocker','needs info')},
    {number:5,createdAt:at(4),assignees:[{login:'other'}],labels:L('QA Test Blocker')}];
  const pool=issuePool(list,'me','o/r');
  assert.deepEqual(pool.candidates.map(c=>c.number),[4,3,2,1],'QA order beats age, invitation and a hold label; assigned ones still skip');
  assert.equal(pool.candidates[0].qa,'QA test blocker');assert.equal(pool.candidates[0].held,undefined);
  const text=poolPrompt(pool);
  assert.match(text,/the 3 QA labelled first \(QA test blockers, then release blockers, then other QA filed bugs\), the 1 a maintainer opened/);
  assert.match(text,/#4 \(QA test blocker\)/);
});

test('every project triage applies the same gates; a maintainer may accept needs-triage fixes but not design work',()=>{
  const spec={issueTask:'discover',readOnly:true,scope:[{repo:'o/r'}],prs:[],issueUrls:[]};
  for(const pool of [null,{listed:1,assigned:0,candidates:[{number:1,linked:[]}]}]){
    const plain=commandPrompt(spec,'/r',{pool});
    assert.match(plain,/\/r\/library\/skills\/issue-triage\/SKILL\.md/);
    assert.match(plain,/readiness gates, ranking and evidence rules of the issue-triage skill/);assert.doesNotMatch(plain,/MAINTAINER TRIAGE/);
  }
  const skill=readFileSync('library/skills/issue-triage/SKILL.md','utf8').replace(/\s+/g,' ');
  assert.match(skill,/needs-decision, wontfix, frozen, a maintainer declining it or asking for more information, or an equivalent means not accepted/);
  assert.match(skill,/A concrete defect needs no acceptance[\s\S]*needs-triage alone does not fail it: begin the reason with "Not yet triaged:"/);
  assert.match(skill,/`Low-hanging fruit`[\s\S]*`Defect`[\s\S]*`Docs`[\s\S]*`Tests`/);
  assert.match(skill,/A test can prove the fix/);
  const plain=commandPrompt(spec,'/r');
  assert.match(plain,/A concrete defect \(a bug the current code shows, docs that contradict the code, or a missing or broken test\) passes the accepted gate without a label/);
  assert.match(plain,/default lanes \(Low-hanging fruit, Defect, Docs, Tests\)/);
  const lead=commandPrompt(spec,'/r',{author:'me',maintainer:'maintain'});
  assert.match(lead,/MAINTAINER TRIAGE: the user \(@me\) holds maintain permission on o\/r/);
  assert.match(lead,/Accept before starting:/);assert.match(lead,/design proposals still need the project's own agreement process/);
  assert.doesNotMatch(commandPrompt(spec,'/r',{maintainer:'maintain'}),/MAINTAINER TRIAGE/,'no identity, no maintainer direction');
});

test('triage more leaves out every issue earlier runs checked and says so',()=>{
  const list=[1,2,3,4].map(number=>({number,assignees:number===4?[{login:'x'}]:[]}));
  const pool=issuePool(list,'me','o/r',[1,3]);
  assert.deepEqual(pool,{listed:4,assigned:1,hasPR:0,checkedBefore:2,candidates:[{number:2,linked:[]}],blank:[],skipped:[{number:4,title:'',why:'assigned',who:['x']}]});
  assert.match(poolPrompt(pool),/2 more were checked in earlier triage runs and are left out/);
  assert.doesNotMatch(poolPrompt(issuePool(list,'me','o/r')),/earlier triage runs/);
});

test('triage screens newest first and skips issues another contributor\'s open PR already closes',()=>{
  const repo={owner:{login:'o'},name:'r'};
  const list=[{number:5,createdAt:'2026-09-01T00:00:00Z',assignees:[]},{number:3,createdAt:'2026-10-03T00:00:00Z',assignees:[]},{number:8,createdAt:'2026-09-20T00:00:00Z',assignees:[]},{number:9,createdAt:'2026-10-02T00:00:00Z',assignees:[]}];
  const prs=[{number:20,author:{login:'teammate'},closingIssuesReferences:[{number:8,repository:repo}]},{number:21,author:{login:'Me'},closingIssuesReferences:[{number:9,repository:repo}]},{number:22,author:{login:'x'},closingIssuesReferences:[{number:5,repository:{owner:{login:'other'},name:'r'}}]}];
  const pool=issuePool(list,'me','o/r',[],prs);
  assert.deepEqual(pool.candidates.map(c=>c.number),[3,9,5],'newest first; #8 has a teammate PR; my own PR and other-repo PRs do not skip');
  assert.equal(pool.hasPR,1);
  const text=poolPrompt(pool);
  assert.match(text,/1 more already have another contributor's open PR that closes them/);
  assert.match(text,/Do not reorder screening otherwise/);
  const skill=readFileSync('library/skills/issue-triage/SKILL.md','utf8').replace(/\s+/g,' ');
  assert.match(skill,/Reproduce first:/);assert.match(skill,/Ranking orders the issues marked ready; it never changes the screening order/);
});

test('an issue with no description and no detailed comment is ruled out before screening, whatever the agent says',()=>{
  const list=[
    {number:688,title:'nvidia',body:'',assignees:[]},
    {number:5,title:'Template only',body:'<!-- Describe the bug -->\n',assignees:[]},
    {number:6,title:'Blank body, detailed comment',body:'',comments:[{body:'Running scan on a symlinked skill dir crashes with ENOENT on main.'}],assignees:[]},
    {number:7,title:'Real report',body:'The scanner crashes on symlinked directories.',assignees:[]},
    {number:8,title:'Body not read',assignees:[]}];
  const pool=issuePool(list,'me','o/r');
  assert.deepEqual(pool.blank.map(b=>b.number),[688,5]);
  assert.deepEqual(pool.candidates.map(c=>c.number),[8,7,6]);
  const agent={summary:'',accessGaps:[],skills:[],issues:[{url:'https://github.com/o/r/issues/688',number:688,title:'nvidia',status:'needs-assessment',reason:'Needs research',brief:{explain:'x',checklist:['a'],questions:[]}}]};
  const out=withBlank(agent,pool.blank,'o/r');
  assert.deepEqual(out.issues.map(i=>[i.number,i.status]),[[688,'blocked'],[5,'blocked']]);
  assert.equal(out.issues[0].reason,BLANK_REASON);assert.equal(out.issues[0].brief,undefined);
  assert.equal(out.issues[1].url,'https://github.com/o/r/issues/5');
});

test('a linked file that 404s in a readable repository is a stale link, not an access gap',()=>{
  const spec={issueTask:'discover',readOnly:true,scope:[{repo:'o/r'}],prs:[],issueUrls:[]};
  const text=commandPrompt(spec,'/r');
  assert.match(text,/GitHub also answers 404 for private repositories/);
  assert.match(text,/Stale link: <url>/);
});

test('a fresh triage leaves out issues an earlier triage screened, unless they changed since',()=>{
 const body='A detailed description of the problem with steps to reproduce it.';
 const list=[{number:1,title:'Same',body,updatedAt:'2026-10-18T10:00:00Z'},{number:2,title:'Commented on',body,updatedAt:'2026-10-18T12:00:00Z'},{number:3,title:'New',body,updatedAt:'2026-10-18T12:00:00Z'}];
 const pool=issuePool(list,'me','o/r',[{number:1,at:'2026-10-18T11:00:00Z'},{number:2,at:'2026-10-18T11:00:00Z'}]);
 assert.deepEqual(pool.candidates.map(c=>c.number),[3,2],'a changed issue is screened again with the new ones');
 assert.equal(pool.checkedBefore,1);
 assert.deepEqual(issuePool(list,'me','o/r',[1,2]).candidates.map(c=>c.number),[3],'a continued triage never rescreens');
});

test('an issue screened before comes back once the open PR that blocked it has closed', ()=>{
  const at='2026-11-16T21:30:00Z',issue=n=>({number:n,title:`#${n}`,body:'A real description of the problem.',createdAt:'2026-11-01T00:00:00Z',updatedAt:'2026-11-10T00:00:00Z',assignees:[],labels:[]});
  const list=[issue(14163),issue(14207),issue(14203)];
  const checked=[{number:14163,at,waitsOn:[14253]},{number:14207,at,waitsOn:[14218]},{number:14203,at}];
  const pool=issuePool(list,'me','o/r',checked,[{number:14218,author:{login:'other'},closingIssuesReferences:[]}]);
  assert.deepEqual(pool.candidates.map(c=>c.number),[14163],'#14253 closed, so #14163 is screened again; #14218 is still open');
  assert.equal(pool.checkedBefore,2);
});

test('a dropped issue stays out even when the PR that blocked it has closed', ()=>{
  const issue={number:14163,title:'x',body:'A real description of the problem.',createdAt:'2026-11-01T00:00:00Z',updatedAt:'2026-11-10T00:00:00Z',assignees:[],labels:[]};
  const pool=issuePool([issue],'me','o/r',[{number:14163,at:'2026-11-16T21:30:00Z',waitsOn:[14253]},14163],[]);
  assert.deepEqual(pool.candidates,[]);
});

test('sub-issues of epics the line merged PRs into lately are screened first, and again once the epic moves on',()=>{
  const merged=[{mergedAt:'2026-12-06T00:00:00Z',closingIssuesReferences:[{number:5}]},{mergedAt:'2026-12-07T00:00:00Z',closingIssuesReferences:[{number:6},{number:7}]}];
  const epics=trendEpics(merged,{5:{number:100},6:{number:100},7:null});
  assert.deepEqual(epics,[{number:100,merged:2,at:Date.parse('2026-12-07T00:00:00Z')}]);
  const trend=new Map([[8,{epic:100,merged:2,at:epics[0].at}]]),at=d=>`2026-12-0${d}T00:00:00Z`;
  const list=[{number:9,createdAt:at(5),updatedAt:at(5),assignees:[]},{number:8,createdAt:at(1),updatedAt:at(1),assignees:[]}];
  const pool=issuePool(list,'me','o/r',[{number:8,at:at(2)}],[],trend);
  assert.deepEqual(pool.candidates.map(c=>c.number),[8,9],'the epic merged after the verdict, so #8 is screened again, and first');
  assert.deepEqual(pool.candidates[0].trend,{epic:100,merged:2});
  assert.match(poolPrompt(pool),/#8 \(epic #100 merged 2 PRs in the last 14 days\)/);
  assert.match(poolPrompt(pool),/first the 1 sub-issues of epics this line merged PRs into/);
  assert.deepEqual(issuePool(list,'me','o/r',[{number:8,at:at(8)}],[],trend).candidates.map(c=>c.number),[9],'a verdict after the last merge stands');
});
