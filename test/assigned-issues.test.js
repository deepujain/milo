import test from 'node:test';import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {assignedQuery,normalizeAssigned,mainPR,assignedStatus} from '../public/assigned-issues.js';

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
