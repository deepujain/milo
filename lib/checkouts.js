// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import {defaultCheckoutRoots,fillProfile} from './profile.js';
import {mkdir,realpath,readdir,stat,readFile} from 'node:fs/promises';
import {join,dirname} from 'node:path';
import {homedir} from 'node:os';
import {CHECKOUT} from './stray-copies.js';
import {restoreSources} from './checkout-storage.js';
export function canonicalRemote(value){return String(value).trim().replace(/\/$/,'').replace(/\.git$/,'').replace(/^git@github\.com:/,'https://github.com/').toLowerCase();}
// Linked worktrees (from `git worktree list --porcelain`) checked out on one of the given branch names.
export function savedWorktrees(porcelain,branches){
  const out=[];
  for(const block of String(porcelain||'').split(/\n\s*\n/)){
    const path=/^worktree (.+)$/m.exec(block)?.[1],branch=/^branch refs\/heads\/(.+)$/m.exec(block)?.[1];
    if(path&&branch&&branches.has(branch))out.push(path);
  }
  return out;
}
const defaultRoots=you=>[...new Set([you?.checkouts,...(you?.searchRoots||defaultCheckoutRoots())].filter(Boolean))];
// Bounded discovery includes .git files (linked worktrees), not just .git directories.
async function candidates(roots){
 const found=[],seen=new Set();
 async function walk(path,depth){
  if(depth>4||seen.size>=3000)return;
  let canonical;try{canonical=await realpath(path);}catch{return;}
  if(seen.has(canonical))return;seen.add(canonical);
  try{await stat(join(canonical,'.git'));found.push(canonical);return;}catch{}
  let entries;try{entries=await readdir(canonical,{withFileTypes:true});}catch{return;}
  for(const e of entries.sort((a,b)=>a.name.localeCompare(b.name)))if(e.isDirectory()&&!e.name.startsWith('.')&&!['node_modules','vendor','dist','build','__pycache__'].includes(e.name))await walk(join(canonical,e.name),depth+1);
 }
 for(const root of roots)await walk(root,0);
 return found;
}
// A saved checkout that no longer exists (deleted by cleanup) falls back to discovery or a fresh clone. An explicit
// override, or a saved folder that exists but points at another repository, still stops the run.
// A fresh clone goes to <worktrees>/<owner>/<repo>/checkout, next to that project's PR and issue worktrees; one Warp Speed
// cloned before into its own data folder is still reused.
const clones=new Map(),CLONE_MS=30*60000;
export async function resolveCheckout({repo,configured,saved=false,managedOnly=false,dataDir,worktrees='',exec,adapter,you=null,searchRoots=defaultRoots(you),onProgress=()=>{}}){
 if(!/^[\w.-]+\/[\w.-]+$/.test(repo))throw new Error('Invalid project repository.');
 async function verify(path){
  let directory;try{directory=await realpath(path);}catch{return null;}
  for(const remote of ['upstream','origin']){
   let value;try{value=(await exec('git',['-C',directory,'remote','get-url',remote])).stdout;}catch{continue;}
   if(canonicalRemote(value)===`https://github.com/${repo.toLowerCase()}`){await restoreSources(directory,exec,onProgress);return {directory,remote};}
  }
  return null;
 }
 if(configured){
  const result=await verify(configured);if(result)return result;
  const gone=await stat(configured).then(()=>false,()=>true);
  if(!saved||!gone)throw new Error(`Configured checkout is unavailable or has no origin/upstream matching ${repo}. Update Run settings.`);
  onProgress(`The saved checkout ${configured} no longer exists. Finding or preparing another checkout of ${repo}…`);
 }
 onProgress(`Looking for an existing checkout or worktree for ${repo}…`);
 let hint;try{if(!managedOnly)hint=/Local checkout:\s*`([^`]+)`/i.exec(fillProfile(await readFile(adapter,'utf8'),you))?.[1];}catch{}
 if(hint?.includes('{{you.'))hint=null;
 if(hint){const result=await verify(hint.replace(/^~(?=\/)/,homedir()));if(result){onProgress(`Using existing checkout: ${result.directory}`);return result;}}
 for(const path of await candidates(managedOnly?[]:searchRoots)){
  const result=await verify(path);if(result){onProgress(`Using existing checkout: ${result.directory}`);return result;}
 }
 const legacy=join(dataDir,'checkouts',repo.toLowerCase().replace('/','--')),managed=worktrees?join(worktreeHome(worktrees,repo),'checkout'):legacy;
 for(const path of new Set(managedOnly?[managed]:[managed,legacy])){const existing=await verify(path);if(existing)return existing;}
 onProgress(`No existing checkout found. Preparing ${repo} locally…`);
 // Runs started together for one repository share a single clone; a second clone into the same path fails.
 let cloning=clones.get(managed);
 if(!cloning){
  // A large repository's first clone onto an external drive takes well over a few minutes.
  cloning=mkdir(dirname(managed),{recursive:true}).then(()=>exec('gh',['repo','clone',repo,managed,'--','--filter=blob:none'],{timeout:CLONE_MS,maxBuffer:4*1024*1024}))
   .catch(e=>{throw e.killed?new Error(`Cloning ${repo} took longer than ${CLONE_MS/60000} minutes and was stopped. Try again; a slow drive or network can need a second attempt.`):e;});
  clones.set(managed,cloning);cloning.then(()=>clones.delete(managed),()=>clones.delete(managed));
 }
 await cloning;
 const result=await verify(managed);if(result)return result;
 throw new Error(`Checkout must have an origin or upstream remote matching ${repo}.`);
}
// The commit and worktree a Launch report says it left unpublished. The caller confirms both with git.
export function savedWorkClaim(text){
  const s=String(text||''),commit=/\bcommit(?:ted)?\s+(?:as\s+)?`?([0-9a-f]{7,40})\b/i.exec(s)?.[1];
  const path=/(\/[^\s`'"()\]]*\/\.worktrees\/[^\s`'"():\]/]+)/.exec(s)?.[1];
  return commit&&path?{commit,path:path.replace(/[.,;]+$/,'')}:null;
}
// Every PR and issue worktree lives at <base>/<owner>/<repo>/pr-N or issue-N, never inside a checkout or Warp Speed.
export function worktreeHome(base,repo){const [owner,name]=String(repo).toLowerCase().split('/');return join(base,owner,name);}
// Interrupted Repair can leave a standalone clone beside linked worktrees. Discover only this PR's folders and
// verify repository identity before the guarded publisher considers their commits.
export const prCheckouts=options=>managedCheckouts(options,'pr');
export const issueCheckouts=options=>managedCheckouts(options,'issue');
async function managedCheckouts({home,repo,number,exec},kind){
 if(!Number.isSafeInteger(number)||number<1)return [];
 let root,entries;try{root=await realpath(home);entries=await readdir(root,{withFileTypes:true});}catch{return [];}
 const stem=`${kind}-${number}`,out=[];
 const matches=name=>name===stem||name.startsWith(stem+'-')&&(kind==='pr'||CHECKOUT.test(name));
 for(const e of entries.filter(e=>e.isDirectory()&&matches(e.name)).slice(0,30)){
  let path;try{path=await realpath(join(root,e.name));await stat(join(path,'.git'));}catch{continue;}
  if(!path.startsWith(root+'/'))continue;
  for(const remote of ['upstream','origin'])try{
   const url=(await exec('git',['-C',path,'remote','get-url',remote],{timeout:10000})).stdout;
   if(canonicalRemote(url)===`https://github.com/${repo.toLowerCase()}`){out.push(path);break;}
  }catch{}
 }
 return out;
}
export function worktreePlan(base,{repo,prs=[],issueUrls=[]}){
  const home=worktreeHome(base,repo);
  return [...prs.map(p=>({label:`PR #${p.number}`,path:join(home,`pr-${p.number}`)})),...issueUrls.map(u=>{const n=String(u).split('/').pop();
   // A catalogue item, given as item/<id>, gets a folder named by its id.
   return /^item\//.test(u)?{label:`item ${n}`,path:join(home,`item-${n.replace(/[^\w.-]+/g,'-')}`)}:{label:`issue #${n}`,path:join(home,`issue-${n}`)};})];
}
