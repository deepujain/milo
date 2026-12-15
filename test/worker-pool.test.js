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
  BORROW_GRACE_MS,
  shouldRestoreBorrow,
  pickBorrowCandidate,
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

test('pickBorrowCandidate picks a paused project with work under its cap, and shouldRestoreBorrow restores once terminal', () => {
  const projects = [
    { id: 'active', provider: 'github', contributionPaused: false, repairOnly: false },
    { id: 'full-paused', provider: 'github', contributionPaused: true, repairOnly: false },
    { id: 'ready-paused', provider: 'github', contributionPaused: true, repairOnly: false },
    { id: 'stalled-repair-only', provider: 'github', contributionPaused: true, repairOnly: true },
  ];
  const pick = pickBorrowCandidate({
    projects,
    pausedMonitorIds: new Set(['full-paused', 'ready-paused']),
    borrowed: {},
    openCountOf: p => (p.id === 'full-paused' ? 5 : 2),
    capOf: () => 5,
    hasStalledPR: p => p.id === 'stalled-repair-only',
  });
  assert.equal(pick?.id, 'ready-paused');

  // If ready-paused is already borrowed, picks stalled-repair-only next.
  const pick2 = pickBorrowCandidate({
    projects,
    pausedMonitorIds: new Set(['full-paused', 'ready-paused']),
    borrowed: { 'ready-paused': { at: new Date().toISOString() } },
    openCountOf: p => (p.id === 'full-paused' ? 5 : 2),
    capOf: () => 5,
    hasStalledPR: p => p.id === 'stalled-repair-only',
  });
  assert.equal(pick2?.id, 'stalled-repair-only');

  const now = Date.now();
  const recent = { at: new Date(now - 30_000).toISOString(), hadContributionPaused: true, hadMonitorPaused: true };
  const older = { at: new Date(now - BORROW_GRACE_MS - 1000).toISOString(), hadContributionPaused: true, hadMonitorPaused: true };

  // Within grace window or still running / stalled -> keep borrowed.
  assert.equal(shouldRestoreBorrow({ record: recent, hasRunning: false, hasStalledPR: false, wantsLaunch: false, now }), false);
  assert.equal(shouldRestoreBorrow({ record: older, hasRunning: true, hasStalledPR: false, wantsLaunch: false, now }), false);
  assert.equal(shouldRestoreBorrow({ record: older, hasRunning: false, hasStalledPR: true, wantsLaunch: false, now }), false);
  assert.equal(shouldRestoreBorrow({ record: older, hasRunning: false, hasStalledPR: false, wantsLaunch: true, now }), false);

  // Once work reached terminal state past grace window -> restore original pause state.
  assert.equal(shouldRestoreBorrow({ record: older, hasRunning: false, hasStalledPR: false, wantsLaunch: false, now }), true);
});

test('a running repair satisfies the reserve so the last free worker can launch',async()=>{
 const {launchCapacity}=await import('../lib/worker-pool.js');
 assert.equal(launchCapacity(8,7,true),1);
 assert.equal(launchCapacity(8,7,false),0);
 assert.equal(launchCapacity(8,8,true),0);
 assert.equal(launchCapacity(1,0,false),1);
 assert.equal(launchCapacity(8,11,true),0);
});

test('scheduled local builds yield to desktop work and use the full configured limit at night',async()=>{
 const {activeHeavySlots,localPriority}=await import('../lib/worker-pool.js');
 const settings={workerPool:{schedule:true,heavySlots:3,dayAgents:8,nightAgents:12}};
 assert.equal(activeHeavySlots(settings,atHour(7)),2);
 assert.equal(activeHeavySlots(settings,atHour(22)),3);
 assert.equal(localPriority(settings,'low',atHour(11),'darwin'),'background');
 assert.equal(localPriority(settings,'low',atHour(23),'darwin'),'low');
 assert.equal(localPriority(settings,'background',atHour(23),'darwin'),'background');
 assert.equal(localPriority(settings,'normal',atHour(11),'linux'),'normal');
 settings.workerPool.heavySlots=1;assert.equal(activeHeavySlots(settings,atHour(11)),1);
 settings.workerPool.schedule=false;settings.workerPool.heavySlots=3;
 assert.equal(activeHeavySlots(settings,atHour(11)),3);
 assert.equal(localPriority(settings,'low',atHour(11),'darwin'),'low');
});

test('one-click worker mode switches capacity, reservations, heavy turns and new Mac process priority together',async()=>{
 const {activeHeavySlots,localPriority}=await import('../lib/worker-pool.js');
 const settings={maxAgents:5,workerPool:{schedule:true,dayAgents:8,nightAgents:12,heavySlots:3,reservedLaunchDay:1,reservedLaunchNight:2}};
 const set=mode=>settings.workerPool=normalizeWorkerPool({mode},settings.workerPool);
 const current=hour=>[effectivePoolCap(settings,atHour(hour)),reservedLaunchSlots(settings,atHour(hour)),activeHeavySlots(settings,atHour(hour)),localPriority(settings,'normal',atHour(hour),'darwin')];
 const night=[12,2,3,'normal'],day=[8,1,2,'background'];
 set('night');assert.deepEqual(current(10),night);
 set('day');assert.deepEqual(current(23),day);
 set('auto');assert.deepEqual(current(10),day);assert.deepEqual(current(23),night);
 assert.throws(()=>set('bad'),/Auto/);
 set('night');settings.workerPool=normalizeWorkerPool({schedule:false},settings.workerPool);
 assert.equal(settings.workerPool.mode,'auto');assert.equal(effectivePoolCap(settings),5);
});

test('the settings panel and server agree on the active manual profile',async()=>{
 const {readFileSync}=await import('node:fs');
 const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
 const state={settings:{workerPool:{schedule:true,dayAgents:4,nightAgents:9,mode:'night'}}};
 const src=app.slice(app.indexOf('const WORKER_POOL_DEFAULT='),app.indexOf('const maxAgents=')).concat(app.match(/const maxAgents=[^\n]+/)[0],app.slice(app.indexOf('function workerPoolPanel('),app.indexOf('function capacityPlannerPanel(')));
 const panel=Function('state','esc',src+';return workerPoolPanel;')(state,String);
 assert.match(panel(),/Night · 9 agents · Manual/);assert.match(panel(),/data-value="night" aria-pressed="true"/);
 state.settings.workerPool.mode='day';assert.match(panel(),/Day · 4 agents · Manual/);
 assert.match(panel(),/data-value="auto"/);assert.doesNotMatch(panel(),/switches to/);
});

test('a borrowed project waits for its own recovery only, then returns to pause',async()=>{
 const {readFileSync}=await import('node:fs');
 const {pendingLaunch}=await import('../lib/launch-handoff.js');
 const src=readFileSync(new URL('../server.js',import.meta.url),'utf8');
 const body=src.slice(src.indexOf('async function borrowPausedTick()'),src.indexOf('let sweeping=null'));
 const p={id:'a',repo:'o/a'},m={pausedProjects:[]};
 const retry={scope:['o/a'],status:'blocked',validationCommit:'abc1234',launchRetry:{until:Date.now()+60000}};
 const state={projects:[p],settings:{},borrowedPaused:{a:{hadContributionPaused:true,hadMonitorPaused:true}},runs:[retry,{scope:['o/b'],id:'other',status:'running'}]};
 const deps={shuttingDown:false,activeBatch:null,store:{state,save(){}},monitorState:()=>m,processes:new Set(['other']),sameLine:()=>true,shouldRestoreBorrow,pendingLaunch,projectHasStalledPR:()=>false,devDraining:()=>false,event(){},broadcast(){}};
 const tick=Function(...Object.keys(deps),body+';return borrowPausedTick;')(...Object.values(deps));
 await tick();assert.ok(state.borrowedPaused.a);
 retry.carriedOn=true;await tick();assert.equal(state.borrowedPaused.a,undefined);
 assert.deepEqual(m.pausedProjects,['a']);assert.equal(p.contributionPaused,true);
});

test('repair focus frees launch reservations and model-free waits while keeping setup and real turns counted',async()=>{
 const {occupiesWorker}=await import('../public/shepherd-state.js');
 const settings={priorityRepairOnly:true,maxAgents:8};
 assert.equal(repairSlotCap(settings,{launchesWaiting:true}),effectivePoolCap(settings));
 const run={status:'running',agentExecuting:false};
 assert.equal(occupiesWorker(run),true);
 assert.equal(occupiesWorker({...run,goal:{state:'waiting'}}),false);
 assert.equal(occupiesWorker({...run,providerRetryAt:'later'}),false);
 assert.equal(occupiesWorker({...run,agentExecuting:true,goal:{state:'waiting'}}),true);
});
