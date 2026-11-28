import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,rm,symlink} from 'node:fs/promises';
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
