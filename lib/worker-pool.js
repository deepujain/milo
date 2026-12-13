// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import os from 'node:os';

/* Assembly-line worker pool policy:
   - Auto-detects host CPU/RAM and recommends Day/Night concurrency + heavy test/build slots.
   - Day / Night concurrency cap (7 AM–10 PM day, 10 PM–7 AM night, aligned with HODL).
   - Reserved launch slots so repair waves cannot starve new PR launches (borrowed by repairs when no launches wait).
   - Heavy local test/build slot cap so concurrent builds do not lag the machine.
   - Per-PR loop breaker limit so Shepherd pauses auto-repair after N consecutive non-progress attempts. */

const clamp = (n, min, max) => Math.max(min, Math.min(max, n));

export function recommendWorkerPool({ cores = 8, ramGB = 16 } = {}) {
  const c = Math.max(1, Number(cores) || 1);
  const g = Math.max(2, Number(ramGB) || 8);
  const dayAgents = clamp(Math.min(Math.floor(c * 0.8), Math.floor(g / 3)), 2, 24);
  const nightAgents = clamp(Math.min(Math.round(c * 1.2), Math.floor(g / 2)), dayAgents, 32);
  const heavySlots = clamp(Math.min(Math.floor(c / 3), Math.floor(g / 8)), 1, 8);
  const reservedLaunchDay = Math.max(1, Math.floor(dayAgents / 6));
  const reservedLaunchNight = Math.max(1, Math.floor(nightAgents / 6));
  return {
    dayAgents,
    nightAgents,
    reservedLaunchDay,
    reservedLaunchNight,
    heavySlots,
    loopBreakerLimit: 3,
  };
}

export function detectHostMachine() {
  const cpus = os.cpus() || [];
  const cores = cpus.length || 1;
  const cpuModel = String(cpus[0]?.model || '').trim() || `${os.platform()} ${os.arch()}`;
  const ramGB = Math.max(1, Math.round(os.totalmem() / 1073741824));
  const recommended = recommendWorkerPool({ cores, ramGB });
  return Object.freeze({
    hostname: os.hostname(),
    platform: os.platform(),
    arch: os.arch(),
    cpuModel,
    cores,
    ramGB,
    recommended: Object.freeze(recommended),
  });
}

export const HOST_MACHINE = detectHostMachine();

export const WORKER_POOL_DEFAULT = Object.freeze({
  schedule: false,
  dayStartHour: 7,
  nightStartHour: 22,
  ...HOST_MACHINE.recommended,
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
  if (patch.schedule !== undefined) {
    if (typeof patch.schedule !== 'boolean') throw new Error('Day / Night schedule must be true or false.');
    out.schedule = patch.schedule;
  }
  if (patch.dayAgents !== undefined) out.dayAgents = intInRange(patch.dayAgents, 1, 50, 'Day agents');
  if (patch.nightAgents !== undefined) out.nightAgents = intInRange(patch.nightAgents, 1, 50, 'Night agents');
  if (patch.dayStartHour !== undefined) out.dayStartHour = intInRange(patch.dayStartHour, 0, 23, 'Day start hour');
  if (patch.nightStartHour !== undefined) out.nightStartHour = intInRange(patch.nightStartHour, 0, 23, 'Night start hour');
  if (patch.reservedLaunchDay !== undefined) out.reservedLaunchDay = intInRange(patch.reservedLaunchDay, 0, 10, 'Day reserved launch slots');
  if (patch.reservedLaunchNight !== undefined) out.reservedLaunchNight = intInRange(patch.reservedLaunchNight, 0, 10, 'Night reserved launch slots');
  if (patch.heavySlots !== undefined) out.heavySlots = intInRange(patch.heavySlots, 1, 16, 'Heavy test / build slots');
  if (patch.loopBreakerLimit !== undefined) out.loopBreakerLimit = intInRange(patch.loopBreakerLimit, 0, 12, 'PR loop breaker');
  return out;
}

export function workerPoolConfig(settings = {}) {
  return { ...WORKER_POOL_DEFAULT, ...(settings?.workerPool && typeof settings.workerPool === 'object' ? settings.workerPool : {}) };
}

export function isNightWindow(pool, now = new Date()) {
  const p = { ...WORKER_POOL_DEFAULT, ...(pool || {}) };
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
  if (!launchesWaiting) return cap;
  const reserved = reservedLaunchSlots(settings, now);
  const hold = Math.max(0, reserved - Math.max(0, activeLaunches));
  return Math.max(1, cap - hold);
}

export function heavyTestSlots(settings = {}, fallback = 2) {
  const n = settings?.workerPool?.heavySlots;
  return Number.isInteger(n) && n >= 1 ? n : (WORKER_POOL_DEFAULT.heavySlots || fallback);
}

export function loopBreakerLimit(settings = {}) {
  const n = settings?.workerPool?.loopBreakerLimit;
  return Number.isInteger(n) && n >= 0 ? n : WORKER_POOL_DEFAULT.loopBreakerLimit;
}
