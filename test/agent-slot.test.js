// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
const src=server.slice(server.indexOf('/* Agent rounds share maxAgents slots.'),server.indexOf('/* The lines the change before this head'));
const slotted=()=>{
 const context={allowRouting:false,roundPool:{busy:0,queue:[]},agentSlots:()=>1,quotaAssertRun(){},addProgress(){},store:{save(){}},broadcast(){},setTimeout,clearTimeout};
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
 assert.equal(context.roundPool.busy,0);
 assert.equal(context.roundPool.queue.length,0);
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
 assert.equal(context.roundPool.queue.length,0);
});

test('pre-push checks run inside the owning worker with stop and quota guards',()=>{
 const checks=server.slice(server.indexOf('async function publishSaved'),server.indexOf('/* CI tests a PR merged with its base'));
 assert.doesNotMatch(checks,/agentSlot\(/);
 assert.equal(checks.match(/if\(stopped\(\)\)return;\s+quotaAssertRun\(run\);/g)?.length,3);
});

test('the initial launch, repair, tests and retries share a slot and release on errors',async()=>{
 const context=slotted();
 const body=server.slice(server.indexOf('   const turn=async(c,label)=>{'),server.indexOf('   const executeTurn='));
 const spec={},calls=[];
 Object.assign(context,{spec,run:run(),shuttingDown:false,root:'.',worker:{},placed:[],remoteFor:()=>null,loadFactory:async()=>({config:{}}),
  executeTurn:async c=>{calls.push(c);if(c==='retry')throw new Error('model backoff');return 0;}});
 vm.runInNewContext(body+'\nglobalThis.turn=turn;',context);
 for(const kind of ['launch','goal','testing']){
  Object.assign(spec,{command:kind==='testing'?'repair':kind,testing:kind==='testing'});
  const release=await context.agentSlot(run(),never),promise=context.turn(kind,'');
  await new Promise(r=>setImmediate(r));
  assert.equal(context.roundPool.queue.length,1);assert.ok(!calls.includes(kind));
  release();assert.equal(await promise,0);assert.equal(context.roundPool.busy,0);
 }
 await assert.rejects(context.turn('retry',''),/backoff/);
 assert.equal(context.roundPool.busy,0);
 const hold=await context.agentSlot(run(),never);
 spec.readOnly=true;context.run.triageOverride=true;assert.equal(await context.turn('triage',''),0);
 spec.readOnly=false;delete context.run.triageOverride;context.remoteFor=()=>({host:'other'});assert.equal(await context.turn('remote',''),0);
 hold();assert.deepEqual(calls,['launch','goal','testing','retry','triage','remote']);
});

test('a queued night run honors a lower daytime limit without killing existing builds',async()=>{
 const c=slotted();let slots=2;
 c.agentSlots=()=>slots;
 const a=await c.agentSlot(run(),never),b=await c.agentSlot(run(),never);
 const queued=c.agentSlot(run(),never);slots=1;a();
 await new Promise(r=>setImmediate(r));
 assert.equal(c.roundPool.busy,1);assert.equal(c.roundPool.queue.length,1);
 b();(await queued)();assert.equal(c.roundPool.busy,0);
});

test('an explicit one-time setup can start while builds are full and does not grant another command a slot',async()=>{
 const c=slotted(),spec={command:'bootstrap'},r={...run(),onboardingOverride:true};
 const body=server.slice(server.indexOf('   const turn=async(c,label)=>{'),server.indexOf('   const executeTurn='));
 Object.assign(c,{spec,run:r,shuttingDown:false,root:'.',worker:{},placed:[],remoteFor:()=>null,loadFactory:async()=>({config:{}}),executeTurn:async()=>0});
 vm.runInNewContext(body+'\nglobalThis.turn=turn;',c);
 const release=await c.agentSlot(run(),never);
 assert.equal(await c.turn('bootstrap',''),0);assert.equal(c.roundPool.busy,1);
 spec.command='repair';const next=c.turn('repair','');await new Promise(r=>setImmediate(r));
 assert.equal(c.roundPool.queue.length,1);release();await next;
});

test('RSI runs alongside 13 occupied slots, preserving ordinary capacity and the next waiting turn',async()=>{
 const c=slotted(),r={...run(),status:'running',rsiWorker:true,action:'learn',intent:'self-apply',agentExecuting:true};
 c.agentSlots=()=>13;
 const {occupiesWorker,agentExecuting}=await import('../public/shepherd-state.js');
 assert.equal(agentExecuting(r),true);
 assert.equal(occupiesWorker(r),false);
 const regular=Array.from({length:13},(_,i)=>({id:i,status:'running',agentExecuting:true}));
 const processes=new Map(regular.map(x=>[x.id,{}]));
 processes.set('rsi',{});
 r.id='rsi';
 const body=server.slice(server.indexOf('   const turn=async(c,label)=>{'),server.indexOf('   const executeTurn='));
 const count=server.slice(server.indexOf('function workerCount(){'),server.indexOf('const launchSlots='));
 Object.assign(c,{processes,occupiesWorker,store:{save(){},state:{runs:[...regular,r]}},spec:{command:'learn'},run:r,shuttingDown:false,root:'.',worker:{},placed:[],remoteFor:()=>null,loadFactory:async()=>({config:{}}),executeTurn:async()=>0});
 vm.runInNewContext(count+body+'\nglobalThis.turn=turn;',c);
 assert.equal(c.workerCount(),13);
 const releases=await Promise.all(regular.map(x=>c.agentSlot(x,never)));
 const pending=c.agentSlot(run(),never);
 assert.equal(await c.turn('rsi',''),0);
 assert.equal(c.roundPool.busy,13);
 assert.equal(c.roundPool.queue.length,1);
 processes.set(r.id,null);
 assert.equal(c.workerCount(),13,'preparation does not subtract twice');
 processes.set(regular[0].id,null);
 regular[0].status='completed';
 assert.equal(c.workerCount(),12,'cleanup retains its checkout lock but releases its agent slot');
 assert.ok(processes.has(regular[0].id));
 releases.pop()();(await pending)();for(const release of releases)release();
});

test('Night admits 13 coding rounds and holds the fourteenth',async()=>{
 const c=slotted();
 c.maxAgents=()=>13;
 vm.runInNewContext(server.match(/const agentSlots=[^\n]+/)[0],c);
 const releases=await Promise.all(Array.from({length:13},()=>c.agentSlot(run(),never)));
 assert.equal(c.roundPool.busy,13);
 const next=c.agentSlot(run(),never);
 assert.equal(c.roundPool.queue.length,1);
 releases.pop()();(await next)();for(const release of releases)release();
 assert.equal(c.roundPool.busy,0);
});
