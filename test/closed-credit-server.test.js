// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {spawn} from 'node:child_process';
import net from 'node:net';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));

test('a PyTorch PR read as closed outside a project sync is credited from its live Merged label',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'ws-closed-credit-')),data=join(dir,'data'),bin=join(dir,'bin'),closedAt=new Date(Date.now()-3600000).toISOString();
 await mkdir(data);await mkdir(bin);
 const pr={id:'p',repo:'pytorch/pytorch',number:7,url:'https://github.com/pytorch/pytorch/pull/7',state:'OPEN',headRefName:'fix',headRefOid:'a'.repeat(40),baseRefName:'main',updatedAt:'2026-11-27T17:00:00Z',statusCheckRollup:[],labels:[]};
 await writeFile(join(data,'state.json'),JSON.stringify({projects:[],prs:[pr],settings:{worktreeRoot:dir}}));
 // The PR read carries no labels, as a closure read does; only the labels read sees PyTorch's Merged label.
 await writeFile(join(bin,'gh'),`#!/usr/bin/env node
const a=process.argv.slice(2),pr=${JSON.stringify(pr)};
if(a[0]==='pr'&&a[1]==='view'&&a.at(-1)==='labels')console.log(JSON.stringify({labels:[{name:'Merged'}]}));
else if(a[0]==='pr'&&a[1]==='view')console.log(JSON.stringify({...pr,state:'CLOSED',mergedAt:null,closedAt:${JSON.stringify(closedAt)},updatedAt:${JSON.stringify(closedAt)},comments:[],files:[],reviews:[],labels:[]}));
else if(a[0]==='pr'&&a[1]==='diff')console.log('');
else if(a.includes('graphql'))console.log('{"data":{}}');
else if(a[1]==='user')console.log('{"login":"fixture"}');
else if(a.includes('--slurp'))console.log('[]');
else if(a.some(x=>/runs|jobs|artifacts|reviews/.test(x)))console.log('{"workflow_runs":[],"jobs":[],"artifacts":[]}');
else console.log('{}');
`,{mode:0o755});
 const probe=net.createServer();await new Promise(r=>probe.listen(0,'127.0.0.1',r));const port=probe.address().port;await new Promise(r=>probe.close(r));
 const child=spawn(process.execPath,['server.js'],{cwd:resolve('.'),env:{...process.env,PORT:String(port),WARPSPEED_DATA_DIR:data,WARPSPEED_SETUP:'off',PATH:bin+':'+process.env.PATH},stdio:['ignore','pipe','pipe']});
 let output='';child.stdout.on('data',d=>output+=d);child.stderr.on('data',d=>output+=d);
 const request=async path=>{const r=await fetch(`http://127.0.0.1:${port}${path}`);assert.equal(r.status,200,await (r.ok?Promise.resolve(''):r.text()));return r.json();};
 try{
  for(let i=0;i<500&&!output.includes('Warp Speed is ready');i++)await sleep(20);assert.match(output,/Warp Speed is ready/);
  assert.equal((await request('/api/prs/p/evidence')).state,'CLOSED');
  let saved;for(let i=0;i<100;i++){saved=(await request('/api/state')).prs[0];if(saved.acceptance)break;await sleep(50);}
  assert.equal(saved.acceptance?.kind,'label');assert.equal(saved.creditCheckedFor,closedAt);
 }finally{child.kill('SIGTERM');await new Promise(r=>child.once('close',r));await rm(dir,{recursive:true,force:true});}
});
