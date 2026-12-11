// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, rm, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { spawn } from 'node:child_process';
import net from 'node:net';
const sleep = ms => new Promise(r=>setTimeout(r,ms));

test('merged receipts API: scoped search, validation, shared cache and receipt assets',async()=>{
 const temp=await mkdtemp(join(tmpdir(),'warpspeed-merged-'));
 const bin=join(temp,'bin');await mkdir(bin);
 const tool=`#!/usr/bin/env node
import {appendFileSync} from 'node:fs';
const a=process.argv.slice(2);appendFileSync(process.env.CALL_LOG,JSON.stringify(a)+'\\n');
if(a[0]==='api'&&a[1]==='user'){console.log(JSON.stringify({login:'fixture',name:'Fixture Dev'}));process.exit(0);}
if(a[0]==='api'&&a[1]==='graphql'){
 const q=a.find(x=>x.startsWith('query='));const n=(q.match(/ r\\d+:search/g)||[]).length;
 const data={rateLimit:{remaining:4000,resetAt:'2099-01-01T00:00:00Z',cost:1}};
 for(let i=0;i<n;i++)data['r'+i]={issueCount:1,nodes:[{number:500+i,title:'feat: fixture change '+i,url:'https://github.com/o/r/pull/'+(500+i),mergedAt:new Date(Date.now()-60000).toISOString(),additions:10,deletions:2,changedFiles:1,headRefOid:'abc1234def',mergeCommit:{oid:'fed4321cba'},files:{nodes:[{path:'README.md',additions:10,deletions:2}]},author:{login:'fixture'},commits:{totalCount:1},lastCommit:{nodes:[]},reviews:{totalCount:0,nodes:[]},closingIssuesReferences:{nodes:[]}}]};
 console.log(JSON.stringify({data}));process.exit(0);
}
console.log('[]');
`;
 await writeFile(join(bin,'package.json'),'{"type":"module"}');
 await writeFile(join(bin,'gh'),tool,{mode:0o755});
 const probe=net.createServer();await new Promise(r=>probe.listen(0,'127.0.0.1',r));const port=probe.address().port;await new Promise(r=>probe.close(r));
 const log=join(temp,'calls.jsonl');await writeFile(log,'');
 const child=spawn(process.execPath,['server.js'],{cwd:resolve('.'),env:{...process.env,PORT:String(port),WARPSPEED_SETUP:'off',WARPSPEED_DATA_DIR:join(temp,'data'),PATH:bin+':'+process.env.PATH,CALL_LOG:log},stdio:['ignore','pipe','pipe']});
 let output='';child.stdout.on('data',d=>output+=d);child.stderr.on('data',d=>output+=d);
 const base=`http://127.0.0.1:${port}`;
 const get=async path=>{const r=await fetch(base+path);const type=r.headers.get('content-type');return {status:r.status,type,data:type?.includes('json')?await r.json():await r.text()};};
 try{
  for(let i=0;i<100&&!output.includes('Warp Speed is ready');i++)await sleep(20);
  await fetch(base+'/api/projects/discover',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'});
  const state=(await get('/api/state')).data;
  const tracked=state.projects.filter(p=>p.provider==='github'&&p.queueTracked!==false&&!p.branchOf);
  assert.ok(tracked.length>0,'library has queue-tracked GitHub projects');
  const since=new Date(Date.now()-3600e3).toISOString();
  const all=await get('/api/merged?project=all&since='+encodeURIComponent(since));
  assert.equal(all.status,200,JSON.stringify(all.data));
  assert.equal(all.data.login,'fixture');assert.equal(all.data.repos.length,tracked.length);assert.equal(all.data.items.length,tracked.length);
  assert.equal(all.data.items[0].docLines,12);assert.equal(all.data.items[0].mergeSha,'fed4321cba');
  const again=await get('/api/merged?project=all&since='+encodeURIComponent(since));
  assert.equal(again.data.observedAt,all.data.observedAt,'second request is served from the cache');
  const one=await get(`/api/merged?project=${tracked[0].id}&since=${encodeURIComponent(since)}`);
  assert.equal(one.status,200);assert.deepEqual(one.data.repos,[tracked[0].repo]);
  assert.equal((await get('/api/merged?project=missing&since='+encodeURIComponent(since))).status,404);
  const bad=await get('/api/merged?project=all&since=yesterday');
  assert.equal(bad.status,422);assert.equal(bad.data.input,true);assert.match(bad.data.error,/valid start time/,'bad input is named as bad input');
  const calls=(await readFile(log,'utf8')).trim().split('\n').map(JSON.parse);
  const searches=calls.filter(c=>c[1]==='graphql'&&c.some(x=>x.includes(':search(')&&!x.includes('is:unmerged')&&!x.includes('reviewed-by:')));
  assert.equal(searches.length,Math.ceil(tracked.length/10)+1,'one batched query per ten stores, plus the single-project receipt');
  assert.ok(searches.every(c=>c.find(x=>x.startsWith('query=')).includes('author:fixture')));
  const script=await get('/receipt.js');assert.equal(script.status,200);assert.match(script.type,/javascript/);assert.match(script.data,/export function receiptRows/);
  const recorder=await get('/receipt-recorder.js');assert.equal(recorder.status,200);assert.match(recorder.data,/export function createRecorder/);
  const stage=await get('/receipt-video.js');assert.equal(stage.status,200);assert.match(stage.data,/export function createVideoStage/);
  const machine=await get('/receipt-ui.js');assert.equal(machine.status,200);assert.match(machine.type,/javascript/);assert.match(machine.data,/export function createReceiptUI/);
  const css=await get('/receipt.css');assert.equal(css.status,200);assert.match(css.type,/text\/css/);assert.match(css.data,/\.rm-machine\{/);
  for(const asset of [script,machine])assert.doesNotMatch(asset.data,/warpspeed/i,'the receipt never names the app');
 }finally{child.kill('SIGTERM');await new Promise(r=>child.once('close',r));await rm(temp,{recursive:true,force:true});}
});
