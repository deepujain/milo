// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import {test} from 'node:test';import assert from 'node:assert/strict';
import {addProgress,agentProgress,journeySteps,reportTracker,runReport,isCommandEntry,sameCheck,indexRunCoverage,runCoversPR} from '../public/run-progress.js';
test('stage tracking follows explicit announcements and can return to review',()=>{
 const run={action:'goal',status:'running'};addProgress(run,'prepare','Checkout ready');
 agentProgress(run,'[WARPSPEED_STAGE:review] Reading diff.');
 agentProgress(run,'[WARPSPEED_STAGE:repair] Fixing the defect.');
 agentProgress(run,'[WARPSPEED_STAGE:review] Checking the patch again.');
 const steps=journeySteps(run);assert.equal(steps.find(s=>s.state==='active').id,'review');
 assert.equal(steps.find(s=>s.id==='repair').logs.length,1);assert.equal(steps.find(s=>s.id==='checks').state,'waiting');
 assert.equal(steps.find(s=>s.id==='review').logs.length,2);
});
test('finished or failed process never invents successful checks or delivery',()=>{
 for(const status of ['failed','completed','stopped']){const run={action:'autopilot',status};addProgress(run,'prepare','Starting');addProgress(run,'result','Ended');const steps=journeySteps(run);assert.equal(steps.find(s=>s.id==='checks').state,'waiting');assert.equal(steps.find(s=>s.id==='delivery').state,'waiting');assert.equal(steps.find(s=>s.id==='result').state,status==='completed'?'finished':status);}
});
test('final report is the agent messages after the last tool call, never command output',()=>{
 const track=reportTracker();
 track({kind:'message',text:'[WARPSPEED_STAGE:review] Reading the diff.'});
 track({kind:'command',text:'/bin/zsh -lc "gh api x"\nsource code\nExit: 0'});
 assert.equal(track({kind:'message',text:'[WARPSPEED_STAGE:checks] **Summary** first'}),'**Summary** first');
 assert.equal(track({kind:'message',text:'second'}),'**Summary** first\n\nsecond');
 assert.equal(track({kind:'start'}),null);
});
test('older runs derive the report from trailing messages and hide it for unfinished runs',()=>{
 const run={status:'completed',output:'Starting Codex…\n[WARPSPEED_STAGE:review] Looking.\n\nFinal **answer**\n\n- point one\n\n',progress:[{stage:'prepare',text:'Preparing'},{stage:'review',text:'Looking.'},{stage:'review',text:'/bin/zsh -lc "sed -n 1,9p a.ts"\nconst a=1;'},{stage:'review',text:'Final **answer**\n\n- point one'},{stage:'result',text:'Agent finished.'}]};
 assert.equal(runReport(run),'Final **answer**\n\n- point one');
 assert.equal(isCommandEntry(run,run.progress[2]),true);assert.equal(isCommandEntry(run,run.progress[3]),false);
 assert.equal(runReport({...run,status:'failed'}),'');
 assert.equal(runReport({...run,report:'Stored'}),'Stored');
 assert.equal(runReport({...run,progress:[...run.progress.slice(0,3),run.progress[4]]}),'');
});
test('legacy runs do not invent historical stage logs',()=>{const steps=journeySteps({action:'repair',status:'running',agentStartedAt:'now'});assert.equal(steps.find(s=>s.state==='active').id,'review');assert.equal(steps.flatMap(s=>s.logs).length,0);});

test('a check rerun with its output sent to a log counts as the same check, so its pass replaces the earlier failure',()=>{
 const run="/bin/zsh -lc 'npx --no-install vitest run --project cli a.test.ts b.test.ts'";
 assert.equal(sameCheck("/bin/zsh -lc 'npx --no-install vitest run --project cli a.test.ts b.test.ts > .e2e/warpspeed-13564/provider-tests.log 2>&1'"),run);
 assert.equal(sameCheck("/bin/zsh -lc 'npx --no-install vitest run --project cli a.test.ts b.test.ts 2>&1 | tail -40'"),run);
 assert.equal(sameCheck("/bin/zsh -lc 'npx --no-install vitest run --project cli a.test.ts b.test.ts | tee out.log'"),run);
 assert.notEqual(sameCheck("/bin/zsh -lc 'npx --no-install vitest run --project cli a.test.ts'"),run,'a narrower test run is a different check');
 assert.equal(sameCheck("/bin/zsh -lc 'npm run build && npm test'"),"/bin/zsh -lc 'npm run build && npm test'");
});


test('indexed run coverage preserves the full matching contract and server order',()=>{
 const pr={id:'pr-7',repo:'Org/one',number:7,state:'OPEN',createdAt:'2026-11-20T00:00:00Z',url:'https://github.com/Org/one/pull/7'};
 const runs=[
  {id:'same-number-elsewhere',scope:['Other/one'],issueTask:'implement',openedPRs:[7],startedAt:'2026-11-19T00:00:00Z'},
  {id:'project-active',scope:['org/ONE'],status:'running'},
  {id:'named-url',command:'Warp Speed goal '+pr.url},
  {id:'explicit',prIds:[pr.id]},
  {id:'completed-project',prResults:[{prId:pr.id}],status:'completed'},
  {id:'launch-after-older-pr',issueTask:'implement',openedPRs:[7],scope:['ORG/one'],startedAt:'2026-11-21T00:00:00Z'},
  {id:'owns-launch',issueTask:'implement',openedPRs:[7],scope:['ORG/one'],startedAt:'2026-11-19T00:00:00Z'},
  {id:'continued',issueTask:'implement',scope:['org/one'],startedAt:'2026-11-21T00:00:00Z',issueShortlist:{issues:[{pr:{number:7,action:'continued'}}]}},
  {id:'duplicate-sources',prId:pr.id,prIds:[pr.id],command:pr.url},
  {id:'results-for-other-target',prIds:['other'],prResults:[{prId:pr.id}]},
  {id:'review-no-target',reviewTask:'review',scope:['org/one'],status:'running'},
 ];
 const find=indexRunCoverage(runs);
 assert.deepEqual(find(pr).map(r=>r.id),['project-active','named-url','explicit','completed-project','owns-launch','continued','duplicate-sources']);
 for(const candidate of [pr,{...pr,state:'MERGED'}, {...pr,id:'pr-8',number:8,url:pr.url.replace('/7','/8')}]){
  assert.deepEqual(find(candidate),runs.filter(run=>runCoversPR(run,candidate)));
 }
});

test('Shepherd distinguishes a workflow approval wait from a failed Repair',()=>{
 const refusal={kind:'nudge',status:'failed',refused:true,output:'Why Shepherd looked: review\n\n**Could not start the agent:** Tests (AMD), CodeQL on ebab148 wait for a maintainer to approve running workflows for this fork.'};
 assert.match(runReport(refusal),/Repair did not start/);
 assert.match(runReport({kind:'nudge',status:'completed',waitReason:'ci-approval'}),/Repair did not start/);
 for(const patch of [{startedRun:'repair'},{kind:'command'},{error:'timeout'},{refused:false},{output:'**Could not start the agent:** GitHub returned 502.'}])
  assert.equal(runReport({...refusal,...patch}),'');
});
