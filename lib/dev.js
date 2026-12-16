// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import {watch} from 'node:fs';
import {basename} from 'node:path';

// A busy listener is an admission result, not a crashed server to restart.
export const PORT_IN_USE_EXIT=98;

// Editor swap, backup, and atomic-save files must never trigger a reload.
export function editorTemp(file){
  const name=basename(String(file||''));
  return !name||name.startsWith('.')||name.endsWith('~')||/\.(swp|swo|swx|tmp|bak|orig)$/i.test(name)||/^\d+$/.test(name)||/\.crswap$/.test(name);
}
const ignoredDirs=/(^|[\\/])(\.warpspeed|\.git|test|node_modules|artifacts)([\\/]|$)/;
export function ignoredPath(file){return !file||ignoredDirs.test(file)||editorTemp(file);}

export function busyCount(status){return Math.max(Number(status?.runs)||0,status?.batch?1:0);}

// Storage must finish before a reload, but unrelated agents can keep working
// while it does. Stop starting more storage work so the pending reload can drain.
export function createReloadHold({now=Date.now,leaseMs=30000}={}){
  let reloadUntil=0,drainUntil=0,protectedRuns=false;
  return {
    request(status){
      reloadUntil=now()+leaseMs;
      drainUntil=status.storageBusy||status.storageWarning?0:reloadUntil;
      protectedRuns=status.runs>0;
    },
    pending:()=>now()<reloadUntil,
    protectedRuns:()=>now()<reloadUntil&&protectedRuns,
    // While a protected launch finishes, keep Shepherd and restartable
    // repairs moving. Close admission as soon as the supervisor can reload.
    draining:kind=>now()<drainUntil&&!(kind==='repair'&&protectedRuns),
  };
}

// Watches the frontend directory and reports debounced batches of changed files.
export function watchPublic({dir,onChange,debounceMs=150,watchFn=watch}){
  const changed=new Set();let timer;
  const watcher=watchFn(dir,{recursive:true},(_,file)=>{
    if(!file)return;const rel=String(file).split('\\').join('/');
    // macOS can report the watched directory itself; only real files have an extension here.
    if(ignoredPath(rel)||!/\.[a-z0-9]+$/i.test(rel))return;
    changed.add(rel);clearTimeout(timer);
    timer=setTimeout(()=>{const files=[...changed];changed.clear();onChange(files);},debounceMs);
  });
  watcher.on?.('error',()=>{});
  return {close(){clearTimeout(timer);watcher.close();}};
}

export function reloadEvent(files){return `event: dev-reload\ndata: ${JSON.stringify({files,css:files.length>0&&files.every(f=>f.endsWith('.css'))})}\n\n`;}
