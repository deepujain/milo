#!/usr/bin/env node
// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import {spawn} from 'node:child_process';
import {watch,readFileSync} from 'node:fs';
import {dirname,join,relative} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {ignoredPath,busyCount,PORT_IN_USE_EXIT} from '../lib/dev.js';

const plural=(n,word)=>`${n} ${word}${n===1?'':'s'}`;
// Node's default four file threads stall every request while a slow external drive holds them.
export const SERVER_THREADPOOL='32';

// Server code that the running process has loaded: server.js, lib/**, and public modules server.js imports.
export function serverFile(file,serverPublic=[]){
  const rel=String(file||'').split('\\').join('/');
  if(ignoredPath(rel)||!/\.(m?js|json)$/.test(rel))return false;
  return rel==='server.js'||rel.startsWith('lib/')||serverPublic.includes(rel);
}

// Each poll requests a reload. The server drains agents after storage is safe.
// An older server can still report busy until its first reload.
export async function checkReloadBusy(port){
  const base=`http://127.0.0.1:${port}/api/dev`;
  const drain=await fetch(`${base}/drain`,{method:'POST',headers:{'Content-Type':'application/json'},body:'{}',signal:AbortSignal.timeout(5000)});
  const r=drain.status===404?await fetch(`${base}/busy`,{signal:AbortSignal.timeout(5000)}):drain;
  if(!r.ok)throw new Error(String(r.status));
  return r.json();
}

// The server re-checks on SIGUSR2 and refuses to exit if protected work is still active.
/* A busy server can miss a check, so one miss keeps the last answer; only a long silence is reported. */
export function createSupervisor({spawnServer,checkBusy,log=console.log,onPortConflict=()=>{},debounceMs=300,pollMs=3000,exitWaitMs=5000,crashDelayMs=1000,crashLimit=5,stableMs=60000,silentPolls=10}){
  let child=null,pending=[],timer=null,attempting=false,stopping=false,lastWaiting=null,crashes=0,missedAt=null,reported=false;
  const alive=()=>Boolean(child&&!child.exited);
  function start(){
    const proc=spawnServer();child=proc;
    const began=Date.now();
    const exited=(code,signal)=>{
      if(proc.exited)return;proc.exited=true;
      if(proc!==child||proc.restarting||stopping)return;
      if(code===PORT_IN_USE_EXIT){
        stopping=true;pending=[];clearTimeout(timer);timer=null;
        log('[dev] Startup stopped because the port is in use. The existing service was left running.');
        onPortConflict();return;
      }
      if(Date.now()-began>=stableMs)crashes=0;
      if(++crashes>crashLimit){log(`[dev] Server exited (${signal||code}). Stopped after ${crashLimit} automatic recovery attempts. Fix the error and save to retry.`);return;}
      const delay=Math.min(30000,crashDelayMs*2**(crashes-1));
      log(`[dev] Server exited (${signal||code}). Recovering in ${(delay/1000).toFixed(1)}s (${crashes} of ${crashLimit}).`);
      pending.push(`recovery after ${signal||code}`);schedule(delay);
    };
    proc.once('exit',exited);
    proc.once('error',error=>exited(error.code||'spawn error',null));
    return proc;
  }
  function waitExit(proc,ms){
    if(proc.exited)return Promise.resolve(true);
    return new Promise(ok=>{const t=setTimeout(()=>ok(false),ms);proc.once('exit',()=>{clearTimeout(t);ok(true);});});
  }
  function schedule(ms){clearTimeout(timer);timer=setTimeout(()=>{timer=null;attempt();},ms);}
  async function attempt(){
    if(stopping||attempting||!pending.length)return;
    attempting=true;
    try{
      if(alive()){
        let status;
        try{status=await checkBusy();}catch{status=null;}
        if(stopping)return;
        if(!status){
          missedAt??=Date.now();
          const elapsed=Date.now()-missedAt;
          if(lastWaiting===null){log('[dev] Restart pending: server did not answer the busy check. Retrying.');lastWaiting='unknown';}
          else if(!reported&&elapsed>=silentPolls*pollMs){
            reported=true;
            log(`[dev] No busy check reply for ${Math.floor(elapsed/1000)}s. Waiting for a safe restart.`);
          }
          return schedule(pollMs);
        }
        missedAt=null;
        if(lastWaiting==='unknown'||!status.busy)reported=false;
        const n=busyCount(status);
        if(status.storageWarning){
          if(lastWaiting!=='storage')log('[dev] Restart pending: waiting for Warp Speed to save its state');
          lastWaiting='storage';return schedule(pollMs);
        }
        if(status.storageBusy){
          if(lastWaiting!=='moving')log('[dev] Restart pending: waiting for storage work to finish; agents can continue');
          lastWaiting='moving';return schedule(pollMs);
        }
        if(status.busy||n){
          if(lastWaiting!==n)log(`[dev] Restart pending: waiting for ${plural(n||1,'run')} to finish`);
          lastWaiting=n;return schedule(pollMs);
        }
        const old=child;old.restarting=true;old.kill('SIGUSR2');
        if(!await waitExit(old,exitWaitMs)){
          old.restarting=false;
          if(lastWaiting!=='refused')log('[dev] Restart pending: server declined to stop because a run is active');
          lastWaiting='refused';return schedule(pollMs);
        }
      }
      if(stopping)return;
      const files=[...new Set(pending)];pending=[];lastWaiting=null;missedAt=null;reported=false;
      start();
      log(`[dev] Restarted server (${files.slice(0,3).join(', ')}${files.length>3?` and ${files.length-3} more`:''})`);
    }finally{attempting=false;if(pending.length&&!stopping&&!timer)schedule(debounceMs);}
  }
  return {
    start,
    get child(){return child;},
    get pending(){return [...pending];},
    change(file){if(stopping)return;crashes=0;pending.push(file);schedule(debounceMs);},
    async stop(signal='SIGTERM'){
      stopping=true;clearTimeout(timer);
      if(alive()){child.kill(signal);await waitExit(child,exitWaitMs+1000);}
    },
  };
}

function main(){
  const root=join(dirname(fileURLToPath(import.meta.url)),'..');
  const port=Number(process.env.PORT||4317);
  // Re-read on every change: server.js may start importing another public module while the supervisor runs.
  const serverImports=()=>{try{return [...new Set([...readFileSync(join(root,'server.js'),'utf8').matchAll(/from\s+'\.\/(public\/[^']+)'/g)].map(m=>m[1]))];}catch{return [];}};
  const serverPublic=serverImports();
  const log=m=>console.log(`${new Date().toTimeString().slice(0,8)} ${m}`);
  const supervisor=createSupervisor({
    log,
    spawnServer:()=>spawn(process.execPath,['server.js'],{cwd:root,env:{UV_THREADPOOL_SIZE:SERVER_THREADPOOL,...process.env,WARPSPEED_DEV:'1'},stdio:'inherit'}),
    checkBusy:()=>checkReloadBusy(port),
    onPortConflict:()=>{for(const w of watchers)w.close();},
  });
  const onFile=base=>(_,file)=>{if(!file)return;const rel=relative(root,join(base,String(file))).split('\\').join('/');if(serverFile(rel,rel.startsWith('public/')?serverImports():[]))supervisor.change(rel);};
  const watchers=[watch(root,onFile(root)),watch(join(root,'lib'),{recursive:true},onFile(join(root,'lib'))),watch(join(root,'public'),onFile(join(root,'public')))];
  for(const w of watchers)w.on('error',e=>console.error('[dev] Watcher error:',e.message));
  log(`[dev] Watching server.js, lib/${serverPublic.length?` and ${plural(serverPublic.length,'public module')} server.js imports`:''}. Frontend changes reload the browser.`);
  supervisor.start();
  let exiting=false;
  const quit=signal=>{if(exiting)return;exiting=true;for(const w of watchers)w.close();supervisor.stop(signal).then(()=>process.exit(0));};
  process.on('SIGINT',()=>quit('SIGINT'));process.on('SIGTERM',()=>quit('SIGTERM'));
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)main();
