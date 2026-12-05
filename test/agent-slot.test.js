import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
const src=server.slice(server.indexOf('async function agentSlot'),server.indexOf('/* The lines the change before this head'));

test('agent slots go to waiting rounds in order, so a Goal asking again does not take the slot it just released',async()=>{
 const context={agentsBusy:0,slotQueue:[],agentSlots:async()=>1,quotaAssertRun(){},addProgress(){},store:{save(){}},broadcast(){},setTimeout};
 vm.runInNewContext(src+'\nglobalThis.agentSlot=agentSlot;',context);
 const run=()=>({phase:'',progress:[]}),never=()=>false,order=[];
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
 assert.equal(context.agentsBusy,0);
 assert.equal(context.slotQueue.length,0);
});

test('a stopped round leaves the queue without holding up the rounds behind it',async()=>{
 const context={agentsBusy:0,slotQueue:[],agentSlots:async()=>1,quotaAssertRun(){},addProgress(){},store:{save(){}},broadcast(){},setTimeout};
 vm.runInNewContext(src+'\nglobalThis.agentSlot=agentSlot;',context);
 const run=()=>({phase:'',progress:[]});
 const hold=await context.agentSlot(run(),()=>false);
 let stop=false;
 const stopped=context.agentSlot(run(),()=>stop);
 const next=context.agentSlot(run(),()=>false);
 await new Promise(r=>setTimeout(r,20));
 stop=true;
 assert.equal(await stopped,null);
 hold();
 (await next)();
 assert.equal(context.slotQueue.length,0);
});
