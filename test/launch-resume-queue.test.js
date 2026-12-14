// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {createResumeQueue} from '../public/dev-reload.js';
import {createResumeRequests} from '../lib/resume-request.js';

const KEY='warpspeed-pending-resumes',requestId='be4e1935-5507-42a3-a6a3-111111111111';
const resume={target:'project',resumeRunId:'saved'};
const request={command:'launch',...resume,resumeConversation:true,resumeRequestId:requestId};
const reloadError=()=>Object.assign(new Error('Updating'),{status:503,data:{reloading:true}});
function fixture(storage=new Map()){
 const tasks=new Map();let next=0;
 return {
  storage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)},
  makeId:()=>requestId,schedule:fn=>{tasks.set(++next,fn);return next;},cancel:id=>tasks.delete(id),
  async tick(){const task=tasks.entries().next().value;if(task){tasks.delete(task[0]);task[1]();await new Promise(r=>setImmediate(r));}},
  tasks,stored:storage,
 };
}

test('Resume survives a page reload, waits for first state and server drain, then starts with the same identity',async()=>{
 const f=fixture(),sent=[],queued=[],started=[];let reloading=true;
 const q=createResumeQueue({...f,send:async data=>{sent.push(data);throw reloadError();},checkReload:async()=>reloading,onQueued:r=>queued.push(r)});
 await q.enqueue(resume);
 assert.equal(sent.length,1);assert.equal(q.has('saved'),true);assert.equal(queued.length,1);
 assert.deepEqual(JSON.parse(f.stored.get(KEY)),[request]);
 await q.enqueue(resume);await f.tick();
 assert.equal(sent.length,1,'busy polls do not repeatedly submit commands');assert.equal(queued.length,1);
 const restored=fixture(f.stored);let ready=false;
 const q2=createResumeQueue({...restored,ready:()=>ready,send:async data=>{sent.push(data);return {id:'new'};},checkReload:async()=>reloading,onStarted:r=>started.push(r)});
 assert.equal(q2.has('saved'),true);q2.wake();await restored.tick();
 assert.equal(sent.length,1,'restoring cannot send before state/capabilities load');
 ready=true;q2.wake();await restored.tick();assert.equal(sent.length,1);
 reloading=false;await restored.tick();
 assert.deepEqual(sent,[request,request]);assert.deepEqual(started,[{id:'new'}]);
 assert.equal(q2.has('saved'),false);assert.equal(f.stored.has(KEY),false);assert.equal(restored.tasks.size,0);
});

test('legacy reload replies queue Resume, while quota, disk and project errors remain actionable',async()=>{
 for(const error of [reloadError(),new Error('Warp Speed is waiting for active runs to finish before reloading. Try again after it reloads.')]){
  const f=fixture(),failures=[];
  const q=createResumeQueue({...f,send:async()=>{throw error;},checkReload:async()=>true,onError:e=>failures.push(e)});
  await q.enqueue(resume);assert.equal(q.has('saved'),true);assert.deepEqual(failures,[]);
 }
 for(const status of [400,409,507]){
  const f=fixture(),failures=[],error=Object.assign(new Error('Real admission blocker'),{status,data:{}});
  const q=createResumeQueue({...f,send:async()=>{throw error;},checkReload:async()=>false,onError:e=>failures.push(e)});
  await q.enqueue(resume);assert.deepEqual(failures,[error]);assert.equal(q.has('saved'),false);assert.equal(f.stored.has(KEY),false);assert.equal(f.tasks.size,0);
 }
});

test('repeated clicks share one in-flight Resume and do not submit twice',async()=>{
 const f=fixture();let release,calls=0;
 const q=createResumeQueue({...f,send:()=>{calls++;return new Promise(r=>release=r);},checkReload:async()=>false});
 const first=q.enqueue(resume);await q.enqueue(resume);
 assert.equal(calls,1);release({id:'new'});await first;
 assert.equal(q.has('saved'),false);assert.equal(f.tasks.size,0);
});

test('a disconnected reload check preserves the request without POSTing or displaying a failure',async()=>{
 const f=fixture(new Map([[KEY,JSON.stringify([request])]]));let calls=0;
 const q=createResumeQueue({...f,send:async()=>{calls++;},checkReload:async()=>{throw new TypeError('Failed to fetch');},onError:()=>assert.fail('temporary disconnect is not a terminal failure')});
 q.wake();await f.tick();assert.equal(calls,0);assert.equal(q.has('saved'),true);assert.equal(f.tasks.size,1);
});

test('a truncated accepted response keeps the Resume identity until a complete run is returned',async()=>{
 const f=fixture(),sent=[];let interrupted=true;
 const q=createResumeQueue({...f,send:async data=>{sent.push(data);return interrupted?{}:{id:'new'};},checkReload:async()=>false});
 await q.enqueue(resume);assert.equal(q.has('saved'),true);
 interrupted=false;await f.tick();assert.equal(q.has('saved'),false);assert.deepEqual(sent,[request,request]);
});

test('an accepted Resume with a lost response is deduplicated after both client and server restart',async()=>{
 let savedRuns=[{id:'saved',issueTask:'implement',scope:['owner/repo']}],starts=0;
 const projects=()=>[{id:'project',repo:'owner/repo'},{id:'sibling',repo:'owner/repo'}];
 const start=async data=>{starts++;const run={id:'new',scope:['owner/repo'],resumeRunId:data.resumeRunId,resumeRequestId:data.resumeRequestId,resumeRequestTarget:data.target};savedRuns.push(run);return run;};
 const server=createResumeRequests({runs:()=>savedRuns,projects,start});
 const f=fixture(),q=createResumeQueue({...f,send:async data=>{await server(data);throw new TypeError('Response lost');},checkReload:async()=>false});
 await q.enqueue(resume);assert.equal(starts,1);assert.equal(q.has('saved'),true);
 savedRuns=JSON.parse(JSON.stringify(savedRuns)); // the new process reads durable run records
 const server2=createResumeRequests({runs:()=>savedRuns,projects,start}),restored=fixture(f.stored),started=[];
 const q2=createResumeQueue({...restored,send:server2,checkReload:async()=>false,onStarted:r=>started.push(r)});
 q2.wake();await restored.tick();assert.equal(starts,1);assert.equal(started[0].id,'new');assert.equal(q2.has('saved'),false);
 await assert.rejects(server2({...request,target:'sibling'}),/different saved work/,'a sibling project on the same repository has its own identity');
});

test('server coalesces concurrent requests, validates their saved scope and releases rejected attempts',async()=>{
 const runs=[{id:'saved',issueTask:'implement',scope:['owner/repo']},{id:'other',issueTask:'implement',scope:['owner/other']}];
 const projects=[{id:'project',repo:'owner/repo'},{id:'other',repo:'owner/other'}];let calls=0,release;
 const start=createResumeRequests({runs:()=>runs,projects:()=>projects,start:async()=>{calls++;return new Promise(r=>release=r);}});
 const a=start(request),b=start(request);await Promise.resolve();assert.equal(calls,1);
 await assert.rejects(start({...request,target:'other',resumeRunId:'other'}),/different saved work/);
 release({id:'new'});assert.deepEqual(await Promise.all([a,b]),[{id:'new'},{id:'new'}]);
 for(const change of [{resumeRequestId:'bad'},{command:'repair'},{resumeConversation:false},{resumeRunId:'missing'},{target:'other'}])await assert.rejects(start({...request,...change}));
 let reloading=true;
 const retry=createResumeRequests({runs:()=>runs,projects:()=>projects,start:async()=>{if(reloading)throw reloadError();return {id:'new'};}});
 await assert.rejects(retry(request),e=>e.data.reloading);
 reloading=false;assert.deepEqual(await retry(request),{id:'new'});
});

test('restoration accepts only Resume fields, never a general command or client-supplied permissions',async()=>{
 const bad={...request,command:'repair'},f=fixture(new Map([[KEY,JSON.stringify([bad,{...request,publish:true,fullAccess:true,merge:true}])]])),sent=[];
 const q=createResumeQueue({...f,send:async data=>{sent.push(data);return {id:'new'};},checkReload:async()=>false});
 q.wake();await f.tick();assert.deepEqual(sent,[request]);
});

test('a full worker pool defers Resume without treating a busy agent as a failed launch',async()=>{
 const f=fixture(),sent=[],errors=[],queued=[];
 const q=createResumeQueue({...f,send:async data=>{
  sent.push(data);
  if(sent.length===1)throw Object.assign(new Error('Worker pool full'),{data:{workerCapacity:true}});
  return {id:'new'};
 },checkReload:async()=>false,onQueued:(_,reason)=>queued.push(reason),onError:e=>errors.push(e)});
 await q.enqueue(resume);
 assert.equal(q.has('saved'),true);assert.deepEqual(queued,['capacity']);
 await f.tick();assert.deepEqual(sent,[request,request]);assert.equal(q.has('saved'),false);assert.deepEqual(errors,[]);
});
