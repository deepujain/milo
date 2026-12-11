// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {storageLocation,storageTotals,forgetStorage,storageMoveStatus} from '../public/storage-usage.js';

test('project totals distinguish completed external placements from internal path aliases',()=>{
 const disk={projects:[{repo:'Home/Repo',checkout:10,active:20,older:5,cache:12},{repo:'Cold/Repo',checkout:30,active:40,older:15,cache:25,trees:[{path:'/internal/alias/pr-2',bytes:40}]}]};
 const placements={'cold/repo':{location:'external',home:'/internal/alias',path:'/Volumes/External/cold/repo'}};
 assert.equal(storageLocation(disk.projects[0],placements),'internal');
 assert.equal(storageLocation(disk.projects[1],placements),'external');
 assert.deepEqual(storageTotals(disk,placements),{internal:35,external:85,total:120},'caches and tree details are already in measured usage and must not be counted twice');
 assert.deepEqual(storageTotals(disk),{internal:120,external:0,total:120},'existing installations without external storage keep their total');
 assert.deepEqual(storageTotals(null),{internal:0,external:0,total:0});
 assert.deepEqual(storageTotals(disk,{}),{internal:120,external:0,total:120},'returning a project to internal storage updates the split without remeasuring');
});

test('drive totals reflect completed cleanup on the correct drive',()=>{
 const disk={projects:[{repo:'o/r',checkout:10,active:40,older:0,cache:0,activeTrees:1,olderTrees:0,trees:[{path:'/alias/pr-1',kind:'open',bytes:40}]}]};
 const placements={'o/r':{location:'external'}};
 assert.deepEqual(storageTotals(forgetStorage(disk,[{path:'/alias/pr-1'}]),placements),{internal:0,external:10,total:10});
 assert.deepEqual(storageTotals(disk,placements),{internal:0,external:50,total:50},'the saved snapshot is not mutated');
});

test('storage refreshes retain the age of the cached measurement',()=>{
 const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
 const when=new Function('relative',app.match(/const diskWhen=d=>[^\n]*/)[0]+';return diskWhen;')(()=> '14 hours ago');
 assert.equal(when({at:'past',busy:true}),'measured 14 hours ago · updating…');
 assert.equal(when({at:'past',busy:false}),'measured 14 hours ago');
 assert.equal(when({busy:true}),'Not yet measured · updating…');
});

test('storage rows summarize failures without rendering command output or stale errors',()=>{
 const error='Command failed: rsync -a /Users/private/source /Volumes/Drive/stage\nlocked.md: Permission denied\n'.repeat(20);
 const failed=storageMoveStatus({phase:'copying',error});
 assert.equal(failed.label,'Move paused');
 assert.match(failed.detail,/permissions.*Retrying automatically/);
 assert.doesNotMatch(failed.detail,/rsync|\/Users\/|locked\.md/);
 assert.equal(storageMoveStatus({phase:'copying'}).label,'Moving to drive');
 assert.deepEqual(storageMoveStatus({phase:'completed',error}),{label:'',detail:''});
});
