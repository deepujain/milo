// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

/* Assembly-line worker pool policy:
   - Day / Night concurrency cap (default 8 from 7 AM–10 PM, 12 from 10 PM–7 AM, aligned with HODL).
   - Reserved launch slots so repair waves cannot starve new PR launches (borrowed by repairs when no launches wait).
   - Heavy local test/build slot cap so concurrent builds do not lag the MacBook.
   - Per-PR loop breaker limit so Shepherd pauses auto-repair after N consecutive non-progress attempts. */

export const WORKER_POOL_DEFAULT = Object.freeze({
  schedule: false,
  dayAgents: 8,
  nightAgents: 12,
  dayStartHour: 7,
  nightStartHour: 22,
  reservedLaunchDay: 1,
  reservedLaunchNight: 2,
  heavySlots: 3,
  loopBreakerLimit: 3,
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
  return Number.isInteger(n) && n >= 1 ? n : fallback;
}

export function loopBreakerLimit(settings = {}) {
  const n = settings?.workerPool?.loopBreakerLimit;
  return Number.isInteger(n) && n >= 0 ? n : WORKER_POOL_DEFAULT.loopBreakerLimit;
}
