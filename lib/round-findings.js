// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

/* Every push's failures, round by round: failed CI, Images and E2E checks, CodeRabbit's blocking threads and the review
   gate's blocking findings. Each is new, on text the push before added, or back from an earlier push; read in order they
   show whether repairs converge or each writes the next failures. */
import {specialistOutputs} from './ci-evidence.js';
import {touchedLines} from './goal.js';
import {rabbitFinding,rabbitBlocks} from './readiness-facts.js';

const SEVERE=/^(?:p[01]|critical|high|blocking)$/i;
const STATION={ci:'CI',images:'Images',e2e:'E2E'};
const runId=url=>/\/actions\/runs\/(\d+)/.exec(url||'')?.[1]||null;
const words=t=>new Set(String(t||'').toLowerCase().match(/[a-z0-9]{4,}/g)||[]);
// The same failure: the same source and reviewer on the same file, in the same or mostly the same words.
const sameFinding=(a,b)=>{if(a.source!==b.source||a.interest!==b.interest||a.path!==b.path)return false;if(a.title===b.title)return true;
 const x=words(a.title),y=words(b.title);if(!x.size||!y.size)return false;let n=0;for(const w of x)if(y.has(w))n++;return n/Math.min(x.size,y.size)>=.5;};
const onAdded=(f,touched)=>Boolean(touched&&f.path&&Object.hasOwn(touched,f.path)&&(!f.line||!touched[f.path]||touched[f.path].some(([a,b])=>f.line>=a-2&&f.line<=b+2)));

// kind: again (an earlier push had it), last (on text the push before added), or new.
export function classifyRounds(rounds){
 const seen=[];
 return rounds.map(({touched,...r})=>{
  const findings=(r.findings||[]).map(f=>({...f,kind:seen.some(s=>sameFinding(s,f))?'again':onAdded(f,touched)?'last':'new'}));
  seen.push(...(r.findings||[]));
  return {...r,findings};
 });
}

// The station's reading of a CodeRabbit thread, so a minor thread is advice in every view and never a round failure.
export const rabbitTitle=body=>rabbitFinding(body).title;
export {rabbitBlocks};
async function rabbitThreads(pr,gh,settleAll){
 const [owner,name]=pr.repo.split('/');
 const q=`query{repository(owner:${JSON.stringify(owner)},name:${JSON.stringify(name)}){pullRequest(number:${Number(pr.number)}){reviewThreads(last:100){nodes{isResolved isOutdated comments(first:1){nodes{author{login} originalCommit{oid} path originalLine body url}}}}}}}`;
 try{
  const nodes=JSON.parse(await gh(['api','graphql','-f',`query=${q}`])).data?.repository?.pullRequest?.reviewThreads?.nodes||[];
  return nodes.map(t=>({t,c:t?.comments?.nodes?.[0]})).filter(({c})=>/coderabbit/i.test(c?.author?.login||'')&&c.originalCommit?.oid&&(settleAll||rabbitBlocks(c.body)))
   .map(({t,c})=>({oid:c.originalCommit.oid,live:!t.isResolved&&(settleAll||!t.isOutdated),source:'CodeRabbit',title:rabbitTitle(c.body),path:c.path||'',line:c.originalLine||null,url:c.url||''}));
 }catch{return [];}
}

const compares=new Map();
async function added(repo,from,to,gh){
 const key=`${repo}:${from}...${to}`;
 if(!compares.has(key))compares.set(key,gh(['api',`repos/${repo}/compare/${from}...${to}`,'--jq','[.files[]?|{filename,patch}]']).then(t=>touchedLines(JSON.parse(t))).catch(e=>{compares.delete(key);throw e;}));
 return compares.get(key).catch(()=>null);
}

async function advisorOf(base,l,gh){
 const id=runId((l.spans?.advisor||[]).at(-1)?.url);if(!id)return null;
 let run;try{run=JSON.parse(await gh(['api',`${base}/actions/runs/${id}`]));}catch{return null;}
 const url=run.html_url||`https://github.com/${base.replace(/^repos\//,'')}/actions/runs/${id}`;
 if(run.status!=='completed')return {state:'running',url,findings:[]};
 const outputs=await specialistOutputs(base,{id,attempt:run.run_attempt},gh).catch(()=>null);
 const findings=Object.entries(outputs||{}).flatMap(([interest,o])=>(o.findings||[]).filter(f=>SEVERE.test(f.severity)).map(f=>({source:'PR Advisor',interest,title:f.title,path:f.path,line:f.line,url})));
 return {state:run.conclusion==='success'?'passed':findings.length?'failed':'incomplete',url,attempt:run.run_attempt||1,findings};
}

// data: the PR's push history from fetchLaps. A push GitHub delivered late keeps its place, marked late.
export async function roundFindings(pr,gh,data,{settleAll=false}={}){
 const base=`repos/${pr.repo}`,laps=(data?.laps||[]).filter(l=>l.oid),rabbit=await rabbitThreads(pr,gh,settleAll);
 const rounds=await Promise.all(laps.map(async(l,i)=>{
  const advisor=await advisorOf(base,l,gh);
  const checks=(l.failed||[]).map(c=>({source:STATION[c.station]||c.station,title:c.name,url:c.url}));
  /* The head also carries every blocking thread an earlier push started that is still open on it, as its CodeRabbit
     station counts them, so the chart and the timeline give the head the same result. */
  const own=t=>t.oid===l.oid||l.oid===pr.headRefOid&&t.live;
  const findings=[...checks,...rabbit.filter(own).map(({oid,live,...t})=>t),...(advisor?.findings||[])];
  const busy=advisor?.state==='running'||Object.values(l.stations||{}).includes('running');
  const state=findings.length?'failed':busy?'running':advisor?.state==='incomplete'?'incomplete':'passed';
  return {oid:l.oid,at:l.at,late:Boolean(l.late),state,advisor:advisor&&{state:advisor.state,url:advisor.url,attempt:advisor.attempt},findings,
   touched:i&&findings.some(f=>f.path)?await added(pr.repo,laps[i-1].oid,l.oid,gh):null};
 }));
 // Open CodeRabbit threads now, counted as the station counts them, so a view that read the station earlier can tell it moved.
 return {rounds:classifyRounds(rounds),rabbitOpen:rabbit.filter(t=>t.live).length};
}
