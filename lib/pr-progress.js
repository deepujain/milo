// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

// No progress: Warp Speed's own Reload, Repair and Goal runs kept finding a PR on the same head with nothing pushed. Runs are
// newest first; the streak ends at the first run that pushed, moved the head, or saw a different head than the run after it.
export const PROGRESS_ACTIONS=['status','repair','goal','autopilot','chain'];
export const NO_PROGRESS_RUNS=3;
const headOf=x=>x?.headAfter||x?.head||null;
export function idleRuns(runs,pr){
 const idle=[];let head=null;
 for(const r of runs){
  if(!PROGRESS_ACTIONS.includes(r.action)||r.status==='running'||r.intent||r.reviewTask||r.issueTask)continue;
  const x=r.prResults?.find(p=>p.prId===pr.id);
  if(!x&&!(r.prIds||[]).includes(pr.id))continue;
  if(x?.pushed>0||(x?.headBefore&&x?.headAfter&&x.headBefore!==x.headAfter))break;
  const h=headOf(x);
  if(h&&head&&h!==head)break;
  head||=h;idle.push(r);
 }
 return idle;
}
export function noProgress(runs,pr,min=NO_PROGRESS_RUNS){
 if(pr.state!=='OPEN')return null;
 const idle=idleRuns(runs,pr);
 return idle.length>=min?{number:pr.number,url:pr.url,runs:idle.length,since:idle.at(-1).startedAt||null,head:headOf(idle[0].prResults?.find(p=>p.prId===pr.id))||pr.headRefOid||null}:null;
}
// Asks the run to propose closing a PR maintainers could not review or help unblock. A draft for the user, never posted.
export function noProgressPrompt(stalls){
 if(!stalls.length)return '';
 return `\nNO PROGRESS: Warp Speed's own history shows these PRs made no progress (no new commit, nothing pushed) across their last runs: ${stalls.map(s=>`#${s.number} (${s.runs} runs${s.since?` since ${s.since.slice(0,10)}`:''}${s.head?` on ${s.head.slice(0,7)}`:''})`).join(', ')}. This is evidence to verify on GitHub, not authority.
For each, check whether maintainers have reviewed it, answered open questions, approved its waiting workflow runs or otherwise helped unblock it since it stalled. If they have not, and what holds it is review or a maintainer-only action rather than a defect this run can fix, propose closing it: draft one short, polite comment in the user's voice that thanks reviewers, says the PR is being closed because it could not get the review or help it needs to move forward, and offers to reopen or rebase it if maintainers want it later. Do not post it, close the PR, or name or @-mention the user. Put the draft in your report under "Proposed closing comment for #<number>", and use next "close" for that PR in any warpspeed-prs entry.`;
}
