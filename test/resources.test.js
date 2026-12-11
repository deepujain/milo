// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {parsePs,parseVmStat,parseSwap,resourceReport,warpspeedPids} from '../lib/resources.js';

const ps=`  100     1   100   2.0  204800 /usr/local/bin/node
  200   100   200 300.0 1048576 /opt/homebrew/bin/cursor-agent
  201   200   200 100.0  524288 /usr/bin/cargo
  202   201   202  10.0  102400 /usr/local/bin/node
  300     1   300  50.0 2097152 /Applications/Google Chrome.app/Contents/MacOS/Google Chrome Helper (Renderer)
  301   300   300  50.0 2097152 /Applications/Google Chrome.app/Contents/MacOS/Google Chrome Helper (Renderer)
  400     1   400   1.0  102400 /usr/local/bin/node`;

test('each running agent counts every process in its group, as a share of the whole Mac',()=>{
 const procs=parsePs(ps);
 assert.equal(procs.length,7);assert.equal(procs[4].name,'Google Chrome Helper (Renderer)');assert.equal(procs[1].rss,1048576*1024);assert.equal(procs[2].ppid,200);
 const r=resourceReport({procs,groups:[{runId:'run-a',pgid:200},{runId:'gone',pgid:999}],self:100,cores:10,cpu:42,load:[4,3,2],memory:{}});
 assert.deepEqual(r.runs,[{runId:'run-a',cpu:40,rss:(1048576+524288)*1024,procs:2,top:'cursor-agent'}]);
 assert.deepEqual(r.agents,{cpu:40,rss:(1048576+524288)*1024,procs:2,runs:1});
 assert.equal(r.warpspeed.cpu,0.2);
 assert.deepEqual(r.byCpu[0],{name:'cursor-agent',warpspeed:true,cpu:30,rss:1048576*1024,procs:1});
 assert.deepEqual(r.byMemory[0],{name:'Google Chrome Helper (Renderer)',warpspeed:false,cpu:10,rss:2*2097152*1024,procs:2});
});

test('Warp Speed marks its server, its agents, and tools that left their agent\'s group, and nothing else',()=>{
 const procs=parsePs(ps);
 assert.deepEqual([...warpspeedPids(procs,new Set([100,200]))].sort(),[100,200,201,202]);
 const r=resourceReport({procs,groups:[{runId:'run-a',pgid:200}],self:100,cores:10,cpu:0,load:[0,0,0],memory:{}});
 const node=r.byMemory.filter(a=>a.name==='node');
 assert.deepEqual(node.map(a=>[a.warpspeed,a.procs]).sort(),[[false,1],[true,2]]);
});

test('memory used is app, wired and compressed memory, the way Activity Monitor counts it',()=>{
 const vm=`Mach Virtual Memory Statistics: (page size of 16384 bytes)
Pages free:                               10000.
Pages active:                             400000.
Pages wired down:                         100000.
Pages purgeable:                           20000.
Anonymous pages:                          300000.
Pages occupied by compressor:              50000.`;
 assert.equal(parseVmStat(vm),(280000+100000+50000)*16384);
 assert.deepEqual(parseSwap('total = 2048.00M  used = 512.50M  free = 1535.50M  (encrypted)'),{total:2048*1024**2,used:512.5*1024**2});
});
