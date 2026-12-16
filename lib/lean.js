// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import {currentExecution,handoffClear,maintainerApprovalRequired} from '../public/pr-status.js';

// The Lean station: library/references/lean-review.md says how a PR head is ranked and what a Bloated rank sends back to Repair.
export const LEAN_RANKS=['lean','fit','bloated'],LEAN_SLIMS=2,LEAN_ATTEMPTS=3,LEAN_REFERENCE='library/references/lean-review.md';
const str=(v,n)=>typeof v==='string'?v.trim().slice(0,n):'';
const num=v=>Number.isFinite(Number(v))&&Number(v)>=0?Math.round(Number(v)):null;
const lines=v=>({actual:num(v?.actual),minimal:num(v?.minimal)});
// A rank as the run or a later round may carry it, with only the fields and sizes Warp Speed keeps.
export function leanResult(d){
 if(!d||typeof d!=='object'||!LEAN_RANKS.includes(d.rank))return null;
 return {rank:d.rank,head:/^[0-9a-f]{40}$/.test(d.head)?d.head:null,prod:lines(d.prod),tests:lines(d.tests),
  flags:(Array.isArray(d.flags)?d.flags:[]).filter(f=>f&&typeof f.kind==='string').slice(0,20).map(f=>({kind:str(f.kind,30),serious:f.serious===true||f.severity==='serious',where:str(f.where||f.location||f.file,200),detail:str(f.detail||f.description||f.issue||f.why||f.evidence||f.summary,400)})),
  trims:(Array.isArray(d.trims)?d.trims:[]).map(t=>typeof t==='string'?{change:t}:t).map(t=>({where:str(t?.where||t?.location||t?.file,200),change:str(t?.change||t?.action||t?.fix||t?.suggestion||t?.description,600),saves:num(t?.saves??t?.lines)})).filter(t=>t.change).slice(0,20),
  minimal:str(d.minimal,800),reason:str(d.reason,400)};
}
export function parseLean(text){
 for(const m of [...String(text||'').matchAll(/```warpspeed-lean\s*\n([\s\S]*?)```/g)].reverse()){
  let d;try{d=JSON.parse(m[1]);}catch{continue;}
  const r=leanResult(d);if(r)return r;
 }
 return null;
}
// A rank is advisory once the current head has reached a human handoff.
// Missing or stale evidence must not trigger a cosmetic rewrite of an
// already handed-off revision. Shepherd still owns new failures and reviews.
export function leanHandedOff(pr){
 if(pr.state==='OPEN'&&!pr.isDraft&&pr.headRefOid&&pr.lastRfrHead===pr.headRefOid)return true;
 if(maintainerApprovalRequired(pr))return true;
 const ready=pr.readiness?.head===pr.headRefOid&&pr.readiness?.state==='handoff';
 return (ready||currentExecution(pr)?.state==='ready')&&handoffClear(pr);
}
/* What the Lean station does next for a PR: review its head, slim a Bloated head, ask the user once slimming ran out, or
   nothing. A core project reviews once its checks pass, before ready for review; elsewhere it reviews while the PR waits on people. */
export function leanStep(pr,{core=false,idle=false}={}){
 if(leanHandedOff(pr))return null;
 const l=pr.lean;
 if(l?.head===pr.headRefOid){
  if(l.failed)return (l.attempts||1)<2?'review':null;
  if(l.rank!=='bloated'||l.slimRunId||l.asked)return null;
  return (pr.leanSlims||0)<LEAN_SLIMS&&(l.slimAttempts||0)<LEAN_ATTEMPTS?'slim':'ask';
 }
 const r=pr.readiness?.head===pr.headRefOid?pr.readiness:null;
 return (core?Boolean(r&&(pr.isDraft?r.state==='eligible'&&r.tone!=='ruby':r.state==='handoff')):idle)?'review':null;
}
// A core project's draft leaves draft only once its head is ranked Lean or Fit, or its review could not run.
export const leanHolds=(pr,core)=>Boolean(core&&!(pr.lean?.head===pr.headRefOid&&(pr.lean.failed||pr.lean.rank!=='bloated')));
export function recordLean(pr,{head,result,runId,at=new Date().toISOString()}){
 pr.lean=result?{...result,head,runId,at}:{head,failed:true,runId,at,attempts:(pr.lean?.head===head?pr.lean.attempts||1:0)+1};
 if(result&&result.rank!=='bloated')delete pr.leanSlims;
}
// The slim-down round's input: the review itself, so the round works from the same findings instead of judging size again.
export function leanTrimText(trim,root){
 if(!trim)return '';
 const size=(name,l)=>l.actual!=null&&l.minimal!=null?` ${name}: ${l.actual} lines against a minimal ${l.minimal}.`:'';
 return `\nLEAN REVIEW INPUT for this round: Warp Speed's Lean station ranked this PR${trim.head?` at ${trim.head.slice(0,7)}`:''} Bloated. ${trim.reason}${size('Production',trim.prod)}${size('Tests',trim.tests)}${trim.minimal?`\nThe minimal fix: ${trim.minimal}`:''}${trim.flags.length?`\nFindings:\n${trim.flags.map(f=>`- ${f.serious?'serious':'minor'} ${f.kind}${f.where?` at ${f.where}`:''}: ${f.detail}`).join('\n')}`:''}${trim.trims.length?`\nTrims:\n${trim.trims.map(t=>`- ${t.where?`${t.where}: `:''}${t.change}${t.saves?` (saves about ${t.saves} lines)`:''}`).join('\n')}`:''}
This round slims the PR toward that minimal fix, following ${root}/${LEAN_REFERENCE}. Check git status and git log -1 in the PR worktree first: if an earlier slim-down round already trimmed files or made a local commit ahead of origin, keep that work, finish validating, and commit and push it instead of redoing it. Read the code at each place first, apply every trim that holds up, and skip one that would drop behavior, error handling, safety or a test that proves the fix, saying why in your report. Add nothing new and fix nothing else this turn's direction does not ask for. Keep the PR's purpose, run its checks, commit and push as usual, and rewrite the description where the change shrank.`;
}
export function localLeanPrompt({repo,number,base,baseRef,commit,root}){
 const from=baseRef||`origin/${base}`;
 return `Pre-push Lean fitness check for ${repo} #${number} on commit ${commit} against ${from}.
Read-only: do not edit files, commit, push, or post on GitHub.
Follow ${root}/${LEAN_REFERENCE} to evaluate the PR diff (${from}...${commit}) in this checkout.
Check only what this PR changes against ${from}, estimate minimal production and test line counts, and rank it lean, fit, or bloated.
End with a fenced warpspeed-lean JSON object using head "${commit}".`;
}
export function localLeanMessage({commit,lean,pass,root}){
 return `Warp Speed's pre-push Lean check ranked commit ${String(commit||'').slice(0,7)} Bloated, so it was not pushed (local lean check ${pass} of ${LEAN_SLIMS}).${leanTrimText({...lean,head:commit||lean?.head},root)}
Slim this commit locally in the worktree, run its checks, make the signed commit (amend or new commit), and stop; Warp Speed will re-check Lean and push it once it is Lean or Fit.`;
}
