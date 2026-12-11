// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,readFile,rm,realpath} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {execFile,spawn} from 'node:child_process';
import {promisify} from 'node:util';
import net from 'node:net';

const exec=promisify(execFile),sleep=ms=>new Promise(r=>setTimeout(r,ms));
test('Settings cleanup API scans GitHub, rechecks on delete and updates stored disk totals',async()=>{
 const root=await realpath(await mkdtemp(join(tmpdir(),'ws-storage-api-'))),bin=join(root,'bin'),data=join(root,'data'),checkout=join(root,'checkout'),tree=join(root,'issue-7');
 const idle=join(root,'o','idle','checkout');await mkdir(idle,{recursive:true});
 const env={...process.env,GIT_CONFIG_GLOBAL:'/dev/null',GIT_AUTHOR_NAME:'t',GIT_AUTHOR_EMAIL:'t@t',GIT_COMMITTER_NAME:'t',GIT_COMMITTER_EMAIL:'t@t'};
 const git=(dir,...a)=>exec('git',['-C',dir,...a],{env});
 for(const p of [bin,data,checkout])await mkdir(p);
 await git(checkout,'init','-q','-b','main');await git(checkout,'remote','add','origin','https://github.com/o/r');
 await writeFile(join(checkout,'a'),'a');await git(checkout,'add','a');await git(checkout,'commit','-qm','initial');
 await git(checkout,'worktree','add','-q','-b','issue-7',tree);
 await git(idle,'init','-q','-b','main');await git(idle,'remote','add','origin','https://github.com/o/idle');
 await writeFile(join(idle,'source'),'published');await git(idle,'add','.');await git(idle,'commit','-qm','published');await git(idle,'update-ref','refs/remotes/origin/main','HEAD');
 const control=join(root,'open');
 await writeFile(join(bin,'gh'),`#!/usr/bin/env node
const fs=require('node:fs'),a=process.argv.slice(2);
if(a.includes('o/idle'))console.log('[]');
else if(a[0]==='pr'&&a[1]==='list')console.log(fs.existsSync(${JSON.stringify(control)})?'[{"number":7,"state":"OPEN","headRefName":"issue-7"}]':'[]');
else if(a[1]==='user')console.log('{"login":"fixture"}');
else console.log('{}');
`,{mode:0o755});
 await writeFile(join(data,'state.json'),JSON.stringify({projects:[],prs:[],runs:[],settings:{workspaces:{'o/r':checkout,'o/idle':idle},worktreeRoot:root}}));
 await writeFile(join(data,'disk-usage.json'),JSON.stringify({at:new Date().toISOString(),projects:[{repo:'o/r',checkout:10,active:0,older:100,olderTrees:1,cache:40,trees:[{path:tree,kind:'loose',bytes:100,cache:40}]},{repo:'o/idle',checkout:50,active:0,older:0,cache:0,trees:[]}]}));
 const probe=net.createServer();await new Promise(r=>probe.listen(0,'127.0.0.1',r));const port=probe.address().port;await new Promise(r=>probe.close(r));
 const child=spawn(process.execPath,['server.js'],{cwd:resolve('.'),env:{...env,PORT:String(port),WARPSPEED_DATA_DIR:data,WARPSPEED_SETUP:'off',PATH:bin+':'+process.env.PATH},stdio:['ignore','pipe','pipe']});
 let output='';child.stdout.on('data',d=>output+=d);child.stderr.on('data',d=>output+=d);
 const request=async(path,body)=>{const r=await fetch(`http://127.0.0.1:${port}${path}`,body===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});assert.equal(r.status,200,await (r.ok?Promise.resolve(''):r.text()));return r.json();};
 try{
  for(let i=0;i<500&&!output.includes('Warp Speed is ready');i++)await sleep(20);
  assert.match(output,/Warp Speed is ready/);
  const scan=await request('/api/cleanup');assert.equal(scan.offers.length,2);assert.equal(scan.offers[0].verified,true);assert.ok(scan.checkedAt);
  await writeFile(control,'open');
  const rejected=await request('/api/cleanup',{paths:[tree]});assert.match(rejected.failed[0].error,/open PR/);assert.ok(existsSync(tree));
  assert.equal((await request('/api/cleanup')).offers.length,1,'a new scan excludes the now-open PR');
  await rm(control);await request('/api/cleanup');
  const removed=await request('/api/cleanup',{paths:[tree]});assert.equal(removed.removed.length,1);assert.equal(removed.freed,100);assert.equal(existsSync(tree),false);
  const disk=JSON.parse(await readFile(join(data,'disk-usage.json'),'utf8')).projects[0];
  assert.equal(disk.older,0);assert.equal(disk.cache,0);assert.deepEqual(disk.trees,[]);
  assert.match((await git(checkout,'branch','--list','issue-7')).stdout,/issue-7/);
  const idleScan=await request('/api/cleanup');assert.equal(idleScan.offers.find(o=>o.path===idle).kind,'checkout');
  const idleRemoved=await request('/api/cleanup',{safe:true});assert.equal(idleRemoved.removed[0].kind,'checkout');assert.equal(existsSync(join(idle,'source')),false);assert.equal(existsSync(join(idle,'.git')),true);
  assert.equal(JSON.parse(await readFile(join(data,'disk-usage.json'),'utf8')).projects[1].checkout,idleRemoved.removed[0].retainedBytes);
  assert.equal((await request('/api/state')).settings.workspaces['o/idle'],idle);
 }finally{child.kill('SIGTERM');await new Promise(r=>child.once('close',r));await rm(root,{recursive:true,force:true});}
});
