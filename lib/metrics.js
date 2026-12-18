// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

/* Factory metrics across PRs: how fast and how cheaply Warp Speed carries a PR to ready for review, how often a person had
   to start or restart it, and how many of its merged PRs were later reverted. Everything is read from Warp Speed's own
   run records; only reverts need GitHub. */
import {landed,landedAt} from '../public/pr-status.js';
import {roundKind} from './factory.js';
const DAY=864e5;
const t=s=>Date.parse(s)||0;
// A Goal round the agent worked: reruns and E2E dispatches are Warp Speed's own steps and cost no agent turn.
export const agentRound=r=>!/^(?:rerun failed jobs on |dispatch E2E on )/.test(String(r?.signature||''));
const median=xs=>{const s=xs.filter(x=>Number.isFinite(x)).sort((a,b)=>a-b);if(!s.length)return null;const m=s.length>>1;return s.length%2?s[m]:(s[m-1]+s[m])/2;};
const round1=x=>x==null?null:Math.round(x*10)/10;

// Agent rounds by what started them: CI, review, conflict, E2E, local review or tests.
const kindsOf=rounds=>{const k={};for(const r of rounds)if(agentRound(r)){const x=roundKind(r.signature,{local:Boolean(r.local)});k[x]=(k[x]||0)+1;}return k;};
const addKinds=(into,k)=>{for(const [x,n] of Object.entries(k||{}))into[x]=(into[x]||0)+n;return into;};
export function prMetrics(pr,runs){
 const mine=runs.filter(r=>(r.prIds||[]).includes(pr.id)&&r.agentStartedAt).sort((a,b)=>t(a.startedAt)-t(b.startedAt));
 if(!mine.length)return null;
 const firstAt=t(mine[0].startedAt),ready=mine.find(r=>r.goal?.end?.kind==='rfr'),rfrAt=ready?t(ready.finishedAt):0;
 const rounds=mine.flatMap(r=>r.goal?.rounds||[]),before=rfrAt?rounds.filter(r=>t(r.at)<=rfrAt):rounds;
 const ends={};for(const r of mine){const k=r.goal?.end?.kind||r.status;ends[k]=(ends[k]||0)+1;}
 const agentMins=mine.reduce((s,r)=>s+Math.max(0,(t(r.finishedAt)||Date.now())-t(r.agentStartedAt))/6e4,0);
 // Each head a round ran on was a push that was not yet ready; the head that reached ready is one more.
 const heads=new Set(before.map(r=>r.head).filter(Boolean)).size;
 const ciBack=before.some(r=>agentRound(r)&&roundKind(r.signature,{local:Boolean(r.local)})==='ci');
 return {id:pr.id,number:pr.number,repo:pr.repo,title:pr.title,url:pr.url,state:pr.state,mergedAt:landedAt(pr),landed:landed(pr),firstAt:new Date(firstAt).toISOString(),rfrAt:rfrAt?new Date(rfrAt).toISOString():null,
  hoursToRfr:rfrAt?round1((rfrAt-firstAt)/36e5):null,roundsToRfr:rfrAt?before.filter(agentRound).length:null,agentRounds:rounds.filter(agentRound).length,warpspeedSteps:rounds.filter(r=>!agentRound(r)).length,
  touches:mine.length,ends,agentMins:Math.round(agentMins),kinds:kindsOf(rounds),
  runsToRfr:rfrAt?mine.filter(r=>t(r.startedAt)<=rfrAt).length:null,pushesToRfr:rfrAt?heads+1:null,firstPushGreen:!ciBack,
  changesRequested:pr.reviewDecision==='CHANGES_REQUESTED'||(pr.reviews||[]).some(r=>r.state==='CHANGES_REQUESTED'),closedUnmerged:pr.state==='CLOSED'&&!landed(pr)};
}

const weekOf=ms=>{const d=new Date(ms);d.setHours(0,0,0,0);d.setDate(d.getDate()-((d.getDay()+6)%7));return d.toISOString().slice(0,10);};
/* repos limits the PRs to one project's repository; reverted is the set of "repo#number" Warp Speed saw reverted. A PR
   counts in the window when Warp Speed first worked on it there, so a long-running PR is counted once, in its first week.
   The window ends at now, so an earlier now measures the period before. */
export function factoryMetrics({prs=[],runs=[],repos=null,days=28,now=Date.now(),reverted=new Set(),spend=new Map()}){
 const from=now-days*DAY,want=pr=>!repos||repos.includes(String(pr.repo).toLowerCase());
 const rows=prs.filter(want).map(pr=>prMetrics(pr,runs)).filter(m=>m&&t(m.firstAt)>=from&&t(m.firstAt)<now).sort((a,b)=>t(b.firstAt)-t(a.firstAt));
 for(const m of rows){m.reverted=reverted.has(`${String(m.repo).toLowerCase()}#${m.number}`);const s=spend.get(m.id);if(s){m.usd=s.usd;m.unmeasured=s.unmeasured;}}
 const merged=rows.filter(m=>m.landed),ready=rows.filter(m=>m.rfrAt);
 const priced=rows.filter(m=>m.usd!=null),closed=rows.filter(m=>m.state==='MERGED'||m.state==='CLOSED');
 const pct=(xs,of)=>of.length?round1(100*xs.length/of.length):null,mean=xs=>xs.length?round1(xs.reduce((s,x)=>s+x,0)/xs.length):null;
 const totals={prs:rows.length,ready:ready.length,merged:merged.length,reverted:merged.filter(m=>m.reverted).length,
  revertRate:merged.length?round1(100*merged.filter(m=>m.reverted).length/merged.length):null,
  medianHoursToRfr:round1(median(ready.map(m=>m.hoursToRfr))),medianRoundsToRfr:median(ready.map(m=>m.roundsToRfr)),
  touchesPerPR:rows.length?round1(rows.reduce((s,m)=>s+m.touches,0)/rows.length):null,
  agentRounds:rows.reduce((s,m)=>s+m.agentRounds,0),kinds:rows.reduce((k,m)=>addKinds(k,m.kinds),{}),warpspeedSteps:rows.reduce((s,m)=>s+m.warpspeedSteps,0),
  runsPerRfr:ready.length?round1(rows.reduce((s,m)=>s+m.touches,0)/ready.length):null,pushesPerRfr:mean(ready.map(m=>m.pushesToRfr)),
  firstPushGreen:pct(rows.filter(m=>m.firstPushGreen),rows),changesRequested:pct(rows.filter(m=>m.changesRequested),rows),closedUnmerged:pct(closed.filter(m=>m.closedUnmerged),closed),
  usd:priced.length?Math.round(priced.reduce((s,m)=>s+m.usd,0)*100)/100:null,usdPerPR:priced.length?Math.round(priced.reduce((s,m)=>s+m.usd,0)/priced.length*100)/100:null,pricedPRs:priced.length};
 const weeks=new Map();
 for(const m of rows){const w=weekOf(t(m.firstAt)),x=weeks.get(w)||{week:w,prs:0,ready:0,merged:0,rounds:0,kinds:{},hours:[],usd:0};x.prs++;if(m.rfrAt){x.ready++;x.hours.push(m.hoursToRfr);}if(m.landed)x.merged++;x.rounds+=m.agentRounds;addKinds(x.kinds,m.kinds);x.usd+=m.usd||0;weeks.set(w,x);}
 return {days,from:new Date(from).toISOString(),totals,weeks:[...weeks.values()].sort((a,b)=>a.week.localeCompare(b.week)).map(({hours,usd,...w})=>({...w,medianHoursToRfr:round1(median(hours)),usd:Math.round(usd*100)/100})),prs:rows};
}

/* Merged PRs whose revert also merged, from one search of the repository's merged revert PRs. GitHub titles a revert
   `Revert "<title>"` and its body names the reverted PR, so either matches. */
export function revertedFrom(searchItems,prs){
 const out=new Set();
 for(const item of searchItems||[]){
  const title=String(item.title||''),body=String(item.body||'');
  const quoted=/^Revert\s+"(.+)"\s*(?:\(#\d+\))?$/i.exec(title)?.[1];
  for(const pr of prs){
   if(!landed(pr)||!item.repository_url?.toLowerCase().endsWith(`/${String(pr.repo).toLowerCase()}`))continue;
   if(quoted&&quoted.trim()===String(pr.title).trim()||new RegExp(`(?:reverts?|#)\\s*#?${pr.number}\\b`,'i').test(body)&&/revert/i.test(title))out.add(`${String(pr.repo).toLowerCase()}#${pr.number}`);
  }
 }
 return out;
}
