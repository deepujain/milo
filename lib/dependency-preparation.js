// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import {lstat,readdir,realpath} from 'node:fs/promises';
import {resolve,dirname,sep} from 'node:path';
import {cleanDiagnostic} from './agent-runtime.js';

const starts=new Map();
export function needsDependencyPreparation(pr,runs=[]){
 // A host fetch can fail before a model ever inspects dependencies. Such a
 // retry must not erase the last actual repair's dependency diagnosis.
 const last=runs.find(r=>r.status!=='running'&&(r.prId===pr.id||r.prIds?.includes(pr.id))&&['goal','repair'].includes(r.action)&&
  !(r.status==='failed'&&!r.agentStartedAt&&!r.prNext?.[pr.number]&&/^Command failed: git\b[^\n]*\bfetch\b/.test(r.error||'')));
 const text=[last?.error,last?.goal?.end?.reason,last?.prNext?.[pr.number]?.reason].filter(Boolean).join('\n');
 return /source markers|dependency preflight|(?:missing|incomplete|uninitialized)[^\n]*(?:submodule|third_party)|(?:submodule|third_party)[^\n]*(?:missing|incomplete|uninitialized)/i.test(text);
}

// Recover only empty pinned dependencies. Existing files, archive-based sources,
// symlinks and dirty submodules belong to the worker and are never overwritten.
export async function prepareDependencies({directory,exec,env={},onProgress=()=>{}}){
 const path=await realpath(directory);
 if(starts.has(path))return starts.get(path);
 const work=(async()=>{
  const git=async args=>(await exec('git',['-C',path,...args],{env:{...process.env,...env},timeout:15*60000,maxBuffer:8*1024*1024})).stdout;
  const entries=(await git(['ls-files','--stage','-z'])).split('\0');
  const missing=[],preserved=[];
  for(const entry of entries){
   const match=/^160000 ([a-f0-9]{40,64}) 0\t(.+)$/.exec(entry);if(!match)continue;
   const name=match[2],target=resolve(path,name);
   if(!target.startsWith(path+sep))throw Error('A dependency path escapes the checkout.');
   try{
    const actual=await realpath(target);
    if(actual!==target){preserved.push(name);continue;}
    const info=await lstat(target);
    if(!info.isDirectory()||(await readdir(target)).length){preserved.push(name);continue;}
   }catch(error){
    if(error.code!=='ENOENT')throw error;
    let parent=dirname(target),actual;
    for(;;){try{actual=await realpath(parent);break;}catch(e){if(e.code!=='ENOENT')throw e;parent=dirname(parent);}}
    if(actual!==parent){preserved.push(name);continue;}
   }
   missing.push(name);
  }
  if(!missing.length)return {path,initialized:[],preserved};
  onProgress(`Preparing ${missing.length} empty pinned Git dependencies in ${path}. Existing dependency sources are preserved.`);
  try{
   await git(['submodule','update','--init','--recursive','--jobs','2','--',...missing]);
   return {path,initialized:missing,preserved};
  }catch(error){return {path,initialized:[],preserved,pending:missing,error:cleanDiagnostic(error.stderr||error.message).slice(-2000)};}
 })();
 starts.set(path,work);
 try{return await work;}finally{if(starts.get(path)===work)starts.delete(path);}
}
