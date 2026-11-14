import {dollars,priceFor} from './cost.js';

/* Spending limits: a run and a project's day may each be capped in tokens, US dollars, or both. Usage is counted live
   from what each agent reports when a turn ends (Codex turn.completed, Cursor's result event), so a limit holds for
   both agents and for every turn of a run: the work, its Goal rounds, local reviews and the definition-of-done grader.
   Dollars are estimates at the factory's prices; tokens are what the agent reported. */
const ZERO=()=>({input:0,cached:0,output:0});

export function checkBudget(b,bad){
 if(!b||typeof b!=='object'||Array.isArray(b)){bad('budget','an object with run and day');return;}
 for(const k of Object.keys(b))if(!['run','day'].includes(k))bad(`budget.${k}`,'unknown key');
 for(const k of ['run','day']){
  const l=b[k];if(l===undefined)continue;
  if(!l||typeof l!=='object'||Array.isArray(l)){bad(`budget.${k}`,'an object with usd and/or tokens');continue;}
  for(const x of Object.keys(l))if(!['usd','tokens'].includes(x))bad(`budget.${k}.${x}`,'unknown key');
  if(l.usd!==undefined&&!(typeof l.usd==='number'&&l.usd>=0.01&&l.usd<=10000))bad(`budget.${k}.usd`,'US dollars from 0.01 to 10000');
  if(l.tokens!==undefined&&!(Number.isInteger(l.tokens)&&l.tokens>=1000&&l.tokens<=1e10))bad(`budget.${k}.tokens`,'a whole number of tokens from 1000 to 10000000000');
 }
}

// One turn's usage as Warp Speed counts it: input includes cached input, which is priced at its own rate.
export function turnUsage(agent,m){
 if(agent==='cursor'){const u=m?.type==='result'&&m.usage;if(!u)return null;const cached=u.cacheReadTokens||0;return {input:(u.inputTokens||0)+cached+(u.cacheWriteTokens||0),cached,output:u.outputTokens||0};}
 const u=m?.type==='turn.completed'&&m.usage;if(!u)return null;
 return {input:u.input_tokens||0,cached:u.cached_input_tokens||0,output:u.output_tokens||0};
}

export function addUsage(run,u,model=''){
 const s=run.spend||={tokens:ZERO(),turns:0,model:''};
 s.tokens={input:s.tokens.input+u.input,cached:s.tokens.cached+u.cached,output:s.tokens.output+u.output};
 s.turns++;if(model)s.model=model;
 (s.perTurn||=[]).push([u.input,u.cached,u.output]);if(s.perTurn.length>40)s.perTurn.splice(0,s.perTurn.length-40);
 return s;
}
export const tokensOf=t=>t?t.input+t.output:0;
// A finished run whose session could not be measured has no tokens, and costs nothing that is known.
export const usdOf=(spend,prices)=>spend?.tokens?dollars(spend.tokens,priceFor(prices,spend.model)):null;

// What a project spent since the day started, over every run on it, the running one included.
export function daySpend(runs,repo,since,prices){
 const mine=runs.filter(r=>r.spend&&(r.scope||[]).some(s=>s.toLowerCase()===String(repo).toLowerCase())&&Date.parse(r.startedAt)>=since);
 return {tokens:mine.reduce((n,r)=>n+tokensOf(r.spend.tokens),0),usd:Math.round(mine.reduce((n,r)=>n+(usdOf(r.spend,prices)||0),0)*100)/100,runs:mine.length};
}

const money=n=>`$${n.toFixed(2)}`,count=n=>n>=1e6?`${(n/1e6).toFixed(1)}M`:n>=1e3?`${Math.round(n/1e3)}k`:String(n);
/* The first limit a run or the project's day has reached, or null. `day` is the project's spend today including this run. */
export function overBudget(f,{run,day,prices}){
 const b=f?.budget;if(!b)return null;
 const rt=tokensOf(run?.spend?.tokens),ru=usdOf(run?.spend,prices);
 if(b.run?.tokens&&rt>=b.run.tokens)return {scope:'run',text:`This run used ${count(rt)} tokens, its limit is ${count(b.run.tokens)}.`};
 if(b.run?.usd&&ru!=null&&ru>=b.run.usd)return {scope:'run',text:`This run spent about ${money(ru)}, its limit is ${money(b.run.usd)}.`};
 if(b.day?.tokens&&day&&day.tokens>=b.day.tokens)return {scope:'day',text:`The project used ${count(day.tokens)} tokens today, its daily limit is ${count(b.day.tokens)}.`};
 if(b.day?.usd&&day&&day.usd>=b.day.usd)return {scope:'day',text:`The project spent about ${money(day.usd)} today, its daily limit is ${money(b.day.usd)}.`};
 return null;
}
/* Usage arrives only when a turn ends, so a turn started just under the limit can end well past it. A run whose
   average turn would take it past its dollar limit does not start another one. */
export function nextTurnOver(f,{run,prices}){
 const b=f?.budget?.run?.usd,ru=usdOf(run?.spend,prices),n=run?.spend?.turns||0;
 if(!b||ru==null||!n)return null;
 const avg=ru/n;
 return ru+avg>=b?{scope:'run',text:`This run spent about ${money(ru)}; its turns average ${money(avg)}, so the next one would pass its limit of ${money(b)}.`}:null;
}
export function spendLine(spend,prices,b){
 if(!spend)return '';
 const t=tokensOf(spend.tokens),u=usdOf(spend,prices);
 const limits=[b?.run?.tokens?`${count(b.run.tokens)} tokens`:'',b?.run?.usd?money(b.run.usd):''].filter(Boolean).join(' or ');
 return `${count(t)} tokens${u!=null?` · about ${money(u)}`:''} over ${spend.turns} ${spend.turns===1?'turn':'turns'}${limits?` · limit ${limits}`:''}`;
}

/* The numbers the run's spend gauge draws: what it used, the limits it runs against, the project's day, and the last
   turns' cost so a sudden expensive turn stands out. */
export function spendMeter(spend,prices,b,day){
 if(!spend?.tokens)return null;
 const price=priceFor(prices,spend.model),round=n=>Math.round(n*1000)/1000;
 const lim=l=>l&&(l.usd||l.tokens)?{...(l.usd&&{usd:l.usd}),...(l.tokens&&{tokens:l.tokens})}:null;
 return {usd:usdOf(spend,prices),tokens:tokensOf(spend.tokens),turns:spend.turns,limit:lim(b?.run),
  ...(day&&lim(b?.day)&&{day:{usd:day.usd,tokens:day.tokens,limit:lim(b.day)}}),
  perTurn:(spend.perTurn||[]).map(([input,cached,output])=>round(dollars({input,cached,output},price)))};
}
