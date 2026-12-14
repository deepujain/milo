// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import {executionFacts,EXECUTION_VERSION} from '../public/pr-execution.js';
import {nextAction,currentReadiness,approvalHeld,maintainerApprovalRequired} from '../public/pr-status.js';
import {classify,manualStop,commandTimedOut,nudgePlan,STOP_HOLD_MS,MONITOR_EVERY_MS} from './monitor.js';
import {runCoversPR,indexRunCoverage} from '../public/run-progress.js';
import {repairExecution,agentExecuting} from '../public/shepherd-state.js';

export const EXECUTION_POLL_MS=60000,EXECUTION_LEASE_MS=3*60000;
const at=t=>Date.parse(t)||0,iso=t=>new Date(t).toISOString();
const terminal=r=>!['running','queued'].includes(r.status);
const sourceRun=r=>!['self-apply','self-improve'].includes(r.intent);
const stepOwner=s=>/upstream/i.test(s.owner)?'upstream':/maintainer/i.test(s.owner)?'maintainer':/reviewer/i.test(s.owner)?'reviewer':/\byou\b/i.test(s.owner)?'author':'warpspeed';

// Derivation never starts a model or trusts a saved "working" label as a handle.
export function executionRecord({pr,runs=[],live=new Set(),entry={},hold=null,health=null,eligible=true,role='',now=Date.now()}){
 const mine=runs.filter(r=>sourceRun(r)&&runCoversPR(r,pr)).sort((a,b)=>at(b.startedAt)-at(a.startedAt));
 const last=mine.find(r=>repairExecution(r)),old=pr.execution;
 const result={version:EXECUTION_VERSION,head:pr.headRefOid||'',base:pr.baseRefOid||pr.baseRefName||'',facts:executionFacts(pr),observedAt:pr.observedAt||null,state:'scheduled',owner:'warpspeed',action:'diagnose',label:'Repair queued',reason:'Shepherd will inspect the current checks and continue this PR.',uiAction:'repair'};
 const set=(state,owner,action,label,reason,extra={})=>Object.assign(result,{state,owner,action,label,reason,uiAction:null,...extra});
 if(pr.state!=='OPEN')set('done','none','none',pr.state==='MERGED'?'Merged':'Closed','No open repair work.');
 else if(!eligible||pr.watch)set('paused','external','none','Owned outside Warp Speed','Warp Speed does not dispatch a second owner for this PR.');
 else{
  const owner=mine.find(r=>!terminal(r)&&live.has(r.id)&&(repairExecution(r)||['testing','evidence'].includes(r.intent)||r.kind==='nudge'));
  if(owner){
   const waiting=!agentExecuting(owner)&&owner.goal?.state==='waiting';
   set(waiting?'waiting':'running',waiting?'ci':'warpspeed',waiting?'poll':'work',waiting?'Waiting on GitHub':owner.kind==='nudge'?'Shepherd is checking':owner.intent==='testing'?'Testing':owner.action==='launch'?'Building':'Repairing',waiting?owner.goal.waitingFor||owner.phase||'The current Goal is polling hosted checks.':owner.phase||'A live worker owns this PR.',{runId:owner.id,leaseUntil:iso(now+EXECUTION_LEASE_MS),...(waiting?{retryAt:iso(now+EXECUTION_POLL_MS)}:{})});
  }else if(hold&&hold.kind!=='quota')set('paused','warpspeed','none',hold.label||'Automation paused',hold.message);
  else if(hold?.kind==='quota')set('scheduled','warpspeed','diagnose','Waiting for allowance',hold.message,{retryAt:hold.until||iso(now+EXECUTION_POLL_MS),blocker:'quota'});
  else if(['disk','storage'].includes(pr.executionHold?.kind)&&pr.executionHold.head===pr.headRefOid)set('scheduled','warpspeed','diagnose',pr.executionHold.kind==='disk'?'Waiting for disk space':'Waiting for project storage',pr.executionHold.reason,{blocker:pr.executionHold.kind,retryAt:iso(now+EXECUTION_POLL_MS)});
  else if(health)set('scheduled','warpspeed','diagnose','Waiting for provider',health.message,{blocker:'provider',retryAt:iso(now+EXECUTION_POLL_MS)});
  else if(pr.error||!pr.headRefOid||!at(pr.observedAt)||now-at(pr.observedAt)>MONITOR_EVERY_MS||pr.checksIncomplete||pr.evidence?.ciError)set('scheduled','warpspeed','refresh','Refreshing GitHub evidence',pr.error||'Current-head evidence needs to be refreshed.');
  else{
   const cls=classify({pr,runs:mine,busy:false,role,now}),step=nextAction(pr,{execution:false}),ready=currentReadiness(pr),approval=maintainerApprovalRequired(pr);
   if(manualStop(last)&&now-at(last.finishedAt)<STOP_HOLD_MS)set('paused','warpspeed','none','Repair paused','The last run was explicitly stopped.',{retryAt:iso(at(last.finishedAt)+STOP_HOLD_MS)});
   else if(last?.resumeGoal)set('scheduled','warpspeed','continue','Repair will resume','The saved Goal continues in the same conversation.',{runId:last.id});
   else if(approval&&!cls.publication)set('external','maintainer','none','Maintainer Approval Required',approval.detail,{evidence:approval.evidence,blocker:approval.kind});
   else if(cls.authorityHold)set('external','maintainer','none','Maintainer Approval Required',cls.reason,{evidence:pr.url});
   else if(cls.publication&&!cls.last?.publicationNeedsDiagnosis)set('scheduled','warpspeed','publish','Publication queued',cls.reason);
   else if(ready?.state==='handoff'&&!pr.isDraft&&step.action!=='repair')set('ready','reviewer','none',step.label,step.detail||cls.reason,{evidence:pr.url,uiAction:step.action});
   // A readiness station can be waiting for a workflow that never started.
   // Only an observed queued/running check makes this a hosted wait; otherwise
   // a failed startup still needs Shepherd to diagnose and resume Repair.
   else if(cls.state==='waiting'&&cls.owner==='ci')set('waiting','ci','poll','Waiting on GitHub',cls.reason,{retryAt:iso(now+EXECUTION_POLL_MS),evidence:pr.url});
   else if(cls.state==='waiting'&&(['upstream','maintainer','reviewer','reviewers','you'].includes(cls.owner))&&step.action!=='repair'&&!(step.owner==='Unknown')&&(cls.dependencyHandoff||cls.gateHandoff||cls.publicationHold||cls.approval||approvalHeld(pr)||ready?.state==='blocked'||/license agreement/i.test(cls.reason))){
    const owner=cls.owner==='reviewers'?'reviewer':cls.owner==='you'?'author':cls.owner;
    set('external',owner,'none',step.label,cls.reason,{evidence:step.url||pr.url,uiAction:step.action});
   }else if(step.action!=='repair'&&['maintainer','reviewer','upstream'].includes(stepOwner(step))&&(ready?.state==='handoff'||approvalHeld(pr))){
    set('external',stepOwner(step),'none',step.label,step.detail,{evidence:step.url||pr.url,uiAction:step.action});
   }else if(cls.state==='stalled'&&recoverableTimeout(last,pr)){
    set('scheduled','warpspeed','recover','Repair queued','A local check timed out. Repair will continue from saved work.',{runId:last.id});
   }else{
    result.reason=cls.reason||step.detail||result.reason;
    const plan=nudgePlan({entry,cls,now});
    if(plan.retryAt)result.retryAt=plan.retryAt;
    else if(entry.retryAt&&at(entry.retryAt)>now)result.retryAt=entry.retryAt;
    else if(cls.state==='held')result.retryAt=iso(now+MONITOR_EVERY_MS);
    if(cls.state==='waiting'&&!['ci','reviewers'].includes(cls.owner)&&!result.retryAt)result.action='refresh';
   }
  }
 }
 result.key=JSON.stringify([String(pr.repo).toLowerCase(),pr.number,result.head,result.base,result.facts,result.action,result.blocker||'']);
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
 if(!commandTimedOut(run)||run.carriedOn||run.abandonedAt||run.validationRecovery||run.resumeGoal||
    !run.permissions?.publish||run.prIds?.length!==1||run.prIds[0]!==pr.id||run.readOnly||run.intent||
    !['goal','repair','launch'].includes(run.action))return false;
 const head=run.goal?.rounds?.at(-1)?.head||run.prHeads?.[pr.id]||run.goal?.end?.head;
 return Boolean(head&&head===pr.headRefOid);
}

// The execution watchdog is the sole dispatcher for this one-time migration.
// Reuse normal admission, including the live GitHub check and the per-PR lock.
export async function recoverTimedOutRepair({pr,action,previous,project,start}){
 if(!project||pr.watch||pr.state!=='OPEN'||pr.closureError||pr.execution?.key!==action.key||
    action.action!=='recover'||action.runId!==previous?.id||!recoverableTimeout(previous,pr))return;
 const {publish,markReady,fullAccess}=previous.permissions;
 const run=await start({command:'goal',target:project.id,prIds:[pr.id],publish,merge:false,
  markReady:previous.action==='launch'?!!project.draftExitOptIn:markReady===true,fullAccess:fullAccess===true,
  standing:previous.standing,direction:previous.direction,next:true,
  continuationMessage:'A local validation command timed out. Inspect saved changes, current reviews and failing CI logs first. Do not repeat the timed-out command or increase its limit. Continue with distinct focused checks or authorized CI. Preserve required publication gates. If only an external gate remains, identify the action and its owner.'},
  null,{requireOpenPR:true,timeoutRecovery:previous,advisorNudge:previous.advisorNudge||previous.advisorStrategy});
 previous.carriedOn=true;
 return run;
}

export function reconcileExecutions({state,live=new Set(),context=()=>({}),now=Date.now()}){
 let changed=0;
 // Preparation reserves a live map entry before doing I/O. A saved status
 // without that entry is not an owner. Allow the lease to cover transitions.
 for(const run of state.runs||[])if(run.status==='running'&&!live.has(run.id)&&repairExecution(run)&&now-at(run.lastActivityAt||run.startedAt)>EXECUTION_LEASE_MS){
  Object.assign(run,{status:'interrupted',agentExecuting:false,finishedAt:iso(now),error:'The worker execution handle was lost. Shepherd will recover this PR.'});
  if(run.threadId&&run.goal?.state==='waiting')run.resumeGoal=true;
  changed++;
 }
 const covering=indexRunCoverage(state.runs||[]);
 for(const pr of state.prs||[]){
  if(pr.state!=='OPEN'&&!pr.execution)continue;
  const next=executionRecord({pr,runs:covering(pr),live,entry:state.monitor?.prs?.[pr.id]||{},...context(pr),now});
  if(next!==pr.execution){pr.execution=next;changed++;}
 }
 return changed;
}
export function dueExecutions(prs,now=Date.now()){
 return prs.filter(p=>p.state==='OPEN'&&(p.execution?.state==='scheduled'||p.execution?.state==='waiting'&&!p.execution.runId)&&at(p.execution.retryAt)<=now).sort((a,b)=>at(a.execution.retryAt)-at(b.execution.retryAt));
}
export function deferExecution(pr,{key,reason,retryAt,now=Date.now()}){
 if(pr.execution?.key!==key)return false;
 Object.assign(pr.execution,{lastAttemptAt:iso(now),retryAt:retryAt||iso(now+EXECUTION_POLL_MS),...(reason?{lastError:String(reason).slice(0,600)}:{})});return true;
}
export function claimExecutions(prs,{runId,live=new Set(),now=Date.now()}){
 for(const pr of prs){const e=pr.execution;if(e?.runId&&e.runId!==runId&&live.has(e.runId)&&['running','waiting'].includes(e.state))throw Object.assign(Error('A live worker already owns this PR.'),{busy:true});}
 for(const pr of prs)pr.execution={...pr.execution,version:EXECUTION_VERSION,head:pr.headRefOid||'',base:pr.baseRefOid||pr.baseRefName||'',facts:executionFacts(pr),state:'running',owner:'warpspeed',action:'work',label:'Preparing Repair',reason:'A worker has claimed this PR.',runId,leaseUntil:iso(now+EXECUTION_LEASE_MS),updatedAt:iso(now)};
}
