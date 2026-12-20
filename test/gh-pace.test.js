// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {createGhPace,ghWrite} from '../lib/gh-pace.js';

const tick=()=>new Promise(r=>setImmediate(r));

test('GitHub reads run a few at a time instead of in one burst',async()=>{
 const pace=createGhPace({reads:3});let live=0,peak=0;const gates=[];
 const calls=Array.from({length:10},()=>pace.run(()=>new Promise(r=>{live++;peak=Math.max(peak,live);gates.push(()=>{live--;r();});})));
 for(let i=0;i<10;i++){await tick();gates.shift()?.();}
 await Promise.all(calls);
 assert.equal(peak,3);assert.deepEqual(pace.stats(),{active:0,waiting:0});
});

test('GitHub writes go one at a time with a gap between them',async()=>{
 let clock=0;const slept=[];
 const pace=createGhPace({reads:4,writeGapMs:1000,now:()=>clock,sleep:async ms=>{slept.push(ms);clock+=ms;}});
 const order=[];
 await Promise.all([1,2,3].map(n=>pace.run(async()=>{order.push(`start ${n}`);await tick();order.push(`end ${n}`);},{write:true})));
 assert.deepEqual(order,['start 1','end 1','start 2','end 2','start 3','end 3']);
 assert.deepEqual(slept,[1000,1000]);
});

test('a failed write still frees the write lane',async()=>{
 const pace=createGhPace({writeGapMs:0});
 await assert.rejects(pace.run(async()=>{throw Error('422');},{write:true}),/422/);
 assert.equal(await pace.run(async()=>'next',{write:true}),'next');
});

test('writes are told apart from reads',()=>{
 for(const a of [['pr','comment','1'],['pr','create'],['pr','ready','5'],['issue','edit','3'],['api','-X','POST','repos/o/r/issues/1/comments'],['api','repos/o/r/labels','-f','name=x'],['api','graphql','-f','query=mutation { x }'],['run','rerun','9']])assert.equal(ghWrite(a),true,a.join(' '));
 for(const a of [['pr','view','1'],['pr','list'],['pr','checks','2'],['api','repos/o/r'],['api','graphql','-f','query=query { viewer { login } }'],['api','-X','GET','repos/o/r/pulls','-f','state=open'],['repo','clone','o/r'],['run','view','4']])assert.equal(ghWrite(a),false,a.join(' '));
});

test('Monitor Only blocks ordinary writes at the GitHub pacing gate',async()=>{
 const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
 const calls=[];
 const rawGh=vm.runInNewContext(server.slice(server.indexOf('const assignmentSave='),server.indexOf('let quotaProbe;'))+'\nrawGh',{
  ghPace:{run(task,{write}){calls.push(write);return Promise.resolve().then(task);}},
  ghWrite,monitorOnly:()=>true,exec:async()=>({stdout:'read'})
 });
 assert.equal(await rawGh(['pr','view','1']),'read');
 for(const args of [['pr','comment','1'],['api','-X','PATCH','gists/unrelated'],['api','-X','POST','repos/o/r/issues/1/comments']])
  await assert.rejects(rawGh(args),/Monitor Only/);
 assert.deepEqual(calls,[false,true,true,true]);
});

test('a GitHub pause is not reported as a stale PR or a testing stop for one PR',()=>{
 const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
 assert.match(server,/pr\.state==='OPEN'&&!\/rate limit\/i\.test\(error\.message\)\)pr\.error=pr\.closureError/);
 const auto=/async function scheduleAutoTests\(\) \{[\s\S]*?\n\}/.exec(server)[0];
 assert.doesNotMatch(auto,/catch \{ return; \}/,'one PR that cannot start must not stop testing for every PR after it');
 assert.match(auto,/error\.workerCapacity\|\|\/rate limit\/i\.test\(error\.message\)\) return;/);
 assert.match(auto,/pr\.testingStartError = /);
});
