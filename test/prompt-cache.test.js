// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {routedWorker} from '../lib/factory.js';
import {clipped} from '../lib/commands.js';

const worker={agent:'codex',model:'gpt-x',effort:'high'},f={routes:{ci:{effort:'xhigh'},local:{effort:'high'}}};

test('a resumed conversation keeps the effort and model of its last round instead of the round kind route',()=>{
 const w=routedWorker(worker,f,'ci',{resumed:{model:'',effort:'high'}});
 assert.equal(w.effort,'high');assert.equal(w.model,'gpt-x');assert.equal(w.route.kind,'ci');
 assert.equal(routedWorker(worker,f,'local',{resumed:{model:'',effort:'xhigh'}}).effort,'xhigh');
});

test('a new conversation still follows the route for its round kind',()=>{
 const w=routedWorker(worker,f,'ci');
 assert.equal(w.route.kind,'ci');
});

test('guidance cut to fit says where it was cut and where the rest is',()=>{
 assert.equal(clipped('short',10,'x'),'short');
 const out=clipped('a'.repeat(20),10,'/skills/SKILL.md');
 assert.ok(out.startsWith('a'.repeat(10)+'\n'));
 assert.match(out,/cut this guidance at 10 of 20 characters\. Read the rest from \/skills\/SKILL\.md/);
});
