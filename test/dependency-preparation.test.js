// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,readFile,rm,symlink} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {prepareDependencies,needsDependencyPreparation} from '../lib/dependency-preparation.js';
const execute=promisify(execFile);
const exec=(bin,args,opts={})=>execute(bin,args,{...opts,encoding:'utf8',env:{...process.env,...opts.env,GIT_CONFIG_COUNT:'1',GIT_CONFIG_KEY_0:'protocol.file.allow',GIT_CONFIG_VALUE_0:'always'}});
const git=(path,args)=>exec('git',['-C',path,'-c','user.name=Fixture','-c','user.email=fixture@example.test','-c','commit.gpgsign=false',...args]);

test('host recovery initializes missing pinned dependencies while preserving archive sources and PR edits',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'ws-dependency-'));t.after(()=>rm(dir,{recursive:true,force:true}));
 const dependency=join(dir,'dep'),source=join(dir,'source'),checkout=join(dir,'checkout');
 await mkdir(dependency);await git(dependency,['init']);await writeFile(join(dependency,'CMakeLists.txt'),'# pinned source\n');await git(dependency,['add','.']);await git(dependency,['commit','-m','fixture']);
 const pinned=(await git(dependency,['rev-parse','HEAD'])).stdout.trim();
 await mkdir(source);await git(source,['init']);await writeFile(join(source,'pr.txt'),'original\n');await git(source,['add','.']);await git(source,['commit','-m','fixture']);
 for(const name of ['missing','archive'])await git(source,['submodule','add',dependency,'third_party/'+name]);
 await git(source,['commit','-am','fixture dependencies']);await exec('git',['clone','--no-local',source,checkout]);
 await writeFile(join(checkout,'third_party/archive','CMakeLists.txt'),'archive source kept\n');await writeFile(join(checkout,'pr.txt'),'uncommitted PR work\n');
 let updates=0;const hostExec=(bin,args,opts)=>{if(args.includes('update'))updates++;return exec(bin,args,opts);};
 const receipts=await Promise.all([1,2].map(()=>prepareDependencies({directory:checkout,exec:hostExec})));
 assert.equal(updates,1,'overlapping host preparation shares the dependency operation');
 assert.deepEqual(receipts[0].initialized,['third_party/missing']);assert.deepEqual(receipts[0].preserved,['third_party/archive']);
 assert.equal((await git(join(checkout,'third_party/missing'),['rev-parse','HEAD'])).stdout.trim(),pinned);
 assert.equal(await readFile(join(checkout,'pr.txt'),'utf8'),'uncommitted PR work\n');
 assert.equal(await readFile(join(checkout,'third_party/archive/CMakeLists.txt'),'utf8'),'archive source kept\n');
 assert.equal((await prepareDependencies({directory:checkout,exec:hostExec})).initialized.length,0);
});
test('dependency recovery preserves symlink destinations and surfaces failed preparation without claiming a build passed',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'ws-dependency-link-'));t.after(()=>rm(dir,{recursive:true,force:true}));
 const root=join(dir,'repo'),outside=join(dir,'outside');await mkdir(root);await mkdir(outside);await symlink(outside,join(root,'third_party'));
 let update=false;const host=async(_bin,args)=>{if(args.includes('update'))update=true;return {stdout:`160000 ${'a'.repeat(40)} 0\tthird_party/missing\0`};};
 assert.deepEqual((await prepareDependencies({directory:root,exec:host})).preserved,['third_party/missing']);assert.equal(update,false);
 await rm(join(root,'third_party'));await mkdir(join(root,'third_party'));
 const result=await prepareDependencies({directory:root,exec:async(bin,args)=>{if(args.includes('update'))throw {stderr:'Network unavailable'};return host(bin,args);}});
 assert.match(result.error,/Network unavailable/);assert.deepEqual(result.initialized,[]);assert.deepEqual(result.pending,['third_party/missing']);
});
test('only the relevant prior repair failure requests dependency recovery',()=>{
 const pr={id:'p',number:7};const failed={action:'goal',status:'completed',prIds:['p'],goal:{end:{reason:'Dependency preflight stops at third_party/protobuf with 20 source markers missing.'}}};
 assert.equal(needsDependencyPreparation(pr,[{...failed,status:'running'},failed]),true);
 const fetchFailure={action:'goal',status:'failed',prIds:['p'],error:'Command failed: git fetch origin main'};
 assert.equal(needsDependencyPreparation(pr,[fetchFailure,failed]),true,'a pre-agent transport failure preserves the actual repair diagnosis');
 assert.equal(needsDependencyPreparation(pr,[{...fetchFailure,agentStartedAt:'2026-12-01T10:00:00Z'},failed]),false,'a newer executed repair supersedes the older diagnosis');
 assert.equal(needsDependencyPreparation(pr,[{...failed,prIds:['other']}]),false);
 assert.equal(needsDependencyPreparation(pr,[{...failed,goal:{end:{reason:'The author must review the exact patch.'}}}]),false);
});
