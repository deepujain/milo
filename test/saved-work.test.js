// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {savedWorkClaim} from '../lib/checkouts.js';

test('a Launch report that committed without publishing names its commit and worktree',()=>{
 const report='docker run --init --rm -w /input -v /Users/me/warpspeed/.worktrees/gateway-api-4674:/input image\n\nImplemented #4674 locally in commit `f11c3a59`. [Review the 32-line change](/Users/me/warpspeed/.worktrees/gateway-api-4674/geps/gep-1294/index.md:188).';
 assert.deepEqual(savedWorkClaim(report),{commit:'f11c3a59',path:'/Users/me/warpspeed/.worktrees/gateway-api-4674'});
 assert.deepEqual(savedWorkClaim('Committed as abc1234 in /tmp/x/.worktrees/nat-12.'),{commit:'abc1234',path:'/tmp/x/.worktrees/nat-12'});
 assert.equal(savedWorkClaim('Opened PR #12. No local commits remain.'),null);
 assert.equal(savedWorkClaim('commit `f11c3a59` only'),null,'no worktree, nothing to hand off');
});

import {worktreeHome,worktreePlan} from '../lib/checkouts.js';
test('PR and issue worktrees sit at <base>/<owner>/<repo>/pr-N or issue-N',()=>{
 assert.equal(worktreeHome('/w','Kubernetes-SIGs/gateway-api'),'/w/kubernetes-sigs/gateway-api');
 assert.deepEqual(worktreePlan('/w',{repo:'kubernetes-sigs/gateway-api',prs:[{number:12}],issueUrls:['https://github.com/kubernetes-sigs/gateway-api/issues/4674']}),
  [{label:'PR #12',path:'/w/kubernetes-sigs/gateway-api/pr-12'},{label:'issue #4674',path:'/w/kubernetes-sigs/gateway-api/issue-4674'}]);
});
