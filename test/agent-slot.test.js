// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
const src=server.slice(server.indexOf('/* Agent rounds share maxAgents slots.'),server.indexOf('/* The lines the change before this head'));
const slotted=()=>{
 const context={slotPools:{rounds:{busy:0,queue:[]},checks:{busy:0,queue:[]}},agentSlots:async()=>1,quotaAssertRun(){},addProgress(){},store:{save(){}},broadcast(){},setTimeout};
 vm.runInNewContext(src+'\nglobalThis.agentSlot=agentSlot;',context);
 return context;
};
const run=()=>({phase:'',progress:[]}),never=()=>false;

test('agent slots go to waiting rounds in order, so a Goal asking again does not take the slot it just released',async()=>{
 const context=slotted(),order=[];
 const releaseA=await context.agentSlot(run(),never);
 const waiting=context.agentSlot(run(),never).then(r=>{order.push('waiting');return r;});
 await new Promise(r=>setTimeout(r,20));
 releaseA();
 const again=context.agentSlot(run(),never).then(r=>{order.push('again');return r;});
 const releaseWaiting=await waiting;
 assert.deepEqual(order,['waiting']);
 releaseWaiting();
 (await again)();
 assert.deepEqual(order,['waiting','again']);
 assert.equal(context.slotPools.rounds.busy,0);
 assert.equal(context.slotPools.rounds.queue.length,0);
});

test('a stopped round leaves the queue without holding up the rounds behind it',async()=>{
 const context=slotted();
 const hold=await context.agentSlot(run(),never);
 let stop=false;
 const stopped=context.agentSlot(run(),()=>stop);
 const next=context.agentSlot(run(),never);
 await new Promise(r=>setTimeout(r,20));
 stop=true;
 assert.equal(await stopped,null);
 hold();
 (await next)();
 assert.equal(context.slotPools.rounds.queue.length,0);
});

test('the check before a push has its own slot, so a finished commit is not held behind long agent rounds',async()=>{
 const context=slotted();
 const round=await context.agentSlot(run(),never);
 const waiting=run();
 const check=await context.agentSlot(waiting,never,'checks');
 assert.equal(typeof check,'function');
 assert.equal(waiting.phase,'','it did not wait');
 const second=run(),queued=context.agentSlot(second,never,'checks');
 await new Promise(r=>setTimeout(r,20));
 assert.equal(second.phase,'Waiting for the pre-push check slot');
 check();(await queued)();round();
 assert.equal(context.slotPools.checks.busy,0);
});
