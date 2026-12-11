// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

/* One report for a batch of PRs worked at once from the queue: what each PR ended as, grouped, with the reason, its
   rounds and what it cost, and a first line that says it all ("12 PRs: 7 ready for review, 3 blocked, 2 at the
   spending limit"). A batch is done once no PR waits and no run on one is still working. */
import {usdOf} from './budget.js';

export const GROUPS=[
 ['ready','ready for review','green'],['merged','merged','green'],['repaired','repaired, read the report','green'],
 ['closed','closed','muted'],['asked','asked for review','muted'],
 ['blocked','blocked','amber'],['unmet','short of the definition of done','amber'],
 ['limit','at a round limit','red'],['spend','at the spending limit','red'],['stuck','stuck on the same problem','red'],
 ['failed','failed','red'],['stopped','stopped','muted'],['skipped','skipped','muted'],
 ['running','still working','purple'],['waiting','waiting for an agent','purple'],
];
const END={rfr:'ready',draft:'ready',merged:'merged',closed:'closed',blocked:'blocked',unmet:'unmet',cap:'limit',budget:'limit',spend:'spend',stuck:'stuck'};
const line=s=>String(s||'').replace(/\s+/g,' ').trim().slice(0,240);

// What one queued PR ended as, and why.
export function itemOutcome(item,run){
 if(item.status==='queued')return {group:'waiting',reason:''};
 if(item.status==='skipped')return {group:'skipped',reason:line(item.reason)};
 if(item.status==='stopped')return {group:'stopped',reason:line(item.reason)};
 if(item.status==='failed')return {group:'failed',reason:line(item.reason)};
 if(!item.runId)return {group:item.command==='close'?'closed':'asked',reason:item.command==='close'?'Closed with the comment.':'Posted the review request.'};
 if(!run)return {group:'failed',reason:'Its run is no longer recorded.'};
 // A Goal whose polling window ended carries on by itself, so it is still working.
 if(run.status==='running'||run.resumeGoal)return {group:'running',reason:line(run.agentStatus?.next||run.goal?.waitingFor||run.phase)};
 const end=run.goal?.end;
 if(end?.kind)return {group:END[end.kind]||'blocked',reason:line(end.reason)+(end.kind==='draft'?' (still a draft)':'')};
 if(run.status==='completed')return {group:'repaired',reason:''};
 if(['stopped','interrupted'].includes(run.status))return {group:'stopped',reason:line(run.error||(run.status==='interrupted'?'Warp Speed stopped while it ran.':''))};
 return {group:'failed',reason:line(run.error)};
}

export function fanoutReport(queue,runs=[],{prices}={}){
 if(!queue?.items?.length)return null;
 const byId=new Map(runs.map(r=>[r.id,r])),groups=new Map();let rounds=0,usd=0,priced=0,ended='';
 for(const item of queue.items){
  const run=item.runId?byId.get(item.runId):null,o=itemOutcome(item,run);
  const r=run?.goal?.rounds?.filter(x=>x.by!=='warpspeed').length||0,u=run?usdOf(run.spend,prices):null;
  rounds+=r;if(u!=null){usd+=u;priced++;}
  if(run?.finishedAt&&run.finishedAt>ended)ended=run.finishedAt;
  if(!groups.has(o.group))groups.set(o.group,[]);
  groups.get(o.group).push({prId:item.prId,number:item.number,repo:item.repo,command:item.command,runId:item.runId||null,reason:o.reason,rounds:r,usd:u});
 }
 const list=GROUPS.filter(([k])=>groups.has(k)).map(([key,label,tone])=>({key,label,tone,items:groups.get(key)}));
 const done=!groups.has('waiting')&&!groups.has('running'),total=queue.items.length;
 const summary=`${total} PR${total===1?'':'s'}: ${list.map(g=>`${g.items.length} ${g.label}`).join(', ')}.`;
 return {id:queue.id,startedAt:queue.startedAt,endedAt:done?ended||null:null,done,total,groups:list,rounds,usd:priced?Math.round(usd*100)/100:null,summary};
}

// The report as text, for the download and the event that says the batch finished.
export function fanoutText(report){
 if(!report)return '';
 const cost=report.usd!=null?` · about $${report.usd.toFixed(2)}`:'';
 return `${report.summary}\n${report.rounds} repair round${report.rounds===1?'':'s'}${cost}${report.done?'':' · still working'}\n`+
  report.groups.map(g=>`\n${g.label[0].toUpperCase()+g.label.slice(1)} (${g.items.length})\n${g.items.map(i=>`- ${i.repo}#${i.number}${i.reason?`: ${i.reason}`:''}${i.rounds?` · ${i.rounds} round${i.rounds===1?'':'s'}`:''}${i.usd!=null?` · $${i.usd.toFixed(2)}`:''}`).join('\n')}`).join('\n')+'\n';
}
