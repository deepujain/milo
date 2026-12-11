// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import {lstat,mkdir,readdir,readFile,rename,stat,statfs,symlink,unlink,writeFile} from 'node:fs/promises';
import {basename,dirname,join,resolve} from 'node:path';
import {closeManifest,listIndexes,RUN_LABEL,inside} from './run-manifest.js';
import {staleCopies} from './stray-copies.js';

/* The low-priority sweep at startup and every hour. It takes only bounded actions, each on a list it was given or
   found in one folder, and never scans the disk or prunes Docker globally:
   - closes the manifests of runs that are no longer alive (a crash, a killed agent)
   - removes Docker objects labelled by a run that is no longer alive or for a PR that is merged or closed
   - removes the PR checkouts recorded for merged or closed PRs, and with closedPRs everything else named after them
   - runs git worktree prune in each project checkout, and removes worktrees whose repository is gone
   - removes copies named after a PR (pr-12-before, pr-12-testing) that no live run holds and nothing touched lately
   - deletes run scratch and entries of scratchDirs (Warp Speed's .ws-tmp) untouched for 7 days, compresses run and agent session logs older than 14 days into the archive
   - moves the archive to the external drive once it passes its size cap
   protect(path) names anything that must survive; links and the external drive are never swept by discovery. */
const DAY=864e5,GiB=2**30;
export const SCRATCH_DAYS=7,LOG_DAYS=14,ARCHIVE_CAP=5*GiB;

const nice=(exec,cmd,args,opts={})=>exec('nice',['-n','19',cmd,...args],{timeout:120000,maxBuffer:16*1024*1024,...opts});
async function isLink(p){try{return (await lstat(p)).isSymbolicLink();}catch{return false;}}
const onExternal=(p,ext)=>Boolean(ext&&inside(resolve(p),resolve(ext)));

/* Everything a merged or closed PR left on disk, found by its number beside each project checkout: its checkout pr-12,
   copies and notes named pr-12-* or pr-12.*, its local branches (ws/pr-12-round3, warpspeed/12-repair-ab12), and
   whatever extras(pr) names, such as its testing pictures. A PR a live run holds is left alone, and so is any folder
   protect(path) names. This holds on the external drive too: these are the PR's own leftovers, not a discovery. */
export async function sweepClosedPRs({prs=[],workspaces={},exec,cleanupScript,held=()=>false,protect=async()=>null,extras=()=>[]}){
 const out={paths:[],branches:[],errors:[]};
 const git=(cwd,args)=>exec('nice',['-n','19','git','-C',cwd,...args],{timeout:120000,maxBuffer:16*1024*1024}).then(r=>String(r.stdout));
 const byRepo=new Map();
 for(const pr of prs)if((pr.state==='MERGED'||pr.state==='CLOSED')&&Number.isSafeInteger(pr.number)&&!held(pr)){
  const k=String(pr.repo).toLowerCase();if(!byRepo.has(k))byRepo.set(k,[]);byRepo.get(k).push(pr);
 }
 for(const [repo,list] of byRepo){
  const checkout=workspaces[repo];if(!checkout)continue;
  const home=dirname(checkout),want=new Set(list.map(p=>String(p.number))),heads=new Set(list.map(p=>p.headRefName).filter(b=>b&&!['main','master'].includes(b))),paths=[];
  try{
   for(const e of await readdir(home,{withFileTypes:true}).catch(()=>[])){
    const m=/^pr-(\d+)(?:$|[-. ])/.exec(e.name);
    if(m&&want.has(m[1]))paths.push(join(home,e.name));
   }
   for(const pr of list)for(const p of extras(pr))if(await stat(p).then(()=>true,()=>false))paths.push(p);
   const keep=[];for(const p of paths)if(!(await isLink(p))&&!(await protect(p)))keep.push(p);
   if(keep.length){
    await exec(cleanupScript,keep.flatMap(p=>['--path',p]),{timeout:1800000,maxBuffer:8*1024*1024}).catch(()=>{});
    for(const p of keep)if(!await stat(p).then(()=>true,()=>false))out.paths.push(p);
   }
   if(!await stat(join(checkout,'.git')).then(()=>true,()=>false))continue;
   await git(checkout,['worktree','prune']).catch(()=>{});
   const inUse=new Set((await git(checkout,['worktree','list','--porcelain'])).split('\n').filter(l=>l.startsWith('branch refs/heads/')).map(l=>l.slice(18)));
   const branches=(await git(checkout,['for-each-ref','--format=%(refname:short)','refs/heads'])).split('\n').filter(Boolean)
    .filter(b=>!inUse.has(b)&&(heads.has(b)||[...b.matchAll(/(?:^|[/_-])(?:pr-)?(\d+)(?=[/_-]|$)/g)].some(m=>want.has(m[1]))));
   if(branches.length){await git(checkout,['branch','-D',...branches]);out.branches.push(...branches.map(b=>`${repo}:${b}`));}
  }catch(e){out.errors.push(`${repo}: ${String(e.stderr||e.message).trim().split('\n').pop()}`);}
 }
 return out;
}

export async function sweepDisk(o){
 const {dataDir,exec,cleanupScript,alive=()=>false,onClosed=()=>{},prs=[],workspaces={},worktrees,externalRoot,protect=async()=>null,
  protectImage=async()=>null,sessionFiles=[],archiveDir=join(dataDir,'archive'),archiveCap=ARCHIVE_CAP,docker='docker',now=Date.now(),manifestArgs={},scratchDirs=[],closedPRs=null}=o;
 const out={closed:[],docker:[],checkouts:[],pruned:0,orphans:[],copies:[],copiesLeft:[],scratch:[],logs:0,archive:null,errors:[]};
 const step=async(name,fn)=>{try{await fn();}catch(e){out.errors.push(`${name}: ${String(e.stderr||e.message).trim().split('\n').pop()}`);}};
 const remove=async(args)=>{if(!args.length)return '';const r=await exec(cleanupScript,args,{timeout:1800000,maxBuffer:8*1024*1024}).then(r=>`${r.stdout}\n${r.stderr}`,e=>`${e.stdout||''}\n${e.stderr||''}`);return r;};
 const removable=async p=>!(await isLink(p))&&!onExternal(p,externalRoot)&&!(await protect(p));

 await step('manifests',async()=>{
  for(const ix of await listIndexes(dataDir)){
   if(ix.closed){if(now-Date.parse(ix.closed.closedAt)>30*DAY)await unlink(join(dataDir,'manifests',`${ix.run}.json`)).catch(()=>{});continue;}
   if(alive(ix.run))continue;
   const closed=await closeManifest({dataDir,id:ix.run,exec,cleanupScript,protect,protectImage,...manifestArgs});
   if(closed){out.closed.push({run:ix.run,line:closed.line});await onClosed(ix.run,closed);}
  }
 });

 const finished=new Set(prs.filter(p=>p.state==='MERGED'||p.state==='CLOSED').map(p=>`${String(p.repo).toLowerCase()}#${p.number}`));
 await step('docker',async()=>{
  const ready=await exec(docker,['info','--format','{{.ID}}'],{timeout:15000}).then(()=>true,()=>false);if(!ready)return;
  const rows=async(a)=>(await exec(docker,a,{timeout:30000}).then(r=>r.stdout,()=>'')).split('\n').filter(Boolean).map(l=>l.split('\t'));
  const stale=(run,pr)=>(run&&!alive(run))||(pr&&finished.has(pr.toLowerCase()));
  const args=[];
  for(const [id,run,pr,state] of await rows(['ps','-a','--filter',`label=${RUN_LABEL}`,'--format',`{{.ID}}\t{{.Label "${RUN_LABEL}"}}\t{{.Label "warpspeed.pr"}}\t{{.State}}`]))
   if(stale(run,pr)){if(state==='running'){out.errors.push(`docker: container ${id} of a finished run is still running; it was left`);continue;}args.push('--container',id);}
  for(const [id,run,pr] of await rows(['images','--filter',`label=${RUN_LABEL}`,'--format',`{{.ID}}\t{{.Label "${RUN_LABEL}"}}\t{{.Label "warpspeed.pr"}}`]))
   if(stale(run,pr)&&!(await protectImage(id)))args.push('--image',id);
  for(const [name,run,pr] of await rows(['volume','ls','--filter',`label=${RUN_LABEL}`,'--format',`{{.Name}}\t{{.Label "${RUN_LABEL}"}}\t{{.Label "warpspeed.pr"}}`]))
   if(stale(run,pr))args.push('--volume',name);
  if(args.length){await remove(args);out.docker=args.filter((_,i)=>i%2);}
 });

 await step('checkouts',async()=>{
  const args=[];
  for(const ix of await listIndexes(dataDir)){
   if(!ix.closed?.checkouts?.length||!(ix.prs||[]).some(k=>finished.has(String(k).toLowerCase())))continue;
   if((ix.prs||[]).some(k=>!finished.has(String(k).toLowerCase())))continue;
   for(const p of ix.closed.checkouts){if(await stat(p).then(()=>true,()=>false)&&!(await isLink(p))&&!(await protect(p)))args.push('--path',p);}
  }
  if(args.length){await remove(args);out.checkouts=args.filter((_,i)=>i%2);}
 });

 await step('closed PRs',async()=>{
  if(!closedPRs)return;
  const r=await sweepClosedPRs({prs,workspaces,exec,cleanupScript,protect,...closedPRs});
  out.closedPRs=r;out.errors.push(...r.errors);
 });

 await step('worktrees',async()=>{
  for(const checkout of new Set(Object.values(workspaces))){
   if(!await stat(join(checkout,'.git')).then(()=>true,()=>false))continue;
   await nice(exec,'git',['-C',checkout,'worktree','prune'],{timeout:60000}).then(()=>out.pruned++,()=>{});
  }
  if(!worktrees)return;
  // Worktrees whose repository is gone, in the managed project folders on the internal drive only.
  for(const owner of await readdir(worktrees,{withFileTypes:true}).catch(()=>[])){
   if(!owner.isDirectory()||owner.name.startsWith('.'))continue;
   for(const repo of await readdir(join(worktrees,owner.name),{withFileTypes:true}).catch(()=>[])){
    const home=join(worktrees,owner.name,repo.name);
    if(!repo.isDirectory()||await isLink(home))continue;
    for(const tree of await readdir(home,{withFileTypes:true}).catch(()=>[])){
     const p=join(home,tree.name);if(!tree.isDirectory())continue;
     let pointer;try{pointer=await readFile(join(p,'.git'),'utf8');}catch{continue;}
     const gitdir=/^gitdir:\s*(.+)$/m.exec(pointer)?.[1]?.trim();if(!gitdir)continue;
     const common=resolve(p,gitdir,'..','..');
     if(await stat(common).then(()=>true,()=>false))continue;
     if(!await removable(p))continue;
     await nice(exec,'rm',['-rf','--',p],{timeout:1800000}).then(()=>out.orphans.push(p),e=>out.errors.push(`orphan ${p}: ${e.message}`));
    }
   }
  }
 });

 await step('copies',async()=>{
  if(!worktrees)return;
  const held=new Set();
  for(const ix of await listIndexes(dataDir))if(!ix.closed&&alive(ix.run))for(const k of ix.prs||[])held.add(String(k).toLowerCase());
  const args=[];
  for(const owner of await readdir(worktrees,{withFileTypes:true}).catch(()=>[])){
   if(!owner.isDirectory()||owner.name.startsWith('.'))continue;
   for(const repo of await readdir(join(worktrees,owner.name),{withFileTypes:true}).catch(()=>[])){
    const home=join(worktrees,owner.name,repo.name);
    if(!repo.isDirectory()||await isLink(home)||onExternal(home,externalRoot))continue;
    const r=await staleCopies({home,repo:`${owner.name}/${repo.name}`.toLowerCase(),busy:k=>held.has(k),exec,now});
    for(const c of r.remove)if(await removable(c.path))args.push('--path',c.path);
    out.copiesLeft.push(...r.left);
   }
  }
  if(!args.length)return;
  await remove(args);
  for(const p of args.filter((_,i)=>i%2))if(!await stat(p).then(()=>true,()=>false))out.copies.push(p);
 });

 await step('scratch',async()=>{
  const root=join(dataDir,'scratch');
  for(const e of await readdir(root,{withFileTypes:true}).catch(()=>[])){
   const p=join(root,e.name),info=await lstat(p).catch(()=>null);
   if(!info||info.isSymbolicLink()||now-info.mtimeMs<SCRATCH_DAYS*DAY)continue;
   if(!await removable(p))continue;
   await nice(exec,'rm',['-rf','--',p],{timeout:1800000}).then(()=>out.scratch.push(p),()=>{});
  }
  // A folder's own time misses writes deeper down, so its newest direct child counts too. tmp is a live run's TMPDIR.
  for(const root of scratchDirs)for(const e of await readdir(root,{withFileTypes:true}).catch(()=>[])){
   if(e.name==='tmp')continue;
   const p=join(root,e.name),info=await lstat(p).catch(()=>null);
   if(!info||info.isSymbolicLink()||now-info.mtimeMs<SCRATCH_DAYS*DAY)continue;
   const kids=e.isDirectory()?await readdir(p).catch(()=>[]):[];
   const newest=Math.max(0,...await Promise.all(kids.map(k=>lstat(join(p,k)).then(s=>s.mtimeMs,()=>0))));
   if(now-newest<SCRATCH_DAYS*DAY||!await removable(p))continue;
   await nice(exec,'rm',['-rf','--',p],{timeout:1800000}).then(()=>out.scratch.push(p),()=>{});
  }
 });

 await step('logs',async()=>{
  const moved=async(file,sub)=>{
   const dest=join(archiveDir,sub);await mkdir(dest,{recursive:true});
   const target=join(dest,basename(file)+'.gz');
   await exec('sh',['-c','nice -n 19 gzip -9 -c -- "$1" > "$2" && rm -f -- "$1"','sh',file,target],{timeout:600000});out.logs++;
  };
  let budget=300;
  const logs=join(dataDir,'logs');
  for(const name of await readdir(logs).catch(()=>[])){
   if(budget<=0)break;if(!name.endsWith('.log'))continue;
   const p=join(logs,name),info=await stat(p).catch(()=>null);
   if(!info||now-info.mtimeMs<LOG_DAYS*DAY||alive(name.replace(/\.log$/,'')))continue;
   await moved(p,'logs').catch(e=>out.errors.push(`log ${name}: ${e.message}`));budget--;
  }
  for(const p of sessionFiles){
   if(budget<=0)break;const info=await stat(p).catch(()=>null);
   if(!info||now-info.mtimeMs<LOG_DAYS*DAY)continue;
   await moved(p,'sessions').catch(e=>out.errors.push(`session ${basename(p)}: ${e.message}`));budget--;
  }
 });

 await step('archive',async()=>{
  if(!externalRoot||await isLink(archiveDir)||!await stat(archiveDir).then(()=>true,()=>false))return;
  const kb=Number((await nice(exec,'du',['-sk',archiveDir],{timeout:300000})).stdout.split(/\s/)[0]);
  if(!(kb*1024>archiveCap))return;
  const dest=join(externalRoot,'.archive',basename(dirname(archiveDir))+'-'+basename(archiveDir));
  if(await stat(dest).then(()=>true,()=>false))throw new Error(`${dest} already exists; the archive was left in place`);
  await mkdir(dirname(dest),{recursive:true});
  await nice(exec,'mv',['--',archiveDir,dest],{timeout:4*3600000});
  await symlink(dest,archiveDir,'dir');
  out.archive={from:archiveDir,to:dest,bytes:kb*1024};
 });
 try{const s=await statfs('/');out.freeBytes=Number(s.bavail)*Number(s.bsize);}catch{}
 return out;
}
