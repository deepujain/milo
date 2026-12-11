// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,rm,realpath,symlink} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {resolveCheckout,prCheckouts} from '../lib/checkouts.js';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
test('runs that start together for one repository share a single clone',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'warpspeed-clone-'));
 try{
  let clones=0;const made=new Set();
  const exec=async(cmd,args)=>{
   if(cmd==='gh'){clones++;await new Promise(r=>setTimeout(r,30));if(made.has(args[3]))throw new Error(`fatal: destination path '${args[3]}' already exists`);await mkdir(args[3],{recursive:true});made.add(await realpath(args[3]));return {stdout:''};}
   if(args[2]==='remote'&&args[3]==='get-url'){if(made.has(args[1])&&args[4]==='origin')return {stdout:'https://github.com/eBay/nvidiagpubeat.git\n'};throw new Error('no remote');}
   return {stdout:''};
  };
  const opts={repo:'eBay/nvidiagpubeat',dataDir:join(dir,'data'),worktrees:join(dir,'worktrees'),exec,adapter:join(dir,'none.md'),searchRoots:[]};
  const [a,b,c]=await Promise.all([resolveCheckout(opts),resolveCheckout(opts),resolveCheckout(opts)]);
  assert.equal(clones,1);assert.equal(a.directory,b.directory);assert.equal(b.directory,c.directory);
 }finally{await rm(dir,{recursive:true,force:true});}
});

test('discovers existing linked worktrees by upstream without cloning or changing files',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'warpspeed-checkout-'));
 try{
  const work=join(dir,'worktrees','inspect-ai','inspect_ai');await mkdir(work,{recursive:true});await writeFile(join(work,'.git'),'gitdir: elsewhere');
  const calls=[];
  const exec=async(cmd,args)=>{calls.push([cmd,args]);assert.equal(cmd,'git');if(args.at(-1)==='upstream')return {stdout:'https://github.com/UKGovernmentBEIS/inspect_ai.git\n'};throw Error('no origin');};
  const result=await resolveCheckout({repo:'UKGovernmentBEIS/inspect_ai',dataDir:join(dir,'state'),searchRoots:[dir],exec});
  assert.equal(result.directory,await realpath(work));assert.equal(result.remote,'upstream');assert.equal(calls.length,1);
 }finally{await rm(dir,{recursive:true,force:true});}
});
test('does not silently replace an explicitly configured mismatched checkout',async()=>{
 await assert.rejects(resolveCheckout({repo:'owner/repo',configured:tmpdir(),dataDir:tmpdir(),exec:async()=>({stdout:'https://github.com/other/repo'})}),/Configured checkout/);
 await assert.rejects(resolveCheckout({repo:'owner/repo',configured:tmpdir(),saved:true,dataDir:tmpdir(),exec:async()=>({stdout:'https://github.com/other/repo'})}),/Configured checkout/,'a saved folder that exists but points elsewhere still stops');
});
test('a saved checkout deleted by cleanup is found again or cloned fresh',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'warpspeed-checkout-'));
 try{
  const gone=join(dir,'worktrees','inspect-ai','inspect_ai'),notes=[],calls=[];
  const exec=async(cmd,args)=>{calls.push(cmd);if(cmd==='gh'){await mkdir(args[3],{recursive:true});return {stdout:''};}if(args[0]==='-C'&&args[1].includes('checkouts')&&args.at(-1)==='origin')return {stdout:'https://github.com/UKGovernmentBEIS/inspect_ai.git'};throw Error('no remote');};
  await assert.rejects(resolveCheckout({repo:'UKGovernmentBEIS/inspect_ai',configured:gone,dataDir:join(dir,'state'),searchRoots:[],exec}),/Configured checkout/,'an explicit override is never replaced');
  const result=await resolveCheckout({repo:'UKGovernmentBEIS/inspect_ai',configured:gone,saved:true,dataDir:join(dir,'state'),searchRoots:[],exec,onProgress:m=>notes.push(m)});
  assert.match(result.directory,/checkouts\/ukgovernmentbeis--inspect_ai$/);assert.ok(calls.includes('gh'));
  assert.match(notes[0],/no longer exists/);
 }finally{await rm(dir,{recursive:true,force:true});}
});
test('a fresh clone goes under the worktree folder next to the project worktrees, and an older Warp Speed clone is reused',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'warpspeed-checkout-'));
 try{
  const wt=join(dir,'worktrees'),calls=[],has=new Set();
  const exec=async(cmd,args)=>{calls.push(cmd);if(cmd==='gh'){await mkdir(args[3],{recursive:true});has.add(await realpath(args[3]));return {stdout:''};}
   if(args[0]==='-C'&&has.has(args[1])&&args.at(-1)==='origin')return {stdout:'https://github.com/owner/repo.git'};throw Error('no remote');};
  const made=await resolveCheckout({repo:'Owner/Repo',dataDir:join(dir,'state'),worktrees:wt,searchRoots:[],exec});
  assert.equal(made.directory,await realpath(join(wt,'owner','repo','checkout')));
  const old=join(dir,'state','checkouts','other--repo');await mkdir(old,{recursive:true});has.add(await realpath(old));
  const ex2=async(cmd,args)=>{if(cmd==='gh')throw Error('must not clone');if(args[0]==='-C'&&has.has(args[1])&&args.at(-1)==='origin')return {stdout:'https://github.com/other/repo'};throw Error('no remote');};
  assert.equal((await resolveCheckout({repo:'other/repo',dataDir:join(dir,'state'),worktrees:wt,searchRoots:[],exec:ex2})).directory,await realpath(old));
 }finally{await rm(dir,{recursive:true,force:true});}
});

test('saved publication finds a standalone PR repair that git worktree list cannot see, without accepting foreign folders',async()=>{
 const base=await realpath(await mkdtemp(join(tmpdir(),'ws-publication-checkouts-'))),home=join(base,'o','r'),exec=promisify(execFile);
 const env={...process.env,GIT_CONFIG_GLOBAL:'/dev/null',GIT_AUTHOR_NAME:'t',GIT_AUTHOR_EMAIL:'t@t',GIT_COMMITTER_NAME:'t',GIT_COMMITTER_EMAIL:'t@t'};
 const git=(dir,...a)=>exec('git',['-C',dir,...a],{env});
 const make=async(path,repo)=>{await mkdir(path,{recursive:true});await git(path,'init','-q','-b','main');await git(path,'remote','add','origin',`https://github.com/${repo}`);await writeFile(join(path,'a'),'a');await git(path,'add','a');await git(path,'commit','-qm','fixture');return path;};
 try{
  const checkout=await make(join(home,'checkout'),'o/r'),linked=join(home,'pr-867');await git(checkout,'worktree','add','-q','-b','repair',linked);
  const standalone=await make(join(home,'pr-867-3'),'o/r');await make(join(home,'pr-867-foreign'),'other/repo');await make(join(home,'pr-868'),'o/r');
  const outside=await make(join(base,'outside'),'o/r');await symlink(outside,join(home,'pr-867-escape'));
  assert.ok(!(await git(checkout,'worktree','list','--porcelain')).stdout.includes(standalone),'the old lookup misses a standalone clone');
  assert.deepEqual((await prCheckouts({home,repo:'o/r',number:867,exec})).sort(),[linked,standalone].sort());
  assert.deepEqual(await prCheckouts({home,repo:'o/r',number:0,exec}),[]);
 }finally{await rm(base,{recursive:true,force:true});}
});
