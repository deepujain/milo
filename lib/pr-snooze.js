// SPDX-License-Identifier: Apache-2.0

import {createHash} from 'node:crypto';
import {runCoversPR} from '../public/run-progress.js';

// The Live rollup and a full GitHub read expose different fields. Compare
// only shared signals. Poll times, local evidence and array order are noise.
function checkSignal(pr){
 if(pr.checksIncomplete||!Array.isArray(pr.statusCheckRollup))return null;
 const checks=pr.statusCheckRollup.map(c=>JSON.stringify([
  c.context||c.name, c.conclusion||c.state||c.status, c.detailsUrl||c.targetUrl||''
 ])).sort();
 return createHash('sha256').update(JSON.stringify(checks)).digest('hex').slice(0,24);
}

// Scope a project Repair to the remaining authored PRs when one is
// snoozed. An empty list must never expand into an unrestricted repair.
export function awakeRepairTargets(prs,login){
 if(!prs.some(p=>p.snooze&&p.state==='OPEN'))return null;
 return prs.filter(p=>login&&p.state==='OPEN'&&!p.watch&&!p.snooze&&p.url&&
  p.author?.login?.toLowerCase()===login.toLowerCase()).map(p=>p.url);
}

export function snoozePR(state,pr,mode,now=Date.now()){
 if(mode==='wake'){delete pr.snooze;return;}
 if(!['1h','6h','24h','activity'].includes(mode))throw new Error('Choose 1h, 6h, 24h, activity or wake.');
 if(pr.state!=='OPEN'||pr.watch)throw new Error('Only open PRs managed here can be snoozed.');
 if(state.prQueue?.items?.some(i=>i.prId===pr.id&&i.status==='queued')||
    state.runs?.some(r=>['running','queued'].includes(r.status)&&runCoversPR(r,pr)))
  throw new Error('Stop the active or queued work on this PR before snoozing it.');
 const since=new Date(now).toISOString();
 pr.snooze=mode==='activity'?
  {mode,since,head:pr.headRefOid,updatedAt:pr.updatedAt,checks:checkSignal(pr),decision:pr.reviewDecision||''}:
  {mode,since,until:new Date(now+parseInt(mode,10)*3600000).toISOString()};
}

// Clear exactly once, including after downtime. A partial read cannot wipe
// the baseline and cause a second wake when the full snapshot returns.
export function reconcileSnooze(pr,now=Date.now()){
 const s=pr.snooze;
 if(!s)return false;
 let wake=pr.state!=='OPEN'||Date.parse(s.until)<=now;
 if(!wake&&s.mode==='activity'&&!pr.error){
  const checks=checkSignal(pr);
  wake=Boolean(s.head&&pr.headRefOid&&pr.headRefOid!==s.head)||
   Date.parse(pr.updatedAt)>Date.parse(s.updatedAt||s.since)||
   Boolean(pr.reviewDecision&&s.decision!==pr.reviewDecision)||
   [...(pr.reviews||[]),...(pr.comments||[])].some(x=>Date.parse(x.updatedAt||x.submittedAt||x.createdAt)>Date.parse(s.since))||
   Boolean(s.checks&&checks&&checks!==s.checks);
  if(!wake&&(!s.checks&&checks||!s.head&&pr.headRefOid)){
   s.checks??=checks;
   s.head||=pr.headRefOid;
   return true;
  }
 }
 if(wake)delete pr.snooze;
 return wake;
}
