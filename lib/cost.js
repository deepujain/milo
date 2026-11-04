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
 if(!run?.threadId||run.agent==='cursor')return null;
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
 if(!usage)return {run:run.id,measured:false,why:run.agent==='cursor'?'Cursor runs do not record token use.':'The Codex session log for this run is not on this machine.'};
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
