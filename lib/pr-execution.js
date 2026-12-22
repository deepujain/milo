// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import {reconcileSnooze} from './pr-snooze.js';
import {interruptDispatch} from './worker-checkpoint.js';
import {executionFacts,EXECUTION_VERSION} from '../public/pr-execution.js';
import {landed,handoffClear,hasConflict,prSignals,reviewDisposition,nextAction,currentReadiness,approvalHeld,maintainerApprovalRequired,unpublishedRepair} from '../public/pr-status.js';
import {savedReviewNeedsRepair} from './goal.js';
import {savedRepairCommit,savedPublicationBlocker} from '../public/live-journey.js';
import {loopBreakerLimit} from './worker-pool.js';
import {classify,repairLoopHold,rerunDenial,manualStop,commandTimedOut,nudgePlan,manualStopUntil,MONITOR_EVERY_MS} from './monitor.js';
import {runCoversPR,indexRunCoverage} from '../public/run-progress.js';
import {repairExecution,agentExecuting} from '../public/shepherd-state.js';

export const EXECUTION_POLL_MS=60000,EXECUTION_LEASE_MS=3*60000;
const at=t=>Date.parse(t)||0,iso=t=>new Date(t).toISOString();
const terminal=r=>!['running','queued'].includes(r.status);
const sourceRun=r=>!['self-apply','self-improve'].includes(r.intent);
const stepOwner=s=>/upstream/i.test(s.owner)?'upstream':/maintainer/i.test(s.owner)?'maintainer':/reviewer/i.test(s.owner)?'reviewer':/\byou\b/i.test(s.owner)?'author':'milo';

// Derivation never starts a model or trusts a saved "working" label as a handle.
export function executionRecord({pr,runs=[],loopLimit=0,live=new Set(),entry={},hold=null,health=null,eligible=true,role='',quiet=false,author=false,now=Date.now()}){
 const mine=runs.filter(r=>sourceRun(r)&&runCoversPR(r,pr)).sort((a,b)=>at(b.startedAt)-at(a.startedAt));
 const last=mine.find(r=>repairExecution(r)),old=pr.execution;
 const result={version:EXECUTION_VERSION,head:pr.headRefOid||'',base:pr.baseRefOid||pr.baseRefName||'',facts:executionFacts(pr),observedAt:pr.observedAt||null,state:'scheduled',owner:'milo',action:'diagnose',label:'Repair queued',reason:'Shepherd will inspect the current checks and continue this PR.',uiAction:'repair'};
 const set=(state,owner,action,label,reason,extra={})=>Object.assign(result,{state,owner,action,label,reason,uiAction:null,...extra});
 if(pr.state!=='OPEN')set('done','none','none',landed(pr)?'Merged':'Closed','No open repair work.');
 else if(!eligible||pr.watch)set('paused','external','none','Owned outside Milo','Milo does not dispatch a second owner for this PR.');
 else{
  const owner=mine.find(r=>!terminal(r)&&live.has(r.id)&&(repairExecution(r)||['testing','testing-proof','evidence'].includes(r.intent)||r.kind==='nudge'));
  if(owner){
   const waiting=!agentExecuting(owner)&&owner.goal?.state==='waiting';
   set(waiting?'waiting':'running',waiting?'ci':'milo',waiting?'poll':'work',waiting?'Waiting on GitHub':owner.kind==='nudge'?'Shepherd is checking':['testing','testing-proof'].includes(owner.intent)?'Testing':owner.action==='launch'?'Building':'Repairing',waiting?owner.goal.waitingFor||owner.phase||'The current Goal is polling hosted checks.':owner.phase||'A live worker owns this PR.',{runId:owner.id,leaseUntil:iso(now+EXECUTION_LEASE_MS),...(waiting?{retryAt:iso(now+EXECUTION_POLL_MS)}:{})});
  }else if(pr.snooze)set('paused','milo','none','Snoozed',pr.snooze.until?'Snoozed until '+pr.snooze.until:'Waiting for new GitHub activity.',{blocker:'snooze',retryAt:pr.snooze.until});
  else if(manualStopUntil(last)>now)set('paused','milo','none','Repair paused','The last run was explicitly stopped.',{retryAt:iso(manualStopUntil(last))});
  else if(hold&&hold.kind!=='quota')set('paused','milo','none',hold.label||'Automation paused',hold.message);
  else if(hold?.kind==='quota')set('scheduled','milo','diagnose','Waiting for allowance',hold.message,{retryAt:hold.until||iso(now+EXECUTION_POLL_MS),blocker:'quota'});
  else if(['disk','storage'].includes(pr.executionHold?.kind)&&pr.executionHold.head===pr.headRefOid)set('scheduled','milo','diagnose',pr.executionHold.kind==='disk'?'Waiting for disk space':'Waiting for project storage',pr.executionHold.reason,{blocker:pr.executionHold.kind,retryAt:iso(now+EXECUTION_POLL_MS)});
  else if(health)set('scheduled','milo','diagnose','Waiting for provider',health.message,{blocker:'provider',retryAt:iso(now+EXECUTION_POLL_MS)});
  else if(pr.signalPending||pr.error||!pr.headRefOid||!at(pr.observedAt)||now-at(pr.observedAt)>MONITOR_EVERY_MS||pr.checksIncomplete||pr.evidence?.head===pr.headRefOid&&pr.evidence?.ciError){
   const refusal=!pr.error&&!unpublishedRepair(pr)&&rerunDenial(pr,last);
   set('scheduled','milo','refresh','Refreshing GitHub evidence',refusal?.reason||pr.error||'Current-head evidence needs to be refreshed.',refusal?{blocker:'rerun-denied',evidence:refusal.evidence}:{});
  }
  else{
   const cls=classify({pr,runs:mine,busy:false,role,quiet,author,now}),step=nextAction(pr,{execution:false}),ready=currentReadiness(pr),ci=prSignals(pr).ci,approval=maintainerApprovalRequired(pr);
   if(last?.resumeGoal)set('scheduled','milo','continue','Repair will resume','The saved Goal continues in the same conversation.',{runId:last.id});
   else if(cls.personalReply)set('external','author','none','Personal reply needed',cls.reason,{evidence:pr.url,blocker:'personal-reply'});
   else if(cls.rerunDenied)set('external','maintainer','none','Maintainer Approval Required',cls.reason,{evidence:cls.evidence,blocker:'rerun-denied'});
   else if(approval&&approval.kind!=='rerun-denied'&&!cls.publication)set('external','maintainer','none','Maintainer Approval Required',approval.detail,{evidence:approval.evidence,blocker:approval.kind});
   else if(cls.authorityHold)set('external','maintainer','none','Maintainer Approval Required',cls.reason,{evidence:pr.url,blocker:'publication-authority'});
   else if(cls.publication&&!cls.last?.publicationNeedsDiagnosis)set('scheduled','milo','publish','Publication queued',cls.reason);
   else if(unpublishedRepair(pr)&&recoverableTimeout(last,pr))set('scheduled','milo','recover','Repair queued','The worker timed out with unpublished work. Verify the saved repair.',{runId:last.id});
   else if(unpublishedRepair(pr)&&!cls.publicationHold){
    result.reason=pr.agentNext.reason||'Review the unpublished candidate.';
    result.retryAt=nudgePlan({entry,cls,now}).retryAt;
   }
   else if(ready?.state==='handoff'&&handoffClear(pr,ci)&&step.action!=='repair')set('ready','reviewer','none',step.label,step.detail||cls.reason,{evidence:pr.url,uiAction:step.action});
   // A readiness station can be waiting for a workflow that never started.
   // Only an observed queued/running check makes this a hosted wait; otherwise
   // a failed startup still needs Shepherd to diagnose and resume Repair.
   else if(cls.state==='waiting'&&cls.owner==='ci')set('waiting','ci','poll','Waiting on GitHub',cls.reason,{retryAt:iso(now+EXECUTION_POLL_MS),evidence:pr.url});
   else if(cls.state==='waiting'&&(['upstream','maintainer','reviewer','reviewers','you'].includes(cls.owner))&&step.action!=='repair'&&!(step.owner==='Unknown')&&(cls.dependencyHandoff||cls.gateHandoff||cls.publicationHold||cls.approval||approvalHeld(pr)||ready?.state==='blocked'||/license agreement/i.test(cls.reason))){
    const owner=cls.owner==='reviewers'?'reviewer':cls.owner==='you'?'author':cls.owner;
    set('external',owner,'none',step.label,cls.reason,{evidence:step.url||pr.url,uiAction:step.action});
   }else if(cls.state!=='stalled'&&!ci.failed&&!ci.pending&&step.action!=='repair'&&['maintainer','reviewer','upstream'].includes(stepOwner(step))&&(ready?.state==='handoff'&&handoffClear(pr,ci)||approvalHeld(pr))){
    set('external',stepOwner(step),'none',step.label,step.detail,{evidence:step.url||pr.url,uiAction:step.action});
   }else if(cls.state==='stalled'&&recoverableTimeout(last,pr)){
    set('scheduled','milo','recover','Repair queued',last.timedOut?'The worker timed out. Repair will continue from saved work.':'A local check timed out. Repair will continue from saved work.',{runId:last.id});
   }else{
    result.reason=cls.reason||step.detail||result.reason;
    const plan=nudgePlan({entry,cls,pr,now});
    // A model's wait decision suppresses repeat diagnosis. Only GitHub
    // evidence above can establish a terminal handoff.
    if(plan.externalWait)set('waiting','milo','poll','Watching GitHub',entry.diagnosis.why||cls.reason,{retryAt:iso(now+MONITOR_EVERY_MS)});
    else if(plan.writableRetry)result.writableRetry=plan.writableRetry;
    else if(plan.retryAt)result.retryAt=plan.retryAt;
    // A loop hold is recomputed below. Its cached timestamp must not
    // keep the PR asleep after the underlying block clears.
    else if(entry.retryAt&&!entry.hold?.startsWith('Auto-repair paused (loop breaker)')&&(!entry.key||entry.key===cls.key)&&at(entry.retryAt)>now)result.retryAt=entry.retryAt;
    else if(cls.state==='held')result.retryAt=iso(now+MONITOR_EVERY_MS);
    if(!plan.externalWait&&cls.state==='waiting'&&!['ci','reviewers'].includes(cls.owner)&&!result.retryAt)result.action='refresh';
   }
   if(result.state==='scheduled'&&['diagnose','recover','publish'].includes(result.action)){
    const loop=repairLoopHold({pr,runs:mine,entry,loopLimit,now});
    if(loop)set('waiting','milo','poll','Watching GitHub',loop.why,{blocker:'repair-loop',runId:undefined,uiAction:'repair',retryAt:iso(Math.min(at(loop.retryAt),now+MONITOR_EVERY_MS))});
   }
  }
 }
 result.key=JSON.stringify([String(pr.repo).toLowerCase(),pr.number,result.head,result.base,result.facts,result.action,result.blocker||'',...(result.writableRetry?[result.writableRetry]:[])]);
 if(['scheduled','waiting'].includes(result.state)){
  // Repeated reads must never slide an overdue retry into the future.
  result.retryAt=old?.key===result.key&&old.retryAt?old.retryAt:result.retryAt||iso(now);
 }
 if(old?.key===result.key&&old.state===result.state&&old.runId===result.runId&&old.reason===result.reason&&old.retryAt===result.retryAt&&(!result.leaseUntil||at(old.leaseUntil)>now+EXECUTION_LEASE_MS/2))return old;
 result.updatedAt=iso(now);
 result.history=[...(old?.history||[]),...(old&&old.state!==result.state?[{at:old.updatedAt||old.observedAt,state:old.state,action:old.action,runId:old.runId}]:[])].slice(-8);
 return result;
}

function recoverableTimeout(run,pr){
 if(!(commandTimedOut(run)||run?.status==='failed'&&['max','idle'].includes(run.timedOut))||run.carriedOn||run.abandonedAt||run.validationRecovery||run.resumeGoal||
    !run.permissions?.publish||run.prIds?.length!==1||run.prIds[0]!==pr.id||run.readOnly||run.intent||
    !['goal','repair','launch'].includes(run.action))return false;
 const head=run.goal?.rounds?.at(-1)?.head||run.prHeads?.[pr.id]||run.goal?.end?.head;
 return Boolean(head&&head===pr.headRefOid);
}

// Look back only through interrupted attempts on the same published head.
// An intervening decision, explicit stop or changed permissions ends the chain.
export function interruptedPublication(pr,previous,runs){
 const history=runs.filter(r=>r.id!==previous.id&&repairExecution(r)&&r.prIds?.includes(pr.id)&&at(r.startedAt)<at(previous.startedAt)).sort((a,b)=>at(b.startedAt)-at(a.startedAt));
 for(const r of [previous,...history]){
  if(!r.permissions?.publish||r.prIds?.length!==1||r.prIds[0]!==pr.id||r.abandonedAt||manualStop(r)||r.readOnly||
     !['goal','repair','launch'].includes(r.action)||r.scope?.length!==1||r.scope[0]!==pr.repo||
     (r.goal?.end?.head||r.goal?.rounds?.at(-1)?.head||r.prHeads?.[pr.id])!==pr.headRefOid)return;
  const entry=r.prNext?.[pr.number],end=r.goal?.end;
  if(savedReviewNeedsRepair(entry)||savedPublicationBlocker(entry)||end?.publicationCode==='publication-authority'||end&&end.kind!=='blocked')return;
  // A timeout may precede the agent's final report. The host already
  // recorded a verified candidate before dispatching its publication turn.
  const saved=r.goal?.savedPublication;
  const commit=savedRepairCommit(r,pr)||(!entry&&!end&&saved?.head===pr.headRefOid?saved.commit:'');
  if(commit){
   if(!/^[a-f0-9]{40}$/.test(commit)||end?.publication&&end.publication!==commit)return;
   const key='interrupted:'+pr.id+':'+pr.headRefOid+':'+commit;
   if(runs.some(x=>x.savedRepairRecovery===key))return;
   return {key,head:pr.headRefOid,commit,entry:{...entry,outcome:'local',localCommit:commit}};
  }
  if(entry||end||!recoverableTimeout({...r,carriedOn:false},pr))return;
 }
}
// Reuse normal admission, including the live GitHub check and the per-PR lock.
export async function recoverTimedOutRepair({pr,action,previous,project,start,runs=[]}){
 if(!project||pr.watch||pr.state!=='OPEN'||pr.closureError||pr.execution?.key!==action.key||
    action.action!=='recover'||action.runId!==previous?.id||!recoverableTimeout(previous,pr))return;
 const {publish,markReady,fullAccess}=previous.permissions;
 const run=await start({command:'goal',target:project.id,prIds:[pr.id],publish,merge:false,
  markReady:previous.action==='launch'?!!project.draftExitOptIn:markReady===true,fullAccess:fullAccess===true,
  standing:previous.standing,direction:previous.direction,next:true,
  continuationMessage:previous.timedOut?'The prior agent timed out. Inspect the last progress and saved work first. Reuse valid completed checks and any signed candidate. Avoid repeating the same slow command. Complete the next verifiable step with the existing review and publication gates, then record the exact commit and any remaining blocker.':'A local validation command timed out. Inspect saved changes, current reviews and failing CI logs first. Do not repeat the timed-out command or increase its limit. Continue with distinct focused checks or authorized CI. Preserve required publication gates. If only an external gate remains, identify the action and its owner.'},
  null,{requireOpenPR:true,savedPublication:interruptedPublication(pr,previous,runs),timeoutRecovery:previous,advisorNudge:previous.advisorNudge||previous.advisorStrategy});
 previous.carriedOn=true;
 return run;
}

// Keep the dashboard's original handoff date when GitHub confirms it
// on a later poll. A refresh on startup alone cannot establish a handoff.
export function observeHandoff(pr,next,runs){
 const outcome=next.state==='ready'?'ready':
  next.state==='external'&&next.owner==='maintainer'&&next.blocker?'approval':null;
 const old=pr.execution;
 const run=runs.find(r=>repairExecution(r)&&at(r.agentStartedAt)&&at(r.startedAt));
 if(!run||!next.head||!old||run.historyExpired||run.healthTargets?.[pr.id]?.head)return;
 const connected=old.runId===run.id&&['running','waiting'].includes(old.state)||old.healthRunId===run.id;
 if(!connected)return;
 const head=run.goal?.end?.head||run.prNext?.[pr.number]?.head||run.prHeads?.[pr.id]||old.head;
 if(head!==next.head)return;
 if(!outcome){
  if(['refresh','poll'].includes(next.action))next.healthRunId=run.id;
  return;
 }
 if(!run.finishedAt||at(next.updatedAt)<at(run.finishedAt))return;
 (run.healthTargets??={})[pr.id]={outcome,at:next.updatedAt,head};
}

export function reconcileExecutions({state,live=new Set(),context=()=>({}),now=Date.now()}){
 let changed=0;
 // Preparation reserves a live map entry before doing I/O. A saved status
 // without that entry is not an owner. Allow the lease to cover transitions.
 for(const run of state.runs||[])if(run.status==='running'&&!live.has(run.id)&&repairExecution(run)&&now-Math.max(at(run.checkpoint?.heartbeat),at(run.lastActivityAt||run.startedAt))>EXECUTION_LEASE_MS){
  Object.assign(run,{status:'interrupted',agentExecuting:false,finishedAt:iso(now),error:'The worker execution handle was lost. Shepherd will recover this PR.'});
  interruptDispatch(run,now);
  if(run.issueTask==='implement')run.error='Local service stopped. The launch worker lost its execution handle.';
  if(run.threadId&&run.goal?.state==='waiting')run.resumeGoal=true;
  changed++;
 }
 const covering=indexRunCoverage(state.runs||[]);
 for(const pr of state.prs||[]){
  if(reconcileSnooze(pr,now))changed++;
  if(pr.state!=='OPEN'&&!pr.execution)continue;
  const runs=covering(pr);
  const next=executionRecord({pr,runs,live,loopLimit:loopBreakerLimit(state.settings),entry:state.monitor?.prs?.[pr.id]||{},...context(pr),now});
  if(next!==pr.execution){observeHandoff(pr,next,runs);pr.execution=next;changed++;}
 }
 return changed;
}
export function dueExecutions(prs,now=Date.now()){
 return prs.filter(p=>p.state==='OPEN'&&!p.snooze&&(p.execution?.state==='scheduled'||p.execution?.state==='waiting'&&!p.execution.runId)&&at(p.execution.retryAt)<=now).sort((a,b)=>at(a.execution.retryAt)-at(b.execution.retryAt));
}
// A backlog of stale observations cannot consume every recovery slot.
// Keep a separate read allowance and only dispatch work that can start.
export function executionBatch(prs,{limit,reads,preferUrgent=true,rank=()=>0,canDiagnose=true,now=Date.now()}){
 const due=dueExecutions(prs,now).sort((a,b)=>rank(a)-rank(b));
 const direct=[],checks=[],diagnose=[];
 for(const pr of due){
  const {action,blocker}=pr.execution;
  if(action==='refresh'||action==='poll')checks.push(pr);
  else if(action==='diagnose'){
   if(canDiagnose&&blocker!=='provider'&&blocker!=='quota')diagnose.push(pr);
  }else direct.push(pr);
 }
 // Keep the oldest overdue read moving across project tiers. Give a
 // failed PR the first read when routine observations would crowd it out.
 checks.sort((a,b)=>at(a.execution.retryAt)-at(b.execution.retryAt));
 const urgent=p=>p.execution.blocker!=='rerun-denied'&&(
  hasConflict(p)||unpublishedRepair(p)||prSignals(p).ci.failed||
  ['actionable','unknown'].includes(reviewDisposition(p)));
 const first=reads&&(reads>1||preferUrgent)&&checks.findIndex(p=>!p.execution.lastAttemptAt&&urgent(p));
 if(first>0)checks.unshift(...checks.splice(first,1));
 // Within a project tier publish signed candidates first. Age protects
 // an overdue continuation from an endless stream of newly saved work.
 const priority=p=>p.execution.action==='publish'||now-at(p.execution.retryAt)>=30*60000?0:1;
 direct.sort((a,b)=>rank(a)-rank(b)||priority(a)-priority(b));
 const work=direct.slice(0,limit);
 return [...work,...checks.slice(0,reads),...diagnose.slice(0,limit-work.length)];
}
export function deferExecution(pr,{key,reason,retryAt,now=Date.now()}){
 if(pr.execution?.key!==key)return false;
 Object.assign(pr.execution,{lastAttemptAt:iso(now),retryAt:retryAt||iso(now+EXECUTION_POLL_MS),...(reason?{lastError:String(reason).slice(0,600)}:{})});return true;
}
export function claimExecutions(prs,{runId,live=new Set(),now=Date.now()}){
 if(prs.some(pr=>pr.snooze))throw Object.assign(Error('Wake the snoozed PR before starting work.'),{busy:true});
 for(const pr of prs){const e=pr.execution;if(e?.runId&&e.runId!==runId&&live.has(e.runId)&&['running','waiting'].includes(e.state))throw Object.assign(Error('A live worker already owns this PR.'),{busy:true});}
 for(const pr of prs)pr.execution={...pr.execution,version:EXECUTION_VERSION,head:pr.headRefOid||'',base:pr.baseRefOid||pr.baseRefName||'',facts:executionFacts(pr),state:'running',owner:'milo',action:'work',label:'Preparing Repair',reason:'A worker has claimed this PR.',runId,leaseUntil:iso(now+EXECUTION_LEASE_MS),updatedAt:iso(now)};
}
