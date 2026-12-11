// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import {parseWorktrees,worktreePR,staleCopy} from './worktree-tidy.js';

/* How much disk each project takes, split three ways: its clone (checkout), worktrees of PRs still being worked on
   (open, or in use by a running agent), and older ones (merged or closed PRs, or made for no PR). Each worktree is
   listed too, with its size and kind: busy, open, copy (an earlier worktree of an open PR), done (merged or closed
   PR) or loose (no PR), and how much of it is build output and caches that a rebuild makes again. */
// Top-level folders that hold build output, installed packages or scratch, never code.
import {CACHE_DIRS} from './build-cache.js';
export {CACHE_DIRS} from './build-cache.js';
// One du pass gives the folder's size and the size of each folder in it.
async function measure(path,exec){
 try{
  const lines=(await exec('du',['-k','-d','1',path],{timeout:600000,maxBuffer:16*1024*1024})).stdout.trim().split('\n').map(l=>{const [k,...rest]=l.split('\t');return [rest.join('\t'),Number(k)*1024||0];});
  const bytes=lines.find(([p])=>p===path)?.[1]||0,cache=lines.filter(([p])=>p!==path&&CACHE_DIRS.has(p.slice(path.length+1))).reduce((n,[,b])=>n+b,0);
  return {bytes,cache};
 }catch{return {bytes:0,cache:0};}
}
export async function diskUsage({workspaces={},prs=[],busy=()=>false,exec,size}){
 const du=async p=>{const r=size?await size(p):await measure(p,exec);return typeof r==='number'?{bytes:r,cache:0}:r;};
 const projects=[];
 for(const [repo,checkout] of Object.entries(workspaces)){
  let trees=[];
  try{trees=parseWorktrees((await exec('git',['--no-optional-locks','-C',checkout,'worktree','list','--porcelain'],{timeout:60000})).stdout);}catch{}
  const theirs=prs.filter(p=>String(p.repo).toLowerCase()===repo.toLowerCase());
  const clone=await du(checkout),row={repo,checkout:clone.bytes,cache:clone.cache,active:0,older:0,activeTrees:0,olderTrees:0,trees:[]};
  for(const t of trees.slice(1)){
   if(t.prunable||t.bare)continue;
   const pr=worktreePR(t,theirs),kind=busy(repo,t.path)?'busy':staleCopy(t,pr,trees)?'copy':pr?.state==='OPEN'?'open':pr?'done':'loose';
   const {bytes,cache}=await du(t.path),group=kind==='busy'||kind==='open'?'active':'older';
   row[group]+=bytes;row[`${group}Trees`]++;row.cache+=cache;
   row.trees.push({path:t.path,name:t.path.split('/').pop(),number:pr?.number||null,kind,bytes,cache});
  }
  row.trees.sort((a,b)=>b.bytes-a.bytes);
  projects.push(row);
 }
 return projects.sort((a,b)=>(b.checkout+b.active+b.older)-(a.checkout+a.active+a.older));
}
