// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parseLaps,lapRuns,lapsQuery,lapChecksQuery,lapStations,rabbitVerdict,bursts,lapSpans,LAP_COMMITS,LAP_GAP_MS} from '../lib/laps.js';

const since='2026-10-12T23:00:00Z';
const commit=(oid,at,{ci=null,parents=1}={})=>({commit:{oid,messageHeadline:`commit ${oid}`,committedDate:at,parents:{totalCount:parents},statusCheckRollup:ci?{state:ci}:null}});

test('a push is a commit CI ran on; carried commits and older pushes are left out', () => {
  const node={headRefOid:'h4',commits:{nodes:[commit('h0','2026-10-12T20:00:00Z',{ci:'SUCCESS'}),commit('h1','2026-10-13T01:00:00Z',{ci:'FAILURE'}),
    commit('c2','2026-10-13T02:00:00Z'),commit('h3','2026-10-13T02:00:05Z',{ci:'SUCCESS',parents:2}),commit('h4','2026-10-13T03:00:00Z')]}};
  const {laps,incomplete}=parseLaps(node,since);
  assert.deepEqual(laps.map(l=>[l.oid,l.ci,l.merge]),[['h1','FAILURE',false],['h3','SUCCESS',true],['h4',null,false]],'the head counts before its checks report');
  assert.equal(incomplete,false);
  const full={headRefOid:'x',commits:{nodes:Array.from({length:LAP_COMMITS},(_,i)=>commit(`n${i}`,'2026-10-13T05:00:00Z',{ci:'SUCCESS'}))}};
  assert.equal(parseLaps(full,since).incomplete,true,'a full page inside the window may not reach its start');
  assert.match(lapsQuery({repo:'NVIDIA/NemoClaw',number:12889}),/commits\(last:60\)\{totalCount nodes\{commit\{oid messageHeadline committedDate parents\{totalCount\} author\{user\{login\} name\} statusCheckRollup\{state\}/);
  assert.match(lapChecksQuery('NVIDIA/NemoClaw',['a1','b2']),/c0:object\(oid:"a1"\)\{\.\.\. on Commit\{statusCheckRollup\{contexts\(first:100\).* c1:object\(oid:"b2"\)/);
});

test('gate rounds count the heads a review gate ran on; E2E counts dispatched runs that name the PR', () => {
  const sha=n=>String(n).repeat(40).slice(0,40);
  const runs=[
    {event:'workflow_run',name:`Advisor after CI PR #12889 head ${sha(1)} base ${sha(9)} gate true`,status:'completed',conclusion:'success'},
    {event:'workflow_run',name:`Advisor after CI PR #12889 head ${sha(1)} base ${sha(9)} gate true`,status:'completed',conclusion:'failure'},
    {event:'workflow_run',name:`Advisor after CI PR #12889 head ${sha(2)} base ${sha(9)} gate false`,status:'completed',conclusion:'skipped'},
    {event:'workflow_run',name:`Advisor after CI PR #128890 head ${sha(3)} base ${sha(9)} gate true`,status:'completed',conclusion:'success'},
    {event:'workflow_dispatch',display_title:'E2E for PR #12889',status:'completed',conclusion:'failure'},
    {event:'workflow_dispatch',display_title:'E2E (#12889)',status:'in_progress',conclusion:null},
    {event:'workflow_dispatch',display_title:'E2E for PR #12890',status:'completed',conclusion:'success'}];
  const r=lapRuns(runs,{number:12889});
  const {spans,...gates}=r.gates;
  assert.deepEqual(gates,{runs:2,passed:1,failed:1,running:0,heads:1,byHead:{[sha(1)]:'failed'}},'skipped passes and other PRs do not count');
  assert.equal(spans[sha(1)].length,1,'the head\'s gate runs draw on the timeline');
  assert.deepEqual(r.e2e,{runs:2,passed:0,failed:1,running:1,latest:null});
});

test('E2E dispatched after the head was committed is the head E2E; CodeRabbit fails a push that left findings', () => {
  const e2e=(at,status,conclusion)=>({event:'workflow_dispatch',display_title:'E2E PR #7',created_at:at,status,conclusion});
  const runs=[e2e('2026-10-13T01:00:00Z','completed','success'),e2e('2026-10-13T03:00:00Z','completed','failure'),e2e('2026-10-13T03:30:00Z','in_progress',null)];
  assert.equal(lapRuns(runs,{number:7},'2026-10-13T02:00:00Z').e2e.latest,'failed');
  assert.equal(lapRuns(runs.slice(0,1),{number:7},'2026-10-13T02:00:00Z').e2e.latest,null,'runs before the head do not count for it');
  assert.equal(rabbitVerdict('passed',3),'failed');
  assert.equal(rabbitVerdict('passed',0),'passed');
  assert.equal(rabbitVerdict(null,0),'passed','a review with no findings passes even without a status');
  assert.equal(rabbitVerdict('running',null),'running');
  assert.equal(rabbitVerdict(null,null),null);
  assert.equal(rabbitVerdict('success',0,0,2),'partial','open minor threads are advice, as on the station');
  {const minor='<!-- coderabbit-ai-generated:v1 -->\n\n**<picture><img alt=""></picture> Minor** · **Docs** · **Quick win**\n\n**Fix the link.**';
  const minorPr={headRefOid:'h1',commits:{nodes:[{commit:{oid:'h1',committedDate:'2026-10-13T01:00:00Z',statusCheckRollup:{state:'SUCCESS'}}}]},reviews:{nodes:[]},
   reviewThreads:{nodes:[{isResolved:false,comments:{nodes:[{author:{login:'coderabbitai'},originalCommit:{oid:'h1'},body:minor}]}},{isResolved:false,comments:{nodes:[{author:{login:'coderabbitai'},originalCommit:{oid:'h1'},body:minor.replace(' Minor**',' Major**')}]}}]}};
  const [lap]=parseLaps(minorPr,'2026-10-12T00:00:00Z').laps;
  assert.deepEqual([lap.findings,lap.open,lap.advice],[1,1,1],'a minor thread is advice, a major one a finding');}
  assert.equal(rabbitVerdict('passed',3,0),'resolved','findings all answered and closed on GitHub are resolved, not failed');
  assert.equal(rabbitVerdict('passed',3,1),'failed','one still open fails the push');
  const closed=(open,resolved)=>({headRefOid:'h2',commits:{nodes:[commit('h2','2026-10-13T06:00:00Z',{ci:'SUCCESS'})]},reviewThreads:{nodes:[...Array(open).fill({isResolved:false}),...Array(resolved).fill({isResolved:true})].map(t=>({...t,comments:{nodes:[{author:{login:'coderabbitai'},originalCommit:{oid:'h2'}}]}}))}});
  assert.deepEqual([parseLaps(closed(0,3),since).laps[0]].map(l=>[l.findings,l.open]),[[3,0]]);
  assert.deepEqual([parseLaps(closed(1,2),since).laps[0]].map(l=>[l.findings,l.open]),[[3,1]]);
  assert.match(lapsQuery({repo:'NVIDIA/NemoClaw',number:12889}),/reviewThreads\(last:100\)\{nodes\{isResolved comments/);
  const thread=login=>({comments:{nodes:[{author:{login},originalCommit:{oid:'h1'}}]}});
  const node={headRefOid:'h1',commits:{nodes:[commit('h1','2026-10-13T05:00:00Z',{ci:'SUCCESS'})]},reviews:{nodes:[{author:{login:'coderabbitai'},commit:{oid:'h1'}}]},reviewThreads:{nodes:[thread('coderabbitai'),thread('coderabbitai'),thread('someone')]}};
  assert.equal(parseLaps(node,since).laps[0].findings,2,'only threads CodeRabbit started count');
  assert.equal(lapStations([{__typename:'StatusContext',context:'CodeRabbit',state:'SUCCESS',description:'Review paused'}]).rabbit,null,'a paused review is not run');
});

test('a head takes its latest run of each gate workflow: a newer pass replaces a failure, a running gate shows as running', () => {
  const sha=n=>String(n).repeat(40).slice(0,40),gate=(h,wf,at,status,conclusion)=>({event:'workflow_run',workflow_id:wf,created_at:at,name:`Advisor after CI PR #7 head ${sha(h)} gate true`,status,conclusion});
  const r=lapRuns([gate(1,10,'2026-10-13T01:00:00Z','completed','failure'),gate(1,10,'2026-10-13T02:00:00Z','completed','success'),
    gate(2,10,'2026-10-13T01:00:00Z','completed','success'),gate(2,11,'2026-10-13T01:05:00Z','in_progress',null)],{number:7});
  assert.deepEqual(r.gates.byHead,{[sha(1)]:'passed',[sha(2)]:'running'});
});

test('a push splits its checks into the CI, Images and CodeRabbit stations', () => {
  const run=(name,conclusion,status='COMPLETED',workflow='CI')=>({__typename:'CheckRun',name,conclusion,status,checkSuite:{workflowRun:{workflow:{name:workflow}}}});
  assert.deepEqual(lapStations([run('cli-test-shards (1)','SUCCESS'),run('build-sandbox-images','FAILURE','COMPLETED','Images / Build, Test, and Publish Managed Images'),
    {__typename:'StatusContext',context:'CodeRabbit',state:'PENDING'}]),{ci:'passed',images:'failed',rabbit:'running'});
  assert.deepEqual(lapStations([run('static-checks',null,'IN_PROGRESS'),run('lint','SKIPPED')]),{ci:'running',images:null,rabbit:null},'a station with no checks is not run');
  assert.deepEqual(lapStations([]),{ci:null,images:null,rabbit:null});
  // A cancelled run that was rerun and passed has not failed the push.
  assert.equal(lapStations([{...run('commit-lint','CANCELLED','COMPLETED','Governance'),startedAt:'2026-10-19T04:46:45Z'},{...run('commit-lint','SUCCESS','COMPLETED','Governance'),startedAt:'2026-10-19T04:47:23Z'}]).ci,'passed');
  assert.equal(lapStations([{__typename:'StatusContext',context:'CodeRabbit',state:'SUCCESS',description:'Review skipped: draft pull request'}]).rabbit,null,'a skipped draft review is not run');
});

test('every page of a busy head\'s checks is read', async () => {
  assert.match(lapChecksQuery('NVIDIA/NemoClaw',['a1','b2'],['','cur']),/c1:object\(oid:"b2"\)\{\.\.\. on Commit\{statusCheckRollup\{contexts\(first:100,after:"cur"\)\{pageInfo\{hasNextPage endCursor\}/);
  const {fetchLaps}=await import('../lib/laps.js'),now=Date.parse('2026-10-19T08:00:00Z'),oid='f'.repeat(40);
  const ctx=(name,conclusion)=>({__typename:'CheckRun',name,status:'COMPLETED',conclusion,startedAt:'2026-10-19T07:01:00Z',completedAt:'2026-10-19T07:09:00Z',checkSuite:{workflowRun:{workflow:{name:'CI'}}}});
  const gh=async args=>{const q=args.find(a=>String(a).startsWith('query='))||'';
    if(/headRefOid /.test(q))return JSON.stringify({data:{repository:{pullRequest:{headRefOid:oid,commits:{nodes:[{commit:{oid,committedDate:'2026-10-19T07:00:00Z',parents:{totalCount:1},statusCheckRollup:{state:'SUCCESS'}}}]},reviews:{nodes:[]},reviewThreads:{nodes:[]},createdAt:'2026-10-19T06:00:00Z',isDraft:false,timelineItems:{nodes:[{__typename:'ReadyForReviewEvent',createdAt:'2026-10-19T07:20:00Z'}]}}}}});
    if(/after:"p2"/.test(q))return JSON.stringify({data:{repository:{c0:{statusCheckRollup:{contexts:{pageInfo:{hasNextPage:false},nodes:[{__typename:'StatusContext',context:'CodeRabbit',state:'SUCCESS',description:'Review completed'}]}}}}}});
    if(/statusCheckRollup\{contexts/.test(q))return JSON.stringify({data:{repository:{c0:{statusCheckRollup:{contexts:{pageInfo:{hasNextPage:true,endCursor:'p2'},nodes:[ctx('unit','SUCCESS')]}}}}}});
    return JSON.stringify({workflow_runs:[{event:'workflow_dispatch',name:'E2E PR #9 (x)',display_title:'E2E PR #9 (x)',id:1,status:'in_progress',created_at:'2026-10-19T07:30:00Z'}],total_count:1});};
  const d=await fetchLaps({repo:'NVIDIA/NemoClaw',number:9,evidence:{}},async args=>/\/jobs\?/.test(args[1]||'')?JSON.stringify({jobs:[]}):gh(args),now);
  assert.equal(d.laps[0].stations.rabbit,'passed','CodeRabbit on the second page counts');
  assert.equal(d.laps[0].e2e.verdict,'running','a dispatched run that has not reached its jobs is running');
  assert.deepEqual(d.laps[0].spans.ci,[{from:'2026-10-19T07:01:00Z',to:'2026-10-19T07:09:00Z'}],'the timeline draws CI where it ran');
  assert.deepEqual(d.laps[0].spans.e2e,[{from:'2026-10-19T07:30:00Z',to:null,suite:true}],'a running dispatched E2E run is open-ended and marked as the suite');
  assert.deepEqual(d.draft,{createdAt:'2026-10-19T06:00:00Z',isDraft:false,events:[{at:'2026-10-19T07:20:00Z',draft:false}]});
  const merged={repo:'NVIDIA/NemoClaw',number:9,evidence:{},state:'MERGED',mergedAt:'2026-10-19T08:00:00Z'},stub=async args=>/\/jobs\?/.test(args[1]||'')?JSON.stringify({jobs:[]}):gh(args);
  const later=await fetchLaps(merged,stub,now+7*864e5);
  assert.equal(later.since,d.since,'a merged PR is read back from its merge, not from today');
  assert.equal(later.laps.length,1,'its pushes stay on the timeline after the window would have moved past them');
  const long=await fetchLaps({...merged,createdAt:'2026-10-16T08:00:00Z'},stub,now);
  assert.equal(long.since,'2026-10-16T08:00:00.000Z','a landed PR that lived three days is read from when it opened');
  const old=await fetchLaps({...merged,createdAt:'2026-09-01T00:00:00Z'},stub,now);
  assert.equal(old.since,'2026-10-12T08:00:00.000Z','up to a week back');
});

test('a landed PR\'s timeline stops at its landing and says how long it took', async () => {
  const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
  assert.match(app,/const now=done\?endAt:Date\.now\(\)/);
  assert.match(app,/t1=Math\.max\(now,\.\.\.rows\.map\(r=>r\.to\),t0\+36e5\)\+\(done\?TL_AFTER:TL_AHEAD\)/,'a landed PR shows 15 minutes past its landing, or past the Self-improve after it, not the hour ahead');
  assert.match(app,/if\(done&&!pr\.issue\)rows\.push\(\.\.\.runsForPR\(pr\)\.filter\(r=>r\.kind==='command'&&!prWork\(r\)/,'Self-improve after landing gets its own rows');
  assert.match(app,/Landed in <b>\$\{tlDur\(endAt-began\)\}<\/b>/);
  assert.match(app,/const since=Math\.min\(Date\.parse\(d\.since\|\|0\)\|\|0,done&&Number\.isFinite\(began\)\?began:Infinity\)/,'a landed PR starts where its issue work started');
  assert.match(app,/const tlHome=id=>tlLanded\.has\(id\)\?\{z:1,left:0,follow:true\}/,'and opens fitted, start to landing');
  assert.match(app,/const keep=done\?TL_LANDED:TL_SHOWN,/,'on its last two rounds');assert.match(app,/const fitRows=done\?\[\.\.\.shown\]\.reverse\(\):rows;/,'its clock fits the rounds it shows');
  assert.match(app,/const vis=Math\.max\(1,done\?shown\.length:/,'and so do the Rounds view columns');
  assert.match(app,/\)\)\)\)-\(done\?TL_AFTER:TL_LEAD\),t1=/,'15 minutes before its start as after its landing, and 10 minutes of lead-in on an open PR');
  assert.match(app,/a=r\.from-Math\.min\(TL_LEAD,Math\.max\(6e4,\(fold\(r,b\)-r\.from\)\*\.05\)\)/,'each round in the Rounds view opens with a short lead-in');
  assert.match(app,/\.filter\(s=>s&&!\(done&&s\.a>=endAt\)\)\.map\(s=>done&&s\.b>endAt\?\{\.\.\.s,b:endAt\}:s\)/,'a job GitHub runs because the PR merged is not part of its journey');
});

test('timeline spans merge runs close together and keep long gaps as separate bursts', () => {
  const t=m=>new Date(Date.parse('2026-10-19T06:00:00Z')+m*60000).toISOString();
  assert.equal(LAP_GAP_MS,10*60000);
  assert.deepEqual(bursts([{from:t(30),to:t(40)},{from:t(0),to:t(20)},{from:t(25),to:t(28)},{from:t(260),to:t(270)}]),
    [{from:t(0),to:t(40)},{from:t(260),to:t(270)}],'a CI rerun hours later is its own burst, so the idle hours between show');
  assert.deepEqual(bursts([{from:t(0),to:null},{from:t(90),to:t(95)}]),[{from:t(0),to:null}],'an open run absorbs what follows it');
  const run=(name,status,conclusion,from,to)=>({__typename:'CheckRun',name,status,conclusion,startedAt:from,completedAt:to,checkSuite:{workflowRun:{workflow:{name:'CI'}}}});
  const s=lapSpans([run('unit','COMPLETED','SUCCESS',t(0),t(8)),run('lint','IN_PROGRESS',null,t(5),null),run('skip','COMPLETED','SKIPPED',t(0),t(0)),
    {__typename:'StatusContext',context:'CodeRabbit',state:'SUCCESS',description:'Review completed',createdAt:t(12)}]);
  assert.deepEqual(s.ci,[{from:t(0),to:null}],'a running check leaves CI open');
  assert.deepEqual(s.rabbit,[{from:t(12),to:t(12)}],'a status with no duration is a point in time');
  assert.equal(s.images,null,'a station with nothing run draws nothing');
  const linked=(name,conclusion,from,job)=>({__typename:'CheckRun',name,status:'COMPLETED',conclusion,startedAt:from,completedAt:from,detailsUrl:`https://github.com/o/r/actions/runs/1/job/${job}`,checkSuite:{workflowRun:{url:'https://github.com/o/r/actions/runs/1',workflow:{name:'CI'}}}});
  assert.equal(lapSpans([linked('unit','SUCCESS',t(0),7),linked('lint','SUCCESS',t(1),8)]).ci[0].url,'https://github.com/o/r/actions/runs/1','a green burst opens its workflow run');
  assert.equal(lapSpans([linked('unit','SUCCESS',t(0),7),linked('checks','FAILURE',t(1),9)]).ci[0].url,'https://github.com/o/r/actions/runs/1/job/9','a failed burst opens the failed job');
  assert.equal(bursts([{from:t(0),to:t(2),url:'a',fail:false},{from:t(1),to:t(3),url:'b',fail:true},{from:t(2),to:t(4),url:'c',fail:true}])[0].url,'b','the first failure wins the link');
});

test('each push names the author of the commit it ends at, for the yours, teammates and main split', async () => {
  const node={headRefOid:'h2',commits:{nodes:[
    {commit:{oid:'h1',messageHeadline:'fix',committedDate:'2026-10-13T01:00:00Z',parents:{totalCount:1},author:{user:{login:'monalisa'},name:'Octo Cat'},statusCheckRollup:{state:'SUCCESS'}}},
    {commit:{oid:'h2',messageHeadline:'Merge main',committedDate:'2026-10-13T02:00:00Z',parents:{totalCount:2},author:{user:null,name:'github-actions[bot]'},statusCheckRollup:{state:'PENDING'}}}]}};
  assert.deepEqual(parseLaps(node,since).laps.map(l=>[l.by,l.merge]),[['monalisa',false],['github-actions[bot]',true]]);
  const {readFileSync}=await import('node:fs');
  const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
  assert.match(app,/<small>\$\{churnSplit\(d\.laps,connections\.github\?\.login\|\|pr\.author\?\.login\)\}<\/small>/,'the card says whose pushes moved the branch');
});

test('a push GitHub delivered late keeps its place before the newer pushes, and its late checks are marked', () => {
  const suite=(c,at)=>({commit:{...c.commit,checkSuites:{nodes:[{createdAt:at}]}}});
  const node={headRefOid:'h4',commits:{nodes:[
    suite(commit('h1','2026-10-13T01:00:00Z',{ci:'SUCCESS'}),'2026-10-13T01:05:00Z'),
    suite(commit('h2','2026-10-13T02:00:00Z',{ci:'SUCCESS'}),'2026-10-13T04:20:00Z'),
    suite(commit('h3','2026-10-13T03:00:00Z',{ci:'SUCCESS'}),'2026-10-13T04:10:00Z'),
    suite(commit('h4','2026-10-13T04:30:00Z',{ci:'PENDING'}),'2026-10-13T04:35:00Z')]}};
  assert.deepEqual(parseLaps(node,since).laps.map(l=>[l.oid,l.at,Boolean(l.late)]),[
    ['h1','2026-10-13T01:05:00Z',false],['h2','2026-10-13T02:00:00Z',true],['h3','2026-10-13T04:10:00Z',false],['h4','2026-10-13T04:35:00Z',false]]);
  const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
  assert.match(app,/d\.laps\.map\(l=>l\.late\?\{\.\.\.l,stations:\{\},spans:\{\}\}/,'the timeline draws no checks for a late push');
});

test('a push has the CodeRabbit findings it started threads for, not the replies its reviews carried', () => {
  const rabbit={login:'coderabbitai'};
  const node={headRefOid:'h2',commits:{nodes:[commit('h1','2026-10-13T01:00:00Z',{ci:'SUCCESS'}),commit('h2','2026-10-13T02:00:00Z',{ci:'SUCCESS'}),commit('h3','2026-10-13T03:00:00Z',{ci:'SUCCESS'})]},
    reviews:{nodes:[{author:rabbit,commit:{oid:'h1'}},{author:rabbit,commit:{oid:'h2'}},{author:rabbit,commit:{oid:'h2'}}]},
    reviewThreads:{nodes:[{comments:{nodes:[{author:rabbit,originalCommit:{oid:'h2'}}]}},{comments:{nodes:[{author:rabbit,originalCommit:{oid:'h2'}}]}},{comments:{nodes:[{author:{login:'rsliter'},originalCommit:{oid:'h2'}}]}}]}};
  assert.deepEqual(parseLaps(node,since).laps.map(l=>[l.oid,l.findings]),[['h1',0],['h2',2],['h3',null]],'a clean review is zero findings; no review is unknown');
});

test('E2E passes a push only when every job the PR needs passed on it', async () => {
  const {e2eByPush}=await import('../lib/laps.js');
  const job=(name,conclusion,status='completed')=>({name,conclusion,status});
  const laps=[{oid:'a',at:'2026-10-13T01:00:00Z'},{oid:'b',at:'2026-10-13T05:00:00Z'},{oid:'c',at:'2026-10-13T09:00:00Z'},{oid:'d',at:'2026-10-13T12:00:00Z'}];
  const runs=[
    {created_at:'2026-10-13T02:00:00Z',conclusion:'success',jobs:[job('generate-matrix','success'),job('Brev Launchable','success'),job('Relevant E2E','success')]},
    {created_at:'2026-10-13T02:10:00Z',conclusion:'failure',jobs:[job('Inference lifecycle (docker)','failure'),job('Inference lifecycle (podman)','success'),job('Inference routes (docker)','skipped')]},
    {created_at:'2026-10-13T06:00:00Z',conclusion:'success',jobs:[job('Brev Launchable','success')]},
    {created_at:'2026-10-13T09:30:00Z',conclusion:'failure',jobs:[job('generate-matrix','failure'),job('Brev Launchable','skipped')]},
    {created_at:'2026-10-13T12:30:00Z',conclusion:'success',jobs:[job('Brev Launchable','success'),job('Inference lifecycle (docker)','success'),job('Inference lifecycle (podman)','success')]}];
  const {required,push}=e2eByPush(laps,runs);
  assert.deepEqual(required,['Brev Launchable','Inference lifecycle (docker)','Inference lifecycle (podman)'],'setup, summary and skipped jobs are not required');
  assert.deepEqual(laps.map(l=>l.e2e?.verdict),['failed','partial','failed','passed'],'one passed set is partial; setup failing before tests is a failed attempt');
  assert.deepEqual(push,{passed:1,failed:2,running:0,partial:1});
  // Jobs GitHub would not list: the run's own conclusion decides the push.
  const one=[{oid:'a',at:'2026-10-13T01:00:00Z'}],unread=c=>{const l=structuredClone(one);e2eByPush(l,[{created_at:'2026-10-13T02:00:00Z',status:'completed',conclusion:c}]);return l[0].e2e?.verdict??null;};
  assert.equal(unread('failure'),'failed');assert.equal(unread('success'),null,'a pass needs its jobs');
});

test('a failed dispatched E2E fails its push in every view, though the E2E checks on the push passed', async () => {
  const {e2eByPush,withDispatchedE2E}=await import('../lib/laps.js');
  const {roundFindings}=await import('../lib/round-findings.js');
  const job=(name,conclusion)=>({name,conclusion,status:'completed',html_url:`https://github.com/o/r/actions/runs/7/job/${name.length}`});
  const laps=[{oid:'a'.repeat(40),at:'2026-11-04T02:21:37Z',stations:{ci:'passed',images:'passed',rabbit:null,e2e:'passed'},fails:{ci:0,images:0,e2e:0},failed:[]},
    {oid:'b'.repeat(40),at:'2026-11-04T20:28:56Z',stations:{ci:'passed',images:'passed',rabbit:null,e2e:'passed'},fails:{ci:0,images:0,e2e:0},failed:[]}];
  e2eByPush(laps,[{created_at:'2026-11-04T03:28:12Z',conclusion:'failure',html_url:'https://github.com/o/r/actions/runs/7',jobs:[job('Inference routes (docker)','failure'),job('Inference routes (podman)','success')]},
    {created_at:'2026-11-04T21:00:00Z',conclusion:'success',jobs:[job('Inference routes (docker)','success'),job('Inference routes (podman)','success')]}]);
  laps.forEach(withDispatchedE2E);
  assert.equal(laps[0].stations.e2e,'failed','the station agrees with the dispatched E2E');
  assert.equal(laps[0].fails.e2e,1);
  assert.deepEqual(laps[0].failed,[{station:'e2e',name:'Inference routes (docker)',url:'https://github.com/o/r/actions/runs/7/job/25'}]);
  assert.deepEqual([laps[1].stations.e2e,laps[1].failed],['passed',[]],'a passing dispatched E2E changes nothing');
  const gh=async()=>JSON.stringify({data:{repository:{pullRequest:{reviewThreads:{nodes:[]}}}}});
  const {rounds}=await roundFindings({repo:'o/r',number:1},gh,{laps});
  assert.deepEqual(rounds.map(r=>r.state),['failed','passed'],'failures by round shows what the timeline shows');
  assert.deepEqual(rounds[0].findings.map(f=>[f.source,f.title]),[['E2E','Inference routes (docker)']]);
  const busy=[{oid:'c'.repeat(40),at:'2026-11-04T02:00:00Z',stations:{ci:'passed',e2e:'passed'},failed:[]}];
  e2eByPush(busy,[{created_at:'2026-11-04T02:10:00Z',status:'in_progress',jobs:[{name:'Inference routes (docker)',status:'in_progress'}]}]);withDispatchedE2E(busy[0]);
  assert.equal(busy[0].stations.e2e,'running','a dispatched E2E still running keeps the push from passing');
});

test('timeline rows are repair rounds with pushes and stops as events, and a new round shows nothing ahead of the orb', async () => {
  const app=await (await import('node:fs/promises')).readFile(new URL('../public/app.js',import.meta.url),'utf8');
  assert.match(app,/const stopOf=\(l,segs\)=>\{const k=\['ci','images','advisor','rabbit','e2e'\]\.find\(k=>\(k==='e2e'\?e2eOf\(l\):l\.stations\?\.\[k\]\)==='failed'\)/);
  assert.match(app,/\/\^Round \(\\d\+\) of \(\\d\+\): \(\?:resumed\|started\)\/\.exec\(String\(p\.text\|\|''\)\)/,'a resumed or started Goal round starts a row');
  assert.match(app,/runsForPR\(pr\)\.filter\(r=>r\.kind==='command'&&prWork\(r\)&&r\.startedAt&&\(r\.agentStartedAt\|\|r\.status==='running'\)/,'a run where no agent started gets no row');
  assert.match(app,/for\(const l of laps\)\{const t=Date\.parse\(l\.at\),segs=hostedOf\(l\),stop=stopOf\(l,segs\);within\(t\)\?\.pushes\.push/,'a push is an event in the round that made it');
  assert.match(app,/const ahead=station<trouble,keep=o=>ahead\?Object\.fromEntries\(Object\.entries\(o\|\|\{\}\)\.filter\(\(\[k\]\)=>Number\(k\)<=station\)\):o;/);
  assert.match(app,/loop:ahead\?null:loop,\.\.\.\(ahead&&\{round:pr\.headRefOid\}\)/);
});

test('each check on the timeline has its own color, and how it ended shows on top of it', () => {
  const css=readFileSync(new URL('../public/styles.css',import.meta.url),'utf8');
  const colors=['ci','images','advisor','rabbit','e2e'].map(k=>new RegExp(`\\.k-${k}\\{--tl-c:(#[0-9a-f]{6})`).exec(css)?.[1]);
  assert.ok(colors.every(Boolean));
  assert.equal(new Set(colors).size,5,'no two checks share a color');
  const hue=h=>{const [r,g,b]=[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)/255),mx=Math.max(r,g,b),d=mx-Math.min(r,g,b);
    const x=mx===r?((g-b)/d)%6:mx===g?(b-r)/d+2:(r-g)/d+4;return (x*60+360)%360;};
  assert.ok(colors.every(c=>{const h=hue(c);return h>15&&!(h>=90&&h<=165)&&h<345;}),'no check is green or red, so its color never reads as pass or fail');
  assert.match(css,/\.jl-tl-seg:is\(\.k-ci,\.k-images,\.k-advisor,\.k-rabbit,\.k-e2e\)\.tone-fail\{box-shadow:none\}/,'a failed check has no red glow');
  assert.doesNotMatch(css,/\.k-e2e\)\.tone-fail::after/,'no red on a failed bar: the stop line marks the failure');
});

test('the future is plain grey, marked only at the axis ticks', () => {
  const css=readFileSync(new URL('../public/styles.css',import.meta.url),'utf8'),app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
  const future=/\.jl-tl-future\{[^}]*\}/.exec(css)[0];
  assert.doesNotMatch(future,/repeating-linear-gradient/,'no stripes ahead of now');
  assert.match(app,/ticks\.filter\(t=>t>now\)\.map\(t=>`<i class="jl-tl-future-tick"/);
});

test('jobs of a workflow named for E2E are E2E on the timeline, not CI, wherever they were started from', () => {
  const c=(name,flow,a,b)=>({__typename:'CheckRun',name,status:'COMPLETED',conclusion:'SUCCESS',startedAt:a,completedAt:b,checkSuite:{workflowRun:{workflow:{name:flow}}}});
  const x=[c('unit','CI','2026-10-21T14:07:00Z','2026-10-21T14:24:00Z'),c('llama.cpp on generic NVIDIA GPU','E2E / Self-Hosted PR Qualification','2026-10-21T14:34:03Z','2026-10-21T14:44:32Z')];
  assert.deepEqual(lapStations(x),{ci:'passed',images:null,rabbit:null,e2e:'passed'});
  assert.deepEqual(lapSpans(x).ci,[{from:'2026-10-21T14:07:00Z',to:'2026-10-21T14:24:00Z'}],'CI ends with its own run');
  assert.deepEqual(lapSpans(x).e2e,[{from:'2026-10-21T14:34:03Z',to:'2026-10-21T14:44:32Z'}]);
});

test('one rule places every hosted check: image jobs are Images even in an E2E workflow, its other jobs E2E, the rest CI', async () => {
  const {hostedStation}=await import('../public/readiness.js');
  const flow='E2E / Self-Hosted PR Qualification';
  assert.equal(hostedStation({workflowName:flow,name:'build-sandbox-images'}),'images');
  assert.equal(hostedStation({workflowName:flow,name:'llama.cpp on generic NVIDIA GPU'}),'e2e');
  assert.equal(hostedStation({workflowName:'CI / Pull Request',name:'checks'}),'ci');
  const c=(name,wf,st,a,b)=>({__typename:'CheckRun',name,status:st,conclusion:st==='COMPLETED'?'SUCCESS':null,startedAt:a,completedAt:b,checkSuite:{workflowRun:{workflow:{name:wf}}}});
  const x=[c('build-sandbox-images',flow,'COMPLETED','2026-10-21T15:20:00Z','2026-10-21T15:35:00Z'),c('llama.cpp on generic NVIDIA GPU',flow,'QUEUED','2026-10-21T15:41:41Z','')];
  assert.deepEqual(lapStations(x),{ci:null,images:'passed',rabbit:null,e2e:'running'},'images finished; only E2E still runs');
  const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
  assert.match(app,/list=all\.filter\(x=>hostedStation\(x\.c\)!=='e2e'\)/,'the CI and Images stations leave E2E jobs to the E2E station');
  assert.match(app,/named&&hostedStation\(named\)==='e2e'\?JS\.e2e/,'waiting on an E2E job lights the E2E station');
});

test('the caption and the timeline count rounds the same way, over every run on the PR', () => {
  const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
  assert.match(app,/const starts=prStarts\(pr,run\);/);
  assert.match(app,/rounds=starts\.map\(\(s,i\)=>\(\{\.\.\.s,no:Math\.max\(1,roundCount\(starts\.slice\(0,i\+1\)\)\),/);assert.match(app,/`Round \$\{r\.round\.no\}\$\{r\.round\.cont\?', continued':''\}`/,'a row keeps its number when earlier rounds scroll out of view');
  assert.match(app,/detail:`Round \$\{roundCount\(prStarts\(pr\)\)\|\|1\} · this Repair's round \$\{run\.goal\.round\} of \$\{run\.goal\.max\}\.`/);
});

test('the round count the caption uses is a top-level function, not one inside the timeline', () => {
  const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
  assert.match(app,/\nfunction prStarts\(pr,run\)\{/);
  const at=app.indexOf('\nfunction prStarts('),tl=app.search(/\n(?:async )?function jlTimeline\(/);
  assert.ok(at>0&&at<tl,'defined before the timeline, at the top level');
});

test('a commit pushed after its pre-push checks sits at its push time, not its commit time',async()=>{
  const {parseLaps}=await import('../lib/laps.js');
  const node={headRefOid:'b',commits:{nodes:[{commit:{oid:'b',committedDate:'2026-10-21T20:34:37Z',parents:{totalCount:1},statusCheckRollup:{state:'PENDING'},checkSuites:{nodes:[{createdAt:'2026-10-21T20:50:12Z'},{createdAt:'2026-10-21T20:50:10Z'}]}}}]}};
  const [lap]=parseLaps(node,'2026-10-21T00:00:00Z').laps;
  assert.equal(lap.at,'2026-10-21T20:50:10Z');assert.equal(lap.committedAt,'2026-10-21T20:34:37Z');
});

test('an agent turn is drawn as repair up to its last push and as wrap-up after it',()=>{
  const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
  assert.match(app,/r\.cells\.agent\.push\(\{\.\.\.seg,b:last,open:false\},\{a:last,b,open,tone:'wrap',run:s\.r,label:'wrap-up'\}\)/);
  assert.match(app,/const tlGroup=t=>t==='wait'\|\|t==='wrap'\?t:'work';/);
});

test('each check on a push branches from that push marker to where the check starts',()=>{
  const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
  assert.match(app,/\$\{links\(r,items,count\)\}\n\s*\$\{items\.map\(it=>runSeg\(r,it\)\)\.join\(''\)\}/);
  assert.match(app,/items\.filter\(it=>it\.k!=='agent'&&\(it\.s\.oid\|\|it\.s\.parts\?\.\[0\]\?\.oid\)===p\.l\.oid&&it\.l>px\)/);
});

test('the repair runs on the middle lane, along the rail into its push marker',()=>{
  const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
  assert.match(app,/if\(items\.some\(it=>it\.k==='agent'\)\)\{if\(count%2===0\)count\+\+;const m=\(count-1\)\/2;/);
});

test('a repair tooltip says what it was fixing and what the agent reported doing',()=>{
  const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
  assert.match(app,/:k==='agent'&&s\.tone!=='wait'\?repairTip\(r,s\):/);
  assert.match(app,/review comments from \$\{people\.join\(', '\)\}\$\{asked\?' \(changes requested\)':''\}/);
  assert.match(app,/\$\{why\?`\\nFixing: \$\{why\}`:''\}\$\{did\?`\\nDone: \$\{did\}`:''\}/);
});

test('a latest round that ended passed stops 15 minutes after its last activity instead of running on as idle', () => {
  const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
  assert.match(app,/if\(lastRow\?\.round&&lastRow\.ended\?\.tone==='pass'\)/,'only a round whose Goal ended passed');
  assert.match(app,/if\(!segs\.some\(s=>s\.open\)\)\{const cap=Math\.max\(lastRow\.ended\.at,\.\.\.segs\.map\(s=>s\.b\)\)\+TL_AFTER;/,'and nothing in it still running');
  assert.ok(app.indexOf('lastRow.to=cap')<app.indexOf('r.idle=idleIn(r.from,r.to)'),'idle is counted after the round is capped');
});

test('a push counts its failed checks at each station',async()=>{
  const {lapFails}=await import('../lib/laps.js');
  const ck=(name,conclusion,workflow='CI')=>({name,conclusion,status:'COMPLETED',checkSuite:{workflowRun:{workflow:{name:workflow}}}});
  const f=lapFails([ck('cli-tests','FAILURE'),ck('static-checks','FAILURE'),ck('build','SUCCESS')]);
  assert.equal(f.ci,2);
});
