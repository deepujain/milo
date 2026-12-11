// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import {chmod,lstat,readdir} from 'node:fs/promises';
import {dirname,join,resolve} from 'node:path';

// Callers establish that the tree is disposable before entering here. Keep
// deletion out of Node's recursive promise fan-out for large build trees.
export async function removeOwnedTree(path,{exec}){
 path=resolve(path);if(dirname(path)===path)throw Error('Refusing to remove a filesystem root.');
 const remove=()=>exec('rm',['-rf','--',path],{timeout:24*3600000,maxBuffer:4*1024*1024});
 try{await remove();return;}catch(e){if(!/permission denied|operation not permitted/i.test(String(e.stderr||e.message)))throw e;}
 const writable=async dir=>{
  try{
   const info=await lstat(dir);if(!info.isDirectory()||info.isSymbolicLink())return;
   if(typeof process.getuid==='function'&&info.uid===process.getuid())await chmod(dir,info.mode|0o700);
   for(const entry of await readdir(dir,{withFileTypes:true}))if(entry.isDirectory()&&!entry.isSymbolicLink())await writable(join(dir,entry.name));
  }catch(e){if(e.code!=='ENOENT')throw e;}
 };
 await writable(path);await remove();
}
