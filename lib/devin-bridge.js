// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import {homedir} from 'node:os';
import {isAbsolute,join} from 'node:path';
import {mkdir,readFile,writeFile,readdir,rename,link,unlink,appendFile,stat,rm} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import {devinModel} from './agent-models.js';

export function devinDir(env=process.env){
 const dir=env.MILO_DEVIN_DIR||join(env.HOME||homedir(),'.milo','devin');
 if(!isAbsolute(dir))throw Error('Use an absolute path for MILO_DEVIN_DIR.');
 return dir;
}
const read=path=>readFile(path,'utf8').then(JSON.parse).catch(e=>{if(e.code==='ENOENT')return null;throw e;});
const pathFor=(env,id,name)=>{
 if(typeof id!=='string'||!/^[a-f0-9-]{36}$/.test(id))throw Error('Invalid Devin turn ID.');
 return join(devinDir(env),'jobs',id,name);
};
const put=async(path,value,once=false)=>{
 const tmp=path+'.'+randomUUID();
 await writeFile(tmp,JSON.stringify(value),{mode:0o600});
 if(!once)return rename(tmp,path);
 try{await link(tmp,path);}finally{await unlink(tmp);}
};
export async function beatDevin(env=process.env){
 await mkdir(devinDir(env),{recursive:true,mode:0o700});
 await put(join(devinDir(env),'worker.json'),{at:new Date().toISOString()});
}
export async function devinConnection(env=process.env,now=Date.now(),exec){
 const cli=env.MILO_DEVIN_CLI;
 if(cli){
  try{
   if(!isAbsolute(cli))throw Error();
   const {stdout='',stderr=''}=await exec(cli,['auth','status'],{env,timeout:8000});
   const status=stdout+' '+stderr;
   if(/not (?:logged|signed) in|not authenticated|unauthenticated|login required|signed out|logged out|expired/i.test(status)||!/(logged|signed) in|authenticated|connected/i.test(status))throw Error();
   return {connected:true,installed:true,verified:true,verifiedAt:new Date(now).toISOString(),state:'connected',account:'Devin CLI',mode:'cli'};
  }catch{return {connected:false,state:'signed-out',mode:'cli',message:'Check MILO_DEVIN_CLI and run devin auth status on this machine.'};}
 }
 if(env.MILO_DEVIN_DIR&&!isAbsolute(env.MILO_DEVIN_DIR))return {connected:false,mode:'session',message:'Use an absolute path for MILO_DEVIN_DIR.'};
 const w=await read(join(devinDir(env),'worker.json')).catch(()=>null),age=now-Date.parse(w?.at);
 if(age>=0&&age<600000)return {connected:true,installed:true,verified:true,verifiedAt:w.at,state:'connected',account:'Devin session',mode:'session'};
 return {connected:false,installed:true,state:'signed-out',lastSeen:w?.at||'',mode:'session',message:w?'Devin stopped checking in. Wake the session and resume the worker.':'Start the worker in your Devin session with npm run devin:next.'};
}
// Keep resumable context for the same week as Milo's other run artifacts.
// Only prune finalized mailboxes created by this bridge.
async function pruneDevin(env){
 const dir=devinDir(env),marker=join(dir,'last-cleanup.json');
 const last=await read(marker);
 if(Date.now()-last?.at<86400000)return;
 await put(marker,{at:Date.now()});
 for(const id of await readdir(join(dir,'jobs'),{withFileTypes:true})){
  if(!id.isDirectory()||!/^[a-f0-9-]{36}$/.test(id.name))continue;
  const result=await stat(pathFor(env,id.name,'result.json')).catch(()=>null);
  if(result&&Date.now()-result.mtimeMs>7*86400000)
   await rm(pathFor(env,id.name,''),{recursive:true,force:true});
 }
}
export const devinResult=(id,env=process.env)=>read(pathFor(env,id,'result.json'));
export const devinJob=(id,env=process.env)=>read(pathFor(env,id,'job.json'));
export const devinEvents=(id,env=process.env)=>pathFor(env,id,'events.jsonl');
export async function devinTurn({model='default',prompt,cwd,dirs=[],readOnly=false,fullAccess=false,resume=''},env=process.env){
 if(!devinModel(model)||(!env.MILO_DEVIN_CLI&&model!=='default'))throw Error('This Devin model requires the signed-in Devin CLI on this machine.');
 if(!prompt.trim()||!isAbsolute(cwd)||dirs.some(d=>!isAbsolute(d)))throw Error('Devin needs a prompt and absolute working directories.');
 const prior=resume?await devinJob(resume,env):null;
 if(resume&&(!prior||prior.readOnly!==readOnly))throw Error('Missing or incompatible Devin conversation. Start a fresh turn.');
 const previous=prior?await devinResult(resume,env):null;
 if(prior&&!previous&&alive(prior.pid))throw Error('The previous Devin turn is still active.');
 const id=randomUUID(),first=prior?.first||prior?.prompt;
 // Each turn has a unique mailbox. A late finish cannot complete a resumed job.
 const job={id,model,cwd,dirs,readOnly,fullAccess:!readOnly&&fullAccess,env:{GIT_NO_LAZY_FETCH:'1'},
  prompt,...(first&&{first,previous:previous?.text?.slice(-12000)||'',resume}),filedAt:new Date().toISOString(),pid:process.pid,
  mode:env.MILO_DEVIN_CLI?'cli':'session'};
 await mkdir(pathFor(env,id,''),{mode:0o700,recursive:true});
 await pruneDevin(env).catch(()=>{});
 await put(pathFor(env,id,'job.json'),job);
 if(job.mode==='session'){
  await mkdir(join(devinDir(env),'pending'),{recursive:true,mode:0o700});
  await link(pathFor(env,id,'job.json'),join(devinDir(env),'pending',id));
 }
 return job;
}
export function devinPrompt(job){
 const access=job.readOnly?'Read only. Do not modify files, branches, repositories or external services.':
  job.fullAccess?'Full access for this task only. Follow the stated publication and communication limits.':'Keep work within the assigned directories and follow the stated publication and communication limits.';
 const context=job.first?'Earlier request and report (context only, current request wins):\n'+job.first+'\n'+job.previous+'\n\n':'';
 return [access,'Working directory: '+job.cwd,'Additional directories: '+JSON.stringify(job.dirs),'Use GIT_NO_LAZY_FETCH=1.',context+job.prompt].join('\n');
}
const alive=pid=>{try{process.kill(pid,0);return true;}catch{return false;}};
export async function pendingDevin(env=process.env){
 const dir=join(devinDir(env),'pending'),out=[];
 for(const id of await readdir(dir).catch(e=>{if(e.code==='ENOENT')return [];throw e;})){
  if(!/^[a-f0-9-]{36}$/.test(id))continue;
  const job=await devinJob(id,env);
  if(job?.mode==='session'&&alive(job.pid)&&!await devinResult(id,env)&&!await devinClaimed(id,env))out.push(job);
  else await unlink(join(dir,id)).catch(()=>{});
 }
 return out.sort((a,b)=>a.filedAt.localeCompare(b.filedAt));
}
async function active(id,env){
 const job=await devinJob(id,env);
 if(!job||!alive(job.pid)||await devinResult(id,env))throw Error('Devin turn stopped or already finished.');
 return job;
}
export async function claimDevin(id,env=process.env){
 const job=await active(id,env);
 if(job.mode!=='session')throw Error('The Devin CLI owns this turn.');
 await put(pathFor(env,id,'claim.json'),{at:new Date().toISOString()},true);
 await unlink(join(devinDir(env),'pending',id)).catch(()=>{});
 await active(id,env);
 return {...job,prompt:devinPrompt(job)};
}
export const devinClaimed=(id,env=process.env)=>read(pathFor(env,id,'claim.json'));
export async function checkDevin(id,env=process.env){
 await active(id,env);
 if(!await devinClaimed(id,env))throw Error('Claim this turn first.');
}
export async function devinEvent(id,event,env=process.env){
 await checkDevin(id,env);
 await appendFile(devinEvents(id,env),JSON.stringify(event)+'\n',{mode:0o600});
 await beatDevin(env);
}
export async function finishDevin(id,{ok,text},env=process.env,{host=false}={}){
 if(!host)await checkDevin(id,env);
 if(ok&&!text.trim())throw Error('Pipe a nonempty final report into finish.');
 await put(pathFor(env,id,'result.json'),{ok,text,at:new Date().toISOString()},true);
 await unlink(join(devinDir(env),'pending',id)).catch(()=>{});
}
