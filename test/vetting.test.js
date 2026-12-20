// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import { readiness, headState } from '../public/readiness.js';
import { nextAction, agentStateKey } from '../public/pr-status.js';

const head = '11e5d8f87877b8dfcd3733eb26bdcd0a9ede1375';
const vet = { author: { login: 'copy-pr-bot' }, createdAt: '2026-11-15T13:42:54Z', body: "This pull request requires additional validation before any workflows can run on NVIDIA's runners." };
const pr = (extra = {}) => ({ state: 'OPEN', isDraft: false, number: 9454, repo: 'NVIDIA/Megatron-LM', headRefOid: head, author: { login: 'me' }, mergeable: 'MERGEABLE', reviewDecision: 'REVIEW_REQUIRED',
  statusCheckRollup: [{ name: 'DCO', conclusion: 'SUCCESS', status: 'COMPLETED' }], comments: [vet], ...extra });

test('copy-pr-bot vetting not given for this head waits on a vetter at CI, not a failure', () => {
  const p = pr(), r = readiness(p, { required: null });
  assert.equal(r.summary.state, 'blocked');
  assert.equal(r.summary.gate, 'ok-to-test');
  const n = nextAction({ ...p, readiness: { ...r.summary, rows: r.rows, head, key: agentStateKey(p) } });
  assert.equal(n.label, 'Waiting for /ok to test');
  assert.equal(n.approval, true);
  const h = headState({ pr: { ...p, readiness: { ...r.summary, rows: r.rows, head } }, rows: r.rows });
  assert.deepEqual(h.verdict, { kind: 'wait', text: 'Approval required' });
});

test('/ok to test naming this head clears it; one naming an older head or written by the author does not', () => {
  const ok = c => readiness(pr({ comments: [vet, c] }), { required: null }).rows.some(x => x.id === 'ok-to-test');
  assert.equal(ok({ author: { login: 'vetter' }, createdAt: '2026-11-16T00:00:00Z', body: `/ok to test ${head}` }), false);
  assert.equal(ok({ author: { login: 'vetter' }, createdAt: '2026-11-16T00:00:00Z', body: '/ok to test 140a7e3782c8' }), true);
  assert.equal(ok({ author: { login: 'me' }, createdAt: '2026-11-16T00:00:00Z', body: `/ok to test ${head}` }), true);
});

test('approval bots failing until the teams approve are the review, not a CI failure', () => {
  const bots = [{ name: 'codeowners-approval', conclusion: 'FAILURE', status: 'COMPLETED' }, { name: 'multi-approval-bot-summary', conclusion: 'FAILURE', status: 'COMPLETED' }, { name: 'unit tests', conclusion: 'SUCCESS', status: 'COMPLETED' }];
  const p = pr({ comments: [], statusCheckRollup: bots }), r = readiness(p, { required: null });
  assert.ok(!r.rows.some(x => x.kind === 'checks' && x.state === 'failed'));
  const h = headState({ pr: { ...p, readiness: { ...r.summary, rows: r.rows, head } }, rows: r.rows });
  assert.notEqual(h.stations.ci.state, 'failed');
  const approved = readiness({ ...p, reviewDecision: 'APPROVED' }, { required: null });
  assert.ok(approved.rows.some(x => x.kind === 'checks' && x.state === 'failed'), 'still failing once approved is a real failure');
});

test('current-head CI supersedes the bot reminder and exposes a denied rerun to Shepherd',async()=>{
  const {executionRecord}=await import('../lib/pr-execution.js');
  const {prWorkflowStatus}=await import('../public/pr-status.js');
  const now=Date.now(),url='https://github.com/o/r/actions/runs/123/job/4';
  const job={workflowName:'CI',name:'test',status:'COMPLETED',conclusion:'FAILURE',detailsUrl:url};
  const p=pr({id:'p',reviewDecision:'APPROVED',observedAt:new Date(now).toISOString(),statusCheckRollup:[job]});
  const r=readiness(p,{required:['test']});
  assert.equal(r.summary.gate,'checks:ci');
  assert.equal(r.rows.some(x=>x.id==='ok-to-test'),false);
  p.readiness={...r.summary,head,rows:r.rows.filter(x=>x.applicability!=='n/a')};
  const run={id:'r',kind:'command',action:'launch',status:'completed',prIds:['p'],finishedAt:new Date(now-1000).toISOString(),goal:{end:{kind:'blocked',head,deniedReruns:['123']}}};
  p.execution=executionRecord({pr:p,runs:[run],now});
  assert.equal(p.execution.blocker,'rerun-denied');
  assert.equal(prWorkflowStatus(p).key,'approval');
  assert.match(prWorkflowStatus(p).detail,/rerun/i);
  for(const result of [{status:'IN_PROGRESS',conclusion:null},{conclusion:'SUCCESS'}]){
    const next=readiness({...p,statusCheckRollup:[{...job,...result}]},{required:['test']});
    assert.ok(!next.rows.some(x=>x.id==='ok-to-test'));
  }
});

test('bookkeeping, skipped jobs and stale workflow evidence do not authorize protected CI',()=>{
  const checks=['CodeRabbit','DCO','check-approval','Validate PR Issue References','docs preview','CodeQL'].map(name=>({name,status:'COMPLETED',conclusion:'SUCCESS'}));
  checks.push({workflowName:'CI',name:'changes',status:'COMPLETED',conclusion:'SUCCESS'},{workflowName:'CI',name:'test',status:'COMPLETED',conclusion:'SKIPPED'});
  const p=pr({statusCheckRollup:checks,evidence:{head:'older',workflows:[{name:'CI',status:'completed',conclusion:'success'}]}});
  assert.equal(readiness(p).summary.gate,'ok-to-test');
});

test('partial CI names the remaining authorization without hiding failed jobs or open reviews',async()=>{
  const {prWorkflowStatus}=await import('../public/pr-status.js');
  const job={name:'build',workflowName:'Build and Test',status:'COMPLETED',conclusion:'SUCCESS'};
  const p=pr({statusCheckRollup:[job,{...job,name:'E2E matrix',conclusion:'SKIPPED'}]});
  const facts={required:['build','E2E matrix','E2E linux']};
  const r=readiness(p,facts);
  assert.equal(r.summary.gate,'ok-to-test');
  assert.match(r.summary.detail,/E2E/);
  assert.doesNotMatch(r.summary.detail,/No CI has started/);
  p.readiness={head,rows:[...r.rows,{kind:'review-tool',state:'stale'}]};
  assert.equal(prWorkflowStatus(p).key,'approval');
  p.readiness.rows.push({id:'findings',state:'failed'});
  assert.notEqual(prWorkflowStatus(p).key,'approval');
  job.conclusion='FAILURE';
  assert.equal(readiness(p,facts).summary.gate,'checks:build');
});
