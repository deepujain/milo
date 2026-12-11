// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {goalDecision,unsignedCla} from '../lib/goal.js';
import {classify,askable} from '../lib/monitor.js';

const head='3d23c1c'.padEnd(40,'0');
const cla={__typename:'StatusContext',context:'license/cla',state:'PENDING',targetUrl:'https://cla-assistant.io/o/r?pullRequest=1'};
const unit={__typename:'CheckRun',name:'unit',status:'IN_PROGRESS'};
const pr=checks=>({state:'OPEN',isDraft:true,headRefOid:head,mergeable:'MERGEABLE',statusCheckRollup:checks});

test('an unsigned CLA hands the PR to its author instead of waiting',()=>{
 const d=goalDecision({pr:pr([cla,unit]),round:1,entry:{next:'wait-review',outcome:'pushed'}});
 assert.equal(d.stop,'blocked');
 assert.equal(d.owner,'you');
 assert.match(d.reason,/license\/cla .*3d23c1c.*https:\/\/cla-assistant\.io/);
});

test('Shepherd files an unsigned CLA under you, not under running CI, and asks no reviewer about it',()=>{
 const run={action:'launch',status:'completed',finishedAt:'2026-11-20T04:35:00Z',goal:{end:{kind:'blocked',owner:'you',head}}};
 const cls=classify({pr:pr([cla,unit]),runs:[run]});
 assert.equal(cls.state,'waiting');
 assert.equal(cls.owner,'you');
 assert.match(cls.reason,/license\/cla/);
 assert.equal(askable(cls),false);
 assert.equal(classify({pr:pr([cla]),runs:[run],busy:true}).state,'working');
});

test('a CLA check gets the settle window, and a signed one does not stop the Goal',()=>{
 assert.notEqual(goalDecision({pr:pr([cla]),round:1,settling:true,entry:{next:'wait-review'}}).stop,'blocked');
 assert.equal(unsignedCla(pr([{...cla,state:'SUCCESS'},unit])),null);
});

test('CLA check names: CLA Assistant, EasyCLA and Google, not words that only contain the letters',()=>{
 for(const name of ['license/cla','EasyCLA','cla/google','Contributor License Agreement'])
  assert.equal(unsignedCla(pr([{__typename:'CheckRun',name,status:'QUEUED'}]))?.name,name);
 for(const name of ['Declaration check','claude-review','nucleation'])
  assert.equal(unsignedCla(pr([{__typename:'CheckRun',name,status:'QUEUED'}])),null);
});
