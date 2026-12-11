// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';import assert from 'node:assert/strict';
import {readiness,dispatchMembers} from '../public/readiness.js';
import {dispatchedWorkflows,dispatchJobs,jobPhase,dispatchSelection,runJobs,isTestJob} from '../lib/ci-evidence.js';
import {nextAction,agentStateKey,watchReport} from '../public/pr-status.js';
import {createLiveStatus} from '../lib/github-live.js';
const withReady=(pr,x)=>{const p={...pr,readiness:{...x.summary,head:H}};p.readiness.key=agentStateKey(p);return p;};

const H='a'.repeat(40),MAIN='m'.repeat(40);
const check=name=>({__typename:'CheckRun',name,workflowName:'CI',status:'COMPLETED',conclusion:'SUCCESS',startedAt:'2026-10-01T10:00:00Z'});
const facts={required:['unit'],signaturesRequired:true,coderabbitConfig:false,readyWorkflows:[],commits:{total:1,unverified:0},threads:{unresolved:0,bots:0,humans:0},rabbit:null,gateNames:[]};
const job=(name,state)=>({name,state});
const runs=[
 {id:3,name:'E2E PR #7 (c)',status:'in_progress',conclusion:null,bound:'time',ref:'main',jobList:[job('generate-matrix','passed'),job('Exact staging Brev Launchable','pending'),job('Shared E2E (${{ matrix.id }})','skipped')]},
 {id:2,name:'E2E PR #7 (b)',status:'completed',conclusion:'failure',bound:'head',ref:'feature',jobList:[job('generate-matrix','passed'),job('Inference: native lifecycle (docker) / no credential','failed'),job('Inference: routes (docker) / no credential','passed')]},
 {id:1,name:'E2E PR #7 (a)',status:'completed',conclusion:'failure',bound:'time',ref:'main',jobList:[job('generate-matrix','failed'),job('Relevant E2E','failed')]},
];

test('dispatched runs name the PR and start after its head was pushed',()=>{
 const gh=[{id:1,event:'workflow_dispatch',name:'E2E PR #7 (x)',created_at:'2026-10-01T11:00:00Z',head_sha:MAIN,html_url:'u1'},
  {id:2,event:'workflow_dispatch',name:'E2E PR #7 (y)',created_at:'2026-10-01T09:00:00Z',head_sha:MAIN,html_url:'u2'},
  {id:3,event:'workflow_dispatch',name:'E2E PR #70 (z)',created_at:'2026-10-01T11:00:00Z',head_sha:MAIN,html_url:'u3'},
  {id:4,event:'pull_request',name:'CI #7',created_at:'2026-10-01T11:00:00Z',head_sha:H,html_url:'u4'},
  {id:5,event:'workflow_dispatch',name:'E2E PR #7 (w)',created_at:'2026-10-01T12:00:00Z',head_sha:H,html_url:'u5'}];
 const out=dispatchedWorkflows(gh,{number:7,headRefOid:H},'2026-10-01T10:00:00Z');
 assert.deepEqual(out.map(r=>[r.id,r.bound]),[[5,'head'],[1,'time']],'an earlier head, another PR and a pull_request run do not count');
});

test('each run is labeled by its own jobs, and a failure in a job every run shares is setup',()=>{
 const out=dispatchJobs(runs);
 assert.deepEqual(out.map(r=>r.label),['Exact staging Brev Launchable','Inference: native lifecycle','Setup failed before any test ran']);
 assert.deepEqual(out.map(r=>Boolean(r.setup)),[false,false,true]);
 assert.equal(out[0].jobs.total,2,'matrix jobs GitHub never expanded are not counted');
});

test('a failed dispatched run blocks after promotion even with every attached check green',()=>{
 const pr={state:'OPEN',isDraft:false,number:7,headRefOid:H,baseRefName:'main',mergeable:'MERGEABLE',mergeStateStatus:'BLOCKED',statusCheckRollup:[check('unit')],reviews:[],
  evidence:{head:H,linked:[],workflows:[],dispatched:dispatchJobs(runs)}};
 const x=readiness(pr,facts),d=x.rows.find(r=>r.id==='dispatch');
 assert.equal(d.state,'failed');assert.equal(d.after,'qualification');assert.equal(d.draft,'advisory','qualification can follow ready for review');
 assert.match(d.reason,/3 selected E2E: 2 failed \(Inference: native lifecycle; Setup failed before any test ran\), 1 not finished \(Exact staging Brev Launchable\)/);
 assert.equal(x.summary.state,'blocked');assert.equal(x.summary.gate,'dispatch');assert.equal(x.summary.owner,'You');
 assert.equal(nextAction(withReady(pr,x)).label,'Fix dispatched E2E failures');
 assert.match(dispatchMembers(pr).at(-1).note,/Setup failed \(generate-matrix\), so its tests did not run.*matched to this head by PR number and start time/);
 assert.equal(x.rows.find(r=>r.id==='protection').state,'pending');
 const draft=readiness({...pr,isDraft:true},facts);
 assert.equal(draft.canMarkReady,true,'a failure that decides after promotion does not hold the PR in draft');
 assert.equal(draft.summary.label,'Blocked');assert.equal(draft.summary.tone,'ruby');assert.match(draft.summary.detail,/^Dispatched E2E: /);
});

test('an E2E rerun that failed after the agent said wait for review replaces that step',()=>{
 const done=dispatchJobs([runs[1]]).map(w=>({...w,updatedAt:'2026-10-01T13:00:00Z'}));
 const pr={state:'OPEN',isDraft:false,number:7,headRefOid:H,baseRefName:'main',mergeable:'MERGEABLE',reviewDecision:'REVIEW_REQUIRED',statusCheckRollup:[check('unit')],reviews:[],evidence:{head:H,linked:[],workflows:[],dispatched:done}};
 const p=withReady(pr,readiness(pr,facts)),verdict=at=>({...p,agentNext:{outcome:'upstream',next:'wait-review',owner:'upstream',reason:'Hosted inference returned 503; one rerun queued.',head:H,key:agentStateKey(p),at}});
 const after=nextAction(verdict('2026-10-01T12:00:00Z'));
 assert.equal(after.label,'Fix dispatched E2E failures');assert.match(after.detail,/called these failures upstream: Hosted inference returned 503/);
 assert.equal(nextAction(verdict('2026-10-01T14:00:00Z')).label,'Await required review','a verdict that saw the result stands');
});

test('setup failures alone are the workflow owner\'s, not a code repair',()=>{
 const pr={state:'OPEN',isDraft:false,number:7,headRefOid:H,baseRefName:'main',mergeable:'MERGEABLE',statusCheckRollup:[check('unit')],reviews:[],
  evidence:{head:H,linked:[],workflows:[],dispatched:dispatchJobs([runs[2],{...runs[1],status:'completed',conclusion:'success',jobList:[job('generate-matrix','failed')]}])}};
 const x=readiness(pr,facts);
 assert.equal(x.summary.owner,'Maintainer');
 assert.equal(nextAction(withReady(pr,x)).label,'E2E setup failed');
});

test('changes requested on an earlier commit read as a re-review, not a clear handoff',()=>{
 const pr={state:'OPEN',isDraft:false,number:7,headRefOid:H,baseRefName:'main',mergeable:'MERGEABLE',reviewDecision:'CHANGES_REQUESTED',statusCheckRollup:[check('unit')],
  reviews:[{author:{login:'rsliter'},state:'CHANGES_REQUESTED',submittedAt:'2026-10-01T08:00:00Z',commit:{oid:'c'.repeat(40)}}],evidence:{head:H,linked:[],workflows:[]}};
 const x=readiness(pr,facts);
 assert.equal(x.summary.state,'handoff');assert.equal(x.summary.label,'Re-review needed');
 assert.match(x.summary.detail,/rsliter requested changes on an earlier commit\. Reply to each point, then request a re-review\./);
 assert.equal(x.rows.find(r=>r.id==='human').reason,'Changes requested by rsliter.');
 const asked=readiness({...pr,reviewRequests:[{login:'rsliter'}]},facts);
 assert.equal(asked.summary.label,'Re-review requested');
 const replied=readiness({...pr,author:{login:'me'},comments:[{author:{login:'me'},createdAt:'2026-10-02T08:00:00Z',url:'https://gh/c1'}]},facts);
 assert.equal(replied.summary.label,'Replied, re-request review');assert.equal(replied.summary.replied,'https://gh/c1');
 assert.match(replied.summary.detail,/The reply on the PR answers it \(https:\/\/gh\/c1\), but their review has not been requested again\. On the PR, click Re-request review next to rsliter under Reviewers\./);
 assert.equal(readiness({...pr,author:{login:'me'},comments:[{author:{login:'me'},createdAt:'2026-09-30T08:00:00Z'}]},facts).summary.label,'Re-review needed','a comment before the review does not answer it');
});

test('the readiness banner reports review state, qualification, approval and merge separately',()=>{
 const pr={state:'OPEN',isDraft:false,number:7,headRefOid:H,baseRefName:'main',mergeable:'MERGEABLE',mergeStateStatus:'BLOCKED',statusCheckRollup:[check('unit')],reviews:[],
  evidence:{head:H,linked:[],workflows:[],dispatched:dispatchJobs(runs)}};
 assert.deepEqual(readiness(pr,facts).summary.facets.map(f=>f.label),['Qualification failed','Approval pending','Merge blocked']);
 const clear=readiness({...pr,evidence:{head:H,linked:[],workflows:[]}},facts).summary;
 assert.match(clear.detail,/^Every gate Warp Speed read passed on this head/);
 assert.equal(clear.facets[0].label,'Qualification unverified','no E2E found is not a pass');
});

test('E2E in CI and container images gate after promotion though branch rules do not require them',()=>{
 const pr={state:'OPEN',isDraft:false,number:7,headRefOid:H,baseRefName:'main',mergeable:'MERGEABLE',reviews:[],evidence:{head:H,linked:[],workflows:[]},
  statusCheckRollup:[check('unit'),{...check('e2e (podman)'),conclusion:'FAILURE'}]};
 const x=readiness(pr,facts),row=x.rows.find(r=>r.id==='checks:e2e');
 assert.equal(row.after,'qualification');assert.equal(row.draft,'advisory');
 assert.equal(x.summary.state,'blocked');assert.equal(x.summary.gate,'checks:e2e');
 const draft=readiness({...pr,isDraft:true},facts);
 assert.equal(draft.canMarkReady,true);assert.equal(draft.summary.label,'Blocked');
 assert.equal(draft.summary.facets[0].label,'Qualification failed','banner and verdict agree');
 assert.ok(!/draft/i.test(draft.summary.label+draft.summary.detail),'the status names the gate, not the draft');
 const green=readiness({...pr,isDraft:true,statusCheckRollup:[check('unit')]},facts).summary;
 assert.equal(green.label,'Not ready yet');assert.equal(green.tone,'amethyst');
});

test('a head with no dispatched E2E reads as not run when other PRs here run it',()=>{
 const pr={state:'OPEN',isDraft:false,number:7,headRefOid:H,baseRefName:'main',mergeable:'MERGEABLE',statusCheckRollup:[check('unit')],reviews:[],evidence:{head:H,linked:[],workflows:[]}};
 assert.equal(readiness(pr,facts).rows.find(r=>r.id==='dispatch'),undefined);
 const x=readiness(pr,{...facts,dispatchElsewhere:true}),d=x.rows.find(r=>r.id==='dispatch');
 assert.equal(d.state,'pending');assert.equal(x.summary.state,'review-running');
});

test('each failed run names its phase and its job coverage',()=>{
 assert.deepEqual(['generate-matrix','Build sandbox image','Cleanup sandbox','Inference: routes'].map(jobPhase),['setup','image build','cleanup','runtime']);
 const out=dispatchJobs([{id:9,name:'E2E PR #7',status:'completed',conclusion:'failure',jobList:[job('Inference: routes','passed'),job('Cleanup sandbox','failed'),job('Other','skipped')]},
  {id:8,name:'E2E PR #7',status:'completed',conclusion:'failure',jobList:[job('Build sandbox image','failed'),job('Inference: models','pending')]}]);
 const pr={number:7,headRefOid:H,evidence:{head:H,dispatched:out}},[a,b]=dispatchMembers(pr);
 assert.match(a.note,/^Only cleanup failed \(Cleanup sandbox\); the tests before it finished\. Jobs: 1 passed, 1 failed, 1 skipped\./);
 assert.match(b.note,/^Failed in the image build: Build sandbox image\. Jobs: 1 failed, 1 queued\./);
});

test('a watched PR says activity is unknown when a source for its head could not be read',()=>{
 const pr={state:'OPEN',isDraft:false,number:7,headRefOid:H,statusCheckRollup:[check('unit')]};
 assert.match(watchReport({...pr,evidence:{head:H,dispatched:[]}}).detail,/Nothing is running on this head/);
 assert.match(watchReport({...pr,evidence:{head:H,dispatched:[],dispatchError:true}}).detail,/Activity unknown/);
 const cut=watchReport({...pr,evidence:{head:H,dispatched:[]},checksIncomplete:true});
 assert.match(cut.label,/list incomplete/);assert.match(cut.detail,/Activity unknown/);
});

test('live status reads every page of a long check list',async()=>{
 const ctx=(n,more)=>({totalCount:150,pageInfo:{hasNextPage:more,endCursor:more?'c1':null},nodes:Array.from({length:n},(_,i)=>({__typename:'CheckRun',name:`c${i}`,status:'COMPLETED',conclusion:'SUCCESS'}))});
 const calls=[];
 const gh=async args=>{const q=args.at(-1);calls.push(q);
  if(/after:/.test(q))return JSON.stringify({data:{repository:{pullRequest:{commits:{nodes:[{commit:{statusCheckRollup:{contexts:ctx(50,false)}}}]}}}}});
  return JSON.stringify({data:{p0:{pullRequest:{state:'OPEN',headRefOid:H,commits:{nodes:[{commit:{statusCheckRollup:{contexts:ctx(100,true)}}}]}}},rateLimit:{remaining:4000}}});};
 const live=createLiveStatus({gh});
 const v=(await live.get([{id:'x',repo:'o/r',number:7}])).items.get('x');
 assert.equal(v.statusCheckRollup.length,150);assert.equal(v.checksIncomplete,false);assert.equal(calls.length,2);
});

test('an Advisor gate counts its specialists, and each dispatched run splits Docker from Podman',()=>{
 const advisor={name:'Advisor after CI PR #7 head aaaaaaa',status:'completed',conclusion:'success',jobs:{total:15,passed:15,failed:0},specialists:{total:9,passed:9,failed:0}};
 const pr={state:'OPEN',isDraft:false,number:7,headRefOid:H,baseRefName:'main',mergeable:'MERGEABLE',statusCheckRollup:[check('unit')],reviews:[],evidence:{head:H,linked:[advisor],workflows:[]}};
 const gate=readiness(pr,facts).rows.find(r=>r.kind==='gate');
 assert.equal(gate.reason,'Clear on this head. 9 of 9 specialists passed.');assert.deepEqual(gate.tally,{passed:9,total:9,unit:'specialists'});
 const out=dispatchJobs([{id:5,name:'E2E PR #7',status:'completed',conclusion:'failure',jobList:[job('Lifecycle (docker) / no credential','failed'),job('Lifecycle (podman) / no credential','passed'),job('Lifecycle (podman) / gpu','passed')]}]);
 const [m]=dispatchMembers({number:7,headRefOid:H,evidence:{head:H,dispatched:out}});
 assert.deepEqual(m.runtimes.map(r=>[r.runtime,r.passed,r.failed]),[['Docker',0,1],['Podman',2,0]]);
 assert.match(m.note,/Docker: 1 failed\. Podman: 2 passed\./);
});

test('a selected E2E whose last run was on an earlier head reads as not rerun, and holds the PR as not ready',()=>{
 const old=dispatchJobs([{...runs[1],id:20,earlier:true},{...runs[0],id:21,status:'completed',conclusion:'failure',earlier:true,jobList:[job('generate-matrix','passed'),job('Exact staging Brev Launchable','failed')]}]);
 const pr={state:'OPEN',isDraft:false,number:7,headRefOid:H,baseRefName:'main',mergeable:'MERGEABLE',statusCheckRollup:[check('unit')],reviews:[],evidence:{head:H,linked:[],workflows:[],dispatched:old}};
 const x=readiness(pr,facts),d=x.rows.find(r=>r.id==='dispatch');
 assert.equal(d.state,'pending');assert.match(d.reason,/2 not rerun on this head \(Inference: native lifecycle; Exact staging Brev Launchable\)/);
 assert.match(d.members[0].note,/^Not rerun on this head\. Its last run, on an earlier head, failed:/);
 assert.equal(x.summary.state,'review-running','not failed on this head, only not qualified yet');assert.match(x.summary.detail,/Waiting on Dispatched E2E/);
 assert.equal(x.summary.facets[0].label,'Qualification not finished');
 assert.doesNotMatch(watchReport(pr).label,/E2E runs? failed/,'an earlier head\'s failure is not this head\'s');
 assert.match(watchReport(pr).detail,/Not rerun on this head: Inference: native lifecycle, Exact staging Brev Launchable\./);
});

test('a run cancelled on an earlier head tested nothing, so once this head has a run it adds no lane to rerun',()=>{
 const cancelled={...runs[0],id:30,status:'completed',conclusion:'cancelled',earlier:true,jobList:[job('generate-matrix','failed'),job('external-gateway-health','failed')]};
 const now={...runs[1],id:31,status:'completed',conclusion:'success'};
 const pr={state:'OPEN',isDraft:false,number:7,headRefOid:H,baseRefName:'main',mergeable:'MERGEABLE',statusCheckRollup:[check('unit')],reviews:[],evidence:{head:H,linked:[],workflows:[],dispatched:dispatchJobs([now,cancelled])}};
 const d=readiness(pr,facts).rows.find(r=>r.id==='dispatch');
 assert.equal(d.state,'passed');assert.doesNotMatch(d.reason,/not rerun/);
 const alone={...pr,evidence:{...pr.evidence,dispatched:dispatchJobs([cancelled])}};
 assert.equal(readiness(alone,facts).rows.find(r=>r.id==='dispatch').state,'pending','with no run on this head it still holds the PR');
});

test('a rerun still in setup takes the name of its set, so it replaces the earlier run instead of adding a lane',()=>{
 const sdk=s=>job('package-openshell-sdk',s),native={jobs:['native-lifecycle'],targets:[]};
 const out=dispatchJobs([
  {id:31,name:'E2E PR #7 (new native)',status:'in_progress',selection:native,jobList:[sdk('passed'),job('generate-matrix','passed'),job('base-image-publication','running'),job('Exact staging Brev Launchable','skipped')]},
  {id:30,name:'E2E PR #7 (new brev)',status:'in_progress',jobList:[sdk('passed'),job('generate-matrix','passed'),job('Exact staging Brev Launchable','running'),job('base-image-publication','skipped')]},
  {id:22,name:'E2E PR #7 (old setup)',status:'completed',conclusion:'failure',earlier:true,jobList:[sdk('passed'),job('generate-matrix','failed'),job('Relevant E2E','failed')]},
  {id:21,name:'E2E PR #7 (old native)',status:'completed',conclusion:'failure',earlier:true,selection:native,jobList:[sdk('passed'),job('generate-matrix','passed'),job('base-image-publication','passed'),job('Inference: native lifecycle (docker) / no credential','failed')]},
  {id:20,name:'E2E PR #7 (old brev)',status:'completed',conclusion:'success',earlier:true,jobList:[sdk('passed'),job('generate-matrix','passed'),job('Exact staging Brev Launchable','passed')]}]);
 assert.deepEqual(out.map(r=>r.label),['Inference: native lifecycle','Exact staging Brev Launchable','Setup failed before any test ran','Inference: native lifecycle','Exact staging Brev Launchable']);
 const members=dispatchMembers({number:7,headRefOid:H,evidence:{head:H,dispatched:out}});
 assert.deepEqual(members.map(m=>[m.name,m.state]),[['Inference: native lifecycle','running'],['Exact staging Brev Launchable','running'],['Setup failed before any test ran','stale']]);
 const moved=dispatchJobs([
  {id:32,name:'E2E PR #7 (new)',status:'in_progress',jobList:[sdk('passed'),job('base-image-publication','passed'),job('Inference: terminal (docker) / x','failed'),job('Inference: native lifecycle (docker) / x','running')]},
  {id:21,name:'E2E PR #7 (old)',status:'completed',conclusion:'failure',earlier:true,jobList:[sdk('passed'),job('base-image-publication','passed'),job('Inference: native lifecycle (docker) / x','failed')]},
  {id:20,name:'E2E PR #7 (brev)',status:'completed',conclusion:'success',earlier:true,jobList:[sdk('passed'),job('Exact staging Brev Launchable','passed')]}]);
 assert.deepEqual(moved.map(r=>r.label),['Inference: terminal','Inference: terminal','Exact staging Brev Launchable'],'a rerun that fails another test is still the same set');
 const lone=dispatchJobs([{id:40,name:'E2E PR #7 (lone)',status:'in_progress',jobList:[job('generate-matrix','passed'),job('base-image-publication','running')]}]);
 assert.equal(lone[0].label,'E2E PR #7 (lone)','with nothing to match, the run keeps its title');
});

test('sets that share only setup and image jobs stay apart, and a rerun of a large selection keeps its set name',()=>{
 const common=[job('package-openshell-sdk','passed'),job('generate-matrix','passed'),job('base-image-publication','passed')];
 const regress={jobs:['cloud-onboard','full-e2e','hermes-e2e','network-policy'],targets:[]};
 const out=dispatchJobs([
  {id:62,name:'E2E PR #7 (regressions)',status:'in_progress',selection:regress,jobList:[...common,job('Cloud onboard (docker)','failed'),job('Hermes E2E (docker)','passed'),job('Network policy (docker)','running')]},
  {id:61,name:'E2E PR #7 (native)',status:'completed',conclusion:'failure',selection:{jobs:['inference-native'],targets:[]},jobList:[...common,job('Inference: proves native lifecycle (docker) / x','failed'),job('Inference: rejects unsafe routes (docker) / x','passed')]},
  {id:60,name:'E2E PR #7 (staging)',status:'completed',conclusion:'success',jobList:[job('package-openshell-sdk','passed'),job('generate-matrix','passed'),job('Exact staging Brev Launchable','passed')]},
  {id:50,name:'E2E PR #7 (old regressions)',status:'completed',conclusion:'failure',earlier:true,selection:{jobs:regress.jobs.slice(0,3),targets:[]},jobList:[job('package-openshell-sdk','passed'),job('generate-matrix','failed'),job('Relevant E2E','failed')]}]);
 assert.deepEqual(out.map(r=>r.label),['Selected E2E: cloud-onboard, full-e2e +2','Inference: proves native lifecycle','Exact staging Brev Launchable','Selected E2E: cloud-onboard, full-e2e +2']);
 const members=dispatchMembers({number:7,headRefOid:H,evidence:{head:H,dispatched:out}});
 assert.deepEqual(members.map(m=>[m.name,m.state]),[['Selected E2E: cloud-onboard, full-e2e +2','running'],['Inference: proves native lifecycle','failed'],['Exact staging Brev Launchable','passed']],'three sets, three lanes, no earlier-head lane left');
});

test('a run whose setup failed is named by what its dispatch selected, read from the setup log',()=>{
 const log='2026-10-13T19:49:36.9Z \x1b[36;1m  DISPATCH_JOBS: cloud-onboard,full-e2e,hermes-e2e\x1b[0m\n2026-10-13T19:49:36.9Z   DISPATCH_TARGETS: sandbox-survival,ubuntu-repo\n2026-10-13T19:50:12.2Z   TARGETS: other';
 assert.deepEqual(dispatchSelection(log),{jobs:['cloud-onboard','full-e2e','hermes-e2e'],targets:['sandbox-survival','ubuntu-repo']});
 assert.equal(dispatchSelection('no selectors here'),null);
 const [r]=dispatchJobs([{id:50,name:'E2E PR #7 (sel)',status:'completed',conclusion:'failure',selection:dispatchSelection(log),
  jobList:[job('package-openshell-sdk','passed'),{...job('generate-matrix','failed'),step:'Stage immutable native Podman E2E toolchains'},job('Relevant E2E','failed')]}]);
 assert.deepEqual([r.jobs.passed,r.jobs.failed,r.jobs.total],[1,2,3],'counts match GitHub: the summary job failed too');assert.deepEqual(r.jobs.failedNames,['generate-matrix'],'the cause is the setup job');
 assert.equal(dispatchJobs([{id:51,name:'E2E PR #7',jobList:[job('a','passed'),job('Shared (${{ matrix.id }})','skipped'),job('b','skipped')]}])[0].jobs.skipped,2,'a matrix job GitHub never expanded counts as skipped, as GitHub lists it');
 assert.equal(r.label,'Selected E2E: cloud-onboard, full-e2e +3');assert.deepEqual(r.failedSteps,['Stage immutable native Podman E2E toolchains']);
 const [m]=dispatchMembers({number:7,headRefOid:H,evidence:{head:H,dispatched:[r]}});
 assert.match(m.note,/^Setup failed \(generate-matrix at "Stage immutable native Podman E2E toolchains"\), so its tests did not run\. Selected 3 jobs \(cloud-onboard, full-e2e, hermes-e2e\) and 2 targets \(sandbox-survival, ubuntu-repo\)\./);
});

test('a run that failed before printing its selection is superseded by the next run that names its set',()=>{
 const t=s=>`2026-11-03T${s}:00Z`,sel={jobs:[],targets:['balanced-egress']},plumb=s=>[job('package-openshell-sdk','passed'),job('generate-matrix',s)];
 const out=dispatchJobs([
  {id:5,name:'E2E PR #7 (e)',status:'completed',conclusion:'success',startedAt:t('18:48'),selection:sel,jobList:[...plumb('passed'),job('base-image-publication','passed'),job('Networking: balanced egress (docker) / key','passed'),job('Relevant E2E','passed')]},
  {id:4,name:'E2E PR #7 (d)',status:'completed',conclusion:'failure',startedAt:t('18:00'),selection:sel,jobList:[...plumb('passed'),job('base-image-publication','failed'),job('Relevant E2E','failed')]},
  {id:3,name:'E2E PR #7 (c)',status:'completed',conclusion:'failure',startedAt:t('17:28'),jobList:[...plumb('failed'),job('Relevant E2E','failed')]},
  {id:2,name:'E2E PR #7 ()',status:'completed',conclusion:'cancelled',startedAt:t('17:24'),earlier:true,jobList:[]},
  {id:1,name:'E2E PR #7 (a)',status:'completed',conclusion:'cancelled',startedAt:t('16:52'),earlier:true,jobList:[...plumb('cancelled')]}]);
 const pr={state:'OPEN',isDraft:false,number:7,headRefOid:H,baseRefName:'main',mergeable:'MERGEABLE',statusCheckRollup:[check('unit')],reviews:[],evidence:{head:H,linked:[],workflows:[],dispatched:out}};
 const members=dispatchMembers(pr);
 assert.deepEqual(members.map(m=>[m.name,m.state]),[['Networking: balanced egress','passed']],'one lane: no red setup lane and no grey earlier-head lane');
 assert.equal(members[0].history.length,4,'the superseded runs stay in that lane\'s history');
 assert.equal(readiness(pr,facts).rows.find(r=>r.id==='dispatch').state,'passed');
 const before=dispatchJobs([
  {id:3,name:'E2E PR #7 (c)',status:'completed',conclusion:'failure',startedAt:t('17:28'),jobList:[...plumb('failed'),job('Relevant E2E','failed')]},
  {id:0,name:'E2E PR #7 (z)',status:'completed',conclusion:'success',startedAt:t('16:00'),selection:sel,jobList:[...plumb('passed'),job('Networking: balanced egress (docker) / key','passed')]}]);
 assert.deepEqual(dispatchMembers({...pr,evidence:{...pr.evidence,dispatched:before}}).map(m=>m.state),['failed','passed'],'a set named only before the failure does not supersede it');
});

test('when only dispatched E2E is still running, the next step counts the runs',()=>{
 const pr={state:'OPEN',isDraft:false,number:7,headRefOid:H,mergeable:'MERGEABLE',statusCheckRollup:[check('unit')],
  evidence:{head:H,dispatched:[{id:1,status:'in_progress'},{id:2,status:'completed',conclusion:'success'},{id:3,status:'in_progress',earlier:true}]}};
 const at=(rows)=>{const p={...pr,readiness:{state:'review-running',detail:'Waiting.',rows,head:H}};p.readiness.key=agentStateKey(p);return nextAction(p).label;};
 assert.equal(at([{id:'dispatch',state:'running'},{id:'human',state:'pending'},{id:'protection',state:'pending'}]),'E2E running');
 assert.equal(at([{id:'dispatch',state:'running'},{id:'checks:static',state:'running'}]),'Wait for post-promotion checks','other checks still running keep the general step');
});

test('a category is running while any of its jobs runs, and running checks carry no completion date',()=>{
 const run={...check('static-checks'),status:'IN_PROGRESS',conclusion:null,completedAt:'0001-01-01T00:00:00Z',startedAt:'2026-10-01T10:05:00Z'};
 const pr={state:'OPEN',isDraft:false,number:7,headRefOid:H,baseRefName:'main',mergeable:'MERGEABLE',reviews:[],evidence:{head:H,linked:[],workflows:[]},statusCheckRollup:[check('checks'),run]};
 const row=readiness(pr,{...facts,required:['checks']}).rows.find(r=>r.id==='checks:static');
 assert.equal(row.state,'running');assert.match(row.reason,/^Required checks passed; static-checks still running/);
 assert.equal(row.members.find(m=>m.name==='static-checks').at,'2026-10-01T10:05:00Z');
});

test('the facets leave draft state out and the thread row does not overclaim',()=>{
 const pr={state:'OPEN',isDraft:false,number:7,headRefOid:H,baseRefName:'main',mergeable:'MERGEABLE',statusCheckRollup:[check('unit')],evidence:{head:H,linked:[],workflows:[]},
  reviews:[{author:{login:'rsliter'},state:'CHANGES_REQUESTED',submittedAt:'2026-10-01T08:00:00Z',commit:{oid:'c'.repeat(40)}}]};
 const x=readiness(pr,facts);
 assert.ok(!x.summary.facets.some(f=>/draft/i.test(f.label)));
 const t=x.rows.find(r=>r.id==='findings');
 assert.equal(t.name,'Open inline threads');assert.equal(t.reason,'No open inline threads. A review from rsliter still requests changes; see Human review.');
});

test('a watched PR has a one-line Live caption: blockers first, then counts',()=>{
 const old=dispatchJobs([{...runs[1],id:20,earlier:true},{...runs[0],id:21,status:'completed',conclusion:'failure',earlier:true,jobList:[job('generate-matrix','passed'),job('Exact staging Brev Launchable','failed')]}]);
 const pr={state:'OPEN',isDraft:false,number:7,headRefOid:H,mergeable:'CONFLICTING',statusCheckRollup:[check('unit')],evidence:{head:H,dispatched:old}};
 assert.equal(watchReport(pr).short,'Merge conflict with base · 2 selected E2E not rerun.');
});

test('a set counts its tests apart from the setup, image and summary jobs every set repeats',()=>{
 const plumbing=[job('generate-matrix','passed'),job('package-openshell-sdk','passed'),job('base-image-publication','passed')];
 const [r]=dispatchJobs([{id:1,name:'E2E PR #7',status:'completed',conclusion:'failure',jobList:[...plumbing,
  job('Onboarding: resumes interrupted setup from recorded progress (docker) / no provider credential','passed'),
  job('Protected managed-image startup (linux/amd64)','passed'),job('Protected managed-image GPU and local inference','failed'),
  job('Cloud onboard (docker)','failed'),job('Relevant E2E','failed')]}]);
 assert.equal(jobPhase('Onboarding: resumes interrupted setup from recorded progress (docker) / no provider credential'),'runtime','a matrix test is a test, even with setup in its title');
 assert.deepEqual([r.jobs.passed,r.jobs.failed,r.jobs.total],[5,3,8],'job counts still match GitHub');
 assert.deepEqual(r.jobs.tests,{total:4,passed:2,failed:2,running:0});
});

test('a full suite counts one set of tests everywhere: the lanes, the ticket and the station read the same jobs',async()=>{
 const tests=Array.from({length:110},(_,k)=>job(`Suite: case ${k} (docker)`,k<9?'failed':k<12?'running':'passed'));
 const jobList=[job('generate-matrix','passed'),job('base-image-publication','passed'),job('jetson-nvmap-gpu','skipped'),job('Protected managed-image startup (linux/amd64)','passed'),...tests];
 const [run]=dispatchJobs([{id:9,event:'workflow_dispatch',name:'E2E PR #7 (v)',status:'in_progress',created_at:'2026-10-01T12:00:00Z',head_sha:H,html_url:'u9',jobList}]);
 const lanes=run.list.filter(j=>j.test);
 assert.equal(run.list.length,jobList.length,'no job past the first hundred is dropped');
 assert.equal(lanes.length,run.jobs.tests.total,'a lane per counted test');
 assert.equal(lanes.length,111,'workflow-id plumbing and skipped jobs are not tests; named startup checks are');
 assert.equal(lanes.filter(j=>j.state==='failed').length,run.jobs.tests.failed);
 assert.equal(jobList.filter(j=>j.state!=='skipped'&&isTestJob(j.name)).length,run.jobs.tests.total,'the churn table counts by the same rule');
 const pages=[];const all=await runJobs('repos/a/b',9,async args=>{const page=Number(args[1].match(/page=(\d+)$/)[1]);pages.push(page);
  return JSON.stringify({total_count:114,jobs:jobList.slice((page-1)*100,page*100)});});
 assert.deepEqual([all.length,pages],[114,[1,2]],'a run\'s jobs are read past the first page');
 const app=await (await import('node:fs/promises')).readFile(new URL('../public/app.js',import.meta.url),'utf8');
 assert.match(app,/tests=list\.some\(j=>'test' in j\)\?list\.filter\(j=>j\.test\)/,'the lanes take the server\'s test set, not their own filter');
});

test('a run whose jobs cannot be read keeps the jobs last read for it, so the station never drops to one empty run',async()=>{
 const {lastJobs}=await import('../lib/ci-evidence.js'),src=await (await import('node:fs/promises')).readFile(new URL('../lib/ci-evidence.js',import.meta.url),'utf8');
 const list=[{name:'Suite: a (docker)',state:'failed',phase:'runtime',test:true},{name:'Suite: b (docker)',state:'passed',phase:'runtime',test:true}];
 const pr={evidence:{dispatched:[{id:9,list}]}};
 const [run]=dispatchJobs([{id:9,event:'workflow_dispatch',name:'E2E PR #7 (x)',status:'in_progress',created_at:'2026-10-01T10:00:00Z',head_sha:H,html_url:'u9',jobList:lastJobs(pr,9)}]);
 assert.deepEqual([run.jobs.tests.total,run.jobs.tests.failed],[2,1]);
 assert.deepEqual(lastJobs(pr,10),[],'a run never read before has no jobs to keep');
 assert.match(src,/\(\)=>\(\{\.\.\.r,jobList:lastJobs\(pr,r\.id\)\}\)/,'a failed read falls back to them');
});

test('a dispatch rejected in setup is replaced by a later run on the head that got past setup, whatever each selected',()=>{
 const rejected={name:'E2E PR #7 (a)',url:'u1',status:'completed',conclusion:'failure',startedAt:'2026-10-01T11:00:00Z',bound:'time',ref:'main',setup:true,phases:['setup'],failedSteps:['Generate E2E target matrix'],selection:{jobs:['shared-e2e'],targets:[]},label:'Setup failed before any test ran',jobs:{failedNames:['generate-matrix'],total:3,passed:1}};
 const ran={name:'E2E PR #7 (b)',url:'u2',status:'completed',conclusion:'failure',startedAt:'2026-10-02T11:00:00Z',bound:'time',ref:'main',phases:['runtime'],selection:{jobs:[],targets:['vllm-docker']},label:'Shared E2E (vllm-docker)',jobs:{failedNames:['Shared E2E (vllm-docker)','Upgrade: keeps a sandbox'],total:5,passed:3}};
 const members=dispatchMembers({number:7,headRefOid:H,evidence:{head:H,dispatched:[ran,rejected]}});
 assert.equal(members.length,1,'the rejected run is history, not a second failure');
 assert.equal(members[0].url,'u2');assert.deepEqual(members[0].history.map(h=>h.url),['u1']);
 assert.equal(dispatchMembers({number:7,headRefOid:H,evidence:{head:H,dispatched:[rejected]}}).length,1,'with no later run it still counts');
});

test('a failed E2E lane the agent showed fails outside the PR is excepted only once a later E2E on the head passed',()=>{
  const w=(id,label,conclusion,startedAt)=>({id,label,name:`E2E PR #1 (${id})`,status:'completed',conclusion,startedAt,updatedAt:startedAt,url:`https://github.com/o/r/actions/runs/${id}`,jobs:conclusion==='failure'?{failedNames:[label]}:{},phases:conclusion==='failure'?['runtime']:[]});
  const jetson=w(1,'jetson-nvmap-gpu','failure','2026-11-11T21:36:38Z'),shared=w(2,'Shared E2E','success','2026-11-13T16:33:49Z');
  const exc={head:H,list:[{job:'jetson-nvmap-gpu',url:'https://github.com/o/r/actions/runs/9',reason:'the Jetson service could not be reached'}]};
  const pr=d=>({headRefOid:H,evidence:{head:H,dispatched:d},e2eExceptions:exc});
  const state=d=>Object.fromEntries(dispatchMembers(pr(d)).map(m=>[m.name,m.state]));
  assert.deepEqual(state([shared,jetson]),{'Shared E2E':'passed','jetson-nvmap-gpu':'excepted'});
  assert.equal(state([jetson])['jetson-nvmap-gpu'],'failed','with no later passing E2E there is nothing that qualified the head');
  assert.equal(state([{...shared,startedAt:'2026-11-10T00:00:00Z'},jetson])['jetson-nvmap-gpu'],'failed','a pass from before the failure does not answer it');
  assert.equal(dispatchMembers({...pr([shared,jetson]),e2eExceptions:{...exc,head:'b'.repeat(40)}}).find(m=>m.name==='jetson-nvmap-gpu').state,'failed','an exception shown on another head does not carry over');
});
