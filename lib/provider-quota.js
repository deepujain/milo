// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import {spawn} from 'node:child_process';
import {codexRuntime} from './agent-runtime.js';

const unavailable=(message,now=Date.now())=>({source:'unavailable',at:new Date(now).toISOString(),remainingPercent:null,windows:[],message});
const number=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0;
function quotaWindow({label,usedPercent,budget=null,used=null,unit='percent',resetsAt=null,windowMinutes=null}){
 return {label,usedPercent,remainingPercent:Math.max(0,100-usedPercent),budget,used,unit,resetsAt,windowMinutes};
}
function observation(source,windows,now){
 const tightest=windows.reduce((a,b)=>b.remainingPercent<a.remainingPercent?b:a);
 return {source,at:new Date(now).toISOString(),...tightest,windows};
}
export function codexQuota(result,now=Date.now()){
 const bucket=result?.rateLimitsByLimitId?.codex||result?.rateLimits;
 const windows=Object.entries({primary:bucket?.primary,secondary:bucket?.secondary}).filter(([,w])=>number(w?.usedPercent)&&w.usedPercent<=100&&(!w.resetsAt||w.resetsAt*1000>now)).map(([label,w])=>quotaWindow({label:label==='primary'?'Primary allowance':'Secondary allowance',usedPercent:w.usedPercent,budget:100,used:w.usedPercent,windowMinutes:w.windowDurationMins||null,resetsAt:w.resetsAt?new Date(w.resetsAt*1000).toISOString():null}));
 if(!windows.length)return unavailable('Codex did not report an account allowance for this sign-in. API or gateway budgets must be checked with their billing administrator.',now);
 return observation('codex',windows,now);
}
export function codexUsage(result,now=Date.now()){
 if(!Array.isArray(result?.dailyUsageBuckets))return null;
 const from=new Date(now).toISOString().slice(0,7)+'-01',today=new Date(now).toISOString().slice(0,10);
 const buckets=result.dailyUsageBuckets.filter(b=>/^\d{4}-\d{2}-\d{2}$/.test(b.startDate)&&b.startDate>=from&&b.startDate<=today&&number(b.tokens));
 return {tokens:buckets.reduce((n,b)=>n+b.tokens,0),from,through:today};
}
// Read account limits over local stdio RPC. No thread, model turn, login or credit mutation is started.
/* The server can refresh the sign-in while it answers. A kill before it saves the new tokens leaves auth.json holding a
   refresh token the provider already spent, and every later Codex start fails until sign-in, so it exits on end of input. */
export const QUOTA_EXIT_MS=10000;
export async function readCodexQuota({runtime=codexRuntime,spawnProcess=spawn,timeout=12000,exitMs=QUOTA_EXIT_MS}={}){
 const r=await runtime();
 return new Promise((resolve,reject)=>{
  const child=spawnProcess(r.binary,['app-server'],{env:r.env,stdio:['pipe','pipe','pipe']});
  let buffer='',settled=false,closed=false,limits,usage,limitsDone=false,usageDone=false;
  child.once('close',()=>{closed=true;});
  const stop=()=>{child.stdin.end();if(closed)return;const kill=setTimeout(()=>{if(!closed)child.kill('SIGTERM');},exitMs);kill.unref?.();child.once('close',()=>clearTimeout(kill));};
  const finish=(error,value)=>{if(settled)return;settled=true;clearTimeout(timer);stop();error?reject(error):resolve({...codexQuota(value),accountUsage:codexUsage(usage)});};
  const timer=setTimeout(()=>finish(limitsDone?null:Error('Codex quota check timed out.'),limits),timeout);
  const send=value=>child.stdin.write(JSON.stringify(value)+'\n');
  child.once('error',e=>finish(e));child.once('close',()=>{if(!settled)finish(Error('Codex quota check ended without a response.'));});
  child.stdin.on('error',e=>finish(e));child.stderr.on('data',()=>{});
  child.stdout.on('data',chunk=>{buffer+=chunk.toString();const lines=buffer.split('\n');buffer=lines.pop();for(const raw of lines){let m;try{m=JSON.parse(raw);}catch{continue;}
   if(m.id===0){if(m.error){finish(Error('Codex quota check could not initialize.'));return;}send({method:'initialized'});send({method:'account/rateLimits/read',id:1});send({method:'account/usage/read',id:2});}
   if(m.id===1){limits=m.result;limitsDone=true;}
   if(m.id===2){usage=m.result;usageDone=true;}
   if(limitsDone&&usageDone){finish(null,limits);return;}
  }});
  send({method:'initialize',id:0,params:{clientInfo:{name:'warpspeed',title:'Warp Speed',version:'0.1.0'}}});
 });
}
