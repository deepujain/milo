// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import {createHash} from 'node:crypto';

export const AUTO_APPLY_MAX=3;
const DAY=864e5,stamp=s=>Date.parse(s)||0;
const normalize=s=>String(s||'').toLowerCase().replace(/\s+/g,' ').trim();
const shared=f=>['engine','factory','library'].includes(f.fix);
const projectOf=e=>e.projectId||e.repo||String(e.url||'').split('/').slice(3,5).join('/');
export const improvementKey=(f,e={})=>createHash('sha256').update((shared(f)?'shared':normalize(projectOf(e)))+'|'+(f.fix==='factory'?'engine':f.fix)+'|'+normalize(f.cause||f.problem)+'|'+normalize(f.file).replace(/:\d+(?::\d+)?$/,'')).digest('hex').slice(0,24);

// Every project gets its own top-three pass. Shared code and library fixes have one receipt across projects.
export function improvementQueue(entries=[],{runs=[],now=Date.now()}={}){
 const groups=new Map();
 for(const e of entries)for(const f of Array.isArray(e?.findings)?e.findings:[]){
  if(!['engine','factory','check','library','project'].includes(f?.fix)||!f.problem)continue;
  const key=improvementKey(f,e),source={projectId:projectOf(e),pr:e.pr,url:e.url,run:e.run,at:e.at,repo:e.repo||String(e.url||'').split('/').slice(3,5).join('/')};
  const old=groups.get(key),sources=old?.sources||[];
  if(!sources.some(s=>s.url===source.url&&s.run===source.run))sources.push(source);
  const item={key,fix:f.fix==='factory'?'engine':f.fix,scope:shared(f)?'shared':'project',pr:e.pr,url:e.url,run:e.run,at:e.at,problem:f.problem,proposal:f.proposal||'',file:f.file||'',savesMins:Math.max(0,Number(f.savesMins)||0),savesTokens:Math.max(0,Number(f.savesTokens)||0),sources};
  if(!old||stamp(e.at)>=stamp(old.at))groups.set(key,item);
  else old.sources=sources;
 }
 return [...groups.values()].map(item=>{
  const attempts=runs.filter(r=>r.improvementKeys?.includes(item.key)).sort((a,b)=>stamp(b.startedAt)-stamp(a.startedAt));
  const terminal=attempts.find(r=>['applied','skipped'].includes(r.improvementResults?.[item.key]?.state));
  if(terminal)return {...item,...terminal.improvementResults[item.key],runId:terminal.id};
  const live=attempts.find(r=>r.status==='running'||r.status==='queued');
  if(live)return {...item,state:'running',runId:live.id};
  const last=attempts[0],today=attempts.filter(r=>now-stamp(r.startedAt)<DAY);
  const retryAt=last?Math.max(stamp(last.finishedAt||last.startedAt)+5*60000,today.length>=3?stamp(today.at(-1).startedAt)+DAY:0):0;
  return {...item,state:!item.proposal?'blocked':retryAt>now?'retry':'queued',...(last?{runId:last.id,why:last.improvementResults?.[item.key]?.why||last.error||'The previous attempt did not finish. Retrying automatically.'}:{}),...(retryAt>now?{retryAt:new Date(retryAt).toISOString()}:{})};
 }).sort((a,b)=>Number(['applied','skipped'].includes(a.state))-Number(['applied','skipped'].includes(b.state))||b.savesMins-a.savesMins||b.savesTokens-a.savesTokens||a.key.localeCompare(b.key));
}

export function improvementPlan(entries,{runs=[],prs=[],projectIds=null,projectId='',now=Date.now()}={}){
 if(runs.some(r=>r.intent==='self-apply'&&['running','queued'].includes(r.status)))return null;
 const available=improvementQueue(entries,{runs,now}).filter(f=>f.state==='queued');
 const ids=projectId?[projectId]:[...new Set(projectIds??available.flatMap(f=>f.sources.map(s=>s.projectId)))];
 const last=id=>Math.max(0,...runs.filter(r=>r.improvementProject===id).map(r=>stamp(r.startedAt)));
 ids.sort((a,b)=>last(a)-last(b));
 for(const id of ids){
  const sourceFor=f=>f.sources.find(s=>s.projectId===id&&prs.some(p=>p.url===s.url&&['CLOSED','MERGED'].includes(p.state)));
  const selected=available.filter(sourceFor).slice(0,AUTO_APPLY_MAX);if(!selected.length)continue;
  const anchor=prs.find(p=>p.url===sourceFor(selected[0]).url);
  return {projectId:id,anchor,keys:selected.map(f=>f.key),fixes:selected.map(f=>({fix:f.fix,problem:String(f.problem).slice(0,600),proposal:String(f.proposal).slice(0,1200),file:String(f.file).slice(0,300),evidence:f.sources.map(s=>s.url).filter(Boolean).join(' ').slice(0,300)}))};
 }
 return null;
}

export function applyReport(text){
 try{const block=/```warpspeed-apply\s*([\s\S]*?)```/.exec(text||'');return block?JSON.parse(block[1]):null;}catch{return null;}
}

// A successful process or a requested fix count is not an application receipt.
// Verify the signed commit is in Warp Speed's history and includes the files.
export async function verifyApplication({run,report,root,exec}){
 const result=applyReport(report),keys=run.improvementKeys||[],receipts={};
 const git=async args=>(await exec('git',['-C',root,...args],{timeout:15000})).stdout.trim();
 let commit='',changed=new Set();
 if(/^[a-f0-9]{7,40}$/i.test(result?.commit||''))try{
  commit=await git(['rev-parse',`${result.commit}^{commit}`]);
  if(await git(['log','-1','--format=%G?',commit])!=='G')throw Error('Commit signature was not verified.');
  if(!run.improvementBase||commit===run.improvementBase)throw Error('The run did not create this commit.');
  await git(['merge-base','--is-ancestor',run.improvementBase,commit]);
  await git(['merge-base','--is-ancestor',commit,'HEAD']);
  changed=new Set((await git(['diff-tree','--no-commit-id','--name-only','-r',commit])).split('\n').filter(Boolean));
 }catch{commit='';}
 for(const [i,key] of keys.entries()){
  const entry=(Array.isArray(result?.fixes)?result.fixes:[]).find(f=>f.n===i+1),files=Array.isArray(entry?.files)?entry.files:[];
  receipts[key]=entry?.state==='skipped'&&entry.why?{state:'skipped',why:String(entry.why).slice(0,600)}:
   entry?.state==='applied'&&commit&&files.length&&files.every(f=>changed.has(f))?{state:'applied',commit,files,why:String(entry.why||'Verified signed local change.').slice(0,600)}:
   {state:'failed',why:'No verified signed commit and changed-file receipt for this fix. Retrying automatically.'};
 }
 return receipts;
}
