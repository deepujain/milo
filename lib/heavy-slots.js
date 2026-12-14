// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import {request} from 'node:http';

// One local connection per top-level command. No command or arguments cross
// this boundary. A dead shim drops its socket and cannot strand a permit.
export function heavySlots(limit){
 const active=new Set(),queue=[];
 let timer;
 function pump(){
  while(queue.length&&active.size<limit()){
   const ticket=queue.shift();
   if(ticket.res.destroyed)continue;
   active.add(ticket);
   ticket.res.writeHead(200,{'Content-Type':'text/plain','Cache-Control':'no-store'});
   ticket.res.flushHeaders();
  }
  // The clock can change the scheduled limit without a settings write.
  if(queue.length&&!timer)timer=setInterval(pump,5000).unref();
  if(!queue.length&&timer){clearInterval(timer);timer=null;}
 }
 function enqueue(run,res){
  const ticket={run,res};
  res.once('close',()=>{
   const i=queue.indexOf(ticket);
   if(i>=0)queue.splice(i,1);
   active.delete(ticket);
   pump();
  });
  queue.push(ticket);
  pump();
 }
 function cancel(run){
  for(const ticket of [...queue,...active])if(ticket.run===run)ticket.res.destroy();
 }
 return {enqueue,cancel,pump,status:()=>({limit:limit(),busy:active.size,waiting:queue.length})};
}

// Keep the response open until the child exits. A lost scheduler must stop
// the command instead of silently running it outside the machine limit.
export function acquireHeavySlot(env,onLost){
 return new Promise((resolve,reject)=>{
  const req=request({hostname:'127.0.0.1',port:Number(env.WARPSPEED_POOL_PORT),method:'POST',path:'/api/worker/heavy',agent:false,
   headers:{'Content-Type':'application/json','X-Warp-Run':env.WARPSPEED_RUN,'X-Warp-Ticket':env.WARPSPEED_POOL_TICKET}},res=>{
    if(res.statusCode!==200){res.destroy();reject(Error('Build slot unavailable for this run.'));return;}
    let released=false;
    res.once('close',()=>{if(!released)onLost();});
    res.resume();
    resolve(()=>{released=true;res.destroy();});
   });
  req.on('error',reject);
  req.end();
 });
}
