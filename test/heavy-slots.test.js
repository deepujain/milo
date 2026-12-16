// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {once} from 'node:events';
import {setTimeout as sleep} from 'node:timers/promises';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {localCommands,registerCommand} from '../lib/heavy-slots.js';
import {githubAgentArgs} from '../lib/agent-runtime.js';

async function rig(t){
 const pool=localCommands(),server=createServer((req,res)=>{
  if(req.headers['x-warp-ticket']!=='fixture'){res.writeHead(403);res.end();return;}
  pool.register(req.headers['x-warp-run'],res,req.headers['x-warp-check']);
 });
 server.listen(0,'127.0.0.1');
 t.after(()=>{server.closeAllConnections();server.close();});
 await once(server,'listening');
 const env={WARPSPEED_POOL_PORT:String(server.address().port),WARPSPEED_RUN:'run',WARPSPEED_POOL_TICKET:'fixture'};
 return {pool,env};
}
async function until(check,timeout=3000){
 const end=Date.now()+timeout;
 while(Date.now()<end){if(check())return;await sleep(20);}
 assert.fail('Command registry did not reach expected state');
}

test('all 13 admitted workers start independent checks immediately and cancellation stays local',{timeout:5000},async t=>{
 const {pool,env}=await rig(t),lost=[];
 const get=(run,key='same')=>registerCommand({...env,WARPSPEED_RUN:String(run)},()=>lost.push(run),key);
 const clock=pool.track('0');
 const done=await Promise.all(Array.from({length:13},(_,i)=>get(i)));
 assert.deepEqual(pool.status(),{busy:13,runningRuns:13});
 assert.equal(clock.read().building,true);
 await assert.rejects(get(0),/already running/);
 const other=await get(0,'other');
 assert.deepEqual(pool.status(),{busy:14,runningRuns:13});
 other();await until(()=>pool.status().busy===13);
 assert.equal(clock.read().building,true);
 pool.cancel('0');await until(()=>lost.length===1);
 assert.deepEqual(lost,[0]);assert.equal(pool.status().busy,12);
 assert.equal(clock.read().building,false);assert.ok(clock.read().lastBuild>0);
 clock.close();
 for(const release of done.slice(1))release();
 await until(()=>!pool.status().busy);
 (await get(0))();await until(()=>!pool.status().busy);
 await assert.rejects(registerCommand({...env,WARPSPEED_POOL_TICKET:'bad'},()=>{}),/refused/);
});

test('real bounded commands run alongside other commands and nested tools inherit build defaults',async t=>{
 const {pool,env}=await rig(t),dir=await mkdtemp(join(tmpdir(),'ws-build-'));
 t.after(()=>rm(dir,{recursive:true,force:true}));
 const shim=resolve('scripts/agent-shim.mjs'),bound=resolve('library/scripts/run-bounded.sh');
 const runner=join(dir,'runner'),fake=join(dir,'pytest');
 await writeFile(runner,`#!/bin/sh\nexec "${process.execPath}" "${shim}" warpspeed-bound "$@"\n`,{mode:0o755});
 await writeFile(fake,'#!/bin/sh\necho tested "$CARGO_BUILD_JOBS" "$CMAKE_BUILD_PARALLEL_LEVEL" "$MAX_JOBS" "$UV_CONCURRENT_BUILDS"\n',{mode:0o755});
 const keys=JSON.parse(githubAgentArgs(false).find(x=>x.startsWith('shell_environment_policy.include_only=')).split('=')[1]);
 const vars={...env,PATH:dir+':'+process.env.PATH,WARPSPEED_MANIFEST:join(dir,'log'),WARPSPEED_SHIMS:join(dir,'shims'),WARPSPEED_RUN_BOUNDED:bound,WARPSPEED_HEAVY_RUNNER:runner,WARPSPEED_BOUND_MINUTES:'1',WARPSPEED_TURN_DEADLINE_MS:String(Date.now()+3600000)};
 for(const k of [...Object.keys(vars),'ZDOTDIR'])assert.ok(keys.includes(k),k);
 const exec=(file,args)=>promisify(execFile)(file,args,{env:vars,timeout:20000});
 const release=await registerCommand(env,()=>{});
 vars.MAX_JOBS='2';
 const nested=await exec(bound,['5s',process.execPath,shim,'pytest','test.py']);
 assert.match(nested.stdout,/tested 1 1 2 1/);
 assert.match((await exec(process.execPath,[shim,'pytest','--version'])).stdout,/tested/);
 await until(()=>pool.status().busy===1);
 release();
 await until(()=>pool.status().busy===0);
 await assert.rejects(exec(bound,['5s','/bin/sh','-c','exit 42']),e=>e.code===42);
 vars.WARPSPEED_TURN_DEADLINE_MS=String(Date.now()+120000);
 await assert.rejects(exec(bound,['5s','/bin/sh','-c','exit 42']),e=>e.code===75&&/turn is ending/.test(e.stderr));
 await until(()=>pool.status().busy===0);
});
