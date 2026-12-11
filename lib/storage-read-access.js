// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import {chmod,lstat,readdir} from 'node:fs/promises';
import {join,relative,resolve} from 'node:path';

const owned=info=>typeof process.getuid==='function'&&info.uid===process.getuid();
const permissionError=e=>/permission denied|operation not permitted|EACCES|EPERM/i.test(String(e.stderr||e.message||e));
const needed=info=>info.isDirectory()?0o500:info.isFile()?0o400:0;

async function apply(move,restore=false){
 const entries=restore?[...(move.readPermissions||[])].reverse():move.readPermissions||[];
 for(const entry of entries)for(const root of [move.source,move.stage]){
  const path=resolve(root,entry.path);
  if(path!==resolve(root)&&!path.startsWith(resolve(root)+'/'))throw Error('Invalid storage permission checkpoint.');
  let info;try{info=await lstat(path);}catch(e){if(e.code==='ENOENT')continue;throw e;}
  if(info.isSymbolicLink()||!owned(info)||!needed(info))continue;
  await chmod(path,restore?entry.mode:(info.mode&0o7777)|needed(info));
 }
}

// Some regression tests intentionally leave mode-000 fixtures behind. Journal
// owner-only read/search access before changing it, and never follow symlinks.
async function allowRead(move,checkpoint){
 const entries=move.readPermissions||=[],known=new Set(entries.map(e=>e.path));
 const walk=async path=>{
  const info=await lstat(path),bits=needed(info);
  if(info.isSymbolicLink()||!bits)return;
  if(owned(info)&&(info.mode&bits)!==bits){
   const name=relative(move.source,path);
   if(!known.has(name)){entries.push({path:name,mode:info.mode&0o7777});known.add(name);}
   if(info.isDirectory()){await checkpoint(move);await chmod(path,(info.mode&0o7777)|bits);}
  }
  if(info.isDirectory())for(const item of await readdir(path))await walk(join(path,item));
 };
 await walk(move.source);
 if(!entries.length){delete move.readPermissions;return false;}
 await checkpoint(move);await apply(move);return true;
}

export const restoreStorageReadAccess=move=>apply(move,true);

export async function withStorageReadAccess(move,{checkpoint},work){
 try{
  await apply(move);
  try{return await work();}
  catch(e){if(!permissionError(e)||!await allowRead(move,checkpoint))throw e;return await work();}
 }finally{await restoreStorageReadAccess(move);}
}
