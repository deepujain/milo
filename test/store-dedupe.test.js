// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {dedupePRs} from '../lib/store.js';

test('a PR tracked twice folds into its first record and runs follow it', () => {
  const url = 'https://github.com/NVIDIA/NemoClaw/pull/13582';
  const state = {
    prs: [{id: 'sync', url, number: 13582, evidence: {checks: 3}}, {id: 'launch', url: url.toUpperCase(), number: 13582, repairPush: {sha: 'abc'}}],
    runs: [{id: 'r', issueTask: 'implement', prIds: ['launch'], prHeads: {launch: 'abc'}}, {id: 'g', prId: 'launch', prIds: ['sync', 'launch']}],
    prQueue: {items: [{prId: 'launch'}]},
  };
  assert.equal(dedupePRs(state), 1);
  assert.deepEqual(state.prs.map(p => p.id), ['sync']);
  assert.deepEqual(state.prs[0].repairPush, {sha: 'abc'});
  assert.deepEqual(state.runs[0].prIds, ['sync']);
  assert.deepEqual(state.runs[0].prHeads, {sync: 'abc'});
  assert.equal(state.runs[1].prId, 'sync');
  assert.deepEqual(state.runs[1].prIds, ['sync']);
  assert.equal(state.prQueue.items[0].prId, 'sync');
  assert.equal(dedupePRs(state), 0);
});

test('a Launch looks its PR up again after fetching it, and syncs keep the record it holds', () => {
  const src = readFileSync(new URL('../server.js', import.meta.url), 'utf8');
  assert.match(src, /const fresh=await fetchPR\([^;]+\),known=tracked\(url\)/);
  assert.doesNotMatch(src, /store\.state\.prs\[store\.state\.prs\.indexOf\(/);
});
