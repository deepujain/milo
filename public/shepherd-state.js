// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import {projectAutomationHold} from './quota-policy.js';
import {runCoversPR,agentRounds,handoffReceipt,indexRunCoverage} from './run-progress.js';
import {inProject,indexProjectLines} from './project-lines.js';
import {currentExecution,landed} from './pr-status.js';

// Explain a zero-worker dashboard using current project holds, rather than
// implying that there is no unfinished work or quoting an unrelated disk hold.
export function repairStorageMessage(state,prs=state.prs||[]){
 const held=prs.some(pr=>{
  const hold=pr.executionHold;
  if(pr.state!=='OPEN'||pr.watch||hold?.kind!=='storage'||hold.head!==pr.headRefOid||!/^External project storage is unavailable\./.test(hold.reason||''))return false;
  const project=(state.projects||[]).find(p=>inProject(pr,p,state.projects,state.prs));
  return project&&!projectAutomationHold(state,project);
 });
 if(!held)return '';
 const drive=String(state.settings?.externalStorage?.volume||'external drive').split('/').filter(Boolean).pop()||'external drive';
 return `External projects paused. Reconnect ${drive}.`;
}

// Lifecycle ownership spans hosted waits. Count only an executing turn as an
// agent; older servers can still identify their model-free Goal waits.
export function agentExecuting(run){
 return run.status==='running'&&(typeof run.agentExecuting==='boolean'?run.agentExecuting:run.goal?.state!=='waiting');
}

// A waiting Goal keeps its PR lock. Polling GitHub and provider backoff
// do not run an agent. Checkout and publication still reserve capacity.
export function occupiesWorker(run){
 return !run.rsiWorker&&run.status==='running'&&(agentExecuting(run)||(!run.providerRetryAt&&run.goal?.state!=='waiting'));
}

// Diagnosis, reviews and before/after proof consume an agent without repairing code.
export function repairExecution(run){
 return !run.readOnly&&!['nudge','review'].includes(run.kind)&&!['testing','testing-proof','evidence'].includes(run.intent)&&['repair','goal','autopilot','chain','fix','launch'].includes(run.action);
}

// One sample per clock minute, including idle minutes. Persist only daily totals
// and the sampling bounds. A restart in the same minute must not count twice.
const minute=ms=>Math.floor(ms/60000);
const midnight=value=>new Date(value).setHours(0,0,0,0);
export function recordServiceMinute(state,now=Date.now()){
 const slot=minute(now),day=midnight(now);
 const pulse=state.serviceMinutes??={first:slot,last:slot-1,days:{}};
 if(slot<=pulse.last)return;
 pulse.last=slot;
 pulse.days[day]=(pulse.days[day]||0)+1;
 const start=new Date(day);
 start.setDate(start.getDate()-6);
 for(const key of Object.keys(pulse.days))if(Number(key)<start.getTime())delete pulse.days[key];
}

// Seven local calendar days from the same build and repair records as the hourly check.
// No extra polling, stored snapshots or log reads. An empty denominator is unknown.
export function improvementTrends({runs,prs,projects,serviceMinutes},project,now=Date.now()){
 const stamp=s=>Date.parse(s)||0;
 // Do not call the current minute missed before the timer has had a chance to fire.
 const end=minute(now)+(serviceMinutes?.last===minute(now)?1:0);
 const days=Array.from({length:7},(_,i)=>{
  const date=new Date(midnight(now));
  const day=date.setDate(date.getDate()+i-6);
  const next=date.setDate(date.getDate()+1);
  const from=Math.max(minute(day),serviceMinutes?.first??end);
  const expected=Math.max(0,Math.min(minute(next),end)-from);
  const available=Math.min(expected,serviceMinutes?.days[day]||0);
  return {day,runs:0,stable:0,measured:0,first:0,ready:0,approval:0,available,expected};
 });
 const daily=new Map(days.map(d=>[d.day,d]));
 const recent=runs.filter(r=>repairExecution(r)&&!r.historyExpired&&r.status!=='running'&&
  (stamp(r.finishedAt)>=days[0].day||Object.values(r.healthTargets||{}).some(t=>stamp(t.at)>=days[0].day)))
  .sort((a,b)=>stamp(a.startedAt)-stamp(b.startedAt));
 const covering=indexRunCoverage(recent),matched=new Set();
 const lines=project&&indexProjectLines(projects,prs);
 for(const pr of prs){
  if(project&&lines.projectOf(pr)?.id!==project.id)continue;
  const heads=new Set(),counted=new Set();
  let rounds=0;
  for(const r of covering(pr)){
   matched.add(r);
   if(r.agentStartedAt)rounds+=1+agentRounds(r.goal?.rounds||[]).filter(step=>!/^(?:rerun failed jobs|(?:re)?dispatch E2E) on /.test(step.signature)).length;
   const receipt=handoffReceipt(r,pr),at=stamp(receipt?.at);
   if(!receipt?.head||!['ready','approval'].includes(receipt.outcome)||at>now||at<stamp(r.startedAt))continue;
   const day=daily.get(midnight(at));
   if(day&&!heads.has(receipt.head)&&!counted.has(day)){
    day[receipt.outcome]++;
    if(rounds){day.measured++;if(rounds===1)day.first++;}
    counted.add(day);
   }
   heads.add(receipt.head);
   rounds=0;
  }
 }
 for(const r of recent){
  if(project&&!matched.has(r)){
   // A launch can fail before it has a PR. Only attribute it to a known project.
   if(r.prIds?.length||r.prId||!(r.projectIds?.length?r.projectIds.includes(project.id):
    !project.branch&&r.scope?.some(repo=>repo.toLowerCase()===project.repo.toLowerCase())))continue;
  }
  const at=stamp(r.finishedAt),day=daily.get(midnight(at));
  if(!day||at>now||!['completed','blocked','failed','interrupted'].includes(r.status))continue;
  day.runs++;
  if(!['failed','interrupted'].includes(r.status)&&!r.timedOut&&!r.validationTimeout&&r.boundStop?.kind!=='timeout')day.stable++;
 }
 return days;
}

// A saved Shepherd entry is a diagnosis, not a live execution handle. Overlay
// current policy without discarding its history or restarting any work.
export function shepherdEntry(state,pr,{running=false,project,runs=state.runs||[]}={}){
 const entry=state.monitor?.prs?.[pr?.id]||{};
 if(running)return {...entry,state:'working'};
 const execution=currentExecution(pr);
 if(execution){const states={running:'working',waiting:'waiting',scheduled:'stalled',external:'waiting',paused:'held',ready:'waiting',done:landed(pr)?'landed':'closed'};
  return {...entry,state:states[execution.state],owner:({reviewer:'reviewers',author:'you'}[execution.owner]||execution.owner),reason:execution.reason,retryAt:execution.retryAt,execution,diagnosing:execution.state==='running'&&execution.label==='Shepherd is checking',error:undefined};}
 if(pr&&landed(pr))return {...entry,state:'landed',reason:'Merged.',owner:'none',error:undefined,diagnosing:false};
 const hold=projectAutomationHold(state,project||{repo:pr?.repo});
 if(hold)return {...entry,state:'held',reason:hold.message,owner:'warpspeed',diskHold:undefined,hold:undefined,retryAt:undefined,error:undefined,diagnosing:false};
 const storage=pr?.executionHold;
 if(storage?.kind==='storage'&&storage.head===pr.headRefOid)return {...entry,state:'held',reason:storage.reason,owner:'warpspeed',diskHold:undefined,hold:undefined,retryAt:undefined,error:undefined,diagnosing:false};
 let last=null,waiting=null,diagnosing=false;
 for(const run of runs){
  if(!runCoversPR(run,pr))continue;
  if(agentExecuting(run)&&run.kind==='nudge'&&run.action==='nudge')diagnosing=true;
  if(run.status==='running'&&run.goal?.state==='waiting'&&!agentExecuting(run)&&(!waiting||String(run.startedAt||'')>String(waiting.startedAt||'')))waiting=run;
  if(['goal','launch'].includes(run.action)&&(!last||String(run.startedAt||'')>String(last.startedAt||'')))last=run;
 }
 const view=value=>diagnosing?{...value,diagnosing:true}:value.diagnosing?{...value,diagnosing:false}:value;
 if(waiting)return view({...entry,state:'waiting',owner:'ci',reason:waiting.goal.waitingFor||waiting.phase||'Waiting for hosted validation.',hold:undefined,diskHold:undefined,retryAt:undefined,error:undefined});
 // A run can finish while Shepherd is diagnosing a different PR. Its newer
 // exact-head result must appear immediately, without waiting for the next visit.
 const end=last?.goal?.end,finished=Date.parse(last?.finishedAt)||0,observed=Math.max(Date.parse(entry.seenAt)||0,Date.parse(entry.checkedAt)||0);
 if(end?.head&&end.head===pr?.headRefOid&&!['running','queued'].includes(last.status)&&(entry.state==='working'||finished>observed)){
  const owner=end.kind==='rfr'?'reviewers':end.owner||'warpspeed';
  const status=end.kind==='spend'?'held':['rfr','draft'].includes(end.kind)||end.kind==='blocked'&&['maintainer','reviewer','reviewers','upstream'].includes(owner)?'waiting':'stalled';
  return view({...entry,state:status,reason:end.reason||'The last Goal finished before reaching Ready for review.',owner,hold:undefined,diskHold:undefined,retryAt:undefined,error:undefined});
 }
 if(entry.state==='working')return view({...entry,state:'waiting',reason:'No Repair agent is running. Shepherd will recheck this PR.',owner:'warpspeed'});
 return view(entry);
}
