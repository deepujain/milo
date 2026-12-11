// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,realpath,symlink,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
import {agentCommand,agentResumeCommand,cursorWorkspace,externalProjectTempEnv} from '../lib/agent-runtime.js';

async function fixture(){
 const temp=await mkdtemp(join(tmpdir(),'ws-agent-storage-')),dir=await realpath(temp),physical=join(dir,'external/owner/project'),alias=join(dir,'internal/project');
 await mkdir(join(physical,'checkout/.git'),{recursive:true});await mkdir(join(dir,'internal'),{recursive:true});
 await symlink(physical,alias,'dir');
 return {dir,physical,alias,cleanup:()=>rm(dir,{recursive:true,force:true})};
}
const roots=command=>JSON.parse(command.args.find(a=>a.startsWith('sandbox_workspace_write.writable_roots=')).split('=').slice(1).join('='));

test('fresh and resumed Codex runs use physical external roots while preserving their sandbox and Git grants',async()=>{
 const f=await fixture();try{
  const options={cwd:join(f.alias,'checkout'),dirs:[join(f.alias,'checkout'),join(f.physical,'checkout'),join(f.alias,'pr-99')],gitDirs:[join(f.alias,'checkout/.git')],prompt:'Continue saved work.'};
  const fresh=agentCommand(options);
  assert.equal(fresh.args[fresh.args.indexOf('-C')+1],join(f.physical,'checkout'));
  assert.deepEqual(fresh.args.flatMap((a,i)=>a==='--add-dir'?[fresh.args[i+1]]:[]),[join(f.physical,'checkout'),join(f.physical,'pr-99')]);
  assert.deepEqual(roots(fresh),[join(f.physical,'checkout/.git')]);
  assert.equal(fresh.args[fresh.args.indexOf('-s')+1],'workspace-write');
  const resumed=agentResumeCommand({...options,threadId:'existing-thread'});
  assert.equal(resumed.cwd,join(f.physical,'checkout'));
  assert.deepEqual(roots(resumed),[join(f.physical,'checkout'),join(f.physical,'pr-99'),join(f.physical,'checkout/.git')]);
  assert.ok(!resumed.args.join('\n').includes(f.alias));assert.ok(resumed.args.includes('existing-thread'));
  assert.ok(!roots(resumed).includes(f.physical),'a future worktree does not grant its parent instead');
 }finally{await f.cleanup();}
});

test('Cursor finds one project workspace across saved aliases and physical worktrees',async()=>{
 const f=await fixture();try{
  assert.equal(cursorWorkspace([join(f.alias,'checkout'),join(f.physical,'pr-99')],'/engine'),f.physical);
  for(const command of [agentCommand({agent:'cursor',cwd:f.alias,readOnly:false,prompt:'task'}),agentResumeCommand({agent:'cursor',cwd:f.alias,threadId:'t',prompt:'task'})]){
   assert.equal(command.args[command.args.indexOf('--workspace')+1],f.physical);
  }
 }finally{await f.cleanup();}
});

test('a disconnected storage alias never becomes an internal writable-root fallback',async()=>{
 const f=await fixture();try{
  await rm(f.physical,{recursive:true});
  assert.throws(()=>agentCommand({cwd:'/engine',dirs:[join(f.alias,'pr-99')],prompt:'task'}),/unavailable storage/);
  assert.throws(()=>agentResumeCommand({cwd:'/engine',dirs:[join(f.alias,'pr-99')],threadId:'t',prompt:'task'}),/unavailable storage/);
 }finally{await f.cleanup();}
});

test('a publishing child inherits the physical project temp directory',async()=>{
 const f=await fixture();try{
  const env=await externalProjectTempEnv(f.alias,process.env);
  const script=`
   const fs=require('node:fs'), path=require('node:path'), assert=require('node:assert/strict');
   const expected=process.argv[1];
   for(const key of ['TMPDIR','TMP','TEMP'])assert.equal(process.env[key],expected);
   require('node:child_process').execFileSync('git',['--version']);
   const file=path.join(expected,'probe');
   fs.writeFileSync(file,'ok',{flag:'wx'});
   fs.unlinkSync(file);
   assert.ok(!fs.existsSync(file));
  `;
  const {args}=agentCommand({cwd:f.alias,prompt:''});
  const policy=args.find(arg=>arg.startsWith('shell_environment_policy.include_only='));
  const allowed=JSON.parse(policy.slice(policy.indexOf('=')+1));
  const shellEnv=Object.fromEntries(Object.entries(env).filter(([key])=>allowed.includes(key)));
  execFileSync(process.execPath,['-e',script,join(f.physical,'.ws-tmp','tmp')],{env:shellEnv});
 }finally{await f.cleanup();}
});
