// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

// Live journey membership, order and idle wording, shared by the browser and the server.
import {latestChecks,accessError} from './pr-status.js';
export const LIVE_QUIET=2*3600e3,LIVE_RUN_RECENT=15*60e3;
const ms=v=>Date.parse(v||'')||0;

// A worktree keeps its PR in motion for 2 h after activity. Unpushed work that sits longer is saved, not moving.
export function localInMotion(local,now=Date.now()){
  if(!local)return false;
  return now-ms(local.lastActivityAt)<LIVE_QUIET;
}

// Entries are {pr,motion,running,at}. Running PRs come first, then other in-motion PRs, then idle ones. Within a group the
// order is by PR number, never by activity time: parallel runs log in turn, and an activity order would swap them every tick.
export function orderLive(entries){
  // Open PRs first; landed and then closed ones follow, the most recent first.
  const group=e=>e.closed?4:e.landing?3:e.running?0:e.motion?1:2,ended=e=>e.closed||e.landing;
  return [...entries].sort((a,b)=>group(a)-group(b)||(ended(a)?ms(b.at)-ms(a.at):0)||String(a.pr.repo||'').localeCompare(String(b.pr.repo||''))||(a.pr.number||0)-(b.pr.number||0));
}

// The last observable sign of life for an idle PR: its GitHub update, its worktree's last change, or its last agent ending.
export function idleSince(pr,local,run){
  const at=Math.max(ms(pr?.updatedAt||pr?.observedAt),ms(local?.lastActivityAt),ms(run?.finishedAt||run?.lastActivityAt));
  return at?new Date(at).toISOString():null;
}

// GitHub still working on the head (a check, a review gate or dispatched E2E) is activity, so the PR is not idle.
export function hostedRunning(pr){
  const ev=pr?.evidence,open=s=>s&&String(s).toLowerCase()!=='completed';
  const checks=latestChecks(pr?.statusCheckRollup||[]).some(c=>c.status?open(c.status):['PENDING','EXPECTED'].includes(String(c.state||'').toUpperCase()));
  return checks||Boolean(ev&&ev.head===pr.headRefOid&&[...(ev.linked||[]),...(ev.dispatched||[])].some(w=>open(w.status)));
}

const FAILED=['FAILURE','ERROR','TIMED_OUT','ACTION_REQUIRED','CANCELLED','STARTUP_FAILURE'];
const count=(n,word)=>`${n} ${word}${n===1?'':'s'}`;
// "A", "A and B", or "A and 2 more": at most two names, the rest counted.
export function nameList(names){
  return names.length<=2?names.join(' and '):`${names[0]} and ${names.length-1} more`;
}

// A saved upstream wait describes only the exact head and failures Shepherd diagnosed.
// Keep raw check results intact; this is execution state for the PR row, not a CI verdict.
export function upstreamWait(pr,entry){
 if(pr?.state!=='OPEN'||entry?.state!=='waiting'||entry.owner!=='upstream'||!entry.waitKey||entry.waitKey!==entry.key)return null;
 const key=entry.waitKey.split('|'),failed=failingChecks(pr).map(c=>c.name).sort().join(',');
 if(!failed||key[0]!==pr.headRefOid||key[1]!==pr.reviewDecision||key[2]!==pr.mergeable||key[4]!==failed)return null;
 const reason=entry.diagnosis?.direction||entry.reason||'Shepherd is waiting for the upstream blocker to clear.';
 // References in the opening wait sentence are display links only, never scheduling dependencies.
 const refs=[...String(reason).split(/\.\s/)[0].matchAll(/(?:\b([\w.-]+\/[\w.-]+)(?:#|\/pull\/)|(?<![\w/#])#)([1-9]\d*)\b/g)].map(m=>({repo:m[1]||pr.repo,number:Number(m[2])})).filter((r,i,all)=>r.repo&&Number.isSafeInteger(r.number)&&all.findIndex(x=>x.repo===r.repo&&x.number===r.number)===i);
 return {label:'Waiting on upstream fix',reason,refs};
}

// Keep the commit identity when an older Goal mislabeled the handoff or a hook stopped publication.
export function savedRepairCommit(run,pr){
 const entry=run?.prNext?.[pr.number];
 if(!entry||entry.outcome!=='local'&&!(entry.reported==='local'&&['nothing-to-fix','tooling'].includes(entry.outcome)))return '';
 const prefix=entry.localCommit||/\bsigned\s+(?:commit|merge(?: commit)?)\s+(?:as\s+)?`?([0-9a-f]{7,40})\b/i.exec(entry.reason||'')?.[1]?.toLowerCase();
 if(!prefix||pr.headRefOid?.startsWith(prefix))return '';
 const commits=Object.keys(run.evidence||{}).filter(sha=>sha.length===40&&sha.startsWith(prefix));
 return commits.length===1?commits[0]:prefix;
}

// A separate prerequisite must never enter the publisher for the selected PR's branch.
// Older receipts put only its short SHA in the reason; accept that form only with an unambiguous evidence object.
export function preparedPrerequisite(run,pr){
 const entry=run?.prNext?.[pr?.number];
 if(!entry||entry.outcome!=='upstream'||entry.next!=='wait-upstream'||run.goal?.end?.head&&run.goal.end.head!==pr.headRefOid)return null;
 const typed=entry.prerequisite?.commit;
 const recovery=publicationHookBlocker(entry)==='git-config-probe'?{recovery:'git-config-probe-v1'}:{};
 if(/^[0-9a-f]{40}$/.test(typed||''))return typed===pr.headRefOid?null:{commit:typed,...recovery};
 const reason=entry.reason||'';
 if(!/\bseparate\b/i.test(reason)||!/\b(?:unpublished|not (?:yet |been )?published)\b/i.test(reason))return null;
 const prefixes=[...reason.matchAll(/\b[0-9a-f]{7,40}\b/gi)].map(m=>m[0].toLowerCase());
 const commits=Object.keys(run.evidence||{}).filter(sha=>/^[0-9a-f]{40}$/.test(sha)&&sha!==pr.headRefOid&&prefixes.some(p=>sha.startsWith(p)));
 return commits.length===1?{commit:commits[0],...recovery}:null;
}

// Recognize recoverable failures of isolated publication tooling, including saved reports.
export function publicationHookBlocker(entry){
 const reason=String(entry?.reason||'');
 if(/\bzsh\b/i.test(reason)&&/\brefspec\b/i.test(reason)&&/expanded|modifier|:r\b/i.test(reason))return 'git-refspec';
 if(/\bgh[- ]only\b/i.test(reason)&&/\b(?:restriction|prevents?|prohibits?|forbids?|blocks?)\b/i.test(reason)&&/\b(?:fetch|push|transport)\b/i.test(reason))return 'git-transport-guidance';
 if(/(?:\/private)?\/etc\/gitconfig\b/i.test(reason)&&/\b(?:denied|EPERM|EACCES)\b|Operation not permitted|Permission denied/i.test(reason))return 'git-config-probe';
 if(!/\b(?:prek|pre-push)\b/i.test(reason))return '';
 if(/\bOxlint\b[^.]*\b(?:134|SIGABRT)\b[^.]*\b(?:main|base)\b/i.test(reason)&&
    /\btypecheck\w*\b.*(?:dist\/lib|OpenShell SDK)/i.test(reason))return 'validation-setup';
 if(/config-tracking\.json/i.test(reason)&&/\bEPERM\b|Operation not permitted/i.test(reason))return 'cache-write';
 if(/\bisolat(?:ed|ion)\b/i.test(reason)&&/\b(?:lacks?|empty|missing|unavailable|no self-contained)\b/i.test(reason)&&/\bcache\b/i.test(reason))return 'offline-cache';
 return '';
}

export const missingSpecialistArtifact=gate=>Boolean(gate?.missingArtifact||
 /\bENOENT\b[^\n]*[\\/]pr-review-specialists[\\/]pr-review-specialist-[\w-]+-\d+\b/i.test(gate?.blockers?.message||''));

export function reviewGateHandoff(pr,run){
 const end=run?.goal?.end,entry=run?.prNext?.[pr?.number],ev=pr?.evidence;
 if(!end||end.head!==pr.headRefOid||ev?.ciError||ev?.head!==pr.headRefOid||
    pr.mergeable==='CONFLICTING'||failingChecks(pr).length||hostedRunning(pr))return null;
 const legacy=end.kind==='stuck'&&/^Overruled hand-back on /i.test(end.reason||'');
 if(!end.reviewGate&&(!legacy||entry?.next!=='wait-maintainer'||!entry.reason))return null;
 const gate=(ev.linked||[]).find(g=>g.status==='completed'&&String(g.conclusion).toLowerCase()==='failure'&&
  (end.reviewGate?(end.reviewGate===g.url):/\bAdvisor\b/i.test(g.name)&&legacy));
 if(!gate||!/^https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/actions\/runs\/\d+(?:\/attempts\/\d+)?$/.test(gate.url||''))return null;
 const incomplete=missingSpecialistArtifact(gate);
 const reason=legacy?(incomplete?'The latest Advisor attempt could not read a required specialist artifact.':entry.reason):end.reason;
 const blockers=gate.blockers,outputs=gate.specialists?.outputs||{};
 const targets=incomplete?[]:[...new Set((blockers?.e2e?.areas||[]).flatMap(area=>
   (outputs[area]?.unresolved||[]).map(item=>item.job)).filter(job=>/^[a-z0-9][a-z0-9-]+$/i.test(job||'')))];
 const finding=!incomplete&&(blockers?.areas||[]).flatMap(area=>outputs[area]?.findings||[])
   .find(item=>/^P[01]$/i.test(item.severity||'')&&item.title);
 const summary=[targets.length===1&&`Needs a supported E2E workflow for ${targets[0]}.`,finding?.title].filter(Boolean).join(' ')||reason;
 return {url:gate.url,reason,summary,owner:legacy?'maintainer':end.owner||'upstream',incomplete};
}

// The saved commit and the permission to proceed are separate parts of a repair handoff.
export function savedPublicationBlocker(entry){
 if(entry?.outcome!=='local'||!entry.reason)return '';
 if(['git-config-probe','git-transport-guidance','git-refspec'].includes(publicationHookBlocker(entry)))return '';
 if(entry.next==='wait-upstream'&&entry.owner==='upstream'||entry.next==='wait-maintainer'&&entry.owner==='maintainer')return entry.owner;
 return '';
}

// Users and teams GitHub lists as requested reviewers, by login or team name.
export function requestedReviewers(pr){
  return [...new Set((pr?.reviewRequests||[]).map(r=>r?.login||r?.name||r?.slug).filter(Boolean))];
}

// Failing checks on the pushed head, linked to their details page or else the PR's checks tab.
export function failingChecks(pr){
  const fallback=pr?.url?`${pr.url}/checks`:'';
  return latestChecks(pr?.statusCheckRollup).filter(c=>FAILED.includes(c.conclusion||c.state))
    .map(c=>({name:c.name||c.context||'Check',url:c.detailsUrl||c.targetUrl||fallback}));
}

// Write-capable runs; read-only runs (Reload, Explain, Learn) cannot push, so they get no per-PR outcome.
const WRITES=['repair','goal','autopilot','chain'];
export const PR_OUTCOMES=['nothing-to-fix','local','blocked','tooling','upstream'];
export const PR_NEXTS=['retry-repair','comment','close','wait-upstream','wait-maintainer','wait-review','mark-ready','approve-gpu','none'];
// A Brev instance type, as `brev search` prints it, that a Testing run proposes and the user approves.
export const BREV_TYPE=/^[\w.:-]{1,64}$/;
const OWNERS=['you','maintainer','reviewer','upstream'];
export const PROOF_STEPS=['reproduce','fixed','exercised','acceptance','unchanged'];
export const PROOF_STATES=['passed','failed','not-run','env-blocked'];
const OUTCOME_TEXT={'nothing-to-fix':'nothing to fix','local':'fixed locally, not pushed','blocked':'blocked, nothing pushed','tooling':'blocked by Warp Speed, nothing pushed','upstream':'blocked upstream, nothing pushed'};

/* The outcome of a finished run for one PR, from Warp Speed's own run record and GitHub, or '' when it cannot be told:
   - failed or stopped: the run's own status;
   - pushed N commits: the post-run refresh saw a new head, with N commits made during the run (a GitHub compare);
   - otherwise only when the PR is known not to have changed during the run (same head before and after, or no GitHub
     update at all since before the run started, read after it finished): the agent's per-PR result when it gave one
     (nothing to fix, fixed locally, blocked), else "nothing pushed". */
// Commits a finished write run pushed, counted only while that push is still the PR's head on GitHub.
export function pushedOnHead(run,pr){
  if(!run||!pr||run.status!=='completed'||!WRITES.includes(run.action)||!run.permissions?.publish)return 0;
  const r=(run.prResults||[]).find(x=>x.prId===pr.id);
  return r?.status==='refreshed'&&r.pushed>0&&r.headAfter&&r.headAfter===pr.headRefOid?r.pushed:0;
}
/* A finished run whose every reported PR came back blocked or tooling and that pushed nothing did not do its work,
   whatever the process exit code says. access marks GitHub or Git refusing the agent, which only the user can fix. */
export function runBlock(run){
  if(!run||run.status!=='completed'||!run.prNext)return null;
  const entries=Object.values(run.prNext);
  if(!entries.length||!entries.every(e=>['tooling','blocked'].includes(e.outcome)))return null;
  if((run.prResults||[]).some(r=>r.pushed>0))return null;
  const reason=entries.find(e=>e.reason)?.reason||'';
  return {access:entries.some(e=>accessError(e.reason))||accessError(run.report),reason};
}
export function runOutcome(run,pr){
  if(!run||!pr||run.status==='running')return '';
  if(run.status==='failed')return 'failed';
  if(run.status==='stopped')return 'stopped';
  if(run.status!=='completed'||!WRITES.includes(run.action))return '';
  const r=(run.prResults||[]).find(x=>x.prId===pr.id);
  if(r?.status!=='refreshed')return '';
  if(r.pushed>0)return run.permissions?.publish?`pushed ${count(r.pushed,'commit')}`:'';
  const unchanged=r.headBefore&&r.headAfter?r.headBefore===r.headAfter:ms(pr.updatedAt)>0&&ms(pr.updatedAt)<ms(run.startedAt);
  if(!unchanged)return '';
  const said=run.prOutcomes?.[pr.number]||runNext(run,pr)?.outcome;
  if(said==='tooling'&&accessError(run.prNext?.[pr.number]?.reason))return 'blocked on GitHub access, nothing pushed';
  return OUTCOME_TEXT[said]||'nothing pushed';
}

const clip=(s,n)=>String(s||'').replace(/\u2014/g,', ').replace(/\s+/g,' ').trim().slice(0,n);
/* A fenced warpspeed-prs JSON array from the agent, one entry per selected PR:
   [{"number":123,"outcome":"nothing-to-fix|local|blocked|tooling|upstream","next":"retry-repair|...","owner":"you|...",
     "reason":"...","comment":"...","prerequisite":{"commit":"<full SHA, separate unpublished prerequisite only>"}}]. Unknown values are dropped; text is trimmed and never contains an em dash. */
export function parsePrNext(output,numbers=[]){
  const text=String(output||''),parse=b=>{try{return JSON.parse(b);}catch{return null;}};
  // Agents sometimes fence the report as plain json; such a block counts only when it reads as PR entries.
  const isReport=l=>Array.isArray(l)&&l.length>0&&l.every(i=>i&&(i.number||i.pr||i.url)&&(i.outcome||i.next));
  const block=[...text.matchAll(/```warpspeed-prs\s*([\s\S]*?)```/g)].at(-1)?.[1];
  let list=block!==undefined?parse(block):[...text.matchAll(/```json\s*([\s\S]*?)```/g)].map(m=>parse(m[1])).filter(isReport).at(-1);
  if(!list)return null;
  if(!Array.isArray(list))return null;
  const out={};
  for(const item of list){
    // Agents sometimes name the PR by its URL or as "pr" instead of "number".
    const n=Number(item?.number)||Number(/\/pull\/(\d+)/.exec(String(item?.url||''))?.[1])||Number(String(item?.pr||'').replace(/^#/,''));if(!numbers.includes(n))continue;
    const e={};
    if(PR_OUTCOMES.includes(item.outcome))e.outcome=item.outcome;
    if(PR_NEXTS.includes(item.next))e.next=item.next;
    if(OWNERS.includes(item.owner))e.owner=item.owner;
    if(item.reason)e.reason=clip(item.reason,300);
    if(e.outcome==='local'&&/^[0-9a-f]{40}$/i.test(item.localCommit||''))e.localCommit=item.localCommit.toLowerCase();
    if(e.outcome==='upstream'&&e.next==='wait-upstream'&&/^[0-9a-f]{40}$/i.test(item.prerequisite?.commit||''))e.prerequisite={commit:item.prerequisite.commit.toLowerCase()};
    if(e.outcome==='local'&&e.next==='retry-repair'&&e.localCommit&&item.localReview==='changes-requested')e.localReview='changes-requested';
    if(['comment','close'].includes(e.next)&&item.comment)e.comment=clip(item.comment,1500);
    if(e.next==='close'&&Number.isInteger(Number(item.by))&&Number(item.by)>0)e.by=Number(item.by);
    if(e.next==='approve-gpu'){const g=item.gpu||{},price=Number(g.price);
      if(!BREV_TYPE.test(String(g.type||''))||!(price>0&&price<100))delete e.next;
      else e.gpu={type:String(g.type),price:Math.round(price*100)/100,gpu:clip(g.gpu,40),why:clip(g.why,200)};}
    // What the repair proved, as a review reports it: the regression test on the base, then on the head.
    const proof=(Array.isArray(item.proof)?item.proof:[]).filter(p=>PROOF_STEPS.includes(p?.step)&&PROOF_STATES.includes(p?.state)).slice(0,6).map(p=>({step:p.step,state:p.state,detail:clip(p.detail,240)}));
    if(proof.length)e.proof=proof;
    // An E2E lane the agent showed fails outside this PR, with the GitHub run that shows it.
    const exceptions=(Array.isArray(item.exceptions)?item.exceptions:[]).filter(x=>x?.job&&/^https:\/\/github\.com\/[^/]+\/[^/]+\/actions\/runs\/\d+/.test(String(x.url||''))).slice(0,5).map(x=>({job:clip(x.job,120),url:String(x.url).slice(0,300),reason:clip(x.reason,240)}));
    if(exceptions.length)e.exceptions=exceptions;
    if(e.outcome||e.next)out[n]=e;
  }
  return Object.keys(out).length?out:null;
}
export function parsePrOutcomes(output,numbers=[]){
  const all=parsePrNext(output,numbers);if(!all)return null;
  const out=Object.fromEntries(Object.entries(all).filter(([,e])=>e.outcome).map(([n,e])=>[n,e.outcome]));
  return Object.keys(out).length?out:null;
}

/* Reports from before the structured next step: a paragraph that names this PR and says the sandbox or filesystem
   stopped Git or file writes. That is Warp Speed's environment, not the PR, so a rerun can do the work. */
const TOOLING=/filesystem policy|sandbox (?:blocked|denied|prevented)|blocked by the sandbox|operation not permitted|(?:could not|cannot|can't) (?:create|write)[^.]*(?:\.git|refs|worktree|FETCH_HEAD)|git metadata is read-only|read-only git metadata|outside (?:the )?writable roots/i;
const names=number=>new RegExp(`#${number}\\b|/pull/${number}\\b`);
export function toolingBlocked(output,number){
  return String(output||'').split(/\n\s*\n/).some(p=>TOOLING.test(p)&&names(number).test(p));
}

/* The report's own "Next Action Item" cell for this PR, from the last readiness matrix: the column whose header names the
   PR, or the only result column when the run covered just this PR. */
export function reportNextCell(output,number,solo=false){
  const lines=String(output||'').split('\n'),row=lines.map((l,i)=>[l,i]).filter(([l])=>/^\s*\|\s*\**Next Action Item\**\s*\|/i.test(l)).at(-1);
  if(!row)return '';
  const cells=l=>l.trim().replace(/^\||\|$/g,'').split('|').map(c=>c.trim());
  let header=null;for(let i=row[1]-1;i>=0&&/^\s*\|/.test(lines[i]);i--)header=lines[i];
  const values=cells(row[0]),heads=header?cells(header):[];
  const col=heads.findIndex(h=>names(number).test(h));
  const cell=col>0?values[col]:solo&&values.length>=2?values.at(-1):'';
  return clip(String(cell||'').replace(/^[^\w(]+/u,'').replace(/\*\*/g,''),300);
}
/* What a Next Action Item cell asks for, by the first role it names. Steps that start with the contributor are left to
   Warp Speed's own rules, since only an environment block is known to be fixed by a plain rerun. */
const ROLES=[['you',/\b(?:user|you|contributor|author)\b/i],['upstream',/dependency|upstream|base branch|infrastructure/i],['maintainer',/maintainer/i],['reviewer',/\breview(?:er)?s?\b|code owner/i]];
export function classifyNextCell(cell){
  if(!cell)return null;
  if(TOOLING.test(cell)||/writable|isolated worktree|sandbox|execution environment/i.test(cell))return {outcome:'tooling',next:'retry-repair',owner:'you'};
  const first=ROLES.map(([role,re])=>[role,cell.search(re)]).filter(([,i])=>i>=0).sort((a,b)=>a[1]-b[1])[0]?.[0];
  if(first==='upstream')return {outcome:'upstream',next:'wait-upstream',owner:'upstream'};
  if(first==='maintainer')return {next:'wait-maintainer',owner:'maintainer'};
  if(first==='reviewer')return {next:'wait-review',owner:'reviewer'};
  return null;
}

/* The next step a finished run left for one PR, tied to the head and GitHub state it was judged on. */
const TOOLING_REASON='Warp Speed could not write the checkout during the last run, so its repair was not applied.';
export function runNext(run,pr){
  const e=run?.prNext?.[pr.number]||null,writes=WRITES.includes(run?.action);
  if(e?.next&&e.next!=='none')return e.next==='retry-repair'&&!writes?null:e;
  if(e?.outcome==='tooling')return writes?{...e,next:'retry-repair',owner:'you',reason:e.reason||TOOLING_REASON}:null;
  if(e)return null;
  const cell=reportNextCell(run?.output,pr.number,(run?.prIds||[]).length===1),kind=classifyNextCell(cell);
  if(kind)return kind.next==='retry-repair'&&!writes?null:{...kind,reason:kind.outcome==='tooling'?TOOLING_REASON:cell};
  if(writes&&toolingBlocked(run?.output,pr.number))return {outcome:'tooling',next:'retry-repair',owner:'you',reason:TOOLING_REASON};
  return null;
}

export function idleSpan(since,now=Date.now()){
  if(!since)return '';
  const s=Math.max(0,(now-ms(since))/1000);
  return s<3600?`${Math.max(1,Math.floor(s/60))}m`:s<86400?`${Math.floor(s/3600)}h`:`${Math.floor(s/86400)}d`;
}
