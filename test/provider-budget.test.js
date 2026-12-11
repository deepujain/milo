// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {codexQuota,codexUsage} from '../lib/provider-quota.js';
import {providerBudgetCards} from '../public/provider-budget.js';
import {quotaProtection} from '../public/quota-policy.js';
const now=Date.parse('2026-11-22T12:00:00Z');
test('a low Codex allowance turns on priority-only protection',()=>{
 const o=codexQuota({rateLimits:{primary:{usedPercent:82}}},now);
 assert.equal(o.remainingPercent,18);
 assert.equal(quotaProtection({settings:{},quotaBudget:{codex:{observation:o}}},'codex',now).active,true);
});
test('Codex preserves both quota windows and uses the tightest',()=>{
 const o=codexQuota({rateLimits:{primary:{usedPercent:10,windowDurationMins:300},secondary:{usedPercent:95,windowDurationMins:10080}}},now);
 assert.equal(o.windows.length,2);assert.equal(o.remainingPercent,5);assert.equal(o.budget,100);assert.equal(o.unit,'percent');
});
test('Orbit cards distinguish unknown, stale and verified capacity and escape provider text',()=>{
 const unknown=providerBudgetCards({providers:{codex:{observation:{used:5000,unit:'USD',remainingPercent:null,at:new Date(now).toISOString(),message:'Budget <unknown>'}}}},now);
 assert.match(unknown,/\$5,000/);assert.match(unknown,/Unknown/);assert.match(unknown,/Budget &lt;unknown&gt;/);assert.doesNotMatch(unknown,/>0%/);
 const snapshot={settings:{threshold:20},providers:{codex:{observation:codexQuota({rateLimits:{primary:{usedPercent:85}}},now)}}};
 assert.match(providerBudgetCards(snapshot,now),/15%/);assert.match(providerBudgetCards(snapshot,now),/pc-ringbox/);
 const stale=providerBudgetCards(snapshot,now+11*60000);assert.match(stale,/Stale; refresh/);assert.doesNotMatch(stale,/class="fx-chip">Live allowance/);
});

test('Codex monthly token activity excludes earlier months and cannot imply an allowance',()=>{
 const usage=codexUsage({dailyUsageBuckets:[{startDate:'2026-10-31',tokens:999},{startDate:'2026-11-01',tokens:20},{startDate:'2026-11-22',tokens:30},{startDate:'2026-11-23',tokens:999}]},now);
 assert.deepEqual(usage,{tokens:50,from:'2026-11-01',through:'2026-11-22'});assert.equal(codexUsage({},now),null);
 assert.match(providerBudgetCards({providers:{codex:{observation:{at:new Date(now).toISOString(),remainingPercent:null,accountUsage:usage}}}},now),/This month · UTC/);
});
