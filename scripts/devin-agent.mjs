#!/usr/bin/env node
// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import {spawn,execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {mkdtemp,writeFile,readFile,rm} from 'node:fs/promises';
import {join,isAbsolute,resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {setTimeout as sleep} from 'node:timers/promises';
import {textEvent,commandEvent} from '../lib/perplexity-bridge.js';
import {checkDevin,devinConnection,beatDevin,devinTurn,devinPrompt,devinResult,devinEvents,devinClaimed,claimDevin,pendingDevin,finishDevin,devinEvent} from '../lib/devin-bridge.js';

const args=process.argv.slice(2),[cmd,id]=args,env=process.env;
const option=k=>args.includes(k)?args[args.indexOf(k)+1]:'';
const input=async()=>{let text='';process.stdin.setEncoding('utf8');for await(const chunk of process.stdin)text+=chunk;return text;};
const out=value=>console.log(JSON.stringify(value));
const connection=()=>devinConnection(env,Date.now(),promisify(execFile));
const poll=Math.max(25,Number(env.MILO_DEVIN_POLL_MS)||1000);
let stopped=false,child;
function stop(){
 stopped=true;
 const active=child;
 if(!active)return;
 active.kill('SIGTERM');
 setTimeout(()=>{if(child===active)active.kill('SIGKILL');},3000).unref();
}
async function cliTurn(job){
 const dir=await mkdtemp(join(tmpdir(),'milo-devin-'));
 try{
  if(!isAbsolute(env.MILO_DEVIN_CLI))throw Error('MILO_DEVIN_CLI must be an absolute path.');
  const prompt=join(dir,'prompt'),config=join(dir,'permissions.json');
  await writeFile(prompt,devinPrompt(job),{mode:0o600});
  const flags=['--prompt-file',prompt,'--permission-mode',job.readOnly?'normal':job.fullAccess?'autonomous':'smart'];
  if(job.model!=='default')flags.push('--model',job.model);
  // Explicit write scopes let sandboxed commands reach the assigned
  // worktrees, which are often siblings of Milo's own checkout.
  const permissions=job.readOnly?{deny:['edit','exec','Write(**)','mcp__*']}:{allow:job.dirs.map(dir=>{
   const root=resolve(dir);
   if(root==='/'||/[?*(){}\[\]\n\r]/.test(root))throw Error('Unsupported Devin workspace path.');
   return 'Write('+root+'/**)';
  })};
  await writeFile(config,JSON.stringify({permissions}),{mode:0o600});
  flags.push('--config',config);
  if(!job.readOnly)flags.push('--sandbox');
  if(stopped)return {ok:false,text:'Stopped by Milo.'};
  // Run locally in the existing VM. Never create another cloud session.
  child=spawn(env.MILO_DEVIN_CLI,[...flags,'--print'],{cwd:job.cwd,env:{...env,...job.env},stdio:['ignore','pipe','pipe']});
  let text='',error='';
  child.stdout.setEncoding('utf8');child.stderr.setEncoding('utf8');
  child.stdout.on('data',s=>{text=(text+s).slice(-2000000);});
  child.stderr.on('data',s=>{error=(error+s).slice(-4000);});
  const code=await new Promise((resolve,reject)=>{child.on('error',reject);child.on('close',resolve);});
  child=null;
  return code===0&&text.trim()?{ok:true,text}:{ok:false,text:error.trim()||'Devin CLI exited without a successful report.'};
 }finally{await rm(dir,{recursive:true,force:true});}
}
async function sessionTurn(job){
 let offset=0,lastQueue=Date.now();
 while(!stopped){
  const result=await devinResult(job.id);
  const events=await readFile(devinEvents(job.id),'utf8').catch(e=>{if(e.code==='ENOENT')return '';throw e;});
  const end=events.lastIndexOf('\n')+1;
  for(const line of events.slice(offset,end).split('\n').filter(Boolean))out(JSON.parse(line));
  offset=end;
  if(result)return result;
  if(Date.now()-lastQueue>=60000&&!await devinClaimed(job.id)){
   if(!(await connection()).connected)return {ok:false,text:'Devin worker offline. Resume npm run devin:next in the session.'};
   lastQueue=Date.now();out({type:'system',subtype:'queued',session_id:job.id});
  }
  await sleep(poll);
 }
 return {ok:false,text:'Stopped by Milo.'};
}
async function run(){
 const prompt=await input();
 process.on('SIGTERM',stop);process.on('SIGINT',stop);
 const job=await devinTurn({prompt,cwd:option('--cwd')||process.cwd(),dirs:args.flatMap((a,i)=>a==='--add-dir'?[args[i+1]]:[]),
  resume:option('--resume'),model:option('--model')||'default',readOnly:args.includes('--read-only'),fullAccess:args.includes('--full-access')});
 out({type:'system',subtype:'init',session_id:job.id,model:job.model});
 let result;
 try{result=job.mode==='cli'?await cliTurn(job):await sessionTurn(job);}
 catch(e){result={ok:false,text:e.message};}
 if(stopped)result={ok:false,text:'Stopped by Milo.'};
 if(job.mode==='cli'||!await devinResult(job.id))await finishDevin(job.id,result,env,{host:true});
 if(result.ok)out(textEvent(result.text));
 out({type:'result',subtype:result.ok?'success':'error',result:result.text,is_error:!result.ok,session_id:job.id});
 return result.ok?0:1;
}
async function next(){
 const until=Date.now()+Math.min(300,Math.max(0,Number(option('--wait')||60)))*1000;
 await beatDevin();
 do{
  for(const job of await pendingDevin()){
   try{out(await claimDevin(job.id));return;}
   catch(e){if(e.code!=='EEXIST')throw e;}
  }
  if(Date.now()>=until)break;
  await sleep(poll);
 }while(true);
 out(null);
}
async function main(){
 switch(cmd){
  case '-p':return run();
  case '--version':return console.log('milo-devin 1');
  case 'status':{const c=await connection();console.log(c.connected?'Signed in as '+c.account:c.message);return c.connected?0:1;}
  case 'beat':return beatDevin();
  case 'next':return next();
  case 'jobs':return out((await pendingDevin()).map(({id,model,readOnly,cwd,filedAt})=>({id,model,readOnly,cwd,filedAt})));
  case 'claim':return out(await claimDevin(id));
  case 'check':await checkDevin(id);await beatDevin();return out({active:true,id});
  case 'event':case 'command':return devinEvent(id,(cmd==='event'?textEvent:commandEvent)(args.slice(2).join(' ')||await input()));
  case 'finish':return finishDevin(id,{ok:!args.includes('--error'),text:await input()});
  default:throw Error('Use -p, next [--wait seconds], jobs, claim, check, event, command, finish [--error], beat or status.');
 }
}
main().then(code=>{process.exitCode=code||0;},e=>{console.error(e.message);process.exitCode=1;});
