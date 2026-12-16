// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import {projectAutomationHold} from './quota-policy.js';
import {runCoversPR} from './run-progress.js';
import {inProject} from './project-lines.js';
import {currentExecution} from './pr-status.js';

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
 return run.status==='running'&&(agentExecuting(run)||(!run.providerRetryAt&&run.goal?.state!=='waiting'));
}

// Diagnosis, reviews and before/after proof consume an agent without repairing code.
export function repairExecution(run){
 return !run.readOnly&&!['nudge','review'].includes(run.kind)&&!['testing','testing-proof','evidence'].includes(run.intent)&&['repair','goal','autopilot','chain','fix','launch'].includes(run.action);
}

// A saved Shepherd entry is a diagnosis, not a live execution handle. Overlay
// current policy without discarding its history or restarting any work.
export function shepherdEntry(state,pr,{running=false,project,runs=state.runs||[]}={}){
 const entry=state.monitor?.prs?.[pr?.id]||{};
 if(running)return {...entry,state:'working'};
 const execution=currentExecution(pr);
 if(execution){const states={running:'working',waiting:'waiting',scheduled:'stalled',external:'waiting',paused:'held',ready:'waiting',done:pr.state==='MERGED'?'landed':'closed'};
  return {...entry,state:states[execution.state],owner:({reviewer:'reviewers',author:'you'}[execution.owner]||execution.owner),reason:execution.reason,retryAt:execution.retryAt,execution,diagnosing:execution.state==='running'&&execution.label==='Shepherd is checking',error:undefined};}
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
