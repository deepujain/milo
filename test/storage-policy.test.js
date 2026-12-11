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
