// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {qaStanding,qaQuery,qaFromResponse} from '../lib/issue-qa.js';

test('the strongest QA label wins and others are ignored',()=>{
  assert.deepEqual(qaStanding(['NV QA','QA Test Blocker','area: onboarding']),{tier:'test-blocker',label:'QA test blocker',labels:['NV QA','QA Test Blocker']});
  assert.equal(qaStanding([{name:'NV QA'},{name:'Recommended Blocker'}]).tier,'release-blocker');
  assert.equal(qaStanding(['NV QA']).label,'QA filed');
  assert.equal(qaStanding(['area: e2e','security']),null);
  assert.equal(qaStanding(),null);
});

test('one aliased query reads every issue and the response maps back by number',()=>{
  const q=qaQuery('NVIDIA/NemoClaw',[13594,13441]);
  assert.match(q,/repository\(owner:"NVIDIA",name:"NemoClaw"\)/);
  assert.match(q,/i13594:issue\(number:13594\)/);assert.match(q,/i13441:issue\(number:13441\)/);
  const out=qaFromResponse({data:{repository:{i13594:{number:13594,labels:{nodes:[{name:'NV QA'}]}},i13441:{number:13441,labels:{nodes:[]}},i1:null}}});
  assert.equal(out[13594].label,'QA filed');assert.equal(out[13441],null);assert.equal(Object.keys(out).length,2);
});

test('PR rows and launch rows show the QA badge next to the issue',async()=>{
  const app=await readFile(new URL('../public/app.js',import.meta.url),'utf8'),server=await readFile(new URL('../server.js',import.meta.url),'utf8');
  assert.match(app,/#\$\{esc\(i\.number\)\}<\/a>\$\{qaTag\(pr\.repo,i\.number\)\}/);
  assert.match(app,/#\$\{esc\(n\)\}<\/a>\$\{qaTag\(p\.repo,n\)\}/);
  assert.match(server,/url\.pathname==='\/api\/issues\/qa'/);
});
