import {test} from 'node:test';import assert from 'node:assert/strict';
import {addProgress,agentProgress,journeySteps,reportTracker,runReport,isCommandEntry,sameCheck} from '../public/run-progress.js';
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
