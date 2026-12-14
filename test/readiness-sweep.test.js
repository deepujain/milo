// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');

test('reaching ready for review starts the before and after test without waiting for the five-minute pass',()=>{
 assert.match(server,/const wasReady=latest\.readiness\?\.state==='handoff'&&latest\.readiness\?\.head===r\.head;/);
 assert.match(server,/if\(r\.summary\.state==='handoff'&&!wasReady\)setTimeout\(\(\)=>\{void autoTest\(\);\},2000\)\.unref\(\);/);
});

test('a red signatures row is read again after five minutes, even while a run carries the PR',()=>{
 assert.match(server,/const unsignedStale=pr=>pr\.readiness\?\.head===pr\.headRefOid&&pr\.readiness\.rows\?\.some\(x=>x\.id==='signatures'&&x\.state==='failed'\)&&Date\.now\(\)-Date\.parse\(pr\.readiness\.at\|\|0\)>5\*60000;/);
 assert.match(server,/uncounted\(pr\)\|\|unsignedStale\(pr\)\)return true;/);
 assert.match(server,/if\(!unsignedStale\(pr\)&&store\.state\.runs\.some\(r=>r\.status==='running'&&runPRIds\(r\)\.includes\(pr\.id\)\)\)continue;/);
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
