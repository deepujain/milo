// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import {indexRunCoverage,handoffReceipt,targetForRun} from '../public/run-progress.js';
import {currentExecution} from '../public/pr-status.js';
import {repairExecution} from '../public/shepherd-state.js';
import {agentRounds} from './goal.js';

const hour=3600000;
const time=value=>Date.parse(value)||0;
const attempt=r=>repairExecution(r)&&time(r.agentStartedAt)>0&&time(r.startedAt)>0;
const actionable=e=>e?.state==='scheduled'&&e.owner==='warpspeed'&&!e.blocker&&
 ['diagnose','publish','continue','recover'].includes(e.action);

// The process lifetime excludes time waiting for a worker, GitHub or
// a provider retry. Ignore interrupted intervals with no known stop.
export function measureTurn(run,child){
 if(!repairExecution(run))return;
 child.once('spawn',()=>{
  const interval=[Date.now()];
  (run.agentIntervals??=[]).push(interval);
  run.agentStartedAt||=new Date(interval[0]).toISOString();
  child.once('close',()=>{interval[1]=Date.now();});
 });
}
function agentMillis(run,start,now){
 return (run.agentIntervals||[]).reduce((sum,[from,to])=>{
  const until=to??(run.status==='running'&&run.agentExecuting?now:from);
  return sum+Math.max(0,Math.min(until,now)-Math.max(from,start));
 },0);
}

// The scheduler refreshes its observations frequently. Retain the first
// confirmed handoff and the start of a continuous opportunity to do work.
export function observeHealth(pr,next,runs){
 if(actionable(next)){
  const old=pr.execution;
  next.actionableSince=actionable(old)&&old.head===next.head&&old.action===next.action?
   old.actionableSince||old.updatedAt:next.updatedAt;
 }
 const outcome=next.state==='ready'?'ready':
  next.state==='external'&&next.owner==='maintainer'&&next.blocker?'approval':null;
 const old=pr.execution;
 const run=runs.find(attempt);
 if(!run||!next.head||!old||run.historyExpired||run.healthTargets?.[pr.id]?.head)return;
 const connected=old.runId===run.id&&['running','waiting'].includes(old.state)||old.healthRunId===run.id;
 if(!connected)return;
 const head=run.goal?.end?.head||run.prNext?.[pr.number]?.head||run.prHeads?.[pr.id]||old.head;
 if(head!==next.head)return;
 if(!outcome){
  if(['refresh','poll'].includes(next.action))next.healthRunId=run.id;
  return;
 }
 if(!run.finishedAt||time(next.updatedAt)<time(run.finishedAt))return;
 (run.healthTargets??={})[pr.id]={outcome,at:next.updatedAt,head};
}

// Keep only counts and classifications when the activity log expires.
// A generic "blocked" result or a successful process exit proves nothing.
export function healthFacts(run){
 if(!attempt(run))return;
 const goal=run.goal,target=targetForRun(run);
 const extra=agentRounds(goal?.rounds||[]).filter(r=>!/^(?:rerun failed jobs|(?:re)?dispatch E2E) on /.test(r.signature));
 return {rounds:1+extra.length,help:run.notes?.some(n=>n.by==='page')||false,target,head:goal?.end?.head};
}

function dayKey(date){
 const d=new Date(date);
 return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
}
function median(rows){
 const values=rows.map(r=>r.duration).filter(Number.isFinite).sort((a,b)=>a-b);
 if(!values.length)return null;
 const mid=Math.floor(values.length/2);
 return values.length%2?values[mid]:(values[mid]+values[mid-1])/2;
}
function build(run,pr){
 return run.action==='launch'&&time(pr.createdAt||run.startedAt)>=time(run.startedAt)&&
  !run.issueShortlist?.issues?.some(i=>i.pr?.number===pr.number&&i.pr.action==='continued');
}

function stalledPR(pr,run,now){
 if(pr.watch||pr.state!=='OPEN'||!actionable(pr.execution))return;
 const e=currentExecution(pr);
 if(!e||!time(e.retryAt)||run?.status==='running')return;
 const since=Math.max(time(e.actionableSince||e.updatedAt),time(e.retryAt),time(run?.finishedAt));
 if(!since||now-since<hour)return;
 const reason={publish:'Saved fix awaiting publication',recover:'Repair awaiting recovery',continue:'Repair awaiting resume',diagnose:'Shepherd check overdue'};
 return {id:pr.id,repo:pr.repo,number:pr.number,since,reason:reason[e.action],kind:run?(build(run,pr)?'Build':'Repair'):'Shepherd'};
}

// One observation per PR. A review request after an earlier handoff begins
// a new cycle. A failed run followed by a retry stays in the same cycle.
function latestOutcome(pr,runs,stall,now,handoffs){
 const seen=new Set();
 let cycle,last;
 for(const run of runs){
  const facts=run.historyExpired?run.healthFacts:healthFacts(run);
  if(!facts){cycle=null;continue;}
  if(!cycle)cycle={start:time(run.startedAt),kind:build(run,pr)?'build':'repair',rounds:0,help:false};
  cycle.help||=facts.help||(cycle.rounds>0&&run.origin==='page');
  cycle.rounds+=facts.rounds;
  const receipt=handoffReceipt(run,pr);
  const outcome=receipt?.outcome,at=time(receipt?.at);
  if(!outcome||at<cycle.start||at>now)continue;
  if(receipt.head&&seen.has(receipt.head)){cycle=null;continue;}
  if(receipt.head)seen.add(receipt.head);
  if(receipt.head&&agentMillis(run,0,at)>0)handoffs.push({at,id:pr.id});
  last={...cycle,at,outcome,duration:at-cycle.start};
  cycle=null;
 }
 if(stall&&cycle)return {...cycle,at:stall.since+hour,outcome:'stalled'};
 return last;
}

function summarize(days,rows,incomplete){
 const daily=days.map(day=>({day,ready:0,approval:0,stalled:0}));
 const byDay=new Map(daily.map(d=>[d.day,d]));
 const selected=rows.filter(row=>byDay.has(row.day));
 const first=row=>row.rounds===1&&!row.help&&row.outcome!=='stalled';
 const stats=list=>({total:list.length,first:list.filter(first).length,median:median(list)});
 const split=kind=>stats(selected.filter(r=>r.kind===kind));
 for(const row of selected)byDay.get(row.day)[row.outcome]++;
 return {...stats(selected),daily,build:split('build'),repair:split('repair'),
  recovered:selected.filter(r=>!first(r)&&!r.help&&r.outcome!=='stalled').length,
  assisted:selected.filter(r=>r.help&&r.outcome!=='stalled').length,
  interventions:selected.filter(r=>r.help).length,
  incomplete:incomplete.some(d=>byDay.has(d))};
}

// Calendar days use the server's local clock, including DST boundaries.
// This read touches no report bodies, provider APIs or worker queues.
export function factoryHealth(state,now=Date.now()){
 const start=new Date(now);
 start.setHours(0,0,0,0);
 start.setDate(start.getDate()-29);
 const days=Array.from({length:30},(_,i)=>{
  const day=new Date(start);
  day.setDate(day.getDate()+i);
  return dayKey(day);
 });
 // Include earlier attempts so a retry crossing a calendar boundary
 // cannot turn into a first-pass success just by changing the window.
 const runs=state.runs.filter(attempt);
 const coverage=indexRunCoverage(runs),stalled=[],rows=[],incomplete=new Set(),handoffs=[];
 const windowStats=n=>{
  const from=new Date(days[30-n]+'T00:00:00').getTime();
  const hours=runs.reduce((sum,run)=>sum+agentMillis(run,from,now),0)/hour;
  const fresh=new Set(handoffs.filter(h=>h.at>=from).map(h=>h.id)).size;
  return {...summarize(days.slice(-n),rows,[...incomplete]),agentHours:hours,handoffs:fresh,per100Hours:hours>0?100*fresh/hours:null};
 };
 for(const pr of state.prs){
  const mine=coverage(pr).slice().sort((a,b)=>time(a.startedAt)-time(b.startedAt));
  const stall=stalledPR(pr,mine.at(-1),now);
  if(stall)stalled.push(stall);
  for(const r of mine)if(r.historyExpired&&!r.healthFacts&&time(r.finishedAt||r.startedAt)>=+start)incomplete.add(dayKey(r.finishedAt||r.startedAt));
  for(const r of mine){
   const old=r.healthTargets?.[pr.id];
   if(old&&!old.head&&!targetForRun(r))incomplete.add(dayKey(old.at));
  }
  const row=latestOutcome(pr,mine,stall,now,handoffs);
  if(row&&row.at>=+start)rows.push({...row,day:dayKey(row.at)});
 }
 return {asOf:new Date(now).toISOString(),stalled:stalled.sort((a,b)=>a.since-b.since),
  windows:Object.fromEntries([7,14,30].map(n=>[n,windowStats(n)]))};
}
