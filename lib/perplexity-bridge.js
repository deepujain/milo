// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import {mkdir,readFile,writeFile,appendFile,readdir,rename} from 'node:fs/promises';
import {join} from 'node:path';
import {existsSync} from 'node:fs';
import {BRAND} from './brand.js';
import {homedir} from 'node:os';
import {randomUUID} from 'node:crypto';
/* Perplexity has no agent CLI, so its runs go through a folder: the Perplexity agent command files a job, and a Perplexity
   Computer session (the worker) claims it, works it with a helper agent on the chosen model, appends events and finishes
   it. The worker beats a heartbeat while it is watching; without one, no run moves. */
export const PERPLEXITY_STALE_MS=10*60000;
/* A machine that renamed keeps its jobs folder: the newest name that already holds jobs, so the server and the worker,
   updated at different times, still meet in one folder. */
export const bridgeDir=(env=process.env)=>{
 if(env.WARPSPEED_PERPLEXITY_DIR)return env.WARPSPEED_PERPLEXITY_DIR;
 const at=slug=>join(env.HOME||homedir(),`.${slug}`,'perplexity');
 return [BRAND,...BRAND.former.slice().reverse()].map(b=>at(b.slug)).find(d=>existsSync(join(d,'jobs')))||at(BRAND.slug);
};
const jobs=env=>join(bridgeDir(env),'jobs');
const file=(env,id,ext)=>{if(!/^[\w-]{1,80}$/.test(String(id)))throw Error('Unknown Perplexity job.');return join(jobs(env),`${id}.${ext}`);};
const readJson=p=>readFile(p,'utf8').then(JSON.parse).catch(()=>null);
/* Other agents' sandboxes cannot reach the network, so a history search in a partial clone fails fast there; the Perplexity
   worker can, and would download blobs until the disk is full. Its jobs carry the same boundary for the worker to apply. */
export const JOB_ENV={GIT_NO_LAZY_FETCH:'1'};
const put=async(p,v)=>{const t=`${p}.${process.pid}.tmp`;await writeFile(t,JSON.stringify(v,null,1));await rename(t,p);};
export async function fileJob({prompt,model='',cwd='',dirs=[],readOnly=false,fullAccess=false,resume=''},env=process.env){
 await mkdir(jobs(env),{recursive:true});
 const id=resume||randomUUID(),prior=resume?await readJson(file(env,id,'json')):null;
 // A resumed turn says "same direction as before", but each turn starts a fresh helper: it gets the first turn's prompt too.
 const first=prior?prior.first||prior.prompt:'';
 const job={id,model,cwd,dirs,readOnly,fullAccess,env:JOB_ENV,prompt:first?`EARLIER TURN OF THIS JOB, for its direction and context (you have no memory of it):\n\n${first}\n\nTHIS TURN, whose rules win where they differ:\n\n${prompt}`:prompt,...(first&&{first}),turn:(prior?.turn||0)+1,status:'pending',filedAt:new Date().toISOString()};
 await writeFile(file(env,id,'result.json'),'').catch(()=>{});
 await put(file(env,id,'json'),job);return job;
}
export const readJob=(id,env=process.env)=>readJson(file(env,id,'json'));
export async function listJobs(env=process.env,status='pending'){
 const names=await readdir(jobs(env)).catch(()=>[]),out=[];
 for(const n of names.filter(n=>/^[\w-]+\.json$/.test(n)&&!n.endsWith('.result.json'))){const j=await readJson(join(jobs(env),n));if(j&&(!status||j.status===status))out.push(j);}
 return out.sort((a,b)=>a.filedAt.localeCompare(b.filedAt));
}
export async function claimJob(id,worker='perplexity',env=process.env){
 const j=await readJob(id,env);if(!j)throw Error('Unknown Perplexity job.');if(j.status!=='pending')throw Error(`Job ${id} is ${j.status}.`);
 await put(file(env,id,'json'),{...j,status:'working',worker,claimedAt:new Date().toISOString()});return j;
}
// Events use Claude Code's stream-json shapes, so Warp Speed reads a Perplexity run the way it reads a Claude Code run.
export const textEvent=text=>({type:'assistant',message:{content:[{type:'text',text:String(text)}]}});
export const commandEvent=command=>({type:'assistant',message:{content:[{type:'tool_use',name:'Bash',input:{command:String(command)}}]}});
export const appendEvent=(id,event,env=process.env)=>appendFile(file(env,id,'events.jsonl'),JSON.stringify(event)+'\n');
export async function finishJob(id,{ok=true,text=''}={},env=process.env){
 const j=await readJob(id,env);if(!j)throw Error('Unknown Perplexity job.');
 // Warp Speed already stopped a job it gave up on; a late finish would read as done to the worker and change nothing.
 if(ok&&j.status==='failed')throw Error(`Job ${id} was stopped by Warp Speed: ${(await readResult(id,env))?.text||'no reason given'}`);
 // An empty report would end the run with nothing for Warp Speed to read; the worker pipes it in and finishes again.
 if(ok&&!String(text).trim())throw Error('The report is empty: pipe the final report into finish.');
 await put(file(env,id,'result.json'),{ok,text:String(text),at:new Date().toISOString()});
 await put(file(env,id,'json'),{...j,status:ok?'done':'failed',finishedAt:new Date().toISOString()});
}
export const readResult=(id,env=process.env)=>readJson(file(env,id,'result.json'));
export const beat=(worker='perplexity',env=process.env)=>mkdir(bridgeDir(env),{recursive:true}).then(()=>put(join(bridgeDir(env),'worker.json'),{worker,at:new Date().toISOString()}));
export async function perplexityConnection(env=process.env,now=Date.now()){
 const w=await readJson(join(bridgeDir(env),'worker.json')),at=Date.parse(w?.at||'');
 if(!w||!(now-at<PERPLEXITY_STALE_MS))return {connected:false,installed:true,state:'signed-out',lastSeen:w?.at||'',message:w?'The Perplexity worker has not checked in for ten minutes. Open the Warp Speed task in Perplexity Computer so it picks up runs.':'No Perplexity worker yet. Open the Warp Speed task in Perplexity Computer and ask it to watch for runs.'};
 return {connected:true,installed:true,state:'connected',verified:true,verifiedAt:w.at,account:w.worker,method:'Perplexity Computer'};
}
