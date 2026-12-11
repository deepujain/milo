// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import {readFile,stat} from 'node:fs/promises';
import {findSession} from './run-context.js';

/* What a run spent, read from its agent's own session log. Codex writes the conversation's cumulative token totals
   with every model request, and a resumed Goal round appends to the same log, so the spend between two times is the
   difference of the totals around them. A total that drops marks a fresh count and is added whole. */
const ZERO=()=>({input:0,cached:0,output:0});

export function sessionUsage(text){
 const points=[];let model='',effort='',prev=null;
 for(const line of String(text).split('\n')){
  if(!line.includes('"token_count"')&&!line.includes('"turn_context"'))continue;
  let l;try{l=JSON.parse(line);}catch{continue;}
  const p=l.payload||{};
  if(l.type==='turn_context'){model=p.model||model;effort=p.effort||effort;continue;}
  const u=p.info?.total_token_usage;if(p.type!=='token_count'||!u)continue;
  const now={input:u.input_tokens||0,cached:u.cached_input_tokens||0,output:u.output_tokens||0};
  if(prev&&now.input===prev.input&&now.output===prev.output)continue;
  const fresh=!prev||now.input<prev.input||now.output<prev.output;
  points.push({t:Date.parse(l.timestamp)||0,model,effort,d:fresh?now:{input:now.input-prev.input,cached:Math.max(0,now.cached-prev.cached),output:now.output-prev.output}});
  prev=now;
 }
 return {model,effort,points};
}

const add=(a,b)=>({input:a.input+b.input,cached:a.cached+b.cached,output:a.output+b.output});
export function usageBetween(points,from=-Infinity,to=Infinity){
 return points.filter(p=>p.t>from&&p.t<=to).reduce((s,p)=>add(s,p.d),ZERO());
}

export const priceFor=(prices,model)=>prices?.[model]||Object.entries(prices||{}).find(([k])=>k!=='*'&&k.endsWith('*')&&String(model).startsWith(k.slice(0,-1)))?.[1]||prices?.['*']||null;
// US dollars for a usage at a price per million tokens; cached input is billed at its own rate, not again as input.
export function dollars(u,price){
 if(!price)return null;
 const fresh=Math.max(0,u.input-u.cached);
 return Math.round((fresh*price.input+u.cached*price.cachedInput+u.output*price.output)/1e4)/100;
}

const cache=new Map();
async function usageOf(run){
 if(!run?.threadId||run.agent&&run.agent!=='codex')return null;
 const file=await findSession(run.threadId,run.startedAt);if(!file)return null;
 const {mtimeMs}=await stat(file);
 const hit=cache.get(file);if(hit?.mtimeMs===mtimeMs)return hit.usage;
 const usage=sessionUsage(await readFile(file,'utf8'));
 cache.set(file,{mtimeMs,usage});if(cache.size>200)cache.delete(cache.keys().next().value);
 return usage;
}

/* A run's spend in total and per Goal round. A round runs from its start to the next round's start (or the run's end),
   so the agent turn and the waiting that follows it are one row, as the timeline draws them. */
export function runSpend(run,usage,prices){
 if(!usage)return {run:run.id,measured:false,why:run.agent&&run.agent!=='codex'?'Only Codex runs keep a session log with token use.':'The Codex session log for this run is not on this machine.'};
 /* Runs that resume one agent thread share its session log, so each run counts only what was used while it ran. */
 const start=Date.parse(run.agentStartedAt||run.startedAt)||-Infinity,end=Date.parse(run.finishedAt)||Infinity;
 const total=usageBetween(usage.points,start,end),price=priceFor(prices,usage.model);
 const rounds=(run.goal?.rounds||[]).map((r,i,all)=>{
  const from=Date.parse(r.at)||0,to=Math.min(end,Date.parse(all[i+1]?.at)||Infinity),u=usageBetween(usage.points,from,to);
  return {round:r.round,at:r.at,head:r.head||'',signature:r.signature||'',local:Boolean(r.local),tokens:u,usd:dollars(u,price)};
 });
 const first=Date.parse(run.goal?.rounds?.[0]?.at)||Infinity,opening=usageBetween(usage.points,start,Math.min(first,end));
 return {run:run.id,measured:true,model:usage.model,effort:usage.effort,priced:Boolean(price),estimate:!prices?.[usage.model],tokens:total,usd:dollars(total,price),opening:{tokens:opening,usd:dollars(opening,price)},rounds};
}

/* A finished run's spend kept on the run, in tokens only, so a price change re-prices it without reading the session
   log again. measured:false records that there is nothing to read, so the run is not looked up again either. */
export async function spendRecord(run){
 const u=await usageOf(run).catch(()=>null);
 if(!u)return {v:2,measured:false};
 const s=runSpend(run,u,null);
 return {v:2,measured:true,model:s.model,effort:s.effort,tokens:s.tokens,rounds:s.rounds.map(r=>({round:r.round,at:r.at,signature:r.signature.slice(0,160),tokens:r.tokens}))};
}
export const recordUSD=(rec,prices)=>rec?.measured?dollars(rec.tokens,priceFor(prices,rec.model)):null;

export async function spendFor(runs,prices){
 const out=[];
 for(const run of runs)out.push(runSpend(run,await usageOf(run).catch(()=>null),prices));
 return out;
}

// One PR's spend: every run on it, oldest first, with the totals of the ones that were measured.
export async function prSpend(pr,runs,prices){
 const mine=runs.filter(r=>(r.prIds||[]).includes(pr.id)&&r.agentStartedAt).sort((a,b)=>String(a.startedAt).localeCompare(String(b.startedAt)));
 const rows=await spendFor(mine,prices);
 const measured=rows.filter(r=>r.measured);
 const tokens=measured.reduce((s,r)=>add(s,r.tokens),ZERO());
 const usd=measured.every(r=>r.usd!=null)?Math.round(measured.reduce((s,r)=>s+r.usd,0)*100)/100:null;
 const agentRounds=measured.flatMap(r=>r.rounds).filter(r=>r.tokens.input||r.tokens.output).length;
 return {pr:pr.number,runs:rows.map((r,i)=>({...r,action:mine[i].action||mine[i].kind,startedAt:mine[i].startedAt,status:mine[i].status})),tokens,usd,unmeasured:rows.length-measured.length,agentRounds,perRound:agentRounds&&usd!=null?Math.round(usd/agentRounds*100)/100:null};
}

// One name per model: Cursor and Codex name the same model differently, and the effort is not part of the model.
export function modelName(m){
 const s=String(m||'unknown').replace(/\s*\((?:minimal|low|medium|high|xhigh)\)\s*$/i,'').replace(/\s+/g,' ').trim();
 const c=/^claude[-\s]+([a-z]+)[-\s]+(\d+)[-.\s](\d+)\b/i.exec(s);
 if(c)return `Claude ${c[1][0].toUpperCase()}${c[1].slice(1).toLowerCase()} ${c[2]}.${c[3]}`;
 const g=/^gpt-(\d+(?:\.\d+)?)(?:-([a-z]+))?$/i.exec(s);
 return g?`GPT-${g[1]}${g[2]?` ${g[2][0].toUpperCase()}${g[2].slice(1).toLowerCase()}`:''}`:s;
}
const ownPrice=(prices,model)=>Boolean(prices?.[model]||Object.keys(prices||{}).some(k=>k!=='*'&&k.endsWith('*')&&String(model).startsWith(k.slice(0,-1))));
/* The model trial over a window: each arm's runs, how many reached ready for review or landed, and its spend. */
export function trialSummary({runs=[],from,to,prices}){
 const at=r=>Date.parse(r.finishedAt||0)||0,arms=new Map();
 for(const r of runs){
  if(!r.trial||r.status==='running'||at(r)<from||at(r)>=to)continue;
  const a=arms.get(r.trial.arm)||{arm:r.trial.arm,model:'',runs:0,rfr:0,usd:0,priced:0};
  a.model=a.model||modelName(r.trial.arm==='trial'?r.trial.model:r.trial.base||r.spend?.model||r.model);
  a.runs++;if(['rfr','merged'].includes(r.goal?.end?.kind))a.rfr++;
  const v=r.spend?.measured?recordUSD(r.spend,prices):null;if(v!=null){a.usd+=v;a.priced++;}
  arms.set(r.trial.arm,a);
 }
 return {arms:['base','trial'].map(k=>arms.get(k)).filter(Boolean).map(a=>({...a,usd:Math.round(a.usd*100)/100}))};
}
/* Token use and spend over a window, from the spend kept on each finished run: totals, each model's share, and a
   series by day (by week past four weeks). Input counts cached input too; cached is the part of it billed lower. */
export function usageSummary({runs=[],prs=[],repos=null,from,to,prices}){
 const repoOf=new Map(prs.map(p=>[p.id,String(p.repo||'').toLowerCase()]));
 const inScope=r=>!repos||[...(r.prIds||[]).map(id=>repoOf.get(id)),...(r.scope||[]).map(x=>String(x).toLowerCase())].some(x=>repos.includes(x));
 const at=r=>Date.parse(r.finishedAt||0)||0;
 const measured=runs.filter(r=>r.spend?.measured&&r.status!=='running'&&inScope(r)),mine=measured.filter(r=>at(r)>=from&&at(r)<to);
 // A window is compared with another only when token measurement already ran before it began.
 const covered=measured.some(r=>at(r)&&at(r)<from);
 const step=to-from>28*864e5?7*864e5:864e5,slots=Math.max(1,Math.ceil((to-from)/step));
 const series=Array.from({length:slots},(_,i)=>({at:new Date(from+i*step).toISOString(),...ZERO(),usd:0}));
 const models=new Map(),worked=new Set();let total=ZERO(),usd=0,priced=0;
 for(const r of mine){
  const t={...ZERO(),...r.spend.tokens},v=recordUSD(r.spend,prices),s=series[Math.min(slots-1,Math.floor((at(r)-from)/step))];
  total=add(total,t);Object.assign(s,add(s,t));
  if(v!=null){usd+=v;priced++;s.usd+=v;for(const id of r.prIds||[])worked.add(id);}
  const name=modelName(r.spend.model),m=models.get(name)||{model:name,runs:0,usd:0,defaultPrice:false,...ZERO()};
  Object.assign(m,add(m,t));m.runs++;m.usd+=v||0;if(v!=null&&!ownPrice(prices,r.spend.model))m.defaultPrice=true;models.set(name,m);
 }
 const cents=v=>Math.round(v*100)/100,tokens=total.input+total.output;
 return {runs:mine.length,priced,prs:worked.size,covered,...total,tokens,usd:priced?cents(usd):null,perMillion:priced&&tokens?cents(usd/(tokens/1e6)):null,step:step===864e5?'day':'week',
  models:[...models.values()].map(m=>({...m,usd:cents(m.usd)})).sort((a,b)=>b.runs-a.runs||b.usd-a.usd),
  series:series.map(s=>({...s,usd:cents(s.usd)}))};
}
