// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

// Separate proof workflows are not PR checks. Their completion wakes Repair;
// even a successful proof never certifies the PR or authorizes publication.
const WAITING=/\b(?:in[ _-]progress|queued|running|pending|testing|evaluating|qualifying)\b/i;
const PROOF=/\b(?:fork|proof|qualification|simulator)\b/i;
const REPO=/^[\w.-]+\/[\w.-]+$/;
export function reportedQualificationRuns(pr,run,{active=false}={}){
 const current=pr?.headRefOid,completed=run?.status==='completed'&&run.goal?.end?.kind==='blocked'&&run.goal.end.head===current;
 const waiting=active&&run?.status==='running'&&!run.agentExecuting&&!run.spendStop&&!['spend','rfr','merged','closed'].includes(run.goal?.end?.kind)&&['goal','launch'].includes(run.action)&&(run.goal?.headOid||run.prHeads?.[pr.id])===current;
 if(!current||!completed&&!waiting)return [];
 const fork=run.goal.headRepo,allowed=new Set([pr.repo,fork].filter(v=>REPO.test(v||'')).map(v=>v.toLowerCase()));
 const refs=[];
 const add=(repo,id)=>{id=Number(id);if(allowed.has(repo.toLowerCase())&&Number.isSafeInteger(id)&&!refs.some(r=>r.repo.toLowerCase()===repo.toLowerCase()&&r.id===id))refs.push({repo,id,url:`https://github.com/${repo}/actions/runs/${id}`});};
 for(const paragraph of String(waiting?run.report||'':run.agentReport||'').split('```')[0].split(/\n\s*\n/)){
  if(!WAITING.test(paragraph)||!PROOF.test(paragraph))continue;
  const urls=[...paragraph.matchAll(/https:\/\/github\.com\/([\w.-]+\/[\w.-]+)\/actions\/runs\/([1-9]\d*)\b/g)];
  for(const m of urls)add(m[1],m[2]);
  if(!urls.length&&REPO.test(fork||''))for(const m of paragraph.matchAll(/\bfork\s+(?:(?:actions|qualification|simulator|proof|validation)\s+)?run\s+\*{0,2}([1-9]\d*)\b/gi))add(fork,m[1]);
 }
 return refs.slice(0,4);
}

export async function readQualificationRuns({pr,run,entry,gh,now=Date.now(),active=false}){
 const refs=reportedQualificationRuns(pr,run,{active});if(!refs.length)return null;
 const key=JSON.stringify([run.id,pr.headRefOid,refs]),saved=entry.qualification;
 if(saved?.key===key&&now-Date.parse(saved.at)<60000)return saved;
 const results=[];
 for(const ref of refs){
  try{
   const data=JSON.parse(await gh(['api',`repos/${ref.repo}/actions/runs/${ref.id}`]));
   if(data.id!==ref.id||!['queued','requested','waiting','pending','in_progress','completed'].includes(data.status)||!Number.isSafeInteger(data.run_attempt)||data.run_attempt<1||!/^[0-9a-f]{40}$/i.test(data.head_sha||''))throw Error('Invalid workflow response.');
   results.push({...ref,status:data.status,conclusion:data.conclusion||'',attempt:data.run_attempt,head:data.head_sha});
  }catch(error){results.push({...ref,status:'unavailable',error:String(error.message||error).split('\n')[0].slice(0,200)});}
 }
 return entry.qualification={key,at:new Date(now).toISOString(),runs:results};
}

// This enters the normal Goal round budget and resumes its existing owner once
// per observed result. A proof outcome never clears a PR gate or access boundary.
export function qualificationDecision({pr,qualification,round=1,max=12,rounds=[],entry},decision){
 if(!qualification?.runs?.length||pr?.state!=='OPEN'||entry?.outcome==='tooling'||!(decision.wait||decision.stop==='blocked'))return decision;
 const view=qualificationState({key:''},qualification),signature=view.key.slice(1);
 if(view.state==='waiting')return {wait:true,reason:view.reason};
 if(rounds.some(r=>r.signature===signature&&!r.interrupted))return decision;
 if(round>=max)return {stop:'cap',reason:'Separate validation finished at the Goal round limit. '+view.reason};
 return {resume:true,signature,message:view.reason+' Continue in this same Goal. Inspect the recorded results before choosing the next repair; do not rerun an already pending job, publish unqualified work, waive permissions or human declarations, or claim RFR from fork proof.'};
}

export function qualificationState(cls,qualification){
 if(!qualification?.runs?.length)return cls;
 const runs=qualification.runs,key=cls.key+'|qualification:'+runs.map(r=>`${r.repo}/${r.id}:${r.attempt||0}:${r.head||''}:${r.status}:${r.conclusion||''}`).join(',');
 const complete=r=>r.status==='completed',unavailable=r=>r.status==='unavailable';
 const summaries=runs.map(r=>`${r.url} (attempt ${r.attempt||'unknown'}): ${complete(r)?r.conclusion||'no conclusion':r.status}${r.error?`; ${r.error}`:''}`);
 if(runs.every(r=>!complete(r)&&!unavailable(r)))return {...cls,state:'waiting',owner:'ci',key,qualification:true,reason:`Separate validation is still running: ${summaries.join('; ')}. Its result does not replace the PR's required gates.`};
 return {...cls,state:'stalled',owner:'warpspeed',key,qualification:true,publication:false,gateHandoff:false,dependencyHandoff:false,reason:`Separate validation needs follow-up: ${summaries.join('; ')}. Read the complete failed-job logs or recorded results, reconcile existing submissions, and continue independent work toward RFR. Do not duplicate a pending workflow or treat fork proof as PR CI approval.`};
}
