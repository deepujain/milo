// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {guardedGitPush,guardedToolchain} from '../scripts/ws-guarded-git-push.mjs';
const exec=promisify(execFile);
async function fixture(t){
 const dir=await mkdtemp(join(tmpdir(),'warp-guarded-push-'));t.after(()=>rm(dir,{recursive:true,force:true}));
 const cwd=join(dir,'work'),remote=join(dir,'remote.git'),key=join(dir,'key'),allowed=join(dir,'allowed');await mkdir(cwd);
 await exec('ssh-keygen',['-q','-t','ed25519','-N','','-f',key]);
 await writeFile(allowed,`fixture@example.test ${await readFile(key+'.pub','utf8')}`);
 await exec('git',['init','--bare','--quiet','--template=',remote]);
 const git=async args=>(await exec('git',['-C',cwd,...args])).stdout;
 await git(['init','--quiet','--template=','-b','main']);
 for(const [name,value] of Object.entries({'user.name':'Fixture','user.email':'fixture@example.test','gpg.format':'ssh','user.signingkey':key,'gpg.ssh.allowedSignersFile':allowed,'commit.gpgsign':'true','core.hooksPath':join(cwd,'.git/hooks')}))await git(['config',name,value]);
 await writeFile(join(cwd,'file'),'before\n');await git(['add','file']);await git(['commit','-qm','Before']);
 await git(['remote','add','origin',remote]);await git(['push','origin','HEAD:refs/heads/main']);
 const expected=(await git(['rev-parse','HEAD'])).trim();
 await writeFile(join(cwd,'file'),'after\n');await git(['add','file']);await git(['commit','-qm','After']);
 const commit=(await git(['rev-parse','HEAD'])).trim();
 const hook=async code=>{await mkdir(join(cwd,'.git/hooks'),{recursive:true});await writeFile(join(cwd,'.git/hooks/pre-push'),`#!/bin/sh\nprintf ran >> hook-ran\nexit ${code}\n`,{mode:0o755});};
 const head=async()=>(await exec('git',['--git-dir',remote,'rev-parse','refs/heads/main'])).stdout.trim();
 return {cwd,git,remote,expected,commit,hook,head,spec:{cwd,remote:'origin',branch:'main',commit,expected}};
}

test('guarded publication preserves the literal refspec and runs the installed hook once',async t=>{
 const f=await fixture(t);await f.hook(0);
 const bad=await exec('/bin/zsh',['-fc','repair_sha=$1; printf "%s\\n" "$repair_sha:refs/heads/main"','--',f.commit]);
 assert.notEqual(bad.stdout.trim(),`${f.commit}:refs/heads/main`,'the old shell construction corrupts the refspec');
 assert.equal(await guardedGitPush(f.spec),f.commit);assert.equal(await f.head(),f.commit);
 assert.equal(await readFile(join(f.cwd,'hook-ran'),'utf8'),'ran');
 await assert.rejects(guardedGitPush(f.spec),/remote branch changed/);
 assert.equal(await readFile(join(f.cwd,'hook-ran'),'utf8'),'ran','a stale expected SHA never invokes another push');
});

test('guarded publication preserves hook rejection and never retries a failed push',async t=>{
 const f=await fixture(t);await f.hook(1);
 await assert.rejects(guardedGitPush(f.spec));assert.equal(await f.head(),f.expected);
 assert.equal(await readFile(join(f.cwd,'hook-ran'),'utf8'),'ran');
});

test('guarded publication refuses a dirty or different validation worktree',async t=>{
 const f=await fixture(t);await f.hook(0);
 await writeFile(join(f.cwd,'file'),'unvalidated\n');await assert.rejects(guardedGitPush(f.spec),/clean worktree/);
 await f.git(['checkout','--','file']);await f.git(['checkout','--detach',f.expected]);
 await assert.rejects(guardedGitPush(f.spec),/exact candidate/);assert.equal(await f.head(),f.expected);
});

test('guarded publication refuses a signed candidate whose pinned Node or npm is unavailable',async t=>{
 const f=await fixture(t);await f.hook(0);
 await writeFile(join(f.cwd,'.nvmrc'),process.version+'\n');
 await writeFile(join(f.cwd,'package.json'),'{"packageManager":"npm@99.97.0"}\n');
 await f.git(['add','.nvmrc','package.json']);await f.git(['commit','-qm','Pin validation tools']);
 const commit=(await f.git(['rev-parse','HEAD'])).trim();
 await assert.rejects(guardedToolchain({cwd:f.cwd,commit}),/package.json pins npm 99.97.0/);
 await assert.rejects(guardedGitPush({...f.spec,commit}),/package.json pins npm 99.97.0/);
 assert.equal(await f.head(),f.expected);
 await assert.rejects(readFile(join(f.cwd,'hook-ran')),error=>error.code==='ENOENT');
});

test('a lost push response is reconciled by reading the exact remote branch once',async t=>{
 const f=await fixture(t);await f.hook(0);
 let pushes=0;
 const disconnected=async(cmd,args,options)=>{
  const result=await exec(cmd,args,options);
  if(args.includes('push')){pushes++;throw Error('fatal: the remote end hung up unexpectedly');}
  return result;
 };
 assert.equal(await guardedGitPush(f.spec,disconnected),f.commit);
 assert.equal(pushes,1);
 assert.equal(await f.head(),f.commit);
 assert.equal(await readFile(join(f.cwd,'hook-ran'),'utf8'),'ran');
});
