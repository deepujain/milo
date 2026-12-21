// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import {appendFile,mkdir,readFile,readdir,rm,stat,statfs,writeFile,realpath} from 'node:fs/promises';
import {join,resolve,dirname,basename} from 'node:path';
import {CHECKOUT} from './stray-copies.js';

/* Every run records what it creates in a manifest: its scratch folder, worktrees and clones, Docker images, containers,
   volumes and compose projects (Docker objects also carry the label milo.run=<id>), background process groups,
   heavy steps in flight and commands that hit their limit. Cleanup removes exactly those entries and nothing found by a
   name pattern. The entries live in the run's scratch folder, which the agent's sandbox may write to; the index under
   the data folder says where that is and survives a crash, so the next startup closes the manifest instead. */
const GiB=2**30;
export const RUN_LABEL='milo.run';
export const DOCKER_KINDS=new Set(['image','container','volume','compose','label']);
const indexDir=dataDir=>join(dataDir,'manifests');
const indexFile=(dataDir,id)=>join(indexDir(dataDir),`${id}.json`);
const entriesFile=scratch=>join(scratch,'.manifest.jsonl');
const inside=(p,root)=>p===root||p.startsWith(root.endsWith('/')?root:root+'/');

export async function openManifest({dataDir,run,scratchRoot,prs=[],pgid=null,started=''}){
 const scratch=join(scratchRoot,run.id.slice(0,8));
 await mkdir(scratch,{recursive:true});await mkdir(indexDir(dataDir),{recursive:true});
 const file=entriesFile(scratch);
 const index={run:run.id,scratch,file,pid:process.pid,openedAt:new Date().toISOString(),prs};
 await writeFile(indexFile(dataDir,run.id),JSON.stringify(index));
 await appendFile(file,JSON.stringify({kind:'path',path:scratch,role:'scratch',at:index.openedAt})+'\n');
 if(pgid)await recordEntry(file,{kind:'pgroup',pgid,started});
 return index;
}
export const recordEntry=(file,entry)=>appendFile(file,JSON.stringify({...entry,at:entry.at||new Date().toISOString()})+'\n');
export async function readIndex(dataDir,id){try{return JSON.parse(await readFile(indexFile(dataDir,id),'utf8'));}catch{return null;}}
export async function listIndexes(dataDir){
 const names=await readdir(indexDir(dataDir)).catch(()=>[]),out=[];
 for(const n of names)if(n.endsWith('.json')){try{out.push(JSON.parse(await readFile(join(indexDir(dataDir),n),'utf8')));}catch{}}
 return out;
}
export async function readEntries(file){
 let text='';try{text=await readFile(file,'utf8');}catch{return [];}
 return text.split('\n').filter(Boolean).flatMap(l=>{try{const e=JSON.parse(l);return e&&typeof e.kind==='string'?[e]:[];}catch{return [];}});
}
// A detached agent may outlive the dev server. Do not resume its work until
// the recorded process has exited. PID reuse alone must never hold a run.
export async function survivingAgent(dataDir,runId,exec){
 const index=await readIndex(dataDir,runId);
 if(!index||index.closed)return false;
 for(const {pgid,started} of (await readEntries(index.file)).reverse()){
  if(!Number.isSafeInteger(pgid)||pgid<=1||!started)continue;
  const current=await exec('ps',['-o','lstart=','-p',String(pgid)],{timeout:3000}).then(r=>r.stdout.trim(),()=>'');
  if(current===started)return true;
 }
 return false;
}
// Old servers poll for "timeout" and kill the whole worker. Distinguish a
// command-only timeout even while a rolling reload waits for active builds.
export const commandTimeoutEntry=e=>e.kind==='commandTimeout'||e.kind==='timeout';
export async function liveSignals(file){
 const entries=await readEntries(file),done=new Set(entries.filter(e=>e.kind==='heavyDone').map(e=>e.pid));
 return {heavy:entries.filter(e=>e.kind==='heavy'&&!done.has(e.pid)),timeouts:entries.filter(commandTimeoutEntry)};
}

async function sizeOf(path,exec){
 try{return Number((await exec('nice',['-n','19','du','-sk',path],{timeout:60000})).stdout.split(/\s/)[0])*1024||0;}catch{return 0;}
}
async function freeBytes(path='/'){try{const s=await statfs(path);return Number(s.bavail)*Number(s.bsize);}catch{return null;}}
const gb=n=>`${(n/GiB).toFixed(1)} GB`;

/* A process group is ended only when it is still the one the run started: either its leader is alive with the start
   time recorded, or the leader is gone and what is left are its strays. */
async function endGroup({pgid,started},{exec,kill=process.kill.bind(process)}){
 try{kill(-pgid,0);}catch{return false;}
 const lstart=await exec('ps',['-o','lstart=','-p',String(pgid)]).then(r=>r.stdout.trim(),()=>'');
 if(lstart&&started&&lstart!==started)return false;
 try{kill(-pgid,'SIGTERM');}catch{return false;}
 await new Promise(r=>setTimeout(r,3000));
 try{kill(-pgid,'SIGKILL');}catch{}
 return true;
}

function parseCleanupOutput(text){
 const left=[];
 for(const line of String(text||'').split('\n')){
  let m=/^skipped (.+?): (.+)$/.exec(line);if(m){left.push({what:m[1],why:m[2]});continue;}
  m=/^failed: (.+)$/.exec(line);if(m)left.push({what:m[1].replace(/^(rm -rf -- |docker \w+ (rm|image rm|volume rm) (-f -v )?)/,''),why:'removal failed'});
 }
 return left;
}

/* Saves nothing itself: the caller has already kept the PR comment and evidence images. Order: end the run's process
   groups, take down compose projects, then cleanup-run.sh removes the paths, clones, containers, images and volumes,
   runs docker builder prune -f for the run's builds and trims Colima. protect(path) and protectImage(ref) name what
   must survive: another live run's entries, a folder a live process works in, the latest deployable image. */
export async function closeManifest({dataDir,id,exec,cleanupScript,protect=async()=>null,protectImage=async()=>null,kill,docker='docker'}){
 const index=await readIndex(dataDir,id);
 if(!index)return null;
 if(index.closed)return index.closed;
 const entries=await readEntries(index.file),removed=[],left=[];let bytes=0;
 for(const g of entries.filter(e=>e.kind==='pgroup'))if(await endGroup(g,{exec,kill}))removed.push({kind:'processes',what:`process group ${g.pgid}`});
 const usesDocker=entries.some(e=>DOCKER_KINDS.has(e.kind));
 const args=[];let dockerReady=false;
 if(usesDocker){
  dockerReady=await exec(docker,['info','--format','{{.ID}}'],{timeout:20000}).then(()=>true,()=>false);
  if(!dockerReady)left.push({what:'Docker objects',why:'Docker is not reachable; the next sweep retries'});
 }
 if(dockerReady){
  const q=async a=>(await exec(docker,a,{timeout:30000}).then(r=>r.stdout,()=>'')).split('\n').map(s=>s.trim()).filter(Boolean);
  for(const c of entries.filter(e=>e.kind==='compose')){
   await exec(docker,['compose','-p',c.project,'down','-v','--remove-orphans','--rmi','local'],{timeout:300000,cwd:c.cwd&&await stat(c.cwd).then(()=>c.cwd,()=>undefined)}).then(()=>removed.push({kind:'compose',what:`compose project ${c.project}`}),e=>left.push({what:`compose project ${c.project}`,why:String(e.stderr||e.message).trim().split('\n').pop()}));
  }
  const label=`label=${RUN_LABEL}=${id}`;
  const containers=new Set([...entries.filter(e=>e.kind==='container').map(e=>e.id||e.name),...await q(['ps','-aq','--filter',label])]);
  const images=new Set([...entries.filter(e=>e.kind==='image').map(e=>e.ref),...await q(['images','-q','--filter',label])]);
  const volumes=new Set([...entries.filter(e=>e.kind==='volume').map(e=>e.name),...await q(['volume','ls','-q','--filter',label])]);
  for(const c of containers)if(c)args.push('--container',c);
  for(const i of images){
   if(!i)continue;const why=await protectImage(i);if(why){left.push({what:`image ${i}`,why});continue;}
   const size=Number((await q(['image','inspect','-f','{{.Size}}',i]))[0])||0;bytes+=size;args.push('--image',i);
  }
  for(const v of volumes)if(v)args.push('--volume',v);
 }
 // Worktrees and clones go first, so a scratch folder that held one is plain by the time it is removed.
 const trees=[],paths=[];
 for(const e of entries.filter(e=>['path','worktree','clone'].includes(e.kind))){
  const p=resolve(e.path);
  const exists=await stat(p).then(()=>true,()=>false);if(!exists)continue;
  // Older shims recorded numbered issue checkouts as disposable worktrees.
  // Keep them with the other managed checkouts for the normal PR sweep.
  if(e.kind==='worktree'&&CHECKOUT.test(basename(p))&&!inside(p,resolve(index.scratch))){
   e.kind='checkout';
   continue;
  }
  const why=await protect(p,e);if(why){left.push({what:p,why});continue;}
  bytes+=await sizeOf(p,exec);if(e.kind==='path')paths.push(p);else trees.push(e.kind==='clone'?'--clone':'--path',p);
 }
 // Deepest folders first, so a parent that is also listed is still there to remove afterwards.
 const plain=paths.sort((a,b)=>b.length-a.length).flatMap(p=>['--path',p]);
 for(const batch of [trees,[...plain,...args]]){
  if(!batch.length)continue;
  const r=await exec(cleanupScript,batch,{timeout:1800000,maxBuffer:8*1024*1024}).then(r=>({out:`${r.stdout}\n${r.stderr}`}),e=>({out:`${e.stdout||''}\n${e.stderr||''}`,error:e}));
  const fails=parseCleanupOutput(r.out);left.push(...fails);
  for(let i=0;i<batch.length;i+=2){const what=batch[i+1];if(!fails.some(f=>f.what===what||f.what.includes(what)))removed.push({kind:batch[i].slice(2),what});}
 }
 const free=await freeBytes('/');
 const folders=removed.filter(r=>['path','clone'].includes(r.kind)).length,docker_=removed.filter(r=>['container','image','volume','compose'].includes(r.kind)).length,procs=removed.filter(r=>r.kind==='processes').length;
 const what=[folders&&`${folders} folder${folders>1?'s':''}`,docker_&&`${docker_} Docker object${docker_>1?'s':''}`,procs&&`${procs} process group${procs>1?'s':''}`].filter(Boolean).join(', ');
 const tail=free==null?'':` · internal drive ${gb(free)} free`;
 const created=removed.length+left.length>0||entries.some(e=>e.kind!=='path'&&e.kind!=='pgroup'&&!['heavy','heavyDone','timeout','checkout'].includes(e.kind));
 const line=left.length?`🔴 left ${left.map(l=>`${l.what} (${l.why})`).join('; ')}${removed.length?`; removed ${what}`:''}${tail}`
  :removed.length?`✅ removed ${what}${bytes?`, ${gb(bytes)}`:''}${tail}`:`➖ this run created nothing to remove${tail}`;
 const closed={line:`Cleanup: ${line}`,icon:line.slice(0,2).trim(),removed,left,bytes,freeBytes:free,created,closedAt:new Date().toISOString(),checkouts:entries.filter(e=>e.kind==='checkout').map(e=>e.path)};
 index.closed=closed;index.entries=entries.filter(e=>!['heavy','heavyDone'].includes(e.kind));
 await writeFile(indexFile(dataDir,id),JSON.stringify(index));
 return closed;
}

// Folders that live processes work in, from one lsof call; cleanup never removes them or anything that holds them.
export async function liveCwds(exec){
 const out=await exec('lsof',['-a','-d','cwd','-Fn'],{timeout:30000,maxBuffer:16*1024*1024}).then(r=>r.stdout,e=>e.stdout||'');
 return [...new Set(out.split('\n').filter(l=>l.startsWith('n/')).map(l=>l.slice(1)))];
}
export function cwdProtect(cwds){return p=>cwds.some(c=>inside(c,p))?'a live process works in this folder':null;}
export {inside};
export async function physical(p){
 let cur=resolve(p),rest=[];
 for(;;){try{return join(await realpath(cur),...rest.reverse());}catch{const up=dirname(cur);if(up===cur)return resolve(p);rest.push(cur.slice(up.length+1));cur=up;}}
}
