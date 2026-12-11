// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import {commandSpec} from './commands.js';
import {isStale} from '../public/pr-status.js';
export function batchPlan(data,projects,registry,prs=[]){
 if(!['status','repair','goal','launch','learn','train'].includes(data.command))throw new Error('Choose a project action.');
 if(data.projectIds!==undefined&&(!Array.isArray(data.projectIds)||!data.projectIds.length||new Set(data.projectIds).size!==data.projectIds.length||data.projectIds.some(id=>!projects.some(p=>p.id===id))))throw new Error('Choose valid projects.');
 if(data.projectIds?.some(id=>projects.find(p=>p.id===id)?.queueTracked===false))throw new Error('This project is not in the OSS contribution queue.');
 const selected=data.projectIds?projects.filter(p=>data.projectIds.includes(p.id)):projects.filter(p=>p.queueTracked!==false&&!p.branchOf);
 const spec=commandSpec({command:data.command,target:'all',publish:data.publish===true,next:data.next!==false},selected,registry);
 const standing=data.standing==null?undefined:String(data.standing).slice(0,60);
 const stale=p=>['launch','train'].includes(spec.command)&&isStale(p,prs);
 return {command:spec.command,publish:spec.publish,next:spec.next,...(standing===undefined?{}:{standing}),projects:selected.map(p=>{const go=spec.scope.includes(p)&&!stale(p);return {projectId:p.id,repo:p.repo,name:p.name,status:go?'queued':'skipped',reason:go?'':stale(p)?'Stale project':p.repairOnly?'Repair-only project':'Contributions paused or project untracked'};})};
}
export async function executeBatch(batch,{start,wait,save,stopping}){
 try{for(const item of batch.projects){
  if(batch.status!=='running'||stopping())break;
  if(item.status!=='queued')continue;
  item.status='running';save();
  try{const run=await start(item);item.runId=run.id;save();await wait(run);item.status=run.quotaHold?'paused':run.status==='completed'&&run.projectResult?run.projectResult.outcome:run.status;item.reason=run.quotaHold?.message||run.error||run.projectResult?.summary||'';}
  catch(e){item.status=e.quotaHold||e.diskHold?'paused':'failed';item.reason=e.message;}
  save();
 }}finally{
  for(const item of batch.projects)if(['queued','running'].includes(item.status))item.status='stopped';
  if(batch.status==='running')batch.status=stopping()?'interrupted':batch.projects.some(p=>p.status==='paused')?'paused':batch.projects.some(p=>['failed','interrupted'].includes(p.status))?'failed':batch.projects.some(p=>p.status==='blocked')?'blocked':'completed';
  if(batch.status!=='paused')batch.finishedAt=new Date().toISOString();save();
 }
}
export function projectResult(output){
 const blocks=[...String(output).matchAll(/```warpspeed-project\s*([\s\S]*?)```/g)];
 try{const result=JSON.parse(blocks.at(-1)?.[1]);if(!['completed','blocked'].includes(result.outcome)||typeof result.summary!=='string'||!result.summary.trim())return null;return {outcome:result.outcome,summary:result.summary.slice(0,1500)};}catch{return null;}
}
