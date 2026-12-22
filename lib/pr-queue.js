// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

/* Steps for PRs picked across projects: a Repair or Goal run, the close the latest run recommended, or the comment
   Milo suggests asking for review. In parallel mode each fix gets its own agent as slots free and comments post at
   once; in sequence mode one step runs at a time, in the order picked, and each fix finishes before the next step. */
export const FIX_COMMANDS=['repair','goal'];
export const QUEUE_COMMANDS=[...FIX_COMMANDS,'close','ask'];
export const QUEUE_MAX=50;
const isFix=item=>FIX_COMMANDS.includes(item.command);

export function queuePlan(data,{prs,projects,runs=[]}){
 const items=Array.isArray(data?.items)?data.items:[];
 if(!items.length||items.length>QUEUE_MAX)throw new Error(`Choose between 1 and ${QUEUE_MAX} PRs.`);
 const publish=data.publish===true,fullAccess=data.fullAccess===true,standing=typeof data.standing==='string'&&data.standing?data.standing.slice(0,60):undefined,seen=new Set();
 const busy=new Set(runs.filter(r=>r.status==='running'&&!r.readOnly).flatMap(r=>[r.prId,...(r.prIds||[])]).filter(Boolean));
 return items.map(item=>{
  if(!QUEUE_COMMANDS.includes(item?.command))throw new Error('Each PR needs Repair, a close or a comment.');
  const pr=prs.find(p=>p.id===item.prId);
  if(!pr||pr.state!=='OPEN')throw new Error('Choose open PRs.');
  if(seen.has(pr.id))throw new Error(`#${pr.number} is chosen twice.`);
  seen.add(pr.id);
  const project=projects.find(p=>p.repo.toLowerCase()===pr.repo.toLowerCase());
  if(!project)throw new Error(`#${pr.number} is not in a tracked project.`);
  const base={prId:pr.id,number:pr.number,repo:pr.repo,projectId:project.id,command:item.command,...(isFix(item)?{publish,fullAccess,...(standing&&{standing})}:{})};
  if(pr.snooze)return {...base,status:'skipped',reason:'Wake this PR before starting work.'};
  if(pr.watch)return {...base,status:'skipped',reason:'Watched: an agent outside Milo owns it.'};
  if(busy.has(pr.id))return {...base,status:'skipped',reason:'An agent is already working on it.'};
  return {...base,status:'queued'};
 });
}

// A sequence is working until its last fix ends; parallel runs go on their own once started.
const pending=queue=>queue.items.some(i=>i.status==='queued'||queue.serial&&i.status==='started');
// Adds new items to a queue still working, in place so its drain sees them, leaving out PRs it already holds.
export function enqueue(queue,items,{serial=false,now=new Date().toISOString()}={}){
 if(queue&&pending(queue)){
  if(Boolean(queue.serial)!==serial)throw new Error(`PRs are already waiting ${queue.serial?'for the one agent working in sequence':'for their own agents'}. Add these when they finish, or stop waiting first.`);
  const held=new Set(queue.items.filter(i=>i.status==='queued').map(i=>i.prId));
  queue.items.push(...items.filter(i=>!held.has(i.prId)));
  return queue;
 }
 return {id:crypto.randomUUID(),startedAt:now,serial,items};
}

/* `start` begins a fix run and `post` posts a close or comment. A start refused because the agent limit or the PR's
   repository is busy (`error.busy`) waits for the next pass; any other refusal fails that item only. `finished`
   says whether a started fix's run has ended, which a sequence waits for before its next step. */
export async function drainQueue(queue,{start,post,finished,full,save,wait,stopping,held=()=>false}){
 const step=async item=>{
  try{
   if(isFix(item)){const run=await start(item);item.status='started';item.runId=run.id;delete item.reason;}
   else{const out=await post(item);item.status='done';if(out?.url)item.url=out.url;}
   return true;
  }catch(e){if(e.busy){if(e.diskHold&&item.reason!==e.message){item.reason=e.message;save();}return false;}item.status=e.skip?'skipped':'failed';item.reason=e.message;return true;}
 };
 for(;;){
  if(stopping()||!pending(queue))return;
  let moved=false;
  if(queue.serial){
   const current=queue.items.find(i=>i.status==='started'&&!held(i));
   if(current&&finished(current)){current.status='done';moved=true;}
   else if(!current){const next=queue.items.find(i=>i.status==='queued'&&!held(i));if(next)moved=await step(next);}
  }else for(const item of queue.items){
   if(item.status!=='queued'||held(item)||(isFix(item)&&full()))continue;
   if(stopping())break;
   if(await step(item))moved=true;
  }
  if(moved)save();
  if(!moved&&pending(queue))await wait();
 }
}

export function stopQueue(queue,reason='Stopped before it started.'){
 let n=0;for(const item of queue?.items||[])if(item.status==='queued'){item.status='stopped';item.reason=reason;n++;}
 return n;
}
