// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import {stat} from 'node:fs/promises';
import {basename,join} from 'node:path';

// Read-only view of local worktrees checked out on a tracked PR's branch.
// It reports what git shows (unpushed commits, uncommitted files, times); it never infers agent stages.
export function parseWorktrees(porcelain,{includeDetached=false}={}){
 const list=[];let current=null;
 for(const line of String(porcelain).split('\n')){
  if(line.startsWith('worktree ')){current={path:line.slice(9),branch:null,head:null,prunable:false};list.push(current);}
  else if(!current)continue;
  else if(line.startsWith('HEAD '))current.head=line.slice(5);
  else if(line.startsWith('branch refs/heads/'))current.branch=line.slice(18);
  else if(line.startsWith('prunable'))current.prunable=true;
 }
 return list.filter(w=>!w.prunable&&(w.branch||includeDetached&&w.head));
}

// A checkout named for the PR (pr-<n> or pr-<n>-...), whatever branch a later run checked out in it.
export function prNamedCheckout(tree,pr){
 if(!Number.isSafeInteger(pr.number))return false;
 const name=basename(tree.path),stem=`pr-${pr.number}`;
 return name===stem||name.startsWith(`${stem}-`);
}
export function prWorktree(tree,pr){
 if(tree.branch)return tree.branch===pr.headRefName;
 return prNamedCheckout(tree,pr);
}

export function parseShortstat(text){
 const n=re=>Number(String(text).match(re)?.[1]||0);
 return {files:n(/(\d+) files? changed/),additions:n(/(\d+) insertions?\(\+\)/),deletions:n(/(\d+) deletions?\(-\)/)};
}

// Changes not yet on the PR head: unpushed commits plus uncommitted edits, measured against the pushed head.
// Falls back to uncommitted edits only when the pushed head is not in the local object store.
async function localDiff(git,prHead){
 const base=prHead&&await git(['cat-file','-e',`${prHead}^{commit}`]).then(()=>prHead,()=>null);
 try{return {...parseShortstat(await git(['diff','--shortstat',base||'HEAD'])),against:base?'pushed head':'last commit'};}catch{return null;}
}

export async function worktreeActivity({path,prHead,exec}){
 const git=args=>exec('git',['--no-optional-locks','-C',path,...args],{timeout:8000,maxBuffer:1024*1024}).then(r=>r.stdout.trim());
 const [log,status]=await Promise.all([git(['log','-1','--format=%H%x00%ct%x00%s']),exec('git',['--no-optional-locks','-C',path,'status','--porcelain'],{timeout:8000,maxBuffer:1024*1024}).then(r=>r.stdout.replace(/\n+$/,''))]);
 const [head,time,subject]=log.split('\0');
 let ahead=null;
 if(prHead&&prHead!==head){try{ahead=Number(await git(['rev-list','--count',`${prHead}..HEAD`]));}catch{ahead=null;}}
 else if(prHead)ahead=0;
 // Receipts and runtime state that agents write into the worktree are not PR work.
 const dirtyFiles=status?status.split('\n').map(l=>l.slice(3).replace(/^.* -> /,'').replace(/^"|"$/g,'')).filter(f=>f&&!/^(?:\.warpspeed[^/]*|\.codex\/runtime)(?:\/|$)/.test(f)):[];
 let changedAt=0;
 for(const file of dirtyFiles.slice(0,60)){try{changedAt=Math.max(changedAt,(await stat(join(path,file))).mtimeMs);}catch{}}
 const committedAt=Number(time)*1000||0;
 const diff=ahead||dirtyFiles.length?await localDiff(git,prHead):{files:0,additions:0,deletions:0,against:'pushed head'};
 return {path,head,diff,subject:subject||'',committedAt:committedAt?new Date(committedAt).toISOString():null,ahead,dirty:dirtyFiles.length,changedAt:changedAt?new Date(changedAt).toISOString():null,lastActivityAt:new Date(Math.max(committedAt,changedAt)||0).toISOString()};
}

// One Live refresh can span dozens of repositories and multiple worktrees per
// PR. Share a small read budget across all of them, independent of agent slots.
export async function localActivity({prs,checkoutFor,exec:run}){
 const pending=[];
 let free=2;
 const exec=async(...args)=>{
  if(free)free--;
  else await new Promise(resolve=>pending.push(resolve));
  try{return await run(...args);}
  finally{if(pending.length)pending.shift()();else free++;}
 };
 const byRepo=new Map();
 for(const pr of prs)if(pr.state==='OPEN'&&pr.headRefName){if(!byRepo.has(pr.repo))byRepo.set(pr.repo,[]);byRepo.get(pr.repo).push(pr);}
 const perRepo=await Promise.all([...byRepo].map(async([repo,list])=>{
  let worktrees;
  try{
   const checkout=await checkoutFor(repo);if(!checkout)return [];
   worktrees=parseWorktrees((await exec('git',['-C',checkout,'worktree','list','--porcelain'],{timeout:8000,maxBuffer:2*1024*1024})).stdout,{includeDetached:true});
  }catch{return [];}
  const pairs=list.flatMap(pr=>worktrees.filter(w=>prWorktree(w,pr)).map(w=>[pr,w]));
  const found=await Promise.all(pairs.map(async ([pr,w])=>{
   try{
    if(!w.branch&&w.head!==pr.headRefOid)await exec('git',['-C',w.path,'merge-base','--is-ancestor',pr.headRefOid,w.head],{timeout:8000});
    return {prId:pr.id,...await worktreeActivity({path:w.path,prHead:pr.headRefOid,exec})};
   }catch{return null;}
  }));
  return found.filter(Boolean);
 }));
 return perRepo.flat();
}
