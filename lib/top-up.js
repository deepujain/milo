// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

// Top up: triage each project, then launch one agent per available issue until the project's free slots are used.
import {isStale} from '../public/pr-status.js';
export function freeSlots(project,prs){
 const open=prs.filter(pr=>pr.state==='OPEN'&&pr.repo.toLowerCase()===project.repo.toLowerCase()).length;
 return Math.max(0,(project.contributionLimit||1)-open);
}

export function pickIssues(shortlist,free){
 return (shortlist?.issues||[]).filter(i=>i.status==='ready').slice(0,Math.max(0,free));
}

export function topUpSkip(project,prs){
 if(project.contributionPaused)return 'Contributions paused';
 if(project.repairOnly)return 'Repair-only project';
 if(isStale(project,prs))return 'Stale project';
 if(!freeSlots(project,prs))return 'No free slots';
 return '';
}

const num=url=>'#'+String(url).split('/').pop();

export async function executeTopUp(batch,{free,triage,launch,wait,waitSlot,save,stopping}){
 const live=()=>batch.status==='running'&&!stopping();
 const launched=[];
 const admitted=async(item,start)=>{
  while(live()){
   try{return await start();}catch(e){if(!e.diskHold)throw e;item.reason=e.message;save();await waitSlot(e);}
  }
  return null;
 };
 try{
  for(const item of batch.projects){
   if(!live())break;
   if(item.status!=='queued')continue;
   item.status='running';item.reason='Triaging issues';save();
   const slots=free(item);
   if(!slots){item.status='skipped';item.reason='No free slots';save();continue;}
   try{
    await waitSlot();
    const t=await admitted(item,()=>triage(item));if(!t)break;item.runId=t.id;save();await wait(t);
    if(t.status!=='completed'||!t.issueShortlist){item.status='failed';item.reason=t.error||'Triage did not return an issue list.';save();continue;}
    const picks=pickIssues(t.issueShortlist,slots);
    if(!picks.length){item.status='completed';item.reason=`Triage found no available issues for ${slots===1?'the free slot':`${slots} free slots`}.`;save();continue;}
    item.launches=[];
    for(const issue of picks){
     if(!live())break;
     await waitSlot();
     try{const r=await admitted(item,()=>launch(item,issue.url));if(!r)break;item.launches.push({url:issue.url,runId:r.id});item.runId=r.id;launched.push([item,r]);}
     catch(e){item.launches.push({url:issue.url,error:e.message});}
     item.reason=`Launching ${item.launches.map(l=>num(l.url)).join(', ')}`;save();
    }
   }catch(e){item.status='failed';item.reason=e.message;save();}
  }
  for(const [,run] of launched)await wait(run);
  for(const item of batch.projects.filter(i=>i.launches)){
   const runs=item.launches.map(l=>l.runId&&launched.find(([,r])=>r.id===l.runId)?.[1]);
   const ok=item.launches.filter((l,i)=>runs[i]?.status==='completed').map(l=>num(l.url));
   const bad=item.launches.filter((l,i)=>!runs[i]||runs[i].status!=='completed').map((l,i)=>`${num(l.url)}${l.error?` (${l.error})`:''}`);
   item.status=item.status==='running'?(bad.length?(ok.length?'blocked':'failed'):'completed'):item.status;
   item.reason=[ok.length&&`Launched ${ok.join(', ')}`,bad.length&&`Not finished: ${bad.join(', ')}`].filter(Boolean).join('. ');
  }
 }finally{
  for(const item of batch.projects)if(['queued','running'].includes(item.status))item.status='stopped';
  if(batch.status==='running')batch.status=stopping()?'interrupted':batch.projects.some(p=>p.status==='failed')?'failed':batch.projects.some(p=>p.status==='blocked')?'blocked':'completed';
  batch.finishedAt=new Date().toISOString();save();
 }
}
