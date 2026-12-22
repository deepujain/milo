// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

/* Scorers read Milo's stored runs and name the rounds that were not worth taking: what started them, what they
   repeated, how long nothing happened, and what they cost. They cost nothing to run. Each finding carries points, so
   a run's waste adds up and the worst runs come first. The factory file chooses which scorers run. */
import {agentRound} from './metrics.js';

// Check names hold commas inside parentheses, as in "build (Podman 5.7, NVIDIA GPU)", so only top-level commas split.
const parts=s=>{const out=[];let depth=0,cur='';for(const c of String(s||'')){if(c==='(')depth++;if(c===')')depth=Math.max(0,depth-1);if(c===','&&!depth){out.push(cur);cur='';}else cur+=c;}out.push(cur);return out.map(x=>x.trim()).filter(Boolean);};
const hex=/\b[0-9a-f]{7,40}\b/g;
const BOT=/coderabbit/i,CEREMONY=/approval|bot-summary|vercel|preview|codeowners/i;
const WAIT_MIN=120;

export const SCORERS={
 'minor-bot-round':{label:'Round started by CodeRabbit alone',points:2,
  check:run=>(run.goal?.rounds||[]).filter(r=>!r.local&&agentRound(r)&&!/^ask CodeRabbit to review /.test(r.signature||'')&&parts(r.signature).length&&parts(r.signature).every(p=>BOT.test(p))).map(r=>({round:r.round,why:`Round ${r.round} started only on CodeRabbit activity: ${r.signature}`}))},
 'rerun-repeat':{label:'Same rerun twice',points:3,
  check:run=>{const seen=new Set(),out=[];for(const r of run.goal?.rounds||[]){if(!/^rerun /.test(r.signature||''))continue;const k=r.signature;if(seen.has(k))out.push({round:r.round,why:`Round ${r.round} reran what an earlier round already reran on the same commit: ${k.replace(hex,h=>h.slice(0,7)).slice(0,160)}`});seen.add(k);}return out;}},
 'silent-wait':{label:'Long wait with nothing done',points:2,
  check:run=>{const rs=run.goal?.rounds||[],out=[];
   for(let i=0;i+1<rs.length;i++){const from=Date.parse(rs[i].ended||rs[i].at),to=Date.parse(rs[i+1].at),m=(to-from)/6e4;if(m>=WAIT_MIN)out.push({round:rs[i+1].round,why:`${Math.round(m/60*10)/10} hours passed before round ${rs[i+1].round}, with no round in between`});}
   return out;}},
 'outside-claim':{label:'Blamed outside the PR, but it fails only here',points:5,
  check:run=>{const end=run.goal?.end;if(!end||!(end.owner==='upstream'||/outside this PR|not caused by this PR|shared (?:flake|failure)|fails on main/i.test(end.reason||'')))return [];
   const only=[...new Set((run.goal?.rounds||[]).flatMap(r=>/^E2E fails only on this PR: /.test(r.signature||'')?parts(r.signature.replace(/^E2E fails only on this PR: /,'')):[]))];
   return only.filter(j=>String(end.reason||'').includes(j)).map(j=>({why:`The Goal ended blaming something outside the PR, but an earlier round found ${j} failing only on this PR`}));}},
 'ceremony':{label:'Round started by an approval or preview check',points:2,
  check:run=>(run.goal?.rounds||[]).filter(r=>agentRound(r)&&parts(r.signature).length&&parts(r.signature).every(p=>CEREMONY.test(p))).map(r=>({round:r.round,why:`Round ${r.round} started on checks no code change can pass: ${r.signature}`}))},
 'round-cap':{label:'Hit the round cap',points:5,
  check:run=>run.goal?.end?.kind==='cap'?[{why:String(run.goal.end.reason||'Reached the round cap').slice(0,240)}]:[]},
 'cost-heavy':{label:'Cost well above the usual run',points:3,
  check:(run,ctx)=>{const v=ctx.usd(run);return v!=null&&ctx.heavyAt!=null&&v>=ctx.heavyAt?[{why:`Cost ${'$'+v.toFixed(2)}, ${Math.round(v/ctx.medianUSD*10)/10} times the median run`}]:[];}}
};

const median=xs=>{const s=[...xs].sort((a,b)=>a-b);if(!s.length)return null;const m=s.length>>1;return s.length%2?s[m]:(s[m-1]+s[m])/2;};
/* usd prices a run, or returns null when it was not measured. A run is heavy at three times the median run, and never
   under $15, so a cheap week does not make an ordinary run look heavy. */
export function scoreRuns(runs,{rules=Object.keys(SCORERS),usd=()=>null}={}){
 const costs=runs.map(usd).filter(v=>v!=null&&v>0),medianUSD=median(costs);
 const ctx={usd,medianUSD,heavyAt:medianUSD==null?null:Math.max(15,3*medianUSD)};
 const scored=runs.filter(r=>r.goal).map(run=>{
  const findings=rules.filter(k=>SCORERS[k]).flatMap(k=>SCORERS[k].check(run,ctx).map(f=>({rule:k,points:SCORERS[k].points,...f})));
  return {run:run.id,prIds:run.prIds||[],startedAt:run.startedAt,end:run.goal?.end?.kind||run.status,rounds:(run.goal?.rounds||[]).length,usd:usd(run),points:findings.reduce((s,f)=>s+f.points,0),findings,judge:run.judge||null};
 });
 const byRule=rules.filter(k=>SCORERS[k]).map(k=>{const hits=scored.filter(s=>s.findings.some(f=>f.rule===k));return {rule:k,label:SCORERS[k].label,points:SCORERS[k].points,findings:scored.reduce((n,s)=>n+s.findings.filter(f=>f.rule===k).length,0),runs:hits.length};});
 return {medianUSD,heavyAt:ctx.heavyAt,runs:scored.filter(s=>s.points).sort((a,b)=>b.points-a.points||String(b.startedAt).localeCompare(String(a.startedAt))),byRule,scored:scored.length,clean:scored.filter(s=>!s.points).length};
}

/* The model judge is sampled according to the factory configuration. It rides on a Self-improve run that already reads the PR's whole
   history, so judging costs one more answer, not another run. pick is deterministic per PR, so a retry of the same
   PR's Self-improve gets the same answer. */
export function judgeSampled(judge,prId,judgedSoFar=0){
 if(!judge?.enabled||judgedSoFar>=(judge.maxRuns??5))return false;
 let h=2166136261;for(const c of String(prId))h=Math.imul(h^c.charCodeAt(0),16777619)>>>0;
 h^=h>>>16;h=Math.imul(h,0x85ebca6b)>>>0;h^=h>>>13;h=Math.imul(h,0xc2b2ae35)>>>0;h=(h^h>>>16)>>>0;
 return h/4294967296<(judge.sample??0.1);
}
export const JUDGE_BRIEF=`
ROUND JUDGE: also judge each agent round of this PR's Goal runs. For each round say whether it was worth taking:
"worth" if it changed what reached the PR or found a real fault, "waste" if it repeated earlier work, chased a
failure outside the PR or answered a comment that needed nothing, and "unclear" when the record cannot tell. Base
every verdict on the run records and the PR timeline you read, never on a guess. End with a fenced milo-judge JSON
object: {"rounds":[{"run":"<run id>","round":<n>,"verdict":"worth|waste|unclear","why":"<one sentence>"}],"summary":"<one sentence>"}`;
export function parseJudge(output){
 const m=/```milo-judge\s*\n([\s\S]*?)\n```/.exec(String(output||''));if(!m)return null;
 try{const j=JSON.parse(m[1]);const rounds=(Array.isArray(j.rounds)?j.rounds:[]).filter(r=>r&&typeof r.run==='string'&&Number.isInteger(r.round)&&['worth','waste','unclear'].includes(r.verdict)).slice(0,200).map(r=>({run:r.run,round:r.round,verdict:r.verdict,why:String(r.why||'').slice(0,300)}));
  return rounds.length?{rounds,summary:String(j.summary||'').slice(0,400)}:null;}catch{return null;}
}
