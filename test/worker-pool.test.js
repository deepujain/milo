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
  loopBreakerLimit,
  BORROW_GRACE_MS,
  shouldRestoreBorrow,
  pickBorrowCandidate, repairDemand, hasLaunchDemand,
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
  assert.equal(next.heavySlots, undefined);
  assert.equal(normalizeWorkerPool({}, {...next,heavySlots:1}).heavySlots, undefined);
  assert.equal(next.dayAgents, WORKER_POOL_DEFAULT.dayAgents);
  assert.equal(loopBreakerLimit({ workerPool: next }), 3);

  assert.throws(() => normalizeWorkerPool({ dayAgents: 0 }), /Day agents/);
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

test('recommendWorkerPool scales day/night/reserved counts to host CPU, RAM, and disk', () => {
  // Apple M4: 10 cores, 24 GB RAM, 373 GB free disk
  assert.deepEqual(recommendWorkerPool({ cores: 10, ramGB: 24, diskGB: 373 }), {
    dayAgents: 8,
    nightAgents: 12,
    reservedLaunchDay: 1,
    reservedLaunchNight: 2,
    loopBreakerLimit: 3,
    bottleneck: 'balanced',
  });
  // 8-core, 16 GB laptop -> RAM-bound at night (cpuNight 10 vs ramNight 8)
  assert.deepEqual(recommendWorkerPool({ cores: 8, ramGB: 16, diskGB: 300 }), {
    dayAgents: 5,
    nightAgents: 8,
    reservedLaunchDay: 1,
    reservedLaunchNight: 1,
    loopBreakerLimit: 3,
    bottleneck: 'ram',
  });
  // 16-core, 64 GB workstation -> CPU-bound at night (cpuNight 19 vs ramNight 32)
  assert.deepEqual(recommendWorkerPool({ cores: 16, ramGB: 64, diskGB: 1000 }), {
    dayAgents: 12,
    nightAgents: 19,
    reservedLaunchDay: 2,
    reservedLaunchNight: 3,
    loopBreakerLimit: 3,
    bottleneck: 'cpu',
  });
  // Tight disk (120 GB free) -> Disk-bound (floor 50 GB -> 70/15 = 4 agents)
  assert.deepEqual(recommendWorkerPool({ cores: 16, ramGB: 64, diskGB: 120 }), {
    dayAgents: 4,
    nightAgents: 4,
    reservedLaunchDay: 1,
    reservedLaunchNight: 1,
    loopBreakerLimit: 3,
    bottleneck: 'disk',
  });
  const host = detectHostMachine();
  assert.ok(host.cores >= 1);
  assert.ok(host.ramGB >= 1);
  assert.ok(host.cpuModel.length > 0);
  assert.deepEqual(HOST_MACHINE.recommended, recommendWorkerPool({ cores: HOST_MACHINE.cores, ramGB: HOST_MACHINE.ramGB, diskGB: HOST_MACHINE.diskFreeGB }));
});

test('idle repairs consider only paused local repair projects, regardless of the open PR cap',()=>{
 const project={id:'local',provider:'github',repairOnly:true,contributionLimit:1};
 const projects=[{...project,id:'remote'},{...project,id:'off',contributionPaused:true},{...project,id:'launch',repairOnly:false},project];
 const opts={projects,pausedMonitorIds:new Set(projects.map(p=>p.id)),borrowed:{},blocked:p=>p.id==='remote',demand:()=>2};
 assert.equal(pickBorrowCandidate(opts),project);
 assert.equal(pickBorrowCandidate({...opts,borrowed:{other:{}}}),null);
 assert.equal(pickBorrowCandidate({...opts,demand:()=>0}),null);
 assert.equal(pickBorrowCandidate({...opts,retry:{local:Date.now()+10000}}),null);
 const state={projects,settings:{},lane:{local:{launch:'old'},launch:{launch:'ready'}}};
 assert.equal(hasLaunchDemand(state,()=>true),false);
 assert.equal(hasLaunchDemand(state,()=>false),true);
 state.settings.automation={contributions:false};
 assert.equal(hasLaunchDemand(state,()=>false),false);
});

test('assigned builds waiting for a worker keep the reserved launch slot',()=>{
 const project={id:'project',repo:'o/r'},ask={repo:project.repo,url:'issue',state:'assigned',waitingForWorker:true};
 const state={projects:[project],settings:{},monitor:{asks:{issue:ask}}};
 assert.equal(hasLaunchDemand(state,()=>false),true);
 assert.equal(hasLaunchDemand(state,()=>true),false);
 ask.started={run:'launched'};
 assert.equal(hasLaunchDemand(state,()=>false),false);
});

test('idle demand follows PR evidence even when saved Shepherd entries are stale',()=>{
 const pr={state:'OPEN',headRefOid:'abc',author:{login:'me'},mergeable:'MERGEABLE'};
 assert.equal(repairDemand(pr),0);
 assert.equal(repairDemand({...pr,mergeable:'CONFLICTING'}),2);
 assert.equal(repairDemand({...pr,statusCheckRollup:[{name:'test',conclusion:'FAILURE'}]}),2);
 assert.equal(repairDemand({...pr,comments:[{author:{login:'reviewer'},createdAt:new Date().toISOString(),body:'Please add a test.'}]}),3);
 assert.equal(repairDemand({...pr,isDraft:true,evidence:{head:'abc',workflows:[{conclusion:'action_required'}]}}),0);
 for(const extra of [{watch:{}},{state:'CLOSED'},{state:'MERGED'}])assert.equal(repairDemand({...pr,mergeable:'CONFLICTING',...extra}),0);
});

test('restore waits for the grace period and any outstanding work',()=>{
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

test('scheduled local builds yield to desktop work during the day',async()=>{
 const {localPriority}=await import('../lib/worker-pool.js');
 const settings={workerPool:{schedule:true,dayAgents:8,nightAgents:12}};
 assert.equal(localPriority(settings,'low',atHour(11),'darwin'),'background');
 assert.equal(localPriority(settings,'low',atHour(23),'darwin'),'low');
 assert.equal(localPriority(settings,'background',atHour(23),'darwin'),'background');
 assert.equal(localPriority(settings,'normal',atHour(11),'linux'),'normal');
 settings.workerPool.schedule=false;
 assert.equal(localPriority(settings,'low',atHour(11),'darwin'),'low');
});

test('one-click worker mode switches capacity, reservations and new Mac process priority together',async()=>{
 const {localPriority}=await import('../lib/worker-pool.js');
 const settings={maxAgents:5,workerPool:{schedule:true,dayAgents:8,nightAgents:12,reservedLaunchDay:1,reservedLaunchNight:2}};
 const set=mode=>settings.workerPool=normalizeWorkerPool({mode},settings.workerPool);
 const current=hour=>[effectivePoolCap(settings,atHour(hour)),reservedLaunchSlots(settings,atHour(hour)),localPriority(settings,'normal',atHour(hour),'darwin')];
 const night=[12,2,'normal'],day=[8,1,'background'];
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
 assert.doesNotMatch(panel(),/poolHeavySlots|Heavy test/);
 assert.match(panel(),/Night · 9 agents · Manual/);assert.match(panel(),/data-value="night" aria-pressed="true"/);
 state.settings.workerPool.mode='day';assert.match(panel(),/Day · 4 agents · Manual/);
 assert.match(panel(),/data-value="auto"/);assert.doesNotMatch(panel(),/switches to/);
});

test('rotation runs with new PRs disabled, waits for work and hands off exactly one project',async()=>{
 const {readFileSync}=await import('node:fs');
 const src=readFileSync(new URL('../server.js',import.meta.url),'utf8');
 const body=src.slice(src.indexOf('function manualBorrowOverride('),src.indexOf('let sweeping=null'));
 const projects=['a','b','cloud'].map(id=>({id,name:id,repo:'o/'+id,provider:'github',repairOnly:true}));
 const m={pausedProjects:['a','b','cloud'],prs:{}},state={projects,settings:{workerPool:{borrowPaused:true}},assignments:{},runsOn:{cloud:'remote'},monitor:m,
  prs:projects.map(p=>({id:p.id,repo:p.repo,state:'OPEN',mergeable:'CONFLICTING'})),runs:[]};
 let starts=0;
 const deps={enabled:k=>k!=='contributions',shuttingDown:false,activeBatch:null,store:{state,save(){}},monitorState:()=>m,processes:new Set(['run']),
  sameLine:()=>true,shouldRestoreBorrow,devDraining:()=>false,event(){},broadcast(){},you:{},inProject:(pr,p)=>pr.repo===p.repo,
  dispatchHold:()=>null,selectedAgent:()=>'',currentExecution:p=>p.execution,repairDemand,backgroundReads:()=>1,workerCount:()=>0,
  repairSlots:()=>1,spareForTesting:()=>true,launchesWaiting:()=>false,pickBorrowCandidate,orderProjects:p=>p,LANE_EVERY_MS:600000,EXECUTION_POLL_MS:60000,
  executionRecoveryTick:async()=>{starts++;}};
 const [tick,manual]=Function(...Object.keys(deps),body+';return [borrowPausedTick,manualBorrowOverride];')(...Object.values(deps));
 state.storageMoves={'o/a':{phase:'verifying'},'o/b':{phase:'copying'}};
 await tick();
 assert.equal(starts,0,'do not borrow a project while storage blocks every repair');
 state.storageMoves['o/a'].phase='cancelled';
 state.storageMoves['o/b'].phase='completed';
 await tick();await tick();
 assert.deepEqual(m.pausedProjects,['b','cloud']);assert.equal(starts,1);
 state.borrowedPaused.a.at=new Date(Date.now()-BORROW_GRACE_MS-1).toISOString();
 await tick();assert.equal(starts,1,'the conflict still needs repair');
 state.prs[0].execution={state:'ready'};state.runs=[{scope:['o/a'],id:'run',status:'running'}];
 await tick();assert.equal(starts,1,'wait for the running worker');
 state.runs=[];await tick();assert.deepEqual(Object.keys(state.borrowedPaused),['b']);
 assert.ok(m.pausedProjects.includes('a'));assert.equal(starts,2);
 manual('b',true);m.pausedProjects.push('b');await tick();
 assert.deepEqual(state.borrowedPaused,{});assert.equal(starts,2,'honor an explicit stop');
 assert.ok(projects.every(p=>p.repairOnly));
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

test('manual runs interrupt only borrowed work and prevent rotation until the last user run finishes',async()=>{
 const {readFileSync}=await import('node:fs');
 const src=readFileSync(new URL('../server.js',import.meta.url),'utf8');
 const body=src.slice(src.indexOf('function manualBorrowOverride('),src.indexOf('let sweeping=null'));
 const p={id:'borrowed',repo:'org/project',provider:'github',repairOnly:true};
 const m={pausedProjects:[p.id],prs:{}},state={projects:[p],settings:{workerPool:{borrowPaused:true}},assignments:{},monitor:m,
  prs:[{repo:p.repo,state:'OPEN',mergeable:'CONFLICTING'}],runs:[]};
 const stopped=[],cancelled=[],processes=new Map();
 const deps={enabled:()=>true,shuttingDown:false,activeBatch:null,store:{state,save(){}},monitorState:()=>m,processes,
  builds:{cancel:id=>cancelled.push(id)},devDraining:()=>false,event(){},broadcast(){},you:{},inProject:()=>true,
  dispatchHold:()=>null,selectedAgent:()=>'',repairDemand,backgroundReads:()=>1,workerCount:()=>0,
  repairSlots:()=>10,spareForTesting:()=>true,launchesWaiting:()=>false,pickBorrowCandidate,orderProjects:p=>p,
  executionRecoveryTick:async()=>{}};
 const [tick,register]=Function(...Object.keys(deps),body+';return [borrowPausedTick,registerPoolWork];')(...Object.values(deps));
 await tick();
 const start=(id,project,extra={})=>{
  const r={id,status:'running',origin:'auto',...extra};
  state.runs.push(r);processes.set(id,{kill:signal=>stopped.push([id,signal])});register(r,project);return r;
 };
 const repair=start('repair',p.id),diagnosis=start('diagnosis',p.id,{action:'nudge'});
 const regular=start('regular','different');
 const old=start('old',p.id);old.borrowedAt='previous';
 const launch=start('launch','different',{origin:'page'});
 assert.deepEqual(stopped,[['repair','SIGTERM'],['diagnosis','SIGTERM']]);
 assert.deepEqual(cancelled,['repair','diagnosis']);
 assert.equal(repair.status,'stopped');assert.equal(diagnosis.status,'stopped');
 assert.equal(regular.status,'running');assert.equal(old.status,'running');assert.equal(launch.status,'running');
 assert.deepEqual(m.pausedProjects,[p.id]);assert.deepEqual(state.borrowedPaused,{});
 const resumed=start('resumed','different',{userRequested:true});
 launch.status='completed';await tick();
 assert.deepEqual(state.borrowedPaused,{},'spare capacity does not override a user request');
 resumed.status='completed';await tick();
 assert.ok(state.borrowedPaused[p.id]?.repairs,'a temporary pause must not exclude the project permanently');
 assert.equal(stopped.length,2);
});
