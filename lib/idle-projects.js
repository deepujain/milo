// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import {lstat,mkdir,readdir,realpath,symlink} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {REBUILDABLE_DIRS as REBUILDABLE,cacheTagMatches} from './build-cache.js';
import {parseWorktrees} from './worktree-tidy.js';
import {canonicalRemote,worktreeHome} from './checkouts.js';
import {sourceRemoved,releaseSources} from './checkout-storage.js';
import {removeOwnedTree} from './remove-tree.js';

const signature=text=>createHash('sha256').update(text).digest('hex');
const parallel=async(items,fn)=>{const queue=[...items];await Promise.all(Array.from({length:Math.min(4,queue.length)},async()=>{while(queue.length)await fn(queue.shift());}));};
const bytes=async(path,exec)=>Number((await exec('du',['-sk',path],{timeout:120000})).stdout.split(/\s/)[0])*1024||0;

// Only Warp's managed checkout is removable. User checkouts, other worktrees and retained PR evidence stay.
export async function findIdleProjects({workspaces={},projects=[],worktrees,gh,exec,busy=()=>false,sizes=new Map()}){
 const idleProjects=[],offers=[],errors=[];
 await parallel(Object.entries(workspaces),async([repo,checkout])=>{
  const project=projects.find(p=>String(p.repo).toLowerCase()===repo.toLowerCase());
  if(project?.openCount>0)return;
  const git=args=>exec('git',['--no-optional-locks','-C',checkout,...args],{timeout:60000,maxBuffer:8*1024*1024}).then(r=>r.stdout.trim());
  let path;try{path=await realpath(checkout);}catch{return;}
  let rows;
  try{rows=JSON.parse(await gh(['pr','list','-R',repo,'--author','@me','--state','open','--limit','1','--json','number']));if(!Array.isArray(rows))throw new Error('Invalid open PR response.');}
  catch{errors.push({repo,path,error:'Could not verify this project’s open PRs. Kept its files.'});return;}
  if(rows.length)return;
  const row={repo,path,bytes:sizes.get(checkout)??await bytes(path,exec).catch(()=>0),reclaimable:0,reason:null};idleProjects.push(row);
  try{
   const managed=await realpath(worktrees),expected=join(worktreeHome(managed,repo),'checkout');
   if(path!==expected||(await lstat(checkout)).isSymbolicLink()){row.reason='User checkout kept';return;}
   if(busy(repo,path)){row.reason='Agent working';return;}
   if(await sourceRemoved(path)){row.dormant=true;row.reason='Working files removed; Git history saved';return;}
   const urls=await Promise.all(['upstream','origin'].map(r=>git(['remote','get-url',r]).catch(()=>'')));
   if(!urls.some(u=>canonicalRemote(u)===`https://github.com/${repo.toLowerCase()}`)){row.reason='Repository identity could not be verified';return;}
   const trees=parseWorktrees(await git(['worktree','list','--porcelain'])),head=await git(['rev-parse','HEAD']),refs=signature(await git(['show-ref']));
   let keep=trees.length!==1||trees[0]?.path!==path?'Has linked worktrees':null;
   if(!keep&&(await lstat(join(path,'.git'))).isSymbolicLink())keep='Git metadata kept';
   if(!keep&&!(await lstat(join(path,'.git'))).isDirectory())keep='Linked checkout kept';
   if(!keep&&await git(['status','--porcelain','--untracked-files=normal']))keep='Has local changes';
   if(!keep&&await git(['submodule','status','--recursive']))keep='Has submodule checkouts';
   const ignored=await git(['ls-files','--others','--ignored','--exclude-standard','--directory']);
   if(!keep&&ignored.split('\n').some(p=>p&&!REBUILDABLE.has(p.split('/')[0])&&p!=='.DS_Store'))keep='Has local files outside build caches';
   row.reason=keep;
   if(!keep){
    const retainedBytes=await bytes(join(path,'.git'),exec),reclaimable=Math.max(0,(await bytes(path,exec))-retainedBytes);
    if(reclaimable)offers.push({kind:'checkout',repo,path,checkout:path,head,refs,state:'IDLE_PROJECT',title:'Idle project files',bytes:reclaimable,retainedBytes,keepGit:true,keep:null,verified:true});row.reclaimable=reclaimable;return;
   }
   // A protected checkout can still release ignored, untracked build caches. Never follow a symlink or touch code.
   for(const name of REBUILDABLE){
    const cache=join(path,name);let info;try{info=await lstat(cache);}catch{continue;}
    if(!info.isDirectory()||info.isSymbolicLink()||await git(['ls-files','--',name]))continue;
    if(await realpath(cache)!==cache||!await cacheTagMatches(cache,name))continue;
    if(!await git(['check-ignore','--',name]).then(()=>true,()=>false))continue;
    const size=await bytes(cache,exec);if(!size)continue;
    offers.push({kind:'cache',repo,path:cache,checkout:path,head,refs,state:'PROJECT_CACHE',title:`Build cache · ${name}`,bytes:size,keep:null,verified:true});row.reclaimable+=size;
   }
  }catch{row.reason='Local files could not be verified';errors.push({repo,path,error:'Could not verify local project files. Kept this checkout.'});}
 });
 return {idleProjects,offers,errors};
}

export async function removeIdleResources({remove=[],offers=[],workspaces,projects,worktrees,gh,exec,busy=()=>false}){
 const removed=[],failed=[];
 for(const path of remove){
  const offer=offers.find(o=>o.path===path&&['checkout','cache'].includes(o.kind));
  if(!offer){failed.push({path,error:'No longer offered for cleanup. Check again.'});continue;}
  try{
   const fresh=offer.kind==='cache'?await findBuildCaches({workspaces:{[offer.repo]:workspaces[offer.repo]},worktrees,exec,busy}):await findIdleProjects({workspaces:{[offer.repo]:workspaces[offer.repo]},projects,worktrees,gh,exec,busy});
   const current=fresh.offers.find(o=>o.path===path&&o.kind===offer.kind);
   if(!current)throw new Error(fresh.idleProjects?.[0]?.reason||fresh.errors?.[0]?.error||'This project has open PRs or could not be verified.');
   if(current.head!==offer.head||current.refs!==offer.refs)throw new Error('Git state changed since the scan. Check again.');
   if(busy(offer.repo,offer.checkout))throw new Error('An agent is using this project.');
   if(offer.kind==='checkout')await releaseSources({path,head:current.head,exec,busy:()=>busy(offer.repo,path)});else await removeOwnedTree(path,{exec});
   removed.push({...offer,...current});
  }catch(e){failed.push({path,error:String(e.stderr||e.message).trim().split('\n').pop()});}
 }
 return {removed,failed,freed:removed.reduce((n,o)=>n+o.bytes,0)};
}

/* A project with no open PR and no agent at work keeps no code: its checkout, worktrees and Git history all go, and the
   next run clones it again. A project kept on the external drive keeps its link and an empty folder there, and any
   other project that is not core gets one, so the next clone lands on the external drive. Checkouts outside the
   managed folder and Warp Speed's own source are never touched. GitHub confirms no open PR before anything goes. */
export async function pruneIdleProjects({base,projects=[],prs=[],workspaces={},external=null,core=()=>false,busy=()=>false,openOnGitHub,self,exec}){
 const removed=[],kept=[],placements={},forget=[];
 let managed;try{managed=await realpath(base);}catch{return {removed,kept,placements,forget};}
 const inside=(p,root)=>p===root||p.startsWith(root+'/');
 const open=new Set(prs.filter(p=>p.state==='OPEN').map(p=>String(p.repo).toLowerCase()));
 // A project that opens new PRs needs its code for the next launch, so only repair-only or paused projects lose it.
 const contributing=new Set(projects.filter(p=>!p.repairOnly&&!p.contributionPaused&&p.queueTracked!==false).map(p=>String(p.repo||'').toLowerCase()));
 const repos=[...new Set([...projects.map(p=>String(p.repo||'').toLowerCase()),...Object.keys(workspaces).map(r=>r.toLowerCase())])].filter(r=>/^[\w.-]+\/[\w.-]+$/.test(r));
 for(const repo of repos){
  const home=worktreeHome(managed,repo),configured=workspaces[repo]||workspaces[Object.keys(workspaces).find(k=>k.toLowerCase()===repo)];
  const link=await lstat(home).then(i=>i.isSymbolicLink(),()=>null);
  let target=null;if(link){try{target=await realpath(home);}catch{kept.push({repo,reason:'External drive not connected'});continue;}}
  let loose=null;if(configured){try{const real=await realpath(configured);if(inside(real,managed)&&!inside(real,home))loose=real;}catch{}}
  if(link===null&&!loose)continue;
  if(self&&[home,target,loose].some(p=>p&&(inside(resolve(self),p)||inside(p,resolve(self))))){kept.push({repo,reason:'Warp Speed source'});continue;}
  if(open.has(repo)){kept.push({repo,reason:'Open PRs'});continue;}
  if(contributing.has(repo)){kept.push({repo,reason:'Opens new PRs'});continue;}
  if(link&&!loose&&!(await readdir(target).catch(()=>[null])).length)continue;
  if(busy(repo,home)||loose&&busy(repo,loose)){kept.push({repo,reason:'Agent working'});continue;}
  let count;try{count=await openOnGitHub(repo);}catch{count=null;}
  if(count!==0){kept.push({repo,reason:count?'Open PRs on GitHub':'Open PRs could not be verified'});continue;}
  try{
   let freed=0;
   for(const path of [link?target:link===false?home:null,loose].filter(Boolean)){
    freed+=await bytes(path,exec).catch(()=>0);await removeOwnedTree(path,{exec});forget.push(path);
   }
   if(link)await mkdir(target,{recursive:true});
   else if(external?.connected&&!core(repo)){
    const dest=worktreeHome(external.root,repo);await mkdir(dest,{recursive:true});
    await mkdir(join(home,'..'),{recursive:true});await symlink(dest,home,'dir');
    placements[repo]={location:'external',home,path:dest};
   }
   removed.push({repo,freed,external:Boolean(link||placements[repo]),clearWorkspace:Boolean(configured&&(loose||inside(resolve(configured),home)))});
  }catch(e){kept.push({repo,reason:String(e.stderr||e.message).trim().split('\n').pop()});}
 }
 return {removed,kept,placements,forget};
}

// Rebuildable ignored dependencies can be freed even when the repository still has open PRs.
export async function findBuildCaches({workspaces={},worktrees,exec,busy=()=>false}){
 const offers=[];let managed;try{managed=await realpath(worktrees);}catch{return {offers};}
 await parallel(Object.entries(workspaces),async([repo,configured])=>{
  const home=worktreeHome(managed,repo);let checkout;try{checkout=await realpath(configured);if(checkout!==join(home,'checkout')||(await lstat(configured)).isSymbolicLink())return;}catch{return;}
  const git=(path,args)=>exec('git',['--no-optional-locks','-C',path,...args],{timeout:60000,maxBuffer:8*1024*1024}).then(r=>r.stdout.trim());
  try{
   const urls=await Promise.all(['upstream','origin'].map(r=>git(checkout,['remote','get-url',r]).catch(()=>'')));
   if(!urls.some(u=>canonicalRemote(u)===`https://github.com/${repo.toLowerCase()}`))return;
   const trees=parseWorktrees(await git(checkout,['worktree','list','--porcelain']));
   for(const tree of trees){
    if(tree.bare||tree.locked||tree.prunable||busy(repo,tree.path))continue;
    let path;try{path=await realpath(tree.path);if(!path.startsWith(home+'/')||(await lstat(tree.path)).isSymbolicLink())continue;}catch{continue;}
    const head=await git(path,['rev-parse','HEAD']),refs=signature(await git(path,['show-ref']));
    for(const name of REBUILDABLE){
     const cache=join(path,name);let info;try{info=await lstat(cache);}catch{continue;}
     if(!info.isDirectory()||info.isSymbolicLink()||await git(path,['ls-files','--',name]))continue;
     if(await realpath(cache)!==cache||!await cacheTagMatches(cache,name))continue;
     if(!await git(path,['check-ignore','--',name]).then(()=>true,()=>false))continue;
     const size=await bytes(cache,exec);if(size)offers.push({kind:'cache',repo,path:cache,checkout:path,head,refs,state:'PROJECT_CACHE',title:`Build cache · ${name}`,bytes:size,keep:null,verified:true});
    }
   }
  }catch{} // Unknown local state is kept; other projects can still be cleaned.
 });
 return {offers};
}
