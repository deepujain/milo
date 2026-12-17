// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {availableDisk,createDiskAdmission as admission,diskRequest,setDiskHold} from '../lib/disk-admission.js';
const FLOOR=50*2**30,createDiskAdmission=o=>admission({floor:FLOOR,...o});
import {nextAction,prSignals} from '../public/pr-status.js';
import {mkdtemp,mkdir,symlink,realpath,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {externalProjectTempEnv} from '../lib/agent-runtime.js';

const GiB=2**30,scope=[{repo:'o/r'}],write={command:'goal',scope,paths:['/work']};

test('work uses what it needs: starts never reserve space, even side by side',async()=>{
 let free=FLOOR+GiB;
 const guard=createDiskAdmission({probe:async()=>free});
 const results=await Promise.allSettled([guard.reserve('one',write),guard.reserve('two',write),guard.reserve('three',write)]);
 assert.ok(results.every(r=>r.status==='fulfilled'),'every start above the system reserve proceeds');
 assert.equal(guard.status.reservedBytes,0);assert.equal(guard.status.reservations.length,3);assert.equal(guard.status.blocked,false);
 await guard.check({...write,command:'read',readOnly:true});
 guard.release('one');assert.equal(guard.status.reservations.length,2);
});

test('a start is refused only below the system reserve, and clears when space returns',async()=>{
 let free=FLOOR-GiB;
 const guard=createDiskAdmission({probe:async()=>free});
 await assert.rejects(guard.reserve('low',write),e=>e.diskHold&&e.busy&&e.status===507&&/below the 50.0 GiB floor/.test(e.message)&&!/retries automatically/.test(e.message));
 assert.equal(guard.status.blocked,true);assert.equal(guard.status.deferred.length,1);assert.equal(guard.status.reservations.length,0);
 free=FLOOR;await guard.refresh();
 assert.equal(guard.status.blocked,false);assert.equal(guard.status.deferred.length,0);
 await guard.reserve('recovered',write);
});

test('external work checks both its drive and the internal drive that holds logs',async()=>{
 let local=FLOOR+GiB,external=1000*GiB;
 const guard=createDiskAdmission({probe:async paths=>paths.includes('/external')?external:local,paths:()=>['/internal']});
 const spec={...write,volume:'external-id',workPaths:['/external'],paths:['/external'],tempOnWorkVolume:true};
 await guard.reserve('a',spec);await guard.reserve('b',spec);assert.equal(guard.status.reservedBytes,0);
 local=FLOOR-GiB;
 await assert.rejects(guard.reserve('c',spec),/internal drive/);
 await guard.refresh();assert.equal(guard.status.deferred.length,1,'ample external capacity does not clear an internal shortage');
 local=100*GiB;external=FLOOR-GiB;
 await assert.rejects(guard.reserve('d',spec),/external drive/);
 external=1000*GiB;await guard.reserve('e',spec);assert.equal(guard.status.blocked,false);
});

test('disk holds belong to Warp, preserve failing CI, and clear on recovery or head change',()=>{
 const pr={state:'OPEN',headRefOid:'head',statusCheckRollup:[{name:'test',status:'COMPLETED',conclusion:'FAILURE'}]};
 const entry={state:'waiting',owner:'upstream'};
 setDiskHold(pr,entry,new Error('Need disk space'));
 assert.equal(entry.owner,'warpspeed');assert.equal(entry.state,'held');
 assert.equal(nextAction(pr).owner,'Warp Speed');assert.equal(prSignals(pr).ci.failed,1);
 assert.equal(nextAction({...pr,headRefOid:'new'}).label,'Investigate CI failures');
 setDiskHold(pr,entry);assert.equal(pr.executionHold,undefined);assert.equal(entry.diskHold,undefined);
 assert.equal(nextAction(pr).label,'Investigate CI failures');
});

test('host disk requests lower internal temp reservations only for a known single-project external run',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'ws-temp-budget-'));t.after(()=>rm(dir,{recursive:true,force:true}));
 const external=join(dir,'external'),alias=join(dir,'alias');await mkdir(external);await symlink(external,alias,'dir');
 const project={id:'outside',repo:'outside/repo'},other={id:'other',repo:'other/repo'};
 const state={projects:[project,other],prs:[],settings:{externalStorage:{id:'drive',root:external},projectStorage:{[project.repo]:{location:'external'},[other.repo]:{location:'external'}},workspaces:{[project.repo]:join(alias,'checkout')}}};
 const request=diskRequest(state,{command:'goal',scope:[project]}, {},'/engine');
 assert.equal(request.volume,'drive');assert.equal(request.tempOnWorkVolume,true);
 const env=await externalProjectTempEnv(alias,{TMPDIR:'/internal'});
 assert.equal(env.TMPDIR,await realpath(join(external,'.ws-tmp','tmp')));assert.equal(env.TMP,env.TMPDIR);assert.equal(env.TEMP,env.TMPDIR);
 assert.deepEqual(await externalProjectTempEnv(undefined,{TMPDIR:'/internal'}),{TMPDIR:'/internal'},'a triage of an external project has no checkout and still starts');
 assert.equal(diskRequest(state,{command:'goal',scope:[project,other]}).tempOnWorkVolume,false);
 assert.equal(diskRequest(state,{command:'goal',scope:[project]},{workspace:'/unverified'}).tempOnWorkVolume,false);
 assert.equal(diskRequest(state,{command:'read',scope:[project],readOnly:true}).tempOnWorkVolume,false);
 const missing=diskRequest({...state,settings:{...state.settings,externalStorage:{}}},{command:'goal',scope:[project],volume:'forged',tempOnWorkVolume:true});
 assert.equal(missing.volume,'internal');assert.equal(missing.tempOnWorkVolume,false);
 const maintenance=diskRequest(state,{command:'learn',scope:[project],selfApply:true,volume:'forged',tempOnWorkVolume:true},{},'/engine');
 assert.equal(maintenance.volume,'internal');assert.deepEqual(maintenance.paths,['/engine']);
});

test('host disk requests preserve project-line selection for repository-wide repairs',()=>{
 const main={id:'main',repo:'o/r',defaultBranch:'main'},v1={id:'v1',repo:'o/r',branch:'v1',branchOf:'main'};
 const prs=[{id:'a',repo:'o/r',state:'OPEN',baseRefName:'main',headRefName:'a'},{id:'b',repo:'o/r',state:'OPEN',baseRefName:'v1',headRefName:'b'}];
 const state={projects:[main,v1],prs,settings:{}};
 assert.deepEqual(diskRequest(state,{command:'repair',scope:[main]}).prs.map(p=>p.id),['a']);
 assert.deepEqual(diskRequest(state,{command:'repair',scope:[v1]}).prs.map(p=>p.id),['b']);
});

test('unknown capacity fails closed without leaking a reservation',async()=>{
 const guard=createDiskAdmission({probe:async()=>{throw new Error('EACCES');}});
 await assert.rejects(guard.reserve('no-read',write),e=>e.diskHold&&/could not be checked/i.test(e.message));
 assert.equal(guard.status.freeBytes,null);assert.equal(guard.status.reservedBytes,0);
});

test('capacity uses writable available blocks, checks every volume and handles a not-yet-created workspace',async()=>{
 const calls=[];
 const bytes=await availableDisk(['/new/work','/other'],{statfs:async path=>{
  calls.push(path);
  if(path==='/new/work')throw Object.assign(new Error('missing'),{code:'ENOENT'});
  return {bavail:path==='/other'?5:10,bfree:100,bsize:GiB};
 }});
 assert.equal(bytes,5*GiB);assert.deepEqual(calls,['/new/work','/new','/other']);
});

test('a machine sets its own disk floor in GB, and a missing or bad value keeps the default',async()=>{
 const {diskLine}=await import('../lib/disk-admission.js');
 assert.equal(diskLine('6',50*GiB),6*GiB);assert.equal(diskLine('0.5',50*GiB),GiB/2);
 for(const v of [undefined,'','0','-3','lots'])assert.equal(diskLine(v,50*GiB),50*GiB);
});

test('without a configured floor no work is held, even when free space is low or unreadable',async()=>{
 const saved=process.env.WARPSPEED_DISK_FLOOR_GB;delete process.env.WARPSPEED_DISK_FLOOR_GB;
 try{const m=await import('../lib/disk-admission.js?nofloor');assert.equal(m.DISK_RESERVE_BYTES,0);assert.equal(m.DISK_STOP_BYTES,0);
  let fail=false;const guard=m.createDiskAdmission({probe:async()=>{if(fail)throw new Error('statfs');return GiB/4;},paths:()=>['/x']});
  assert.equal((await guard.refresh()).blocked,false);assert.equal(await guard.reserve('r1',{}),0);
  fail=true;assert.equal((await guard.refresh()).blocked,false);assert.equal(await guard.reserve('r2',{}),0);}
 finally{if(saved!==undefined)process.env.WARPSPEED_DISK_FLOOR_GB=saved;}
});
