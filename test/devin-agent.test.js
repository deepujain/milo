// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,readFile,rm,realpath,utimes} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawn,execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {once} from 'node:events';
import {setTimeout as sleep} from 'node:timers/promises';
import {agentCommand,agentResumeCommand,agentAccess,agentEvent,agentRuntime,devinRuntime,PROVIDER_AGENTS} from '../lib/agent-runtime.js';
import {devinChoice,updateDevinModels,DEVIN_RECOMMENDED} from '../lib/agent-models.js';
import {claimDevin,devinConnection,devinResult,pendingDevin,finishDevin,beatDevin,devinTurn} from '../lib/devin-bridge.js';
import {placeName,handsOffTesting,checkedIn} from '../lib/drivers.js';
import {readAgentReply} from '../lib/read-only-agent.js';

const exec=promisify(execFile);
async function fixture(t){
 const dir=await realpath(await mkdtemp(join(tmpdir(),'milo-devin-')));
 t.after(()=>rm(dir,{recursive:true,force:true}));
 const {binary,env}=await devinRuntime({PATH:process.env.PATH,HOME:dir,MILO_DEVIN_DIR:join(dir,'worker'),MILO_DEVIN_POLL_MS:'25'});
 const worker=async(...args)=>JSON.parse((await exec(binary,args,{env})).stdout||'null');
 function start(threadId){
  const builder=threadId?agentResumeCommand:agentCommand;
  const cmd=builder({agent:'devin',cwd:dir,dirs:[join(dir,'work')],model:'default',prompt:threadId?'repair again':'work on issue',threadId,fullAccess:true});
  const child=spawn(binary,cmd.args,{env,cwd:dir});
  t.after(()=>{if(child.exitCode===null)child.kill();});
  let stream='',error='';
  child.stdout.on('data',b=>stream+=b);child.stderr.on('data',b=>error+=b);
  const done=once(child,'close').then(([code])=>({code,error,events:stream.trim().split('\n').filter(Boolean).map(l=>agentEvent('devin',JSON.parse(l)))}));
  child.stdin.end(cmd.input);
  return {child,done};
 }
 return {dir,binary,env,worker,start};
}

test('Devin selection, stage overrides and cloud driver are distinct from other providers',()=>{
 assert.equal(PROVIDER_AGENTS.devin,'devin');
 for(const stage of ['triage','research','build','repair','review','testing','shepherd','learn']){
  assert.equal(DEVIN_RECOMMENDED[stage],'default');
  assert.equal(devinChoice({perplexityModels:{default:'gemini-neon'}},stage),'default');
 }
 const settings={devinModels:updateDevinModels({},{default:'swe',repair:'opus'})};
 assert.equal(devinChoice(settings,'repair'),'opus');assert.equal(devinChoice(settings,'build'),'swe');
 assert.throws(()=>updateDevinModels(settings,{other:'opus'}));
 assert.throws(()=>updateDevinModels(settings,{testing:'gpt-6.3-astra'}));
 assert.equal(placeName({platform:'linux',provider:'devin',place:''}),'cloud-devin');
 assert.equal(placeName({platform:'darwin',provider:'devin',place:''}),'local');
 assert.equal(placeName({platform:'linux',provider:'devin',place:'cloud-devin-two'}),'cloud-devin-two');
 assert.equal(handsOffTesting('devin'),false);
 const result=checkedIn({assignments:{a:{driver:'local'},b:{driver:'cloud-devin'}}},'devin',{place:'cloud-devin',active:['a','b']});
 assert.deepEqual(result.runsOn,{a:'local'});assert.ok(result.record.machines.devin.projects.b);
});

test('native session claims once, streams progress and resumes with a separate turn',async t=>{
 const {env,worker,start}=await fixture(t);
 assert.equal((await devinConnection(env)).connected,false);
 const first=start(),job=await worker('next','--wait','3');
 assert.ok(job.fullAccess);assert.equal(job.readOnly,false);
 assert.match(job.prompt,/USER COMMUNICATION RESTRICTION/);assert.match(job.prompt,/work on issue/);
 assert.deepEqual(job.env,{GIT_NO_LAZY_FETCH:'1'});
 assert.ok((await devinConnection(env)).connected);
 assert.ok(!(await devinConnection(env,Date.now()+610000)).connected);
 assert.deepEqual(await pendingDevin(env),[]);
 await assert.rejects(claimDevin(job.id,env),{code:'EEXIST'});
 assert.ok((await worker('check',job.id)).active);
 await worker('event',job.id,'investigating');
 await worker('command',job.id,'git status');
 await finishDevin(job.id,{ok:true,text:'first outcome'},env);
 const result=await first.done;
 assert.equal(result.code,0,result.error);assert.equal(result.events[0].threadId,job.id);
 assert.deepEqual(result.events.slice(1).map(e=>e.kind),['message','command','message','final']);
 const resumed=start(job.id),next=await worker('next','--wait','3');
 assert.notEqual(job.id,next.id);assert.match(next.prompt,/work on issue[\s\S]*first outcome[\s\S]*repair again/);
 await assert.rejects(finishDevin(job.id,{ok:true,text:'late'},env),/stopped/);
 await assert.rejects(finishDevin(next.id,{ok:true,text:''},env),/nonempty/);
 await finishDevin(next.id,{ok:false,text:'publication denied'},env);
 const failed=await resumed.done;assert.equal(failed.code,1);
 assert.deepEqual(failed.events.at(-1),{kind:'error',text:'publication denied'});
});

test('concurrent claims have one owner and cleanup preserves active jobs',async t=>{
 const {dir,env}=await fixture(t),input={prompt:'test',cwd:dir};
 const first=await devinTurn(input,env);
 const claims=await Promise.allSettled([claimDevin(first.id,env),claimDevin(first.id,env)]);
 assert.equal(claims.filter(c=>c.status==='fulfilled').length,1);
 await finishDevin(first.id,{ok:true,text:'final'},env);
 const old=new Date(Date.now()-8*86400000);
 await utimes(join(env.MILO_DEVIN_DIR,'jobs',first.id,'result.json'),old,old);
 const second=await devinTurn(input,env);
 await writeFile(join(env.MILO_DEVIN_DIR,'last-cleanup.json'),'{"at":0}');
 await devinTurn(input,env);
 assert.equal(await devinResult(first.id,env),null);
 assert.ok((await pendingDevin(env)).some(j=>j.id===second.id));
});

test('stop closes the mailbox and late results are rejected',async t=>{
 const {env,worker,start,dir}=await fixture(t);
 const turn=start(),job=await worker('next','--wait','3');
 turn.child.kill('SIGTERM');assert.equal((await turn.done).code,1);
 assert.equal((await devinResult(job.id,env)).ok,false);
 await assert.rejects(finishDevin(job.id,{ok:true,text:'late'},env));
 await assert.rejects(worker('check',job.id),/stopped/);
 await assert.rejects(devinTurn({cwd:dir,prompt:'x',resume:'../x'},env),/Invalid/);
 await assert.rejects(devinTurn({cwd:dir,prompt:'x',model:'swe'},env),/CLI/);
});

test('local Devin CLI uses the selected model, protects read-only turns and consumes its report',async t=>{
 const {env,dir,binary}=await fixture(t);
 env.MILO_DEVIN_CLI=join(dir,'devin');
 await writeFile(env.MILO_DEVIN_CLI,`#!/usr/bin/env node
 const fs=require('node:fs'),args=process.argv.slice(2);
 if(args[0]==='auth'){console.log('Authenticated');process.exit(0);}
 const get=k=>args[args.indexOf(k)+1];
 const path=get('--prompt-file');
 console.log(JSON.stringify({args,prompt:fs.readFileSync(path,'utf8'),config:JSON.parse(fs.readFileSync(get('--config'),'utf8'))}));
 `,{mode:0o700});
 assert.ok((await devinConnection(env,Date.now(),exec)).connected);
 assert.ok(!(await devinConnection(env,Date.now(),async()=>({stdout:'Not authenticated'}))).connected);
 const cmd=agentCommand({agent:'devin',model:'gemini',readOnly:true,fullAccess:true,cwd:dir,prompt:'review evidence'});
 assert.match(agentAccess('devin',cmd.args,true),/^Read only/);
 const {args,config,prompt}=JSON.parse(await readAgentReply({...cmd,binary,cwd:dir,env,agent:'devin',timeout:4000}));
 assert.equal(args[args.indexOf('--model')+1],'gemini');assert.ok(args.includes('--print'));assert.ok(!args.includes('--cloud'));
 assert.ok(config.permissions.deny.includes('Write(**)'));assert.match(prompt,/Read only[\s\S]*review evidence/);
 await assert.rejects(readFile(args[args.indexOf('--prompt-file')+1]),{code:'ENOENT'});
 assert.deepEqual(await pendingDevin(env),[]);
 const build=agentCommand({agent:'devin',model:'swe',fullAccess:true,cwd:dir,dirs:[join(dir,'repo')],prompt:'build'});
 const write=JSON.parse(await readAgentReply({...build,binary,cwd:dir,env,agent:'devin',timeout:4000}));
 assert.ok(write.args.includes('--sandbox'));assert.ok(write.args.includes('autonomous'));
 assert.deepEqual(write.config.permissions.allow,['Write('+join(dir,'repo')+'/**)']);
 assert.ok(config.permissions.deny.includes('exec'));assert.ok(config.permissions.deny.includes('mcp__*'));
 const runtime=await agentRuntime('devin',async()=>assert.fail('unexpected token request'),{GH_TOKEN:'test'},{localOnly:true});
 assert.equal(runtime.env.GH_TOKEN,undefined);
});

test('a dedicated instance starts on Devin and the API exposes the correct worker and stage controls',async t=>{
 const {dir,env}=await fixture(t);
 const {createServer}=await import('node:net');
 const listener=createServer();
 await new Promise((resolve,reject)=>listener.once('error',reject).listen(0,'127.0.0.1',resolve));
 const port=listener.address().port;
 await new Promise(resolve=>listener.close(resolve));
 await beatDevin(env);
 const tool='#!/usr/bin/env node\nconsole.log(JSON.stringify({login:"example[bot]"}))\n';
 for(const name of ['git','gh'])await writeFile(join(dir,name),tool,{mode:0o700});
 const proc=spawn(process.execPath,['server.js'],{env:{...env,PATH:dir+':'+env.PATH,MILO_DEVIN_INSTANCE:'1',MILO_DATA_DIR:join(dir,'data'),PORT:String(port)}});
 let log='';
 for(const pipe of [proc.stdout,proc.stderr])pipe.on('data',s=>log+=s);
 t.after(async()=>{if(proc.exitCode===null){const close=once(proc,'close');proc.kill();await close;}});
 for(let i=0;i<150&&!log.includes('Milo is ready')&&proc.exitCode===null;i++)await sleep(35);
 assert.match(log,/Milo is ready/);
 const api=(path,data)=>fetch('http://127.0.0.1:'+port+'/api/'+path,data?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)}:{});
 const state=await (await api('state')).json();
 assert.equal(state.settings.agent,'devin');assert.equal(state.settings.maxAgents,1);
 const conn=await (await api('connections')).json();
 assert.equal(conn.devin.connected,true);assert.equal(conn.devin.mode,'session');
 assert.deepEqual(conn.devin.models.map(m=>m.id),['default']);
 assert.match(conn.devin.githubWarning,/target fork/);
 assert.equal((await api('settings',{devinModels:{build:'opus'}})).status,400);
 const updated=await (await api('settings',{provider:'devin'})).json();
 assert.equal(updated.agent,'devin');assert.deepEqual(updated.devinModels,{default:'default'});
});
