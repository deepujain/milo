// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import { hasConflict, handoffClear, latestChecks } from '../public/pr-status.js';
// Readiness, list and Live reads can finish out of order. A merge cannot be undone; a closed PR can reopen only
// on a newer GitHub update. Observation time is not evidence that an older cached payload is newer.
export function mergePR(current={},patch={}) {
  if(current.state==='MERGED'&&patch.state&&patch.state!=='MERGED')return current;
  const before=Date.parse(current.updatedAt||current.closedAt||current.mergedAt||'')||0,after=Date.parse(patch.updatedAt||patch.closedAt||patch.mergedAt||'');
  if(patch.state&&patch.state!=='MERGED'&&Number.isFinite(before)&&Number.isFinite(after)&&after<before)return current;
  if(current.state==='CLOSED'&&patch.state==='OPEN'&&!(after>before))return current;
  const next={...current,...patch};
  // Credit belongs to a single closure. A stale PR read cannot erase the
  // verified upstream commit, and a reopened PR cannot carry it forward.
  if(next.state!=='CLOSED'||current.closedAt!==next.closedAt){
    delete next.landingCheckedAt;
    delete next.creditCheckedFor;
    if(next.state!=='CLOSED'||next.acceptance===current.acceptance)delete next.acceptance;
  }else if(current.acceptance&&(!patch.acceptance||current.acceptance.kind==='closing-commit')){
    next.acceptance=current.acceptance;
  }
  // GitHub reads may carry a snapshot of locally owned state from before
  // a claim, release or readiness announcement. Only the host changes it.
  for(const key of ['execution','executionHold','lastRfrHead','qualityGate']){
    if(!(key in patch))continue;
    if(key in current)next[key]=current[key];
    else delete next[key];
  }
  if(next.qualityGate&&(next.state!=='OPEN'||next.headRefOid!==next.qualityGate.head||next.baseRefOid!==next.qualityGate.base))delete next.qualityGate;
  if(current.state==='MERGED'){
    next.mergedAt=patch.mergedAt||current.mergedAt;
    next.closedAt=patch.closedAt||current.closedAt||next.mergedAt;
  }
  return next;
}
// A temporary loss of check evidence can take a head out of handoff. Record
// its first announcement separately from its current readiness.
export function recordReadyHead(pr,head,wasReady){
 if(!head||pr.state!=='OPEN'||pr.headRefOid!==head||pr.readiness?.head!==head||pr.readiness.state!=='handoff'||pr.lastRfrHead===head||!handoffClear(pr))return false;
 pr.lastRfrHead=head;
 return !wasReady;
}
export function parsePR(input) {
  const match = /^https:\/\/github\.com\/([\w.-]+)\/([\w.-]+)\/pull\/(\d+)\/?$/.exec(input?.trim() || '');
  if (!match) throw new Error('Paste a GitHub pull request URL, such as https://github.com/owner/repo/pull/123.');
  return { repo: `${match[1]}/${match[2]}`, number: Number(match[3]), url: `https://github.com/${match[1]}/${match[2]}/pull/${match[3]}` };
}
export {hasConflict};

export function summarizePR(pr) {
  const checks = latestChecks(pr.statusCheckRollup);
  const failed = checks.filter(c => ['FAILURE','ERROR','TIMED_OUT','ACTION_REQUIRED','CANCELLED','STARTUP_FAILURE'].includes(c.conclusion || c.state));
  const pending = checks.filter(c => c.status ? c.status !== 'COMPLETED' : ['PENDING','EXPECTED'].includes(c.state));
  const passed = checks.filter(c => (c.conclusion || c.state) === 'SUCCESS');
  const labels = new Set((pr.labels || []).map(label => typeof label === 'string' ? label : label.name));
  const merged = pr.state === 'MERGED' && Boolean(pr.mergedAt);
  // This is a display summary, never authority to merge or a complete policy assessment.
  let stage = 'review', status = 'Review required', tone = 'purple';
  if (merged) { stage = 'landed'; status = 'Landed'; tone = 'green'; }
  else if (pr.state === 'CLOSED' && pr.acceptance) { stage = 'landed'; status = 'Merged upstream'; tone = 'green'; }
  else if (pr.state === 'CLOSED') { stage = 'closed'; status = 'Closed'; tone = 'muted'; }
  else if (hasConflict(pr)) { stage = 'fix'; status = 'Merge conflict'; tone = 'amber'; }
  else if (labels.has('do-not-merge/hold')) { status = 'On hold · maintainer action needed'; tone = 'amber'; }
  else if (labels.has('needs-ok-to-test')) { stage = 'checks'; status = 'Awaiting test authorization'; tone = 'amber'; }
  else if (failed.length) { stage = 'checks'; status = 'Checks need attention'; tone = 'amber'; }
  else if (pending.length) { stage = 'checks'; status = 'Checks running'; }
  else if (pr.reviewDecision === 'CHANGES_REQUESTED') { stage = 'fix'; status = 'Changes requested'; tone = 'amber'; }
  else if (pr.isDraft) { status = 'Draft'; tone = 'muted'; }
  else if (pr.reviewDecision === 'APPROVED') { stage = 'queue'; status = 'Approved · gates to verify'; tone = 'green'; }
  return { stage, status, tone, merged, checks: { total: checks.length, passed: passed.length, failed: failed.length, pending: pending.length, skipped: checks.length-passed.length-failed.length-pending.length } };
}
export function canCelebrate(previous, current) {
  return previous?.state === 'OPEN' && current.state === 'MERGED' && Boolean(current.mergedAt);
}
export function safePath(path) {
  return typeof path === 'string' && path.length > 0 && !path.includes('\0') && !path.startsWith('-');
}
