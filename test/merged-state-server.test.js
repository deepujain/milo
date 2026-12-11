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

test('a cached evidence response cannot reopen a PR after a newer refresh observed its merge',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'ws-merged-api-')),data=join(dir,'data'),bin=join(dir,'bin'),control=join(dir,'merged');
 await mkdir(data);await mkdir(bin);
 const pr={id:'p',repo:'o/r',number:7,url:'https://github.com/o/r/pull/7',state:'OPEN',headRefName:'fix',headRefOid:'a'.repeat(40),baseRefName:'main',updatedAt:'2026-11-27T17:00:00Z',statusCheckRollup:[]};
 await writeFile(join(data,'state.json'),JSON.stringify({projects:[],prs:[pr],settings:{worktreeRoot:dir}}));
 await writeFile(join(bin,'gh'),`#!/usr/bin/env node
const fs=require('node:fs'),a=process.argv.slice(2),merged=fs.existsSync(${JSON.stringify(control)}),pr=${JSON.stringify(pr)};
if(a[0]==='pr'&&a[1]==='view')console.log(JSON.stringify({...pr,state:merged?'MERGED':'OPEN',mergedAt:merged?'2026-11-27T18:01:10Z':null,closedAt:merged?'2026-11-27T18:01:10Z':null,updatedAt:merged?'2026-11-27T18:01:10Z':pr.updatedAt,comments:[],files:[],reviews:[],labels:[]}));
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
 const request=async(path,post=false)=>{const r=await fetch(`http://127.0.0.1:${port}${path}`,post?{method:'POST',headers:{'content-type':'application/json'},body:'{}'}:{});assert.equal(r.status,200,await (r.ok?Promise.resolve(''):r.text()));return r.json();};
 try{
  for(let i=0;i<500&&!output.includes('Warp Speed is ready');i++)await sleep(20);assert.match(output,/Warp Speed is ready/);
  assert.equal((await request('/api/prs/p/evidence')).state,'OPEN');
  await writeFile(control,'merged');await request('/api/refresh',true);
  assert.equal((await request('/api/state')).prs[0].state,'MERGED');
  for(let i=0;i<3;i++){const cached=await request('/api/prs/p/evidence');assert.equal(cached.state,'MERGED');assert.equal(cached.mergedAt,'2026-11-27T18:01:10Z');}
  const saved=(await request('/api/state')).prs[0];assert.equal(saved.state,'MERGED');assert.equal(saved.summary.stage,'landed');
 }finally{child.kill('SIGTERM');await new Promise(r=>child.once('close',r));await rm(dir,{recursive:true,force:true});}
});
