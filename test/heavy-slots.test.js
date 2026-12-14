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
import {heavySlots,acquireHeavySlot} from '../lib/heavy-slots.js';
import {githubAgentArgs} from '../lib/agent-runtime.js';

async function rig(t,limit){
 const pool=heavySlots(limit),server=createServer((req,res)=>{
  if(req.headers['x-warp-ticket']!=='fixture'){res.writeHead(403);res.end();return;}
  pool.enqueue(req.headers['x-warp-run'],res);
 });
 server.listen(0,'127.0.0.1');
 t.after(()=>{server.closeAllConnections();server.close();});
 await once(server,'listening');
 const env={WARPSPEED_POOL_PORT:String(server.address().port),WARPSPEED_RUN:'run',WARPSPEED_POOL_TICKET:'fixture'};
 return {pool,env};
}
async function until(check){
 for(let i=0;i<150;i++){if(check())return;await sleep(20);}
 assert.fail('Queue did not reach expected state');
}

test('heavy commands share three slots, wait FIFO, and release on disconnect or cancellation',async t=>{
 let limit=3;
 const {pool,env}=await rig(t,()=>limit);
 const acquire=id=>acquireHeavySlot({...env,WARPSPEED_RUN:id},()=>{});
 const releases=await Promise.all(['a','b','c'].map(acquire));
 const fourth=acquire('d');
 await until(()=>pool.status().waiting===1);
 const fifth=acquire('e');
 await until(()=>pool.status().waiting===2);
 assert.equal(pool.status().busy,3);
 limit=2;releases[0]();await until(()=>pool.status().busy===2);
 assert.equal(pool.status().waiting,2);
 pool.cancel('b');const releaseD=await fourth;
 assert.equal(pool.status().waiting,1);
 limit=3;pool.pump();const releaseE=await fifth;
 releases[2]();releaseD();releaseE();
 await until(()=>pool.status().busy===0);
 await assert.rejects(acquireHeavySlot({...env,WARPSPEED_POOL_TICKET:'bad'},()=>{}),/unavailable/);
});

test('real command wrappers queue before the timeout, share a nested slot and leave lightweight commands free',async t=>{
 const {pool,env}=await rig(t,()=>1),dir=await mkdtemp(join(tmpdir(),'ws-build-'));
 t.after(()=>rm(dir,{recursive:true,force:true}));
 const shim=resolve('scripts/agent-shim.mjs'),bound=resolve('library/scripts/run-bounded.sh');
 const runner=join(dir,'runner'),fake=join(dir,'pytest');
 await writeFile(runner,`#!/bin/sh\nexec "${process.execPath}" "${shim}" warpspeed-bound "$@"\n`,{mode:0o755});
 await writeFile(fake,'#!/bin/sh\necho tested\n',{mode:0o755});
 const keys=JSON.parse(githubAgentArgs(false).find(x=>x.startsWith('shell_environment_policy.include_only=')).split('=')[1]);
 const vars={...env,PATH:dir+':'+process.env.PATH,WARPSPEED_MANIFEST:join(dir,'log'),WARPSPEED_SHIMS:join(dir,'shims'),WARPSPEED_RUN_BOUNDED:bound,WARPSPEED_HEAVY_RUNNER:runner,WARPSPEED_BOUND_MINUTES:'1'};
 for(const k of [...Object.keys(vars),'ZDOTDIR'])assert.ok(keys.includes(k),k);
 const exec=(file,args)=>promisify(execFile)(file,args,{env:vars,timeout:8000});
 const release=await acquireHeavySlot(env,()=>{});
 const pending=exec(bound,['5s',process.execPath,shim,'pytest','test.py']);
 await until(()=>pool.status().waiting===1);
 assert.match((await exec(process.execPath,[shim,'pytest','--version'])).stdout,/tested/);
 release();assert.match((await pending).stdout,/tested/);
 await until(()=>pool.status().busy===0);
 await assert.rejects(exec(bound,['5s','/bin/sh','-c','exit 42']),e=>e.code===42);
 await until(()=>pool.status().busy===0);
});
