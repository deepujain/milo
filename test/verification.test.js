// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {parseChecks,preflightPlan,runPreflight} from '../lib/preflight.js';
import {requirementsFor,runComparison,verifyRequirements} from '../lib/verification.js';
const exec=promisify(execFile);

test('declared prerequisites are checked once and unavailable setup cannot count as a failed product check',async()=>{
 const checks=parseChecks(JSON.stringify({requirements:[{id:'python',name:'Python',run:'python --version',hint:'Use the repository Python environment.'}],preflight:[{name:'Lint',run:'ruff check .',requires:['python']},{name:'Tests',run:'pytest',requires:['python']}]}));
 let probes=0,commands=0;
 const fake=async(_bin,args)=>{if(args[1]==='python --version'){probes++;throw Object.assign(Error('not installed'),{code:127});}commands++;return {stdout:''};};
 const out=await runPreflight({dir:'/fixture',plan:preflightPlan(checks),exec:fake});
 assert.equal(probes,1);assert.equal(commands,0);assert.equal(out.failed.length,0);assert.equal(out.skipped.length,2);assert.ok(out.skipped.every(x=>x.kind==='prerequisite'));
 const bad=parseChecks(JSON.stringify({requirements:[{id:'x',run:'true'}],preflight:[{name:'Missing prerequisite',run:'true',requires:['absent']}]}));
 assert.match(bad.issues[0],/Unknown prerequisite/);assert.ok(preflightPlan(bad)[0].unavailable);
 assert.equal(requirementsFor({requirements:[{id:'gpu',run:'nvidia-smi',optional:true}]}).length,0,'a GPU is needed only by a recipe that selects it');
});

test('real before/after commands distinguish a demonstrated fix, two passing runs and dirty candidate input',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'ws-compare-')),before=join(dir,'before'),after=join(dir,'after');
 const git=(path,args)=>exec('git',['-C',path,...args]);
 try{
  await mkdir(before);await git(before,['init','-q']);await mkdir(join(dir,'hooks'));
  for(const [k,v] of [['core.hooksPath',join(dir,'hooks')],['user.name','Fixture'],['user.email','fixture@example.com'],['commit.gpgSign','false']])await git(before,['config',k,v]);
  await writeFile(join(before,'value'),'broken');await git(before,['add','value']);await git(before,['commit','-qm','Before']);
  await git(before,['worktree','add','-q','--detach',after,'HEAD']);
  await writeFile(join(after,'value'),'fixed');await git(after,['add','value']);await git(after,['commit','-qm','After']);
  const command=`node -e "process.exit(require('fs').readFileSync('value','utf8')==='fixed'?0:1)"`,plan={name:'Regression',command,requirements:[{id:'node',name:'Node',run:'node --version'}]};
  const fixed=await runComparison({before,after,plan,exec});assert.equal(fixed.outcome,'fixed');assert.equal(fixed.demonstrated,true);assert.notEqual(fixed.before.head,fixed.after.head);
  const same=await runComparison({before,after,plan:{...plan,command:'true'},exec});assert.equal(same.outcome,'both-pass');assert.equal(same.demonstrated,false);
  const missing=await runComparison({before,after,plan:{...plan,requirements:[{id:'missing',name:'Tool',run:'ws-no-such-tool-98765'}]},exec});assert.equal(missing.outcome,'unavailable');assert.equal(missing.demonstrated,false);
  await writeFile(join(after,'untracked-reproducer'),'changed');
  const dirty=await runComparison({before,after,plan,exec});assert.equal(dirty.exactHeads,false);assert.equal(dirty.demonstrated,false,'uncommitted inputs cannot prove the PR commit');
  await assert.rejects(runComparison({before,after:before,plan,exec}),/different physical checkouts/);
  await rm(join(after,'untracked-reproducer'));
  const mutating=await runComparison({before,after,plan:{...plan,command:'printf changed >>value'},exec});
  assert.equal(mutating.exactHeads,false);assert.equal(mutating.before.dirty,true,'commands that change source cannot certify the original revision');
 }finally{await rm(dir,{recursive:true,force:true});}
});

test('prerequisite success and failure are usable independently of any build or model',async()=>{
 const requirements=[{id:'available',name:'Available',run:'true'},{id:'missing',name:'Missing',run:'false',hint:'The approved runner needs this tool.'}];
 const result=await verifyRequirements({dir:tmpdir(),requirements,exec});assert.equal(result.results[0].state,'passed');assert.equal(result.unavailable[0].id,'missing');
});

test('malformed prerequisite references are contract errors instead of silently weakened recipes',()=>{
 for(const requires of ['python',{},[null],[42]]){
  const checks=parseChecks(JSON.stringify({preflight:[{name:'Lint',run:'true',requires}]}));
  assert.match(checks.issues[0],/requires must be a list/);assert.ok(preflightPlan(checks)[0].unavailable);
 }
});

test('missing Python setup and no-test results never demonstrate a fix',async()=>{
 const fake=async(_bin,args)=>{
  if(args.includes('rev-parse'))return {stdout:args.includes('/before')?'a'.repeat(40):'b'.repeat(40)};
  if(args.includes('status'))return {stdout:''};
  if(args[1]==='false')throw Object.assign(Error('collection failed'),{code:2,stderr:'ModuleNotFoundError: No module named pytest'});
  return {stdout:''};
 };
 // Use existing different directories; fake Git supplies the focused revision boundary.
 const result=await runComparison({before:tmpdir(),after:process.cwd(),plan:{name:'Missing setup',command:'false'},exec:fake});
 assert.equal(result.outcome,'unavailable');assert.equal(result.demonstrated,false);
});

test('a successful runner reporting zero tests does not count as evidence',async()=>{
 const fake=async(_bin,args)=>args.includes('rev-parse')?{stdout:'a'.repeat(40)}:args.includes('status')?{stdout:''}:{stdout:'No test files found, exiting with code 0'};
 const result=await runComparison({before:tmpdir(),after:process.cwd(),plan:{name:'No tests',command:'test-runner'},exec:fake});
 assert.equal(result.before.state,'unavailable');assert.equal(result.outcome,'unavailable');assert.equal(result.demonstrated,false);
});
