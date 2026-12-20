// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import {lstat,mkdir,realpath,readFile} from 'node:fs/promises';
import {join,basename,dirname} from 'node:path';
import {availableDisk,DISK_RESERVE_BYTES} from './disk-admission.js';
import {canonicalRemote} from './checkouts.js';

// Resolve the project mount first. Only cache downloads and content-addressed
// build products. Virtual environments and installed dependencies stay local.
export const cacheNames={npm_config_cache:'npm',PIP_CACHE_DIR:'pip',UV_CACHE_DIR:'uv',GOCACHE:'go-build',GOMODCACHE:'go-mod',GOPATH:'go-path'};
async function privateDir(parent,name){
 const path=join(parent,name);
 try{await mkdir(path,{mode:0o700});}catch(e){if(e.code!=='EEXIST')throw e;}
 if(!(await lstat(path)).isDirectory()||await realpath(path)!==path)throw Error('Unsafe worker cache path.');
 return path;
}
// A timed-out external checkout can spend the entire next attempt unpacking
// Go modules again. Isolate disposable caches by repository on the host.
// Source, binaries, logs and worktrees stay on the configured volume.
async function recoveryCache({host,repo,existingOnly=false,free=availableDisk}){
 if(!host||!repo||!/^[-\w.]+\/[-\w.]+$/.test(repo)||repo.split('/').some(s=>s==='.'||s==='..'))return;
 let path=await realpath(host);
 // Leave room for the configured floor and compilation scratch.
 if(!(await free([path])>=DISK_RESERVE_BYTES+16*2**30))return;
 const parts=['.ws-tmp','go-recovery',...repo.toLowerCase().split('/')];
 // After a move back to internal storage the prepared cache is still valid.
 if(existingOnly&&!await lstat(join(path,...parts)).catch(()=>null))return;
 for(const part of parts)path=await privateDir(path,part);
 return path;
}
export async function cacheEnv(home,env={},recovery={}){
 const root=await privateDir(await realpath(home),'.ws-cache'),out={};
 const go=await recoveryCache(recovery).catch(()=>null);
 // Go stores checksum-db state under GOPATH even with GOMODCACHE set.
 // Keep verification on and make the database writable inside the sandbox.
 if(go){
  if(!env.GOLANGCI_LINT_CACHE)out.GOLANGCI_LINT_CACHE=await privateDir(go,'lint');
  if(!env.GOTMPDIR)out.GOTMPDIR=await privateDir(go,'tmp');
 }
 for(const [key,name] of Object.entries(cacheNames)){
  if(env[key])continue;
  const target=go&&name.startsWith('go-')?go:root;
  out[key]=await privateDir(target,name);
 }
 return out;
}

// A local package clone is only a warm start. Never infer test success from it.
export async function compatibleInstall(from,to){
 const manifest=async (root,name)=>{
  const p=join(root,name),s=await lstat(p).catch(e=>{if(e.code!=='ENOENT')throw e;});
  if(!s)return null;
  if(!s.isFile()||s.size>16*1024*1024)throw Error('Unsafe dependency manifest.');
  return readFile(p);
 };
 let locked=false;
 for(const name of ['package.json','package-lock.json','npm-shrinkwrap.json','yarn.lock','pnpm-lock.yaml','bun.lock','bun.lockb']){
  const [a,b]=await Promise.all([manifest(from,name),manifest(to,name)]);
  if(!a&&!b&&name!=='package.json')continue;
  if(!a?.length||!b||!a.equals(b))return false;
  if(name!=='package.json')locked=true;
 }
 return locked;
}
export async function safeModulePair(from,to,a,b){
 // Do not follow a scoped package or a parent symlink to an unrelated tree.
 const inside=async(root,path)=>{
  const rel=path.slice(root.length+1);
  if(!path.startsWith(root+'/')||rel.split('/').some(k=>!k||k==='..'||k==='.'))return false;
  for(const part of rel.split('/')){
   root=join(root,part);
   const stat=await lstat(root).catch(e=>{if(e.code!=='ENOENT')throw e;});
   if(stat&&!stat.isDirectory())return false;
  }
  return true;
 };
 return await inside(from,a)&&await inside(to,b)&&!(await lstat(b).catch(e=>{if(e.code!=='ENOENT')throw e;}));
}

// Only inspect the deterministic project path or an exact saved numbered
// sibling. A checkpoint is a hint, never a grant to open an arbitrary path.
export async function workspaceReceipt({home,repo,task,exec,saved}){
 const root=await realpath(home),stem=basename(task.path);
 if(await realpath(dirname(task.path))!==root||!/^(pr|issue)-[1-9]\d*(?:-\d+)?$/.test(stem))return null;
 const name=saved?.name||stem;
 if(name!==stem&&(!name.startsWith(stem+'-')||!/^\d+$/.test(name.slice(stem.length+1))))return null;
 const path=join(root,name);
 if(!(await lstat(path)).isDirectory()||await realpath(path)!==path)return null;
 const meta=await lstat(join(path,'.git'));
 if(!meta.isFile()&&!meta.isDirectory())return null;
 const git=async(...args)=>(await exec('git',['-C',path,...args],{timeout:5000,maxBuffer:8192})).stdout.trim();
 for(const remote of ['upstream','origin']){
  if(canonicalRemote(await git('remote','get-url',remote).catch(()=>''))!=='https://github.com/'+repo.toLowerCase())continue;
  const [head,branch]=await git('rev-parse','HEAD','--abbrev-ref','HEAD').then(s=>s.split('\n'));
  if(!/^[0-9a-f]{40,64}$/.test(head)||!branch)return null;
  if(saved&&(saved.repo!==repo||saved.label!==task.label||saved.head!==head||saved.branch!==branch))return null;
  return {repo,label:task.label,name,head,branch};
 }
 return null;
}

// A bad checkout or an unrelated folder can contain the only copy of work.
// Preserve it and choose a free sibling in the same project instead.
export async function selectWorkspace({home,repo,task,exec}){
 const stem=basename(task.path);
 if(!/^(?:pr|issue)-[1-9]\d*$/.test(stem)||dirname(task.path)!==home)return;
 for(let i=1;i<=30;i++){
  const path=join(home,stem+(i===1?'':'-'+i));
  const entry=await lstat(path).catch(e=>{if(e.code!=='ENOENT')throw e;});
  if(!entry){task.path=path;return;}
  if(!entry.isDirectory())continue;
  const tree=await workspaceReceipt({home,repo,task:{...task,path},exec}).catch(()=>null);
  if(tree&&(!stem.startsWith('issue-')||tree.branch!=='HEAD')){task.path=path;return tree;}
 }
 throw Error('No safe workspace available for '+task.label+'. Existing folders were preserved.');
}
