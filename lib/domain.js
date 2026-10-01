import { latestChecks } from '../public/pr-status.js';
export function parsePR(input) {
  const match = /^https:\/\/github\.com\/([\w.-]+)\/([\w.-]+)\/pull\/(\d+)\/?$/.exec(input?.trim() || '');
  if (!match) throw new Error('Paste a GitHub pull request URL, such as https://github.com/owner/repo/pull/123.');
  return { repo: `${match[1]}/${match[2]}`, number: Number(match[3]), url: `https://github.com/${match[1]}/${match[2]}/pull/${match[3]}` };
}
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
  else if (pr.mergeable === 'CONFLICTING') { stage = 'fix'; status = 'Merge conflict'; tone = 'amber'; }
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
