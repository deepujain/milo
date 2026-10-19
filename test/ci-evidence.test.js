import test from 'node:test';
import assert from 'node:assert/strict';
import {latestWorkflows,fetchEvidence,gateBlockers,linkedWorkflows,workflowRunsSince,backfillGateJobs} from '../lib/ci-evidence.js';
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

test('CodeRabbit keeps its status text, so a green "Review skipped" status is not read as a review',async()=>{
 const e=await fetchEvidence({repo:'a/b',headRefOid:'head'},async args=>{
  if(args[1].includes('/actions/'))throw new Error('offline');
  if(args[1].includes('/statuses'))return JSON.stringify([[{context:'CodeRabbit',state:'success',description:'Review skipped: draft pull request',created_at:'2026-10-19'}]]);
  return JSON.stringify([{check_runs:[]}]);
 });
 assert.equal(e.rabbit.description,'Review skipped: draft pull request');
});

test('a failed gate run reports its blocker count and areas from the failing job annotation', ()=>{
  const msg='PR Review Advisor is blocked: 3 P0/P1 finding(s) (customer-value-behavior, delivery-flow, security-built-in-quality); 0 unresolved E2E recommendation(s) (none).';
  assert.deepEqual(gateBlockers([msg]),{count:3,areas:['customer-value-behavior','delivery-flow','security-built-in-quality'],message:msg});
  assert.deepEqual(gateBlockers(['Something else broke']),{count:null,areas:[],message:'Something else broke'},'without a count the message still explains the failure');
  assert.equal(gateBlockers([]),null);
  const e2e='PR Review Advisor is blocked: 0 P0/P1 finding(s) (none); 2 unresolved E2E recommendation(s) (customer-value-behavior, verification-mistake-proofing).';
  assert.deepEqual(gateBlockers([e2e]).e2e,{count:2,areas:['customer-value-behavior','verification-mistake-proofing']},'zero findings can still block on coverage');
});

test('a gate that ran for the head wins over its later skipped gate-off run', () => {
  const head = 'a'.repeat(40), pr = {number: 7, headRefOid: head};
  const run = (id, conclusion, created_at, gate) => ({id, workflow_id: 9, event: 'workflow_run', head_sha: 'main', name: `Advisor after CI PR #7 head ${head} gate ${gate}`, status: 'completed', conclusion, created_at, html_url: `u/${id}`});
  const [w] = linkedWorkflows([run(1, 'success', '2026-01-01T00:10:00Z', true), run(2, 'skipped', '2026-01-01T00:20:00Z', false)], pr);
  assert.equal(w.id, 1);
  assert.equal(w.conclusion, 'success');
});

test('workflow_run pages after the first are read together when GitHub gives the total', async () => {
  let open = 0, most = 0;
  const gh = async args => { const page = Number(/&page=(\d+)/.exec(args[1])[1]); open++; most = Math.max(most, open); await new Promise(r => setTimeout(r, 5)); open--; return JSON.stringify({total_count: 1250, workflow_runs: Array.from({length: page < 13 ? 100 : 50}, (_, i) => ({id: page * 1000 + i}))}); };
  const runs = await workflowRunsSince('repos/o/r', '2026-01-01T00:00:00Z', gh);
  assert.equal(runs.length, 1000, 'still stops at ten pages');
  assert.equal(runs[0].id, 1000);assert.equal(runs[999].id, 10099, 'pages stay in order');
  assert.equal(most, 9);
});
test('workflow_run lookup pages back past the first hundred runs', async () => {
  const asked = [];
  const gh = async args => { asked.push(args[1]); const page = Number(/&page=(\d+)/.exec(args[1])[1]); return JSON.stringify({workflow_runs: Array.from({length: page < 3 ? 100 : 4}, (_, i) => ({id: page * 1000 + i}))}); };
  const runs = await workflowRunsSince('repos/o/r', '2026-01-01T00:00:00Z', gh);
  assert.equal(runs.length, 204);
  assert.equal(asked.length, 3);
  assert.match(asked[0], /created=2026-01-01T00:00:00Z\.\.2026-01-02T00:00:00Z/);
});

test('gate runs saved without their job list are read once so each job gets a lane',async()=>{
  const old={id:7,name:'Advisor after CI PR #5',status:'completed',conclusion:'success',jobs:{total:2,passed:2}};
  const listed={id:8,name:'Other gate',status:'completed',conclusion:'success',jobs:{total:1,list:[{name:'a',state:'success'}]}};
  const skipped={id:9,name:'Off gate',status:'completed',conclusion:'skipped'};
  const prs=[{repo:'o/r',evidence:{linked:[old,listed,skipped]}},{repo:'o/r'}],asked=[];
  const gh=async args=>{asked.push(args[1]);
    if(/runs\/7\/jobs/.test(args[1]))return JSON.stringify({jobs:[{id:1,name:'Build',status:'completed',conclusion:'success'},{id:2,name:'Specialist / Docs',status:'completed',conclusion:'success'}]});
    throw new Error(`unexpected ${args[1]}`);};
  assert.equal(await backfillGateJobs(prs,gh),1);
  assert.deepEqual(old.jobs.list.map(j=>[j.name,j.state]),[['Build','success'],['Specialist / Docs','success']]);
  assert.deepEqual(asked,['repos/o/r/actions/runs/7/jobs?per_page=100&page=1'],'runs that already list jobs, or were skipped, are not read');
  assert.equal(await backfillGateJobs(prs,gh),0,'a second pass reads nothing');
});
