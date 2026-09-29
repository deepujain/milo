import {test} from 'node:test';import assert from 'node:assert/strict';
import {addProgress,agentProgress,journeySteps} from '../public/run-progress.js';
test('stage tracking follows explicit announcements and can return to review',()=>{
 const run={action:'loop',status:'running'};addProgress(run,'prepare','Checkout ready');
 agentProgress(run,'[PULSAR_STAGE:review] Reading diff.');
 agentProgress(run,'[PULSAR_STAGE:repair] Fixing the defect.');
 agentProgress(run,'[PULSAR_STAGE:review] Checking the patch again.');
 const steps=journeySteps(run);assert.equal(steps.find(s=>s.state==='active').id,'review');
 assert.equal(steps.find(s=>s.id==='repair').logs.length,1);assert.equal(steps.find(s=>s.id==='checks').state,'waiting');
 assert.equal(steps.find(s=>s.id==='review').logs.length,2);
});
test('finished or failed process never invents successful checks or delivery',()=>{
 for(const status of ['failed','completed','stopped']){const run={action:'autopilot',status};addProgress(run,'prepare','Starting');addProgress(run,'result','Ended');const steps=journeySteps(run);assert.equal(steps.find(s=>s.id==='checks').state,'waiting');assert.equal(steps.find(s=>s.id==='delivery').state,'waiting');assert.equal(steps.find(s=>s.id==='result').state,status==='completed'?'finished':status);}
});
test('legacy runs do not invent historical stage logs',()=>{const steps=journeySteps({action:'repair',status:'running',agentStartedAt:'now'});assert.equal(steps.find(s=>s.state==='active').id,'review');assert.equal(steps.flatMap(s=>s.logs).length,0);});
