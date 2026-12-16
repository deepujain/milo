// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import {request} from 'node:http';

// One local connection per top-level command. No command or arguments cross
// this boundary. A dead shim drops its socket and cannot strand a permit.
export function heavySlots(limit,now=Date.now,canStart=()=>true){
 const active=new Set(),queue=[],clocks=new Map();
 // Track the union of waits within this agent turn. A queued second command
 // must not stop the clock while another command for the same PR is running.
 function track(run){
  const clock={wait:0,since:null,lastBuild:0};
  clocks.set(run,clock);update();
  return {
   read(){
    const at=now();
    return {wait:clock.wait+(clock.since===null?0:at-clock.since),
     waiting:clock.since!==null,building:clock.building,lastBuild:clock.building?at:clock.lastBuild};
   },
   close(){if(clocks.get(run)===clock)clocks.delete(run);}
  };
 }
 function update(){
  const at=now(),running=new Set([...active].map(t=>t.run)),pending=new Set(queue.map(t=>t.run));
  for(const [run,c] of clocks){
   if(c.building&&!running.has(run))c.lastBuild=at;
   c.building=running.has(run);
   const blocked=!c.building&&pending.has(run);
   if(blocked)c.since??=at;
   else if(c.since!==null){c.wait+=at-c.since;c.since=null;c.lastBuild=at;}
  }
 }
 let timer;
 function pump(){
  while(queue.length&&active.size<limit()){
   // One turn per run under contention. Preserve order within each run
   // and lend any otherwise unused capacity to independent commands.
   const running=new Set([...active].map(t=>t.run));
   let i=queue.findIndex(t=>!running.has(t.run)&&canStart(t.run));
   if(i<0)i=queue.findIndex(t=>canStart(t.run));
   if(i<0)break;
   const [ticket]=queue.splice(i,1);
   if(ticket.res.destroyed)continue;
   active.add(ticket);
   ticket.res.writeHead(200,{'Content-Type':'text/plain','Cache-Control':'no-store'});
   ticket.res.flushHeaders();
  }
  update();
  // The clock can change the scheduled limit without a settings write.
  if(queue.length&&!timer)timer=setInterval(pump,5000).unref();
  if(!queue.length&&timer){clearInterval(timer);timer=null;}
 }
 function enqueue(run,res,key){
  if(key&&[...active,...queue].some(t=>t.run===run&&t.key===key&&!t.res.destroyed)){
   res.writeHead(409);res.end();return;
  }
  const ticket={run,res,key,at:now()};
  res.once('close',()=>{
   const i=queue.indexOf(ticket);
   if(i>=0)queue.splice(i,1);
   // Yield to other runs already waiting when a permit is returned,
   // including arrivals after the holder queued its next command.
   if(active.delete(ticket)&&queue.some(t=>t.run===run)){
    const siblings=queue.filter(t=>t.run===run);
    queue.splice(0,queue.length,...queue.filter(t=>t.run!==run),...siblings);
   }
   pump();
  });
  queue.push(ticket);
  pump();
 }
 function cancel(run){
  // Remove waiters first so releasing a running permit cannot grant a
  // cancelled command on the same run.
  for(let i=queue.length-1;i>=0;i--)if(queue[i].run===run)queue.splice(i,1)[0].res.destroy();
  for(const ticket of active)if(ticket.run===run)ticket.res.destroy();
  pump();
 }
 return {enqueue,cancel,pump,track,running:run=>[...active].some(t=>t.run===run),status:()=>({limit:limit(),busy:active.size,waiting:queue.length,
  waitingRuns:new Set(queue.map(t=>t.run)).size,oldestWaitMs:queue.length?now()-Math.min(...queue.map(t=>t.at)):0})};
}

// Keep the response open until the child exits. A lost scheduler must stop
// the command instead of silently running it outside the machine limit.
export function acquireHeavySlot(env,onLost,key){
 return new Promise((resolve,reject)=>{
  const req=request({hostname:'127.0.0.1',port:Number(env.WARPSPEED_POOL_PORT),method:'POST',path:'/api/worker/heavy',agent:false,
   headers:{'Content-Type':'application/json','X-Warp-Run':env.WARPSPEED_RUN,'X-Warp-Ticket':env.WARPSPEED_POOL_TICKET,...(key&&{'X-Warp-Check':key})}},res=>{
    if(res.statusCode!==200){res.destroy();reject(Error(res.statusCode===409?'This validation command is already queued or running. Wait for its existing result.':'Build slot unavailable for this run.'));return;}
    let released=false;
    res.once('close',()=>{if(!released)onLost();});
    res.resume();
    resolve(()=>{released=true;res.destroy();});
   });
  req.on('error',reject);
  req.end();
 });
}
