// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {classify,prKey} from '../lib/monitor.js';

const pr=(o={})=>({id:'p',number:7,url:'https://github.com/o/r/pull/7',repo:'o/r',title:'t',state:'OPEN',author:{login:'me'},headRefOid:'a'.repeat(40),mergeable:'MERGEABLE',statusCheckRollup:[{name:'unit',status:'COMPLETED',conclusion:'SUCCESS'}],reviews:[],comments:[],...o});
const goal={action:'goal',status:'completed',startedAt:'2026-11-15T10:00:00Z',finishedAt:'2026-11-15T11:00:00Z',goal:{end:{kind:'blocked',owner:'maintainer',head:'a'.repeat(40),reason:'workflow runs await approval'},rounds:[]}};

test('a person\'s PR comment after the last Goal wakes Shepherd, as a review does; the author\'s own and bots\' do not', ()=>{
  const quiet=pr({comments:[{author:{login:'me'},createdAt:'2026-11-15T12:00:00Z',body:'@coderabbitai review'},{author:{login:'coderabbitai'},createdAt:'2026-11-15T12:05:00Z',body:'ok'}]});
  assert.equal(classify({pr:quiet,runs:[goal]}).state,'waiting');
  const asked=pr({comments:[{author:{login:'kvnloo'},createdAt:'2026-11-15T21:37:00Z',body:'One sharper control worth pinning'}]});
  const cls=classify({pr:asked,runs:[goal]});
  assert.equal(cls.state,'stalled');assert.match(cls.reason,/kvnloo/);
  assert.notEqual(prKey(asked),prKey(pr()),'a new comment changes what Shepherd last decided on');
});
