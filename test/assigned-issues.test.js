// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {assignedQuery,normalizeAssigned,withIssuePRs,mainPR,assignedStatus,mentionedRefs,refsQuery,onLine,refIssues} from '../public/assigned-issues.js';

const pr=(number,o={})=>({number,title:`PR ${number}`,url:`https://github.com/o/r/pull/${number}`,state:'OPEN',isDraft:false,mergedAt:null,updatedAt:'2026-10-05T00:00:00Z',author:{login:'me'},reviewDecision:null,repository:{nameWithOwner:'o/r'},commits:{nodes:[{commit:{statusCheckRollup:{state:'SUCCESS'}}}]},...o});
const issue=(number,prs=[])=>({number,title:`Issue ${number}`,url:`https://github.com/o/r/issues/${number}`,updatedAt:'2026-10-06T00:00:00Z',repository:{nameWithOwner:'o/r'},labels:{nodes:[{name:'bug'}]},closedByPullRequestsReferences:{nodes:prs}});

test('the query asks only for open issues assigned to you in the scoped repositories',()=>{
 const q=assignedQuery(['NVIDIA/NemoClaw','o/r'],'me');
 assert.match(q,/repo:NVIDIA\/NemoClaw repo:o\/r is:issue is:open assignee:me/);
 assert.match(q,/closedByPullRequestsReferences\(first:6,includeClosedPrs:true\)/,'merged and closed PRs are included so a fixed issue says so');
});

test('each issue shows its most telling PR and where it stands',()=>{
 const {items,total}=normalizeAssigned({search:{issueCount:9,nodes:[
  issue(1),
  issue(2,[pr(20,{state:'CLOSED'}),pr(21,{updatedAt:'2026-10-01T00:00:00Z'})]),
  issue(3,[pr(30,{mergedAt:'2026-10-02T00:00:00Z',state:'MERGED'})]),
  issue(4,[pr(40,{isDraft:true})]),
  issue(5,[pr(50,{reviewDecision:'CHANGES_REQUESTED',commits:{nodes:[{commit:{statusCheckRollup:{state:'PENDING'}}}]}})]),
  issue(6,[pr(60,{commits:{nodes:[{commit:{statusCheckRollup:{state:'FAILURE'}}}]}})]),
  issue(7,[pr(70,{reviewDecision:'APPROVED'})]),
  issue(8,[pr(80)]),
  null]}});
 assert.equal(total,9);assert.equal(items.length,8);
 assert.equal(mainPR(items[1]).number,21,'an open PR beats a newer closed one');
 assert.deepEqual(items.map(i=>assignedStatus(i).key),['no-pr','review','merged','draft','changes','ci-failed','approved','review']);
 assert.equal(assignedStatus(items[0]).label,'No PR yet');
 assert.equal(assignedStatus(items[4]).label,'Changes requested','a requested change outranks running checks');
 assert.equal(assignedStatus(items[2]).label,'PR merged, issue still open');
 assert.equal(assignedStatus({prs:[{state:'CLOSED',url:'x'}]}).key,'closed');
});

test('the Workspace has an Issues tab served by its own endpoint',async()=>{
 const [app,server]=await Promise.all(['../public/app.js','../server.js'].map(p=>readFile(new URL(p,import.meta.url),'utf8')));
 assert.match(app,/\['assigned','inbox','Issues'/);
 assert.match(app,/\/api\/issues\/assigned\?project=/);
 assert.match(server,/url\.pathname==='\/api\/issues\/assigned'/);
 assert.match(server,/'\/assigned-issues\.js':'assigned-issues\.js'/,'the page module is served');
});

test('your PRs that only mention an issue count, and a PR shared by sibling issues goes to the one it alone mentions',()=>{
 const P=(number,author='me',extra={})=>({number,title:`pr ${number}`,url:`https://github.com/NVIDIA/NemoClaw/pull/${number}`,state:'OPEN',isDraft:true,author:{login:author},repository:{nameWithOwner:'NVIDIA/NemoClaw'},...extra});
 const I=(number,refs)=>({number,title:`slice ${number}`,url:`https://github.com/NVIDIA/NemoClaw/issues/${number}`,repository:{nameWithOwner:'NVIDIA/NemoClaw'},labels:{nodes:[]},closedByPullRequestsReferences:{nodes:[]},timelineItems:{nodes:refs.map(source=>({source}))}});
 const {items}=normalizeAssigned({search:{nodes:[I(12589,[P(12593),{},P(12648)]),I(12636,[P(12648),P(12700,'someone')])]}},{login:'me'});
 const [slice2,slice3]=items;
 assert.equal(mainPR(slice2).number,12593,'the PR mentioning only slice 2 wins over the slice 3 PR that also mentions it');
 assert.equal(mainPR(slice3).number,12648);
 assert.ok(mainPR(slice3).mentioned);
 assert.ok(!slice3.prs.some(p=>p.number===12700),'another author mentioning the issue is not your PR for it');
 assert.equal(assignedStatus(slice2).label,'Draft PR');
 assert.equal(normalizeAssigned({search:{nodes:[I(1,[P(2)])]}}).items[0].prs.length,0,'without a login no mention counts');
});

test('your PRs in the same line are read with the assigned issues',()=>{
 const q=assignedQuery(['o/r'],'me','label:v1','base:v1');
 assert.match(q,/repo:o\/r label:v1 is:issue is:open assignee:me/);
 assert.match(q,/mine:search\(query:"repo:o\/r base:v1 is:pr author:me sort:updated-desc"/);
 assert.match(q,/closingIssuesReferences\(first:6\)/);
 assert.match(q,/mine:search[^]*PullRequest\{number title url state/,'each PR comes with what its row shows');
});

test('issues your open or merged PRs close or mention, in scope and not already listed',()=>{
 const mine={nodes:[
  {state:'MERGED',mergedAt:'x',repository:{nameWithOwner:'o/r'},body:'Part of #12. See https://github.com/o/r/issues/13 and https://github.com/x/y/issues/14. Ref &#15; a/b#16',closingIssuesReferences:{nodes:[{number:11,repository:{nameWithOwner:'o/r'}}]}},
  {state:'OPEN',repository:{nameWithOwner:'o/r'},body:'Follows #12 and #17',closingIssuesReferences:{nodes:[]}},
  {state:'CLOSED',mergedAt:null,repository:{nameWithOwner:'o/r'},body:'#18',closingIssuesReferences:{nodes:[]}},
 ]};
 assert.deepEqual(mentionedRefs({mine},['O/R'],['https://github.com/o/r/issues/17']).map(r=>r.number),[11,12,13]);
 const q=refsQuery([{repo:'o/r',number:12},{repo:'o/r',number:13}]);
 assert.match(q,/r0:repository\(owner:"o",name:"r"\)\{i12:issueOrPullRequest\(number:12\)\{\.\.\. on Issue\{number/);
 assert.match(q,/i13:issueOrPullRequest\(number:13\)/);
});

test('mentioned issues follow the project line labels and must be open',()=>{
 assert.equal(onLine(['v1','docs'],'label:v1'),true);
 assert.equal(onLine(['docs'],'label:v1'),false);
 assert.equal(onLine(['V1'],'-label:v1'),false);
 assert.equal(onLine(['docs'],'-label:v1 -label:"v 2"'),true);
 assert.equal(onLine(['v 2'],'-label:"v 2"'),false);
 const I=(n,state,labels)=>({number:n,state,url:`https://github.com/o/r/issues/${n}`,labels:{nodes:labels.map(name=>({name}))}});
 const kept=refIssues({r0:{i1:I(1,'OPEN',['v1']),i2:I(2,'CLOSED',['v1']),i3:I(3,'OPEN',[]),i4:{},i5:null}},'label:v1',[{repo:'O/R',number:1,via:{number:9}}]);
 assert.deepEqual(kept.map(i=>[i.number,i.via?.number]),[[1,9]]);
});

test('issues from your PRs join the list after assigned ones and say they are not assigned',()=>{
 const {items,total}=normalizeAssigned({search:{issueCount:1,nodes:[issue(1)]}},{login:'me',extra:[issue(1),issue(2,[pr(3,{state:'MERGED',mergedAt:'x'})]),{...issue(4),via:pr(5)}]});
 assert.deepEqual(items.map(i=>[i.number,i.assigned]),[[1,undefined],[2,false],[4,false]]);
 assert.equal(total,3);
 assert.equal(mainPR(items[1]).number,3);
 assert.deepEqual(items[2].prs.map(p=>[p.number,p.mentioned]),[[5,true]],'the PR that named it shows even when its history is too long to reach');
});

test('assigned issues match Fixes references when both GitHub link fields are empty',()=>{
 const mine=pr(42,{body:'Fixes #8',closingIssuesReferences:{nodes:[]}});
 const {items}=normalizeAssigned({search:{nodes:[issue(8),issue(9)]},mine:{nodes:[mine]}},{login:'me'});
 assert.equal(mainPR(items[0]).number,42);
 assert.equal(mainPR(items[0]).mentioned,undefined);
 const tracked={...pr(43),repo:'o/r',body:'Fixes #9',closingIssuesReferences:[]};
 const merged=withIssuePRs(items,[{...mine,repo:'o/r'},tracked],'ME');
 assert.deepEqual(merged.map(i=>i.prs.length),[1,1]);
 assert.equal(mainPR(merged[1]).number,43);
 assert.equal(items[1].prs.length,0);
 for(const patch of [{repo:'different/project'},{author:{login:'someone'}},{state:'CLOSED'},{body:'<!-- Fixes #9 -->'}])
  assert.equal(withIssuePRs(items,[{...tracked,...patch}],'me'),items);
});

test('Issues table separates issue, description, PR and live status with and without a PR',async()=>{
 const source=await readFile(new URL('../public/app.js',import.meta.url),'utf8');
 const {items}=normalizeAssigned({search:{nodes:[issue(8,[pr(42)]),issue(9)]}},{login:'me'});
 const deps={assignedStatus,state:{prs:[{id:'tracked',url:pr(42).url,state:'OPEN'}]},workflowOf:()=>({label:'Testing',tone:'purple'}),
  esc:String,assigned:new Map(),receiptScope:()=>'',icon:()=>'',relative:()=>'',badge:label=>label,projectNameByRepo:()=> 'Example'};
 const table=Function(...Object.keys(deps),source.slice(source.indexOf('function assignedRowStatus('),source.indexOf('function assignedWorkspace('))+'return assignedTable;')(...Object.values(deps));
 const html=table(items,true);
 assert.deepEqual([...html.matchAll(/<th scope="col">([^<]+)/g)].map(m=>m[1]),['Issue','Description','PR','PR status']);
 const rows=html.split('<tbody>')[1].split('</tbody>')[0].match(/<tr>[\s\S]*?<\/tr>/g);
 assert.equal(rows.length,2);
 assert.match(rows[0],/scope="row"[\s\S]*#8[\s\S]*Issue 8[\s\S]*Example[\s\S]*#42[\s\S]*Testing[\s\S]*data-do="prDetail"/);
 assert.match(rows[1],/#9[\s\S]*No PR yet/);
 assert.doesNotMatch(rows[1],/prDetail/);
 assert.doesNotMatch(table(items,false),/Example/);
});
