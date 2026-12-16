// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');

test('reaching ready for review starts the before and after test without waiting for the five-minute pass',()=>{
 assert.match(server,/const wasReady=latest\.readiness\?\.state==='handoff'&&latest\.readiness\?\.head===r\.head&&handoffClear\(latest\);/);
 assert.match(server,/if\(r\.summary\.state==='handoff'&&!wasReady&&handoffClear\(latest\)\)setTimeout\(\(\)=>\{void autoTest\(\);\},2000\)\.unref\(\);/);
});

test('a red signatures row is read again after five minutes, even while a run carries the PR',()=>{
 assert.match(server,/const unsignedStale=pr=>pr\.headRefOid&&pr\.readiness\?\.head===pr\.headRefOid&&pr\.readiness\.rows\?\.some\(x=>x\.id==='signatures'&&x\.state==='failed'\)&&Date\.now\(\)-Date\.parse\(pr\.readiness\.at\|\|0\)>5\*60000;/);
 assert.match(server,/uncounted\(pr\)\|\|unsignedStale\(pr\)\)return true;/);
 assert.match(server,/if\(!unsignedStale\(pr\)&&store\.state\.runs\.some\(r=>r\.status==='running'&&runPRIds\(r\)\.includes\(pr\.id\)\)\)continue;/);
});

test('active runs do not spend the readiness budget of the next eligible PR',async()=>{
 const source=server.slice(server.indexOf('let readinessSweeping='),server.indexOf('setInterval(()=>{void sweepReadiness()'));
 const prs=['busy','next','later'].map(id=>({id,state:'OPEN',repo:'o/r'})),reads=[];
 const context={store:{state:{prs,runs:[{status:'running',prIds:['busy']}],projects:[{provider:'github',repo:'o/r',observedAt:'now'}]}},
  idleHere:()=>false,prProject:()=>null,backgroundReads:()=>1,runPRIds:r=>r.prIds,liveReadiness:async p=>reads.push(p.id)};
 vm.runInNewContext(source,context);
 await context.sweepReadiness();
 assert.deepEqual(reads,['next']);
});

test('a temporary regression or restart cannot announce the same ready head twice',async()=>{
 const {recordReadyHead}=await import('../lib/domain.js');
 const pr={state:'OPEN',headRefOid:'a',readiness:{head:'a',state:'handoff'}};
 assert.equal(recordReadyHead(pr,'a',false),true);
 const restored=JSON.parse(JSON.stringify(pr));
 assert.equal(recordReadyHead(restored,'a',false),false);
 restored.headRefOid='b';
 assert.equal(recordReadyHead(restored,'a',false),false);
 restored.readiness.head='b';
 assert.equal(recordReadyHead(restored,'b',false),true);
});
