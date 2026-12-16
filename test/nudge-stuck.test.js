// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {classify,groundedFallback,weakDirection} from '../lib/monitor.js';

const head='454b55ec2c6b8fd2eaae766adf96be05b18a9a19';
const pr=rows=>({state:'OPEN',isDraft:false,headRefOid:head,mergeable:'MERGEABLE',statusCheckRollup:[{status:'COMPLETED',conclusion:'SUCCESS',name:'ci'}],readiness:{head,state:'blocked',rows}});
const runs=[{action:'goal',status:'completed',finishedAt:'2026-11-14T17:20:00Z',goal:{end:{kind:'rfr',reason:'Every check is green.',head}}}];

test('an open thread or a red gate on the head is work for Shepherd, not a wait on reviewers',()=>{
 const c=classify({pr:pr([{id:'findings',name:'Open inline threads',state:'failed',reason:'1 open inline thread (1 from bots).'},{id:'human',state:'pending'}]),runs});
 assert.equal(c.state,'stalled');
 assert.match(c.reason,/Open inline threads: 1 open inline thread/);
 assert.equal(classify({pr:pr([{id:'findings',state:'passed'},{id:'human',state:'pending'}]),runs}).state,'waiting','green rows still wait on reviewers');
 assert.equal(classify({pr:{...pr([{id:'findings',state:'failed'}]),readiness:{head:'old',rows:[{id:'findings',state:'failed'}]}},runs}).state,'waiting','a read of an older head does not decide');
});

test('a diagnosis that will not ground does not leave a stalled PR stuck',()=>{
 const cls={state:'stalled',reason:'Its last Goal stopped blocked.',key:'k'};
 const review={action:'review',why:'Only an E2E on hardware this PR cannot get is left.',direction:'',comment:''};
 const weak=weakDirection(review,{pr:pr([])});
 assert.ok(weak,'a review without its comment is not grounded');
 const g=groundedFallback(review,{cls,weak});
 assert.equal(g.action,'goal');assert.match(g.direction,/post one comment on the PR for the reviewers/);
 assert.equal(weakDirection(g,{pr:pr([])}),'','the Goal it becomes is grounded');
 const other={action:'goal',direction:'too short'};
 assert.equal(groundedFallback(other,{cls,entry:{},weak:'short'}),null,'the first ungrounded diagnosis is tried again');
 const second=groundedFallback(other,{cls,entry:{ungrounded:'k'},weak:'short'});
 assert.equal(second.action,'goal');assert.equal(weakDirection(second,{pr:pr([])}),'','the second falls back to the general direction');
 assert.equal(groundedFallback(review,{cls:{...cls,state:'waiting'},weak}),null,'only a stalled PR');
 const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
 assert.match(server,/groundedFallback\(d,\{cls,pr,quiet,entry:e,weak,retried:Boolean\(weak\)\}\)/,'fallback receives live independent work and project communication policy');
});
