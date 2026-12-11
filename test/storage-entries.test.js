// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,rm,symlink,readdir} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {verifyStorageEntries} from '../lib/storage-entries.js';

test('entry verification accepts decomposed Unicode names and rejects real missing, extra and changed entries',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'ws-storage-names-'));t.after(()=>rm(dir,{recursive:true,force:true}));
 const a=join(dir,'a'),b=join(dir,'b');await mkdir(join(a,'modèles'),{recursive:true});await mkdir(join(b,'modèles'),{recursive:true});
 await writeFile(join(a,'modèles','saved.sock'),'ordinary evidence');await writeFile(join(b,'modèles','saved.sock'),'ordinary evidence');
 await verifyStorageEntries(a,b);
 await writeFile(join(b,'extra'),'unexpected');await assert.rejects(verifyStorageEntries(a,b),/extra entry: extra/);await rm(join(b,'extra'));
 await rm(join(b,'modèles','saved.sock'));await assert.rejects(verifyStorageEntries(a,b),/missing or changed entry/);
 await symlink('/does-not-exist',join(b,'modèles','saved.sock'));await assert.rejects(verifyStorageEntries(a,b),/missing or changed entry/);
});

test('entry verification never follows links into another tree',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'ws-storage-link-'));t.after(()=>rm(dir,{recursive:true,force:true}));
 const a=join(dir,'a'),b=join(dir,'b');await mkdir(a);await mkdir(b);
 await symlink('/does-not-exist',join(a,'saved'));await symlink('/does-not-exist',join(b,'saved'));
 await verifyStorageEntries(a,b);
});

test('large entry scans overlap drive reads within a fixed bound and still reject nested differences',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'ws-storage-bounded-'));t.after(()=>rm(dir,{recursive:true,force:true}));
 const a=join(dir,'a'),b=join(dir,'b');
 for(const base of [a,b])for(let i=0;i<24;i++)await mkdir(join(base,String(i),'nested'),{recursive:true});
 let active=0,peak=0,reads=0;
 const readDirectory=async(...args)=>{
  active++;peak=Math.max(peak,active);reads++;
  try{await new Promise(r=>setTimeout(r,2));return await readdir(...args);}finally{active--;}
 };
 await verifyStorageEntries(a,b,{readDirectory});
 assert.equal(reads,98,'both sides of every directory are verified');assert.ok(peak>2,'independent directories overlap');assert.ok(peak<=16,'at most eight pairs read concurrently');
 await writeFile(join(b,'23','nested','unexpected'),'keep original');
 await assert.rejects(verifyStorageEntries(a,b,{readDirectory}),/extra entry: 23\/nested\/unexpected/);
});
