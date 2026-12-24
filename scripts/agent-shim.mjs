#!/usr/bin/env node
// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

/* Stands in front of docker, git and heavy local tools on an agent's PATH during a Milo run.
   docker: labels what it builds, runs and creates with milo.run=<run>, and records images, containers,
     volumes and compose projects in the run's manifest. Builds and pulls check the disk floor first.
   git: a clone or worktree on the internal drive is refused except for managed checkouts and local test fixtures; one on the external
     drive is recorded and removed when the run ends.
   heavy tools and installs: check the disk floor, then run through run-bounded.sh at low priority under the run's
     limit. A timed-out command cannot run again in the same checkout during this run.
   Without MILO_MANIFEST every command passes straight through. */
import {createHash} from 'node:crypto';
import {readEntries,commandTimeoutEntry} from '../lib/run-manifest.js';
import {CHECKOUT,guardBrowserLaunch} from '../lib/stray-copies.js';
import {SLOW_GIT_MS} from '../lib/agent-preparation.js';
import {buildDefaults,registerCommand} from '../lib/heavy-slots.js';
import {spawn,spawnSync} from 'node:child_process';
import {accessSync,appendFileSync,constants,lstatSync,readFileSync,realpathSync,statSync,statfsSync} from 'node:fs';
import {basename,delimiter,dirname,join,resolve} from 'node:path';

const [name,...args]=process.argv.slice(2);
const env=process.env,shimDir=env.MILO_SHIMS||dirname(process.argv[1]);
const manifest=env.MILO_MANIFEST,run=env.MILO_RUN||'';
const say=text=>process.stderr.write(`Milo: ${text}\n`);

// A nested tool can keep PATH but drop MILO_SHIMS. Never dispatch
// back into a generated wrapper, even through a symlink or another checkout.
function isWrapper(path){
 const info=statSync(path);
 if(!info.isFile())return true;
 return info.size<=4096&&readFileSync(path,'utf8').includes('/agent-shim.mjs');
}
function real(cmd){
 const own=(()=>{try{return realpathSync(shimDir);}catch{return shimDir;}})();
 for(const dir of String(env.PATH||'').split(delimiter)){
  if(!dir)continue;let r;try{r=realpathSync(dir);}catch{continue;}
  if(r===own)continue;
  const p=join(dir,cmd);try{accessSync(p,constants.X_OK);if(!isWrapper(p))return p;}catch{}
 }
 return null;
}
function record(entry){if(!manifest)return;try{appendFileSync(manifest,JSON.stringify({...entry,at:new Date().toISOString()})+'\n');}catch{}}
async function exec(bin,argv,{checkout=false,bounded=false,limit=env.MILO_BOUND_MINUTES}={}){
 // Breeze starts Docker before it runs these checks. Fail promptly
 // when Docker is unreachable, including through milo-bound.
 if(manifest&&basename(bin)==='breeze'&&['run','testing','tests'].includes(argv[0])&&!argv.some(a=>['--help','-h','--dry-run'].includes(a))){
  const client=real('docker');
  const probe=client&&spawnSync(client,['info','--format','{{.ServerVersion}}'],{timeout:8000,killSignal:'SIGKILL',encoding:'utf8'});
  if(probe?.status!==0||!probe.stdout.trim()){
   say('Docker did not answer the Breeze prerequisite check. Use the project’s supported focused test environment (for Airflow, uv run --project <owning-package> pytest <test>). Keep required Docker checks pending until Docker is available. Do not retry unchanged setup.');
   process.exit(75);
  }
 }
 // A build often calls another wrapped tool. Its descendants share the outer
 // command's registration and time limit.
 const bound=bounded&&!env.MILO_HEAVY_HELD&&env.MILO_RUN_BOUNDED&&limit;
 const key=bound&&createHash('sha256').update(JSON.stringify([process.cwd(),basename(bin),argv])).digest('hex');
 let child,release,lost=false;
 if(bound&&env.MILO_POOL_PORT){
  try{release=await registerCommand(env,()=>{lost=true;child?.kill('SIGTERM');},key);}
  catch(e){say(`Could not register the command: ${e.message}`);process.exit(75);}
  if(lost)process.exit(75);
  if(env.MILO_DISK_FLOOR_GB)floor('Local build or test');
 }
 // Old manifests only have the display text. New entries distinguish working
 // directories, argument boundaries and commands with the same long prefix.
 const cmd=[basename(bin),...argv].join(' ').slice(0,300);
 const timeouts=bound&&manifest?(await readEntries(manifest)).filter(commandTimeoutEntry):[];
 if(timeouts.some(e=>e.key?e.key===key:e.cmd===cmd)){
  release?.();say('This command already timed out. Use a different focused check or report the required evidence that is missing.');process.exit(124);
 }
 if(lost){say('Worker pool disconnected before validation started.');process.exit(75);}
 // Leave time for the agent to persist a repair receipt before the hard
 // turn cutoff. A shortened check is incomplete, not a full command timeout.
 let closing=false;
 const deadline=Number(env.MILO_TURN_DEADLINE_MS);
 if(bound&&Number.isFinite(deadline)&&deadline>0){
  // Different wrappers can repeatedly stall on the same missing dependency.
  // Keep diagnostics and Git recovery available. Scope this to one agent turn.
  const stalled=timeouts.filter(e=>e.deadline===deadline&&e.elapsedMs>=600000);
  if(!checkout&&stalled.length>=2&&stalled.reduce((sum,e)=>sum+e.elapsedMs,0)>=1800000&&
     parseInt(limit,10)*(String(limit).endsWith('s')?1:60)>300){
   release?.();say('Multiple long checks timed out this turn. Inspect the logs with focused probes bounded to 300s or less. Save the signed candidate and report the failed prerequisite and missing checks now. Do not publish without required checks.');process.exit(75);
  }
  const seconds=Math.floor((deadline-Date.now())/1000)-180;
  if(seconds<=0){
   release?.();say('The turn is ending. Save the current work and report completed checks and missing evidence now.');process.exit(75);
  }
  if(seconds<parseInt(limit,10)*(String(limit).endsWith('s')?1:60)){
   limit=seconds+'s';closing=true;
  }
 }
 const [file,list]=bound?[env.MILO_RUN_BOUNDED,[limit,bin,...argv]]:[bin,argv];
 const childEnv={...(bound&&buildDefaults),...env,MILO_SHIM_DEPTH:String(depth+1)};
 if(bound)guardBrowserLaunch(childEnv);
 if(bound){
  childEnv.MILO_HEAVY_HELD='1';
  delete childEnv.MILO_POOL_TICKET;
  delete childEnv.MILO_POOL_DIR;
 }
 const commandStart=Date.now();
 child=spawn(file,list,{stdio:'inherit',env:childEnv});
 if(bound)record({kind:'heavy',pid:child.pid,cmd});
 for(const s of ['SIGINT','SIGTERM','SIGHUP'])process.on(s,()=>{try{child.kill(s);}catch{}});
 child.on('error',e=>{release?.();say(`${basename(bin)} could not start: ${e.message}`);process.exit(127);});
 child.on('exit',(code,signal)=>{
  if(bound)record({kind:'heavyDone',pid:child.pid});
  if(bound&&!lost&&!closing&&code===124)record({kind:'commandTimeout',key,cmd,deadline,elapsedMs:Date.now()-commandStart,minutes:Number.parseInt(limit,10)/(String(limit).endsWith('s')?60:1)});
  release?.();
  if(lost){say('Worker pool disconnected during the command.');process.exit(75);}
  if(closing&&code===124)say('The turn is ending. This check is incomplete. Preserve local changes, inspect Git status and report the exact candidate and missing checks now.');
  else if(bound&&code===124&&checkout)say('Git checkout timed out. Inspect HEAD, status, the index and git worktree list before continuing. Preserve staged edits and the saved commit. Do not reset, delete locks or repeat the switch. Use a verified clean checkout if needed.');
  else if(bound&&code===124)say(`${basename(bin)} hit its ${String(limit).endsWith('s')?limit:limit+'-minute'} limit and was stopped with its child processes. Do not retry it in this run. Continue with a distinct focused check or allowed CI. If required evidence is still missing, preserve the work and report the blocker. Never skip a required gate.`);
  process.exit(signal?128+({SIGINT:2,SIGTERM:15,SIGKILL:9,SIGHUP:1}[signal]||1):code??1);
 });
}
function freeGB(path){try{const s=statfsSync(path);return Number(s.bavail)*Number(s.bsize)/2**30;}catch{return Infinity;}}
function floor(what){
 const min=Number(env.MILO_DISK_FLOOR_GB||0);if(!manifest||!min)return;
 const free=Math.min(freeGB('/'),freeGB(process.cwd()));
 if(free<min){say(`${what} needs disk space, and a drive has ${free.toFixed(1)} GB free, below the ${min} GB floor. Milo skipped it. Report the shortfall instead of retrying.`);process.exit(75);}
}
const depth=Number(env.MILO_SHIM_DEPTH||0);
if(!Number.isSafeInteger(depth)||depth<0||depth>=24){say('Stopped recursive tool dispatch. Check the tool PATH.');process.exit(126);}
const direct=name==='milo-bound';
const bin=direct?args[1]:real(name);
if(!bin){say(`${name} is not installed.`);process.exit(127);}
if(direct)exec(bin,args.slice(2),{bounded:true,limit:args[0]});
else if(!manifest)exec(bin,args);
else if(name==='docker')docker();
else if(name==='git')git();
else if(name==='mktemp'){
 // macOS can ignore TMPDIR for the implicit directory template.
 const scratch=args.length===1&&args[0]==='-d'&&runScratch();
 exec(bin,scratch?[...args,join(scratch,'tmp.XXXXXXXXXX')]:args);
}
else heavy();

function docker(){
 const valued=new Set(['--config','-c','--context','-H','--host','-l','--log-level','--tlscacert','--tlscert','--tlskey']);
 let i=0;while(i<args.length&&args[i].startsWith('-')){i+=valued.has(args[i])?2:1;}
 const sub=args[i],grp=['container','image','volume','buildx','builder','compose'].includes(sub)?args[i+1]:null,at=grp?i+2:i+1;
 const verb=grp?`${sub} ${grp}`:sub,label=['--label',`milo.run=${run}`,...(env.MILO_PR?['--label',`milo.pr=${env.MILO_PR}`]:[])];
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

function runScratch(){
 try{
  const scratch=dirname(realpathSync(manifest));
  if(basename(manifest)==='.manifest.jsonl'&&basename(scratch)===run.slice(0,8)&&
     realpathSync(env.TMPDIR)===scratch)return scratch;
 }catch{}
}

// A test may create a disposable bare remote and two independent clones.
// Only accept simple local fixture commands. Neither network URLs, another
// checkout, redirected Git metadata nor an existing destination qualify.
function fixtureClone(cwd,argv,dest){
 const opts=argv.slice(0,-2),src=argv.at(-2);
 if(!src||src.startsWith('-')||src.includes(':')||argv.at(-1).startsWith('-')||
    argv.slice(-2).some(p=>p.split('/').includes('..'))||!opts.includes('--no-local')||
    !opts.every(a=>/^(?:-[qn]+|--no-local|--quiet|--no-checkout)$/.test(a)))return false;
 try{
  const scratch=runScratch(),source=realpathSync(resolve(cwd,src));
  const parent=realpathSync(dirname(dest));
  if(!scratch||!lstatSync(resolve(cwd,src)).isDirectory()||
     !parent.startsWith(scratch+'/')||dirname(source)!==parent||lstatSync(dest,{throwIfNoEntry:false}))return false;
  return lstatSync(join(source,'HEAD')).isFile()&&lstatSync(join(source,'objects')).isDirectory()&&
   lstatSync(join(source,'refs')).isDirectory();
 }catch{return false;}
}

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
 // The bounded runner closes stdin. Preserve patch selection and streamed pathspecs.
 const interactive=args.slice(i+1).some(a=>['-p','--patch','--stdin','--pathspec-from-file=-','--pathspec-from-file'].includes(a));
 const checkout=!interactive&&(sub==='switch'||sub==='checkout'||kind==='worktree');
 const runGit=()=>{
  if(!checkout)return exec(bin,args);
  const configured=env.MILO_BOUND_MINUTES||'';
  const ms=Number.parseInt(configured,10)*(configured.endsWith('s')?1000:60000);
  const limit=ms>0&&ms<SLOW_GIT_MS?configured:String(SLOW_GIT_MS/60000);
  return exec(bin,args,{checkout:true,bounded:true,limit});
 };
 if(!path)return runGit();
 const where=physical(path);
 const homes=String(env.MILO_CHECKOUT_HOMES||'').split(delimiter).filter(Boolean).map(physical);
 if(kind==='worktree'&&homes.includes(dirname(where))&&CHECKOUT.test(basename(where))){record({kind:'checkout',path:where});return runGit();}
 // One deterministic detached checkout for this PR and signed candidate.
 const pr=env.MILO_PR?.match(/#([1-9]\d*)$/)?.[1],sha=args.at(-1);
 if(kind==='worktree'&&pr&&homes.includes(dirname(where))&&/^[a-f0-9]{40}$/.test(sha)&&
    basename(where)===`pr-${pr}-publish-${sha.slice(0,12)}`&&args.length===i+5&&args[i+2]==='--detach'&&
    resolve(cwd,args[i+3])===path&&physical(dirname(path))===dirname(where)&&basename(path)===basename(where)){
  floor('Publication checkout');record({kind:'checkout',path:where});return runGit();
 }
 if(internal(where)){
  if(kind==='clone'&&(i===0||i===2&&args[0]==='-C'&&!args[1].split('/').includes('..'))&&fixtureClone(cwd,args.slice(i+1),path)){
   floor('Test fixture clone');
   record({kind,path:where});return runGit();
  }
  const ext=env.MILO_EXTERNAL_ROOT;
  say(`a ${kind==='clone'?'clone':'worktree'} at ${where} would copy a checkout onto the internal drive, which is not allowed. Reuse the PR's checkout${ext?`, or add a baseline with git worktree add under ${ext}/.scratch and remove it in this run`:'; the external drive is not connected, so no baseline copy can be made'}.`);
  process.exit(1);
 }
 record({kind,path:where});
 return runGit();
}
function physical(p){
 let cur=resolve(p);const rest=[];
 for(;;){try{return join(realpathSync(cur),...rest.reverse());}catch{const up=dirname(cur);if(up===cur)return resolve(p);rest.push(basename(cur));cur=up;}}
}
function internal(p){
 let cur=p;for(;;){try{return statSync(cur).dev===statSync('/').dev;}catch{const up=dirname(cur);if(up===cur)return true;cur=up;}}
}
function heavy(){
 if(args.length===1&&['--help','-h','-v','--version','version'].includes(args[0]))return exec(bin,args);
 const sub=args.find(a=>!a.startsWith('-'))||'';
 if(name==='go'&&!['build','test','run','install','generate','vet'].includes(sub))return exec(bin,args);
 if(name==='cargo'&&['metadata','locate-project','version'].includes(sub))return exec(bin,args);
 const install={npm:['install','i','ci','add'],pnpm:['install','i','add'],yarn:['','install','add'],pip:['install'],pip3:['install'],uv:['sync','add','pip']}[name];
 if(install&&install.includes(sub))floor(`${name} ${sub||'install'}`);
 return exec(bin,args,{bounded:true});
}
