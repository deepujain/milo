// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {createContinuationStarts} from '../lib/resume-request.js';
import {createDiskAdmission} from '../lib/disk-admission.js';

const GiB=2**30;
test('overlapping recovery cannot erase the live owner disk reservation',async()=>{
 for(const kind of ['continueGoal','continueTest']){
  let release,changed,owner=false,calls=0;
  const gate=new Promise(r=>release=r),claimed=new Promise(r=>changed=r);
  const disk=createDiskAdmission({probe:async()=>100*GiB,onChange:s=>{if(s.reservations.length)changed();}});
  const start=createContinuationStarts(async data=>{
   calls++;
   await disk.reserve(data[kind],{command:'goal',scope:[{repo:'o/r'}]});
   await gate;
   // The host rechecks agent ownership after asynchronous disk admission.
   if(owner){disk.release(data[kind]);throw Object.assign(new Error('Already running'),{busy:true});}
   owner=true;return {id:data[kind]};
  });
  const results=Promise.allSettled([start({[kind]:'saved'}),start({[kind]:'saved'})]);
  await claimed;release();
  const outcomes=await results;
  assert.equal(calls,1);
  assert.equal(outcomes.filter(r=>r.status==='fulfilled').length,1);
  assert.equal(outcomes.find(r=>r.status==='rejected').reason.busy,true);
  assert.equal(disk.status.reservations.length,1,'the running owner keeps its claim');
  disk.release('saved');assert.equal(disk.status.reservations.length,0);
 }
});

test('failed continuations release the start guard; other run IDs and fresh work remain independent',async()=>{
 let fail=true,release;
 const gate=new Promise(r=>release=r),calls=[];
 const start=createContinuationStarts(async(data,batch,options)=>{
  calls.push([data,batch,options]);
  if(fail)throw new Error('Storage is unavailable');
  await gate;return data;
 });
 await assert.rejects(start({continueGoal:'a'}),/Storage is unavailable/);
 fail=false;
 const data=[{continueGoal:'a'},{continueGoal:'b'},{continueTest:'c'},{command:'goal'}];
 const pending=data.map(d=>start(d,'batch',{fromQueue:true}));
 assert.equal(calls.length,5,'a failed admission is retryable and independent starts are not serialized');
 release();assert.deepEqual(await Promise.all(pending),data);
 assert.deepEqual(calls.at(-1),[data.at(-1),'batch',{fromQueue:true}]);
 await start({continueGoal:'a'});
 assert.equal(calls.length,6,'a settled start does not leave a permanent lock');
});
