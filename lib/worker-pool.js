// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import os from 'node:os';
import {hasConflict,maintainerApprovalRequired,prSignals,reviewDisposition,unansweredPeople,unpublishedRepair} from '../public/pr-status.js';
import { statfsSync } from 'node:fs';

/* Assembly-line worker pool policy:
   - Auto-detects host CPU/RAM/disk and recommends Day/Night concurrency.
   - Day / Night concurrency cap (7 AM–10 PM day, 10 PM–7 AM night, aligned with HODL).
   - Reserved launch slots so repair waves cannot starve new PR launches (borrowed by repairs when no launches wait).
   - Per-PR loop breaker limit so Shepherd pauses auto-repair after N consecutive non-progress attempts. */

const clamp = (n, min, max) => Math.max(min, Math.min(max, n));

export function recommendWorkerPool({ cores = 8, ramGB = 16, diskGB = null } = {}) {
  const c = Math.max(1, Number(cores) || 1);
  const g = Math.max(2, Number(ramGB) || 8);
  const hasDisk = diskGB !== null && diskGB !== undefined && Number.isFinite(Number(diskGB));
  const d = hasDisk ? Math.max(0, Number(diskGB)) : null;
  // Reserve 50 GB floor on the drive, then ~15 GB headroom per concurrent agent worktree/cache.
  const diskCap = hasDisk ? Math.max(1, Math.floor(Math.max(0, d - 50) / 15)) : Infinity;
  const cpuDay = Math.max(1, Math.floor(c * 0.8));
  const ramDay = Math.max(1, Math.floor(g / 3));
  const cpuNight = Math.max(cpuDay, Math.round(c * 1.2));
  const ramNight = Math.max(ramDay, Math.floor(g / 2));

  const dayFloor = diskCap >= 2 ? 2 : 1;
  const dayAgents = clamp(Math.min(cpuDay, ramDay, diskCap), dayFloor, 50);
  const nightAgents = clamp(Math.min(cpuNight, ramNight, diskCap), dayAgents, 50);
  const reservedLaunchDay = dayAgents <= 1 ? 0 : Math.max(1, Math.floor(dayAgents / 6));
  const reservedLaunchNight = nightAgents <= 1 ? 0 : Math.max(1, Math.floor(nightAgents / 6));

  let bottleneck = 'balanced';
  if (diskCap < Math.min(cpuNight, ramNight)) bottleneck = 'disk';
  else if (ramNight < cpuNight) bottleneck = 'ram';
  else if (cpuNight < ramNight) bottleneck = 'cpu';

  return {
    dayAgents,
    nightAgents,
    reservedLaunchDay,
    reservedLaunchNight,
    loopBreakerLimit: 3,
    bottleneck,
  };
}

function readFreeDiskGB() {
  try {
    const s = statfsSync('/');
    return Math.max(0, Math.round((Number(s.bavail) * Number(s.bsize)) / 1073741824));
  } catch {
    return null;
  }
}

export function detectHostMachine() {
  const cpus = os.cpus() || [];
  const cores = cpus.length || 1;
  const cpuModel = String(cpus[0]?.model || '').trim() || `${os.platform()} ${os.arch()}`;
  const ramGB = Math.max(1, Math.round(os.totalmem() / 1073741824));
  const diskFreeGB = readFreeDiskGB();
  const recommended = recommendWorkerPool({ cores, ramGB, diskGB: diskFreeGB });
  return Object.freeze({
    hostname: os.hostname(),
    platform: os.platform(),
    arch: os.arch(),
    cpuModel,
    cores,
    ramGB,
    diskFreeGB,
    recommended: Object.freeze(recommended),
  });
}

export const HOST_MACHINE = detectHostMachine();

export const WORKER_POOL_DEFAULT = Object.freeze({
  schedule: false,
  mode: 'auto',
  borrowPaused: false,
  dayStartHour: 7,
  nightStartHour: 22,
  dayAgents: HOST_MACHINE.recommended.dayAgents,
  nightAgents: HOST_MACHINE.recommended.nightAgents,
  reservedLaunchDay: HOST_MACHINE.recommended.reservedLaunchDay,
  reservedLaunchNight: HOST_MACHINE.recommended.reservedLaunchNight,
  loopBreakerLimit: HOST_MACHINE.recommended.loopBreakerLimit,
});

function intInRange(value, min, max, label) {
  const n = Number(value);
  if (!Number.isInteger(n) || n < min || n > max) {
    throw new Error(`Choose ${min} to ${max} for ${label}.`);
  }
  return n;
}

export function normalizeWorkerPool(patch = {}, current = {}) {
  const base = { ...WORKER_POOL_DEFAULT, ...(current && typeof current === 'object' ? current : {}) };
  if (!patch || typeof patch !== 'object') return base;
  const out = { ...base };
  delete out.heavySlots; // Obsolete setting in saved profiles.
  if (patch.schedule !== undefined) {
    if (typeof patch.schedule !== 'boolean') throw new Error('Day / Night schedule must be true or false.');
    out.schedule = patch.schedule;
  }
  if (patch.mode !== undefined) {
    if (!['auto', 'day', 'night'].includes(patch.mode)) throw new Error('Choose Auto, Day or Night for worker mode.');
    out.mode = patch.mode;
  }
  if (!out.schedule) out.mode = 'auto';
  if (patch.borrowPaused !== undefined) {
    if (typeof patch.borrowPaused !== 'boolean') throw new Error('Borrow paused projects must be true or false.');
    out.borrowPaused = patch.borrowPaused;
  }
  if (patch.dayAgents !== undefined) out.dayAgents = intInRange(patch.dayAgents, 1, 50, 'Day agents');
  if (patch.nightAgents !== undefined) out.nightAgents = intInRange(patch.nightAgents, 1, 50, 'Night agents');
  if (patch.dayStartHour !== undefined) out.dayStartHour = intInRange(patch.dayStartHour, 0, 23, 'Day start hour');
  if (patch.nightStartHour !== undefined) out.nightStartHour = intInRange(patch.nightStartHour, 0, 23, 'Night start hour');
  if (patch.reservedLaunchDay !== undefined) out.reservedLaunchDay = intInRange(patch.reservedLaunchDay, 0, 10, 'Day reserved launch slots');
  if (patch.reservedLaunchNight !== undefined) out.reservedLaunchNight = intInRange(patch.reservedLaunchNight, 0, 10, 'Night reserved launch slots');
  if (patch.loopBreakerLimit !== undefined) out.loopBreakerLimit = intInRange(patch.loopBreakerLimit, 0, 12, 'PR loop breaker');
  return out;
}

export function workerPoolConfig(settings = {}) {
  return { ...WORKER_POOL_DEFAULT, ...(settings?.workerPool && typeof settings.workerPool === 'object' ? settings.workerPool : {}) };
}

export function isNightWindow(pool, now = new Date()) {
  const p = { ...WORKER_POOL_DEFAULT, ...(pool || {}) };
  if (p.schedule && (p.mode === 'night' || p.mode === 'day')) return p.mode === 'night';
  const hour = (now instanceof Date ? now : new Date(now)).getHours();
  if (p.nightStartHour === p.dayStartHour) return false;
  if (p.nightStartHour > p.dayStartHour) return hour >= p.nightStartHour || hour < p.dayStartHour;
  return hour >= p.nightStartHour && hour < p.dayStartHour;
}

export function effectivePoolCap(settings = {}, now = new Date(), fallback = 10) {
  const pool = workerPoolConfig(settings);
  if (pool.schedule) return isNightWindow(pool, now) ? pool.nightAgents : pool.dayAgents;
  return Number.isInteger(settings?.maxAgents) ? settings.maxAgents : fallback;
}

export function reservedLaunchSlots(settings = {}, now = new Date()) {
  const pool = workerPoolConfig(settings);
  const cap = effectivePoolCap(settings, now);
  const raw = isNightWindow(pool, now) ? pool.reservedLaunchNight : pool.reservedLaunchDay;
  return Math.max(0, Math.min(raw, Math.max(0, cap - 1)));
}

// Repairs may use the full pool when no launch is waiting; otherwise they leave reservedLaunchSlots free for launches.
export function repairSlotCap(settings = {}, { launchesWaiting = false, activeLaunches = 0 } = {}, now = new Date()) {
  const cap = effectivePoolCap(settings, now);
  if (settings.priorityRepairOnly || !launchesWaiting) return cap;
  const reserved = reservedLaunchSlots(settings, now);
  const hold = Math.max(0, reserved - Math.max(0, activeLaunches));
  return Math.max(1, cap - hold);
}

export function loopBreakerLimit(settings = {}) {
  const n = settings?.workerPool?.loopBreakerLimit;
  return Number.isInteger(n) && n >= 0 ? n : WORKER_POOL_DEFAULT.loopBreakerLimit;
}

export const BORROW_GRACE_MS = 2 * 60 * 1000;

export function shouldRestoreBorrow({ record, hasRunning = false, hasStalledPR = false, wantsLaunch = false, now = Date.now() }) {
  if (!record) return false;
  if (hasRunning) return false;
  const at = Date.parse(record.at || 0) || 0;
  if (at && now - at < BORROW_GRACE_MS) return false;
  if (hasStalledPR || wantsLaunch) return false;
  return true;
}

// Paused projects have no live Shepherd classification. Rank current PR facts
// instead of the last saved "working" or "waiting" entry from before the pause.
export function repairDemand(pr) {
  if (pr.state !== 'OPEN' || pr.watch || pr.snooze || pr.issue) return 0;
  if (unansweredPeople(pr).length || reviewDisposition(pr) === 'actionable') return 3;
  if (hasConflict(pr) || unpublishedRepair(pr)) return 2;
  if (maintainerApprovalRequired(pr)) return 0;
  if (prSignals(pr).ci.failed || pr.readiness?.head === pr.headRefOid &&
      pr.readiness?.rows?.some(r => r.state === 'failed' && !['human','protection'].includes(r.id))) return 2;
  return pr.signalPending || pr.isDraft ? 1 : 0;
}

export function pickBorrowCandidate({projects, pausedMonitorIds, borrowed, demand, blocked, retry = {}, now = Date.now()}) {
  if (Object.keys(borrowed).length) return null;
  let best = null, score = 0;
  for (const p of projects) {
    // Never lift a full contribution pause or enable a launch-capable project.
    if (p.provider !== 'github' || p.queueTracked === false || p.contributionPaused ||
        !p.repairOnly || !pausedMonitorIds.has(p.id) || retry[p.id] > now || blocked(p)) continue;
    const urgency = demand(p);
    if (urgency > score) { best = p; score = urgency; }
  }
  return best;
}

export function hasLaunchDemand(state, held) {
  if (state.settings.priorityRepairOnly || state.settings.automation?.contributions === false) return false;
  return state.projects.some(p => {
    const lane = state.lane?.[p.id];
    const waiting=Object.values(state.monitor?.asks||{}).some(a=>a.repo===p.repo&&a.state==='assigned'&&
      !a.started&&a.waitingForWorker&&!state.droppedIssues?.[a.url]);
    return Boolean((waiting||lane && !lane.error && (lane.launch || /agent slot/.test(lane.wait || ''))) &&
      !p.repairOnly && !p.contributionPaused && p.queueTracked !== false && !state.runsOn?.[p.id] && !held(p));
  });
}

// Reserve one place for repair only if no repair is running. Otherwise
// both lanes could leave the last worker idle waiting for each other.
export function launchCapacity(cap, running, repairing) {
  const reserve = cap > 1 && !repairing ? 1 : 0;
  return Math.max(0, cap - running - reserve);
}

export function localPriority(settings, priority = 'normal', now = new Date(), platform = process.platform) {
  const pool = workerPoolConfig(settings);
  return platform === 'darwin' && pool.schedule && !isNightWindow(pool, now) ? 'background' : priority;
}
