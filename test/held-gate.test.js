// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { prSignals, heldGates } from '../public/pr-status.js';

const head = 'dd99bc4de96283a4ff3b0e06f6c69c97e50ee729';
const pr = extra => ({ state: 'OPEN', headRefOid: head, statusCheckRollup: [
  { __typename: 'CheckRun', name: 'review', workflowName: 'Security Review', status: 'COMPLETED', conclusion: 'SUCCESS' },
  { __typename: 'StatusContext', context: 'openclaw/ci-gate', state: 'FAILURE' }], ...extra });

test('a summing-up status that fails only because the workflows await approval waits with them', () => {
  const held = pr({ evidence: { head, workflows: [{ name: 'CI', status: 'completed', conclusion: 'action_required' }] } });
  const ci = prSignals(held).ci;
  assert.equal(ci.approvalRequired, true);
  assert.equal(ci.failed, 0);
  assert.equal(heldGates(held, held.statusCheckRollup)[1].heldByApproval, true);
});

test('with nothing held, the same status is a real failure', () => {
  assert.equal(prSignals(pr({})).ci.failed, 1);
  const old = pr({ parkedRuns: { head: 'other', approval: ['CI'] } });
  assert.equal(prSignals(old).ci.failed, 1, 'approval held on another head does not count');
});

test('runs held for approval are not called a repository setup failure', () => {
  const src = readFileSync(new URL('../public/readiness.js', import.meta.url), 'utf8');
  assert.match(src, /Waiting for a maintainer to approve \$\{a\.join\(', '\)\} on this head\./);
});

test('Shepherd finding the PR waits on others after a run supersedes that run\'s old block', () => {
  const app = readFileSync(new URL('../public/app.js', import.meta.url), 'utf8');
  assert.match(app, /nudged\?\.state==='waiting'&&Date\.parse\(nudged\.checkedAt\|\|nudged\.seenAt\|\|0\)>ended/);
});
