import test from 'node:test';
import assert from 'node:assert/strict';
import {latestWorkflows,fetchEvidence,gateBlockers} from '../lib/ci-evidence.js';
test('latest workflow attempts replace historic failure and preserve other workflows',()=>{
 const base={workflow_id:1,event:'pull_request',head_sha:'head',html_url:'https://github.com/a/b/actions/runs/1'};
 const rows=latestWorkflows([{...base,id:1,run_started_at:'2026-09-20',conclusion:'failure'},{...base,id:2,run_attempt:3,run_started_at:'2026-09-22',conclusion:'success'},{...base,id:3,workflow_id:2,run_started_at:'2026-09-21',conclusion:'failure'},{...base,id:4,head_sha:'old',run_started_at:'2026-09-23'}],'head');
 assert.equal(rows.length,2);assert.equal(rows[0].attempt,3);assert.equal(rows[0].conclusion,'success');assert.equal(rows[1].conclusion,'failure');assert.match(rows[0].url,/attempts\/3$/);
});
test('CodeRabbit uses latest timestamp and failed requests remain unknown',async()=>{
 const e=await fetchEvidence({repo:'a/b',headRefOid:'head'},async args=>{
 if(args[1].includes('/actions/'))throw new Error('offline');
 if(args[1].includes('/statuses'))return JSON.stringify([[{context:'CodeRabbit',state:'pending',created_at:'2026-09-22'},{context:'CodeRabbit',state:'success',created_at:'2026-09-21'}]]);
 return JSON.stringify([{check_runs:[]}]);
 });assert.equal(e.ciError,true);assert.equal(e.rabbit.state,'pending');assert.equal(e.rabbit.at,'2026-09-22');
});

test('a failed gate run reports its blocker count and areas from the failing job annotation', ()=>{
  const msg='PR Review Advisor is blocked: 3 P0/P1 finding(s) (customer-value-behavior, delivery-flow, security-built-in-quality); 0 unresolved E2E recommendation(s) (none).';
  assert.deepEqual(gateBlockers([msg]),{count:3,areas:['customer-value-behavior','delivery-flow','security-built-in-quality'],message:msg});
  assert.deepEqual(gateBlockers(['Something else broke']),{count:null,areas:[],message:'Something else broke'},'without a count the message still explains the failure');
  assert.equal(gateBlockers([]),null);
});
