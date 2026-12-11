// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,readFile,readdir,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import net from 'node:net';
import {PORT_IN_USE_EXIT} from '../lib/dev.js';

test('a duplicate server exits before changing running agents or storage checkpoints',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'ws-duplicate-')),listener=net.createServer();
 await new Promise(r=>listener.listen(0,'127.0.0.1',r));
 const initial=JSON.stringify({projects:[],prs:[],runs:[{id:'live',status:'running'}],settings:{},storageMoves:{'a/cold':{phase:'copying'}}});
 await writeFile(join(dir,'state.json'),initial);
 const child=spawn(process.execPath,['server.js'],{cwd:resolve('.'),env:{...process.env,PORT:String(listener.address().port),WARPSPEED_SETUP:'off',WARPSPEED_DATA_DIR:dir,PATH:'/usr/bin:/bin'},stdio:['ignore','pipe','pipe']});
 let output='';child.stdout.on('data',b=>output+=b);child.stderr.on('data',b=>output+=b);
 try{
  const [code]=await once(child,'close');assert.equal(code,PORT_IN_USE_EXIT);
  assert.equal(await readFile(join(dir,'state.json'),'utf8'),initial,'the competing process must never open the live store');
  assert.deepEqual(await readdir(dir),['state.json'],'no sidecars or migration files created');
  assert.match(output,/already in use/);
 }finally{
  if(child.exitCode===null&&child.signalCode===null)child.kill('SIGTERM');
  await new Promise(r=>listener.close(r));await rm(dir,{recursive:true,force:true});
 }
});

test('a duplicate dev launcher exits once without retrying or touching the existing service',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'ws-duplicate-dev-')),listener=net.createServer();
 await new Promise(r=>listener.listen(0,'127.0.0.1',r));
 const initial=JSON.stringify({projects:[],prs:[],runs:[{id:'live',status:'running'}],settings:{}});
 await writeFile(join(dir,'state.json'),initial);
 const child=spawn(process.execPath,['scripts/dev.js'],{cwd:resolve('.'),env:{...process.env,PORT:String(listener.address().port),WARPSPEED_SETUP:'off',WARPSPEED_DATA_DIR:dir,PATH:'/usr/bin:/bin'},stdio:['ignore','pipe','pipe']});
 let output='';child.stdout.on('data',b=>output+=b);child.stderr.on('data',b=>output+=b);
 const timeout=setTimeout(()=>child.kill('SIGTERM'),6000);
 try{
  const [code,signal]=await once(child,'close');assert.equal(signal,null,'launcher exits without needing a signal');assert.equal(code,0);
  assert.match(output,/existing service was left running/);assert.doesNotMatch(output,/Recovering|Restarted server/);
  assert.equal((output.match(/did not open its state/g)||[]).length,1);
  assert.equal(listener.listening,true);assert.equal(await readFile(join(dir,'state.json'),'utf8'),initial);
  assert.deepEqual(await readdir(dir),['state.json']);
 }finally{
  clearTimeout(timeout);if(child.exitCode===null&&child.signalCode===null)child.kill('SIGTERM');
  await new Promise(r=>listener.close(r));await rm(dir,{recursive:true,force:true});
 }
});
