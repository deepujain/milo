// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {batchPlan,executeBatch,projectResult} from '../lib/project-batches.js';
const projects=[{id:'a',repo:'o/a',name:'A'},{id:'b',repo:'o/b',name:'B',repairOnly:true},{id:'c',repo:'o/c',name:'C',contributionPaused:true}];
test('disk admission defers a batch without creating a failed run or consuming the item',async()=>{
 const batch={command:'repair',status:'running',projects:[{projectId:'a',status:'queued'}]};
 await executeBatch(batch,{start:async()=>{throw Object.assign(Error('Disk space is reserved'),{diskHold:true,busy:true});},wait:async()=>{},save(){},stopping:()=>false});
 assert.equal(batch.status,'paused');assert.equal(batch.projects[0].status,'paused');assert.equal(batch.projects[0].runId,undefined);assert.equal(batch.finishedAt,undefined);
});
test('quota holds pause batch items while allowing other projects to finish',async()=>{
 const batch={status:'running',projects:[{projectId:'held',status:'queued'},{projectId:'priority',status:'queued'}]},started=[];
 await executeBatch(batch,{start:async i=>{if(i.projectId==='held')throw Object.assign(Error('Quota protection'),{quotaHold:{until:'next month'}});started.push(i.projectId);return {id:'r',status:'completed',projectResult:{outcome:'completed',summary:'verified'}};},wait:async()=>{},save(){},stopping:()=>false});
 assert.deepEqual(started,['priority']);assert.equal(batch.projects[0].status,'paused');assert.equal(batch.projects[1].status,'completed');assert.equal(batch.status,'paused');assert.equal(batch.finishedAt,undefined);
});
test('batch respects selected scope, paused and repair-only projects and write permissions',()=>{
 const repair=batchPlan({command:'repair'},projects,'');assert.deepEqual(repair.projects.map(p=>p.status),['queued','queued','skipped']);
 const launch=batchPlan({command:'launch',projectIds:['a','b'],next:false,publish:true},projects,'');assert.deepEqual(launch.projects.map(p=>p.status),['queued','skipped']);assert.equal(launch.next,false);assert.equal(launch.publish,true);
 assert.equal(batchPlan({command:'status',publish:true},projects,'').publish,false);
 assert.throws(()=>batchPlan({command:'repair',projectIds:[]},projects,''));assert.throws(()=>batchPlan({command:'repair',projectIds:['bogus']},projects,''));
});
test('batch continues after failure and never starts excluded projects',async()=>{
 const batch={...batchPlan({command:'repair'},projects,''),status:'running'},calls=[];
 await executeBatch(batch,{start:async item=>{calls.push(item.projectId);if(item.projectId==='a')throw Error('Access failed');return {id:'run-b',status:'completed'};},wait:async()=>{},save:()=>{},stopping:()=>false});
 assert.deepEqual(calls,['a','b']);assert.equal(batch.projects[0].reason,'Access failed');assert.equal(batch.projects[1].runId,'run-b');assert.equal(batch.status,'failed');
});
test('stop all prevents queued projects starting',async()=>{
 const batch={...batchPlan({command:'repair'},projects,''),status:'running'},calls=[];
 await executeBatch(batch,{start:async item=>{calls.push(item.projectId);return {id:'run',status:'stopped'};},wait:async()=>{batch.status='stopped';},save:()=>{},stopping:()=>false});
 assert.deepEqual(calls,['a']);assert.equal(batch.projects[1].status,'stopped');assert.equal(batch.status,'stopped');
});

test('project reports validate outcomes and retain explicit blockers',()=>{
 assert.equal(projectResult('success'),null);
 assert.equal(projectResult('```warpspeed-project\n{"outcome":"merged","summary":"trust me"}\n```'),null);
 assert.deepEqual(projectResult('```warpspeed-project\n{"outcome":"blocked","summary":"Maintainer approval required"}\n```'),{outcome:'blocked',summary:'Maintainer approval required'});
});

test('adapter-only projects stay outside bulk scope',()=>{
 const list=[...projects,{id:'adapter',repo:'o/tool',name:'Tool',queueTracked:false}];
 assert.equal(batchPlan({command:'repair'},list,'').projects.some(p=>p.projectId==='adapter'),false);
 assert.throws(()=>batchPlan({command:'repair',projectIds:['adapter']},list,''),/not in the OSS/);
});
