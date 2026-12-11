// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,readdir,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {latestWorkflows,fetchEvidence,gateBlockers,linkedWorkflows,workflowRunsSince,backfillGateJobs,specialistOutput,specialistOutputs} from '../lib/ci-evidence.js';

test('each Advisor specialist output is read from its artifact once: findings, recommended E2E and unresolved E2E asks', async () => {
  const dir=await mkdtemp(join(tmpdir(),'warpspeed-spec-'));
  const calls=[];
  const gh=async args=>{calls.push(args);const into=args[args.indexOf('--dir')+1];
    for(const [name,interest,ledger,receipt] of [
      ['pr-review-specialist-delivery-flow-1','delivery-flow',{findings:[{title:'Old',severity:'P1'}]},{advisor:{recommendations:[],unresolvedRecommendations:[]}}],
      ['pr-review-specialist-delivery-flow-2','delivery-flow',{findings:[]},{advisor:{recommendations:[],unresolvedRecommendations:['Run the existing manual-only `common-egress-agent` E2E job.']}}],
      ['pr-review-specialist-security-built-in-quality-2','security-built-in-quality',{findings:[{title:'Token logged',severity:'P1',path:'src/a.ts',line:4}]},{advisor:{recommendations:[{selectorType:'job',id:'network-policy',reason:'r'}],unresolvedRecommendations:[]}}]]){
      await mkdir(join(into,name),{recursive:true});
      await writeFile(join(into,name,`pr-review-${interest}-findings.json`),JSON.stringify(ledger));
      await writeFile(join(into,name,`pr-review-${interest}-e2e.json`),JSON.stringify(receipt));
    }return '';};
  try{
    const out=await specialistOutputs('repos/o/r',{id:7,attempt:2},gh,{dir});
    assert.deepEqual(calls[0].slice(0,6),['run','download','7','--repo','o/r','--pattern']);
    assert.deepEqual(out['delivery-flow'],{findings:[],recommended:[],unresolved:[{job:'common-egress-agent',text:'Run the existing manual-only `common-egress-agent` E2E job.'}]},'the newest attempt wins');
    assert.deepEqual(out['security-built-in-quality'],{findings:[{title:'Token logged',severity:'P1',path:'src/a.ts',line:4}],recommended:['network-policy'],unresolved:[]});
    assert.deepEqual((await readdir(dir)).filter(f=>!f.startsWith('run-')),['7-2.json'],'downloads are removed and the parsed outputs kept');
    assert.deepEqual(await specialistOutputs('repos/o/r',{id:7,attempt:2},gh,{dir}),out);
    assert.equal(calls.length,1,'a finished run attempt is downloaded once');
    assert.deepEqual(specialistOutput(null,null),{findings:[],recommended:[],unresolved:[],missing:true});
  }finally{await rm(dir,{recursive:true,force:true});}
});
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

test('approval evidence excludes a different PR at the same head',async()=>{
 const pr={repo:'a/b',number:7,headRefOid:'head'};
 const held=(id,pull_requests)=>({id,workflow_id:id,event:'pull_request',head_sha:'head',name:'Tests',
  status:'completed',conclusion:'action_required',pull_requests});
 const e=await fetchEvidence(pr,async args=>{
  if(args[1].includes('/actions/runs?head_sha='))return JSON.stringify([{workflow_runs:[held(1,[{number:8}]),held(2,[{number:7}]),held(3,[])]}]);
  if(args[1].includes('/check-runs'))return JSON.stringify([{check_runs:[]}]);
  return JSON.stringify([]);
 });
 assert.deepEqual(e.workflows.map(r=>r.id).sort(),[2,3]);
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
  const runs = await workflowRunsSince('repos/o/paged', '2026-01-01T00:00:00Z', gh);
  assert.equal(runs.length, 204);
  assert.equal(asked.length, 3);
  assert.match(asked[0], /created=2026-01-01T00:00:00Z\.\.2026-01-02T01:00:00Z/);
});
test('PRs pushed in the same hour share one workflow_run listing for a short while', async () => {
  const asked = [];
  const gh = async args => { asked.push(args[1]); return JSON.stringify({workflow_runs: [{id: asked.length}]}); };
  const now = Date.parse('2026-01-01T12:30:00Z');
  const a = await workflowRunsSince('repos/o/shared', '2026-01-01T09:05:00Z', gh, 10, now);
  const b = await workflowRunsSince('repos/o/shared', '2026-01-01T09:55:10Z', gh, 10, now + 30000);
  assert.equal(asked.length, 1, 'one listing for both');
  assert.deepEqual(a, b);
  assert.match(asked[0], /created=2026-01-01T09:00:00Z\.\./, 'the window starts on the hour');
  await workflowRunsSince('repos/o/shared', '2026-01-01T09:05:00Z', gh, 10, now + 120000);
  assert.equal(asked.length, 2, 'read again once the listing is old');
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
