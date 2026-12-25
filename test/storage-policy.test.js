// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const source=readFileSync(new URL('../server.js',import.meta.url),'utf8');

test('work runs from where the project is now and waits only while a move is in progress',async()=>{
 const project={id:'active',repo:'owner/project'},core={id:'core',repo:'owner/core'};
 const store={state:{projects:[project,core],settings:{externalStorage:{id:'drive',autoCold:true},workspaces:{}}}};
 const cleaningProjects=new Set();let connected=true;
 const assertStorage=new Function('store','cleaningProjects','assertExternal','busyError',/async function storageAssert\(spec,continuing=false\)\{[\s\S]*?\n\}/.exec(source)[0]+';return storageAssert;')(
  store,cleaningProjects,async()=>{if(!connected)throw Object.assign(new Error('Drive disconnected'),{storageHold:true,busy:true});},message=>Object.assign(new Error(message),{busy:true}));
 const spec={command:'goal',scope:[project]};
 connected=false;
 await assert.doesNotReject(assertStorage(spec),'an internal project due to move keeps working where it is');
 store.state.settings.projectStorage={'owner/project':{location:'external'}};
 await assert.rejects(assertStorage(spec),/Drive disconnected/,'an external project needs its drive');
 connected=true;await assert.doesNotReject(assertStorage(spec));
 cleaningProjects.add(project.repo);await assert.rejects(assertStorage(spec),e=>e.storageHold&&/moving or recovering/.test(e.message));
 cleaningProjects.clear();
 store.state.storageMoves={'owner/project':{phase:'verifying'}};
 await assert.rejects(assertStorage(spec),e=>e.storageHold,'a move in progress still holds its project');
});

test('a running Repair never stops to let its project move',()=>{
 assert.doesNotMatch(source,/yieldGoalForStorage/);
 assert.doesNotMatch(/const nap=async ms=>[^\n]+/.exec(source)[0],/storageMovePending/);
});

test('a confirmed project move waits for idle, survives a reload and never treats a queue entry as a partial copy',async()=>{
 const project={repo:'apache/iceberg',id:'ice'},state={projects:[project],settings:{externalStorage:{id:'fixture'},workspaces:{'apache/iceberg':'/repo'}},storageMoves:{}};
 let busy=true,reloading=false;const moves=[];
 const deps={store:{state},worktreeHome:()=>'/home',worktreeBase:()=>'',coreRepository:()=>false,preparingHomes:new Map(),cleaningProjects:new Set(),busyError:message=>Error(message),
  managedExternal:()=>false,storageMoving:0,STORAGE_MOVE_LIMIT:2,idleProjectBusy:()=>busy,shuttingDown:false,devDraining:()=>false,devReload:{pending:()=>reloading},
  storageCheckpoint:async move=>{state.storageMoves[move.repo]=structuredClone(move);},moveStorage:async(p,location)=>moves.push([p.repo,location])};
 const code=source.slice(source.indexOf('async function requestDisk('),source.indexOf('async function moveStorage('))+
  source.slice(source.indexOf('function recoverStorageTick()'),source.indexOf("\nfor(const move of Object.values(store.state.storageMoves",source.indexOf('function recoverStorageTick()')));
 const {requestDisk,recoverStorageTick}=Function(...Object.keys(deps),code+';return {requestDisk,recoverStorageTick};')(...Object.values(deps));
 assert.deepEqual(await requestDisk(project,'external'),{queued:true});
 assert.equal(state.storageMoves[project.repo].phase,'queued');
 await assert.rejects(requestDisk(project,'external'),/in progress/);
 recoverStorageTick();assert.deepEqual(moves,[]);
 busy=false;reloading=true;recoverStorageTick();assert.deepEqual(moves,[]);
 reloading=false;recoverStorageTick();assert.deepEqual(moves,[[project.repo,'external']]);
});
