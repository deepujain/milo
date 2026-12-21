// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import {request} from 'node:http';
import {registerByFile} from './command-mailbox.js';

// Keep independent PRs responsive without overriding project-specific settings.
export const buildDefaults=Object.freeze({
 CARGO_BUILD_JOBS:'1',CMAKE_BUILD_PARALLEL_LEVEL:'1',MAX_JOBS:'1',UV_CONCURRENT_BUILDS:'1'
});

// Commands register immediately. Each worker already owns its capacity.
// Keep sockets open to track liveness, cancellation and duplicate commands.
export function localCommands(now=Date.now){
 const active=new Set(),clocks=new Map();
 const running=run=>[...active].some(t=>t.run===run);
 function track(run){
  const clock={lastBuild:0};
  clocks.set(run,clock);
  return {
   read(){
    const building=running(run);
    return {building,lastBuild:building?now():clock.lastBuild};
   },
   close(){if(clocks.get(run)===clock)clocks.delete(run);}
  };
 }
 function claim(run,key,cancel){
  if(key&&[...active].some(t=>t.run===run&&t.key===key))return null;
  const ticket={run,cancel,key};
  active.add(ticket);
  return ()=>{
   if(!active.delete(ticket))return;
   const clock=clocks.get(run);
   if(clock)clock.lastBuild=now();
  };
 }
 function register(run,res,key){
  if(res.destroyed)return;
  const release=claim(run,key,()=>res.destroy());
  if(!release){res.writeHead(409);res.end();return;}
  res.once('close',release);
  res.writeHead(200,{'Content-Type':'text/plain','Cache-Control':'no-store'});
  res.flushHeaders();
 }
 function cancel(run){
  for(const ticket of active)if(ticket.run===run)ticket.cancel();
 }
 return {claim,register,cancel,track,running,status:()=>({busy:active.size,runningRuns:new Set([...active].map(t=>t.run)).size})};
}

// Keep the existing route for running shims. A lost owner stops the command.
export async function registerCommand(env,onLost,key,connect=request){
 try{return await registerHttp(env,onLost,key,connect);}
 catch(error){
  // A refused ticket or duplicate must never switch transports.
  if(!env.MILO_POOL_DIR||!key||!['EPERM','EACCES'].includes(error.code))throw error;
  return registerByFile(env,onLost,key);
 }
}
function registerHttp(env,onLost,key,connect){
 return new Promise((resolve,reject)=>{
  const req=connect({hostname:'127.0.0.1',port:Number(env.MILO_POOL_PORT),method:'POST',path:'/api/worker/heavy',agent:false,
   headers:{'Content-Type':'application/json','X-Warp-Run':env.MILO_RUN,'X-Warp-Ticket':env.MILO_POOL_TICKET,...(key&&{'X-Warp-Check':key})}},res=>{
    if(res.statusCode!==200){res.destroy();reject(Error(res.statusCode===409?'This command is already running for this agent.':'Command registration refused for this run.'));return;}
    let released=false;
    res.once('close',()=>{if(!released)onLost();});
    res.resume();
    resolve(()=>{released=true;res.destroy();});
   });
  req.on('error',reject);
  req.end();
 });
}
