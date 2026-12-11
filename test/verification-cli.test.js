// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,readFile,stat,chmod,rm} from 'node:fs/promises';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {join,resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {discoverProjects} from '../lib/projects.js';
import {preflightPlan,stationCommand,stationFor} from '../lib/preflight.js';
const exec=promisify(execFile),cli=resolve('scripts/ws-check.mjs');

test('real CLI checks prerequisites, compares commits, writes a private receipt and rejects unavailable setup',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'ws-verification-cli-')),before=join(dir,'before'),after=join(dir,'after'),bin=join(dir,'bin'),receipt=join(dir,'receipt.json');
 const git=(cwd,...args)=>exec('git',args,{cwd});
 try{
  await mkdir(before);await mkdir(bin);await mkdir(join(dir,'hooks'));
  await git(before,'init','-q');
  for(const [k,v] of [['core.hooksPath',join(dir,'hooks')],['user.name','Fixture'],['user.email','fixture@example.com'],['commit.gpgSign','false']])await git(before,'config',k,v);
  await writeFile(join(before,'.gitignore'),'.venv/\n');await writeFile(join(before,'value'),'broken');await git(before,'add','.');await git(before,'commit','-qm','Before');
  await git(before,'worktree','add','-q','--detach',after,'HEAD');await writeFile(join(after,'value'),'fixed');await git(after,'add','value');await git(after,'commit','-qm','After');
  for(const side of [before,after]){await mkdir(join(side,'.venv/bin'),{recursive:true});await writeFile(join(side,'.venv/bin/python'),'#!/bin/sh\nexit 0\n',{mode:0o755});}
  await writeFile(join(bin,'uv'),`#!/usr/bin/env node
const fs=require('node:fs');if(process.argv.includes('--version'))console.log('fixture uv');else process.exit(fs.readFileSync('value','utf8')==='fixed'?0:1);
`,{mode:0o755});
  const invoke=async(cwd,args)=>{try{return {code:0,...await exec(process.execPath,[cli,'skillevaluator',...args],{cwd,env:{...process.env,PATH:bin+':'+process.env.PATH}})};}catch(e){return e;}};
  const doctor=await invoke(after,['doctor','--station','test','--json']);assert.equal(doctor.code,0);assert.equal(JSON.parse(doctor.stdout).unavailable.length,0);
  // Existing output files must also be made private before receiving evidence.
  await writeFile(receipt,'old');await chmod(receipt,0o644);
  let result=await invoke(after,['compare','test','--before',before,'--after',after,'--json','--output',receipt]);
  assert.equal(result.code,0,result.stderr);assert.equal(JSON.parse(result.stdout).demonstrated,true);
  assert.equal(JSON.parse(await readFile(receipt)).outcome,'fixed');assert.equal((await stat(receipt)).mode&0o777,0o600);
  await writeFile(join(after,'.venv/bin/python'),'#!/bin/sh\nexit 1\n',{mode:0o755});
  result=await invoke(after,['compare','test','--before',before,'--after',after,'--json']);
  assert.equal(result.code,2);assert.equal(JSON.parse(result.stdout).outcome,'unavailable');assert.equal(JSON.parse(result.stdout).demonstrated,false);
  assert.equal((await invoke(after,['station','not-a-real-check'])).code,2);
 }finally{await rm(dir,{recursive:true,force:true});}
});

test('Active project contracts parse, carry repository provenance and use shell-valid recipes',async()=>{
 const projects=await discoverProjects(resolve('library'));
 const names=['skillevaluator','rea','openclaw','inspect-ai','photocraft','megatron-lm','apache/airflow','kubernetes','clawhub','superset','leaflet','skillspector','apache/spark','hermes-agent','litellm','switchyard'];
 for(const name of names){
  const p=projects.find(p=>p.adapter===resolve('library/projects',name,'SKILL.md'));assert.ok(p, name);assert.ok(p.checks, name);assert.equal(p.checks.issues,undefined,name);
  assert.equal(p.checks.provenance.repository.toLowerCase(),p.url.toLowerCase());
  assert.ok(p.checks.provenance.sources.every(s=>s.path&&/^[a-f\d]{40}$/.test(s.blob||s.revision)),name);
  for(const c of [...preflightPlan(p.checks,['example.py','example.rs','example.ts']),...p.checks.stations.map(s=>({command:stationCommand(s,{tests:['tests/example'],base:'main'})}))])await exec('sh',['-n','-c',c.command]);
 }
 assert.equal(stationFor({stations:[{check:'test'},{check:'typecheck tests'}]},'typecheck tests (linux)').check,'typecheck tests');
});
