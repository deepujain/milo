// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import {readFile,writeFile,readdir,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {removeOwnedTree} from './remove-tree.js';
export const SOURCE_REMOVED='warpspeed-source-removed.json';
export async function sourceRemoved(path){
 try{return JSON.parse(await readFile(join(path,'.git',SOURCE_REMOVED),'utf8'));}catch(e){if(e.code==='ENOENT'||e.code==='ENOTDIR')return null;throw e;}
}
// The index, objects, branches, hooks and reflogs stay in place. Only a clean working copy is released.
export async function releaseSources({path,head,exec,busy=()=>false}){
 const git=args=>exec('git',['--no-optional-locks','-C',path,...args],{timeout:60000}).then(r=>r.stdout.trim());
 if(await git(['rev-parse','HEAD'])!==head||await git(['status','--porcelain','--untracked-files=normal']))throw Error('Local source changed during cleanup. Kept it.');
 if(busy())throw Error('An agent is using this project.');
 await writeFile(join(path,'.git',SOURCE_REMOVED),JSON.stringify({version:1,head,at:new Date().toISOString()}),{flag:'wx'});
 for(const name of await readdir(path))if(name!=='.git')await removeOwnedTree(join(path,name),{exec});
}
// Recreate only absent indexed files. checkout-index without --force never overwrites a file added by the user.
const restoring=new Map();
export async function restoreSources(path,exec,onProgress=()=>{}){
 if(restoring.has(path))return restoring.get(path);
 const task=(async()=>{
  const saved=await sourceRemoved(path);if(!saved)return false;
  if(saved.version!==1)throw Error('Unknown saved checkout format. Kept its Git history.');
  onProgress('Restoring project files from saved Git history…');
  const git=args=>exec('git',['-C',path,...args],{timeout:120000,maxBuffer:32*1024*1024}).then(r=>r.stdout);
  const missing=(await git(['ls-files','--deleted','-z'])).split('\0').filter(Boolean);
  for(let i=0;i<missing.length;i+=100)await git(['checkout-index','--',...missing.slice(i,i+100)]);
  await rm(join(path,'.git',SOURCE_REMOVED));return true;
 })();restoring.set(path,task);
 try{return await task;}finally{restoring.delete(path);}
}
