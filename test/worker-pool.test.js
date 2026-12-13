// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  WORKER_POOL_DEFAULT,
  HOST_MACHINE,
  recommendWorkerPool,
  detectHostMachine,
  normalizeWorkerPool,
  isNightWindow,
  effectivePoolCap,
  reservedLaunchSlots,
  repairSlotCap,
  heavyTestSlots,
  loopBreakerLimit,
} from '../lib/worker-pool.js';
import { nudgePlan } from '../lib/monitor.js';

const atHour = h => new Date(2026, 11, 13, h, 30, 0);

test('day/night schedule switches between dayAgents (7 AM–10 PM) and nightAgents (10 PM–7 AM)', () => {
  const settings = { maxAgents: 50, workerPool: { schedule: true, dayAgents: 8, nightAgents: 12 } };
  assert.equal(isNightWindow(settings.workerPool, atHour(10)), false);
  assert.equal(isNightWindow(settings.workerPool, atHour(21)), false);
  assert.equal(isNightWindow(settings.workerPool, atHour(22)), true);
  assert.equal(isNightWindow(settings.workerPool, atHour(3)), true);
  assert.equal(isNightWindow(settings.workerPool, atHour(6)), true);
  assert.equal(isNightWindow(settings.workerPool, atHour(7)), false);

  assert.equal(effectivePoolCap(settings, atHour(11)), 8);
  assert.equal(effectivePoolCap(settings, atHour(23)), 12);
  assert.equal(effectivePoolCap({ maxAgents: 6, workerPool: { schedule: false, dayAgents: 8, nightAgents: 12 } }, atHour(23)), 6);
});

test('repairSlotCap reserves launch slots only when launches are waiting, and borrows them when idle', () => {
  const settings = { workerPool: { schedule: true, dayAgents: 8, nightAgents: 12, reservedLaunchDay: 1, reservedLaunchNight: 2 } };
  assert.equal(reservedLaunchSlots(settings, atHour(12)), 1);
  assert.equal(reservedLaunchSlots(settings, atHour(23)), 2);

  // Day: 8 total, 1 reserved for launch => 7 for repairs when launches wait, 8 when none wait or 1 launch already active
  assert.equal(repairSlotCap(settings, { launchesWaiting: true, activeLaunches: 0 }, atHour(12)), 7);
  assert.equal(repairSlotCap(settings, { launchesWaiting: true, activeLaunches: 1 }, atHour(12)), 8);
  assert.equal(repairSlotCap(settings, { launchesWaiting: false, activeLaunches: 0 }, atHour(12)), 8);

  // Night: 12 total, 2 reserved => 10 when 0 launches active, 11 when 1 active, 12 when 2 active or none waiting
  assert.equal(repairSlotCap(settings, { launchesWaiting: true, activeLaunches: 0 }, atHour(23)), 10);
  assert.equal(repairSlotCap(settings, { launchesWaiting: true, activeLaunches: 1 }, atHour(23)), 11);
  assert.equal(repairSlotCap(settings, { launchesWaiting: true, activeLaunches: 2 }, atHour(23)), 12);
  assert.equal(repairSlotCap(settings, { launchesWaiting: false, activeLaunches: 0 }, atHour(23)), 12);
});

test('normalizeWorkerPool validates ranges and merges partial updates', () => {
  const next = normalizeWorkerPool({ schedule: true, heavySlots: 4, loopBreakerLimit: 3 }, WORKER_POOL_DEFAULT);
  assert.equal(next.schedule, true);
  assert.equal(next.heavySlots, 4);
  assert.equal(next.dayAgents, 8);
  assert.equal(heavyTestSlots({ workerPool: next }, 2), 4);
  assert.equal(loopBreakerLimit({ workerPool: next }), 3);

  assert.throws(() => normalizeWorkerPool({ dayAgents: 0 }), /Day agents/);
  assert.throws(() => normalizeWorkerPool({ heavySlots: 20 }), /Heavy test/);
  assert.throws(() => normalizeWorkerPool({ loopBreakerLimit: -1 }), /PR loop breaker/);
});

test('nudgePlan loop breaker pauses auto-repair after N consecutive attempts on the same PR state and resets on change', () => {
  const now = Date.now();
  const key = 'abc1234|ci|MERGEABLE|0';
  const entry = {
    nudges: [
      { at: new Date(now - 3 * 3600000).toISOString(), key },
      { at: new Date(now - 2 * 3600000).toISOString(), key },
      { at: new Date(now - 1 * 3600000).toISOString(), key },
    ],
  };
  const paused = nudgePlan({ entry, cls: { state: 'stalled', key }, now, loopLimit: 3 });
  assert.equal(paused.act, 'skip');
  assert.equal(paused.loopBroken, true);
  assert.match(paused.why, /loop breaker/i);

  // Changing the PR state (new commit / new review / checks changed) resumes auto-repair automatically.
  const resumed = nudgePlan({ entry, cls: { state: 'stalled', key: 'def5678|ci|MERGEABLE|0' }, now, loopLimit: 3 });
  assert.equal(resumed.act, 'diagnose');

  // loopLimit 0 disables the breaker.
  const disabled = nudgePlan({ entry, cls: { state: 'stalled', key }, now, loopLimit: 0 });
  assert.equal(disabled.act, 'diagnose');
});

test('recommendWorkerPool scales day/night/heavy/reserved counts to host CPU, RAM, and disk', () => {
  // Apple M4: 10 cores, 24 GB RAM, 373 GB free disk
  assert.deepEqual(recommendWorkerPool({ cores: 10, ramGB: 24, diskGB: 373 }), {
    dayAgents: 8,
    nightAgents: 12,
    reservedLaunchDay: 1,
    reservedLaunchNight: 2,
    heavySlots: 3,
    loopBreakerLimit: 3,
    bottleneck: 'balanced',
  });
  // 8-core, 16 GB laptop -> RAM-bound at night (cpuNight 10 vs ramNight 8)
  assert.deepEqual(recommendWorkerPool({ cores: 8, ramGB: 16, diskGB: 300 }), {
    dayAgents: 5,
    nightAgents: 8,
    reservedLaunchDay: 1,
    reservedLaunchNight: 1,
    heavySlots: 2,
    loopBreakerLimit: 3,
    bottleneck: 'ram',
  });
  // 16-core, 64 GB workstation -> CPU-bound at night (cpuNight 19 vs ramNight 32)
  assert.deepEqual(recommendWorkerPool({ cores: 16, ramGB: 64, diskGB: 1000 }), {
    dayAgents: 12,
    nightAgents: 19,
    reservedLaunchDay: 2,
    reservedLaunchNight: 3,
    heavySlots: 5,
    loopBreakerLimit: 3,
    bottleneck: 'cpu',
  });
  // Tight disk (120 GB free) -> Disk-bound (floor 50 GB -> 70/15 = 4 agents)
  assert.deepEqual(recommendWorkerPool({ cores: 16, ramGB: 64, diskGB: 120 }), {
    dayAgents: 4,
    nightAgents: 4,
    reservedLaunchDay: 1,
    reservedLaunchNight: 1,
    heavySlots: 2,
    loopBreakerLimit: 3,
    bottleneck: 'disk',
  });
  const host = detectHostMachine();
  assert.ok(host.cores >= 1);
  assert.ok(host.ramGB >= 1);
  assert.ok(host.cpuModel.length > 0);
  assert.deepEqual(HOST_MACHINE.recommended, recommendWorkerPool({ cores: HOST_MACHINE.cores, ramGB: HOST_MACHINE.ramGB, diskGB: HOST_MACHINE.diskFreeGB }));
});
