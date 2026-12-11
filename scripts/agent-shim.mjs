#!/usr/bin/env node
// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

/* Stands in front of docker, git and heavy local tools on an agent's PATH during a Warp Speed run.
   docker: labels what it builds, runs and creates with warpspeed.run=<run>, and records images, containers,
     volumes and compose projects in the run's manifest. Builds and pulls check the disk floor first.
   git: a clone or worktree on the internal drive is refused unless it is the PR's own checkout; one on the external
     drive is recorded and removed when the run ends.
   heavy tools and installs: check the disk floor, then run through run-bounded.sh at low priority under the run's
     limit. A command that hits the limit is recorded, and Warp Speed stops the run instead of retrying.
   Without WARPSPEED_MANIFEST every command passes straight through. */
import {spawn,spawnSync} from 'node:child_process';
import {accessSync,appendFileSync,constants,realpathSync,statSync,statfsSync} from 'node:fs';
import {basename,delimiter,dirname,join,resolve} from 'node:path';

const [name,...args]=process.argv.slice(2);
const env=process.env,shimDir=env.WARPSPEED_SHIMS||dirname(process.argv[1]);
const manifest=env.WARPSPEED_MANIFEST,run=env.WARPSPEED_RUN||'';
const say=text=>process.stderr.write(`Warp Speed: ${text}\n`);

function real(cmd){
 const own=(()=>{try{return realpathSync(shimDir);}catch{return shimDir;}})();
 for(const dir of String(env.PATH||'').split(delimiter)){
  if(!dir)continue;let r;try{r=realpathSync(dir);}catch{continue;}
  if(r===own)continue;
  const p=join(dir,cmd);try{accessSync(p,constants.X_OK);if(statSync(p).isFile())return p;}catch{}
 }
 return null;
}
function record(entry){if(!manifest)return;try{appendFileSync(manifest,JSON.stringify({...entry,at:new Date().toISOString()})+'\n');}catch{}}
function exec(bin,argv,{bounded=false}={}){
 const bound=bounded&&env.WARPSPEED_RUN_BOUNDED&&env.WARPSPEED_BOUND_MINUTES;
 const [file,list]=bound?[env.WARPSPEED_RUN_BOUNDED,[env.WARPSPEED_BOUND_MINUTES,bin,...argv]]:[bin,argv];
 const child=spawn(file,list,{stdio:'inherit',env});
 if(bound)record({kind:'heavy',pid:child.pid,cmd:[basename(bin),...argv].join(' ').slice(0,300)});
 for(const s of ['SIGINT','SIGTERM','SIGHUP'])process.on(s,()=>{try{child.kill(s);}catch{}});
 child.on('error',e=>{say(`${basename(bin)} could not start: ${e.message}`);process.exit(127);});
 child.on('exit',(code,signal)=>{
  if(bound){record({kind:'heavyDone',pid:child.pid});if(code===124)record({kind:'timeout',cmd:[basename(bin),...argv].join(' ').slice(0,300),minutes:Number(env.WARPSPEED_BOUND_MINUTES)});}
  if(bound&&code===124)say(`${basename(bin)} hit its ${env.WARPSPEED_BOUND_MINUTES}-minute limit and was stopped with its child processes. Do not retry it; leave heavy validation to upstream CI and report it.`);
  process.exit(signal?128+({SIGINT:2,SIGTERM:15,SIGKILL:9,SIGHUP:1}[signal]||1):code??1);
 });
}
function freeGB(path){try{const s=statfsSync(path);return Number(s.bavail)*Number(s.bsize)/2**30;}catch{return Infinity;}}
function floor(what){
 const min=Number(env.WARPSPEED_DISK_FLOOR_GB||0);if(!manifest||!min)return;
 const free=Math.min(freeGB('/'),freeGB(process.cwd()));
 if(free<min){say(`${what} needs disk space, and a drive has ${free.toFixed(1)} GB free, below the ${min} GB floor. Warp Speed skipped it. Report the shortfall instead of retrying.`);process.exit(75);}
}
const target=name==='docker'?'docker':name;
const bin=real(target);
if(!bin){say(`${target} is not installed.`);process.exit(127);}
if(!manifest)exec(bin,args);
else if(name==='docker')docker();
else if(name==='git')git();
else heavy();

function docker(){
 const valued=new Set(['--config','-c','--context','-H','--host','-l','--log-level','--tlscacert','--tlscert','--tlskey']);
 let i=0;while(i<args.length&&args[i].startsWith('-')){i+=valued.has(args[i])?2:1;}
 const sub=args[i],grp=['container','image','volume','buildx','builder','compose'].includes(sub)?args[i+1]:null,at=grp?i+2:i+1;
 const verb=grp?`${sub} ${grp}`:sub,label=['--label',`warpspeed.run=${run}`,...(env.WARPSPEED_PR?['--label',`warpspeed.pr=${env.WARPSPEED_PR}`]:[])];
 const inject=extra=>[...args.slice(0,at),...extra,...args.slice(at)];
 const rest=args.slice(at);
 const values=(flags)=>{const out=[];for(let k=0;k<rest.length;k++){const a=rest[k];for(const f of flags){if(a===f&&rest[k+1])out.push(rest[k+1]);else if(a.startsWith(f+'='))out.push(a.slice(f.length+1));}}return out;};
 if(['build','image build','buildx build','builder build'].includes(verb)){
  floor('A Docker build');
  for(const ref of values(['-t','--tag']))record({kind:'image',ref});
  record({kind:'label'});
  return exec(bin,inject(label),{bounded:true});
 }
 if(['run','create','container run','container create'].includes(verb)){
  record({kind:'label'});
  for(const n of values(['--name']))record({kind:'container',name:n});
  for(const v of values(['-v','--volume'])){const src=v.split(':')[0];if(src&&!src.startsWith('/')&&!src.startsWith('.')&&!src.startsWith('~')&&v.includes(':')&&!existsVolume(src))record({kind:'volume',name:src});}
  for(const m of values(['--mount'])){const kv=Object.fromEntries(m.split(',').map(s=>s.split('=')));const src=kv.source||kv.src;if((kv.type||'volume')==='volume'&&src&&!existsVolume(src))record({kind:'volume',name:src});}
  return exec(bin,inject(label));
 }
 if(verb==='volume create'){
  const n=rest.find(a=>!a.startsWith('-'));if(n&&!existsVolume(n))record({kind:'volume',name:n});
  record({kind:'label'});
  return exec(bin,inject(label));
 }
 if(['pull','image pull'].includes(verb)){
  floor('A Docker pull');
  const ref=rest.find(a=>!a.startsWith('-'));
  if(ref&&!existsImage(ref))record({kind:'image',ref});
  return exec(bin,args,{bounded:true});
 }
 if(sub==='compose'){
  const all=args.slice(i+1);let project=env.COMPOSE_PROJECT_NAME||'',k=0,files=[];
  while(k<all.length&&all[k].startsWith('-')){if(['-p','--project-name'].includes(all[k]))project=all[k+1];else if(all[k].startsWith('--project-name='))project=all[k].slice(15);if(['-f','--file'].includes(all[k]))files.push(all[k+1]);k+=['-p','--project-name','-f','--file','--env-file','--profile','--project-directory','--ansi','--progress','--parallel'].includes(all[k])?2:1;}
  const cmd=all[k];
  if(['up','run','create','build','start'].includes(cmd)){
   if(['up','build'].includes(cmd))floor(`docker compose ${cmd}`);
   record({kind:'compose',project:project||basename(process.cwd()).toLowerCase().replace(/[^a-z0-9_-]/g,''),cwd:process.cwd(),files});
   return exec(bin,args,{bounded:cmd==='build'});
  }
 }
 return exec(bin,args);
}
function quiet(argv){try{return spawnSync(bin,argv,{stdio:'ignore',timeout:15000}).status===0;}catch{return false;}}
function existsVolume(n){return quiet(['volume','inspect',n]);}
function existsImage(ref){return quiet(['image','inspect',ref]);}

function git(){
 let i=0,cwd=process.cwd();
 while(i<args.length&&args[i].startsWith('-')){
  if(args[i]==='-C'){cwd=resolve(cwd,args[i+1]);i+=2;continue;}
  i+=['-c','--git-dir','--work-tree','--namespace','--exec-path','--super-prefix','--config-env'].includes(args[i])?2:1;
 }
 const sub=args[i];let path=null,kind=null;
 if(sub==='clone'){
  const valued=new Set(['-b','--branch','-o','--origin','-u','--upload-pack','--depth','--reference','--reference-if-able','--separate-git-dir','-c','--config','--filter','-j','--jobs','--shallow-since','--shallow-exclude','--template','--server-option','--bundle-uri']);
  const pos=[];for(let k=i+1;k<args.length;k++){const a=args[k];if(a==='--'){pos.push(...args.slice(k+1));break;}if(a.startsWith('-')){if(valued.has(a))k++;continue;}pos.push(a);}
  if(pos[0])path=resolve(cwd,pos[1]||basename(pos[0]).replace(/\.git$/,''));kind='clone';
 }else if(sub==='worktree'&&args[i+1]==='add'){
  const valued=new Set(['-b','-B','--reason']);
  for(let k=i+2;k<args.length;k++){const a=args[k];if(a==='--'){path=args[k+1]&&resolve(cwd,args[k+1]);break;}if(a.startsWith('-')){if(valued.has(a))k++;continue;}path=resolve(cwd,a);break;}
  kind='worktree';
 }
 if(!path)return exec(bin,args);
 const where=physical(path);
 const homes=String(env.WARPSPEED_CHECKOUT_HOMES||'').split(delimiter).filter(Boolean).map(physical);
 if(kind==='worktree'&&homes.includes(dirname(where))&&/^(pr|issue)-\d+$/.test(basename(where))){record({kind:'checkout',path:where});return exec(bin,args);}
 if(internal(where)){
  const ext=env.WARPSPEED_EXTERNAL_ROOT;
  say(`a ${kind==='clone'?'clone':'worktree'} at ${where} would copy a checkout onto the internal drive, which is not allowed. Reuse the PR's checkout${ext?`, or add a baseline with git worktree add under ${ext}/.scratch and remove it in this run`:'; the external drive is not connected, so no baseline copy can be made'}.`);
  process.exit(1);
 }
 record({kind,path:where});
 return exec(bin,args);
}
function physical(p){
 let cur=resolve(p);const rest=[];
 for(;;){try{return join(realpathSync(cur),...rest.reverse());}catch{const up=dirname(cur);if(up===cur)return resolve(p);rest.push(basename(cur));cur=up;}}
}
function internal(p){
 let cur=p;for(;;){try{return statSync(cur).dev===statSync('/').dev;}catch{const up=dirname(cur);if(up===cur)return true;cur=up;}}
}
function heavy(){
 const sub=args.find(a=>!a.startsWith('-'))||'';
 const install={npm:['install','i','ci','add'],pnpm:['install','i','add'],yarn:['','install','add'],pip:['install'],pip3:['install'],uv:['sync','add','pip']}[name];
 if(install&&install.includes(sub))floor(`${name} ${sub||'install'}`);
 return exec(bin,args,{bounded:true});
}
