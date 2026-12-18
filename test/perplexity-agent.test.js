// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtemp,rm,mkdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {GROK_RECOMMENDED,GROK_DEFAULT,PERPLEXITY_RECOMMENDED,perplexityChoice,perplexityModelId,updatePerplexityModels} from '../lib/agent-models.js';
import {agentCommand,agentResumeCommand,agentEvent,agentAccess,agentLabels,PROVIDER_AGENTS} from '../lib/agent-runtime.js';
import {fileJob,listJobs,claimJob,appendEvent,finishJob,textEvent,commandEvent,beat,perplexityConnection,bridgeDir} from '../lib/perplexity-bridge.js';
const script=fileURLToPath(new URL('../scripts/perplexity-agent.mjs',import.meta.url));
const until=async f=>{for(let i=0;i<200;i++){const v=await f();if(v)return v;await new Promise(r=>setTimeout(r,25));}throw Error('timed out');};

test('Perplexity is a fourth provider whose stages default to the Gemini models Grok Build uses',()=>{
 for(const [stage,id] of Object.entries(PERPLEXITY_RECOMMENDED))assert.equal(id,/neon/.test(GROK_RECOMMENDED[stage]??GROK_DEFAULT)?'gemini-neon':'gemini-4-carbon',stage);
 assert.equal(PROVIDER_AGENTS.perplexity,'perplexity');assert.equal(agentLabels.perplexity,'Perplexity');
 assert.equal(perplexityChoice({},'build'),PERPLEXITY_RECOMMENDED.build);
 assert.equal(perplexityChoice({perplexityModels:{default:'grok-4-7'}},'nope'),'grok-4-7');
 assert.equal(perplexityChoice({perplexityModels:{build:'gone'}},'build'),PERPLEXITY_RECOMMENDED.build);
 assert.equal(perplexityModelId('gpt-6-2-sol'),'gpt_6_2_sol');
 assert.deepEqual(updatePerplexityModels({perplexityModels:{build:'grok-4-7'}},{build:'',review:'gemini-neon'}),{review:'gemini-neon'});
 assert.throws(()=>updatePerplexityModels({},{build:'gpt-4'}),/supported Perplexity model/);
 assert.throws(()=>updatePerplexityModels({},{nope:'grok-4-7'}),/supported Perplexity model/);
});

test('Perplexity runs pass their folders and access as flags, and resume the same job',()=>{
 const ro=agentCommand({agent:'perplexity',readOnly:true,cwd:'/w',dirs:['/d'],model:'gemini-neon',prompt:'p'});
 assert.deepEqual(ro.args,['-p','--model','gemini-neon','--cwd','/w','--add-dir','/d','--read-only']);
 assert.match(ro.input,/USER COMMUNICATION RESTRICTION[\s\S]*\n\np$/);
 assert.match(agentAccess('perplexity',ro.args,true),/^Read only/);
 const w=agentCommand({agent:'perplexity',readOnly:false,fullAccess:true,cwd:'/w',gitDirs:['/g'],prompt:'p'});
 assert.deepEqual(w.args,['-p','--cwd','/w','--add-dir','/g','--full-access']);
 assert.deepEqual(agentResumeCommand({agent:'perplexity',threadId:'job-1',cwd:'/w',prompt:'p'}).args.slice(-2),['--resume','job-1']);
});

test('a job filed by the Perplexity agent streams the worker events and result back to Warp Speed',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'sf-pplx-')),env={...process.env,WARPSPEED_PERPLEXITY_DIR:dir,WARPSPEED_PERPLEXITY_POLL_MS:'20'};
 try{
  const child=spawn(process.execPath,[script,'-p','--model','claude-opus-5-5','--cwd','/w'],{env});let out='';child.stdout.on('data',c=>out+=c);child.stdin.end('fix it');
  const [job]=await until(()=>listJobs(env).then(j=>j.length&&j));
  assert.equal(job.prompt,'fix it');assert.equal(job.model,'claude-opus-5-5');assert.equal(job.cwd,'/w');
  await claimJob(job.id,'worker',env);await assert.rejects(claimJob(job.id,'other',env),/working/);
  await appendEvent(job.id,textEvent('Reading the code.'),env);await appendEvent(job.id,commandEvent('npm test'),env);
  await assert.rejects(finishJob(job.id,{text:'  \n'},env),/report is empty/);
  await finishJob(job.id,{text:'Done.'},env);
  assert.equal(await new Promise(r=>child.on('close',r)),0);
  const events=out.trim().split('\n').map(l=>agentEvent('perplexity',JSON.parse(l)));
  assert.deepEqual(events,[{kind:'start',threadId:job.id,model:'claude-opus-5-5'},{kind:'message',text:'Reading the code.'},{kind:'command',text:'npm test'},{kind:'message',text:'Done.'},{kind:'final',text:'Done.'}]);
 }finally{await rm(dir,{recursive:true,force:true});}
});

test('a Perplexity job carries the no-lazy-fetch boundary other agents get from their sandbox, and env prints it for the worker shell',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'sf-pplx-')),env={...process.env,WARPSPEED_PERPLEXITY_DIR:dir};
 try{
  const job=await fileJob({prompt:'p',readOnly:true},env);assert.deepEqual(job.env,{GIT_NO_LAZY_FETCH:'1'});
  const out=await new Promise(r=>{let o='';const c=spawn(process.execPath,[script,'env',job.id],{env});c.stdout.on('data',d=>o+=d);c.on('close',()=>r(o));});
  assert.equal(out,'export GIT_NO_LAZY_FETCH="1"\n');
 }finally{await rm(dir,{recursive:true,force:true});}
});

test('a resumed Perplexity turn carries the first turn\'s prompt, once, since each turn starts a fresh helper',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'sf-pplx-')),env={...process.env,WARPSPEED_PERPLEXITY_DIR:dir};
 try{
  const a=await fileJob({prompt:'Rebase and sign.'},env);assert.equal(a.prompt,'Rebase and sign.');
  const b=await fileJob({prompt:'Same direction as before.',resume:a.id},env);
  assert.match(b.prompt,/^EARLIER TURN[^\n]*\n\nRebase and sign\.\n\nTHIS TURN[^\n]*\n\nSame direction as before\.$/);
  const c=await fileJob({prompt:'Again.',resume:a.id},env);
  assert.equal(c.turn,3);assert.equal(c.first,'Rebase and sign.');assert.equal(c.prompt.match(/Rebase and sign/g).length,1);
 }finally{await rm(dir,{recursive:true,force:true});}
});

test('Perplexity counts as connected only while a worker has checked in within ten minutes',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'sf-pplx-')),env={WARPSPEED_PERPLEXITY_DIR:dir};
 try{
  assert.equal((await perplexityConnection(env)).connected,false);
  await beat('computer',env);
  assert.deepEqual([(await perplexityConnection(env)).connected,(await perplexityConnection(env)).account],[true,'computer']);
  assert.equal((await perplexityConnection(env,Date.now()+11*60000)).connected,false);
 }finally{await rm(dir,{recursive:true,force:true});}
});

test('after a rename the worker and the server still share the jobs folder that holds jobs',async()=>{
 const HOME=await mkdtemp(join(tmpdir(),'sf-bridge-')),env={HOME};
 try{
  assert.equal(bridgeDir(env),join(HOME,'.warpspeed','perplexity'),'a new machine starts in the current name');
  await mkdir(join(HOME,'.starfighter','perplexity','jobs'),{recursive:true});await mkdir(join(HOME,'.warpspeed','perplexity'),{recursive:true});
  assert.equal(bridgeDir(env),join(HOME,'.starfighter','perplexity'),'a heartbeat alone does not move the jobs');
  await mkdir(join(HOME,'.warpspeed','perplexity','jobs'));assert.equal(bridgeDir(env),join(HOME,'.warpspeed','perplexity'));
  assert.equal(bridgeDir({HOME,WARPSPEED_PERPLEXITY_DIR:'/x'}),'/x');
 }finally{await rm(HOME,{recursive:true,force:true});}
});

test('an unclaimed Perplexity job reports itself queued while a worker beats, so the idle limit does not stop it before it starts',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'sf-pplx-')),env={...process.env,WARPSPEED_PERPLEXITY_DIR:dir,WARPSPEED_PERPLEXITY_POLL_MS:'20',WARPSPEED_PERPLEXITY_QUEUE_MS:'40'};
 const lines=o=>o.trim().split('\n').map(l=>JSON.parse(l)),queued=o=>lines(o).filter(m=>m.subtype==='queued');
 try{
  const child=spawn(process.execPath,[script,'-p','--cwd','/w'],{env});let out='';child.stdout.on('data',c=>out+=c);child.stdin.end('fix it');
  const [job]=await until(()=>listJobs(env).then(j=>j.length&&j));
  await new Promise(r=>setTimeout(r,200));assert.equal(queued(out).length,0);
  await beat('worker',env);await until(()=>queued(out).length);
  assert.equal(agentEvent('perplexity',queued(out)[0]),null);
  await claimJob(job.id,'worker',env);await new Promise(r=>setTimeout(r,150));const n=queued(out).length;
  await new Promise(r=>setTimeout(r,200));assert.equal(queued(out).length,n);
  await finishJob(job.id,{text:'Done.'},env);assert.equal(await new Promise(r=>child.on('close',r)),0);
 }finally{await rm(dir,{recursive:true,force:true});}
});

test('a worker cannot finish as done a job Warp Speed already stopped',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'sf-pplx-')),env={...process.env,WARPSPEED_PERPLEXITY_DIR:dir};
 try{
  const job=await fileJob({prompt:'p',readOnly:true},env);await claimJob(job.id,'worker',env);
  await finishJob(job.id,{ok:false,text:'Warp Speed stopped this run.'},env);
  await assert.rejects(finishJob(job.id,{text:'late report'},env),/stopped by Warp Speed: Warp Speed stopped this run/);
 }finally{await rm(dir,{recursive:true,force:true});}
});
