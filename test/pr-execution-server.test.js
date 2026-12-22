// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import net from 'node:net';
import vm from 'node:vm';
import {executionBatch,deferExecution} from '../lib/pr-execution.js';
import {executionFacts} from '../public/pr-status.js';
import {mergePR} from '../lib/domain.js';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));

test('a slow refresh cannot block recovery or replace a new claim or a newer GitHub result',async()=>{
 const source=await readFile(new URL('../server.js',import.meta.url),'utf8');
 const code=source.slice(source.indexOf('const executionBusy='),source.indexOf('function pollExecutions()'));
 const due=(id,action)=>{
  const pr={id,state:'OPEN',headRefOid:'head'};
  pr.execution={key:id,state:'scheduled',action,retryAt:new Date(0).toISOString(),facts:executionFacts(pr)};
  return pr;
 };
 for(const change of ['claim','new head','new checks','unrelated']){
  const slow=due('slow','refresh'),prs=[slow],started=[],reading=Promise.withResolvers(),finish=Promise.withResolvers();
  let reads=0;
  const context={enabled:()=>true,executionReady:true,shuttingDown:false,devDraining:()=>false,monitorBusy:false,
   store:{state:{prs},save(){}},broadcast(){},reconcilePRExecutions:()=>0,backgroundReads:()=>1,
   executionBatch,deferExecution,executionFacts,NUDGES_PER_TICK:3,repairSlots:()=>2,workerCount:()=>0,
   projectPriority:()=>({rank:0}),prProject:()=>null,watchGoalClosures:async()=>{},continueTestingProof:async()=>{},
   fetchPRPatch:async()=>{reads++;return {state:'OPEN',headRefOid:'head',title:'remote'};},
   fetchEvidence:async()=>{reading.resolve();return finish.promise;},gh(){},mergePR,cleanDiagnostic:String,
   updatePR:(pr,patch,extra)=>Object.assign(pr,patch,extra),resumeGoals:async({only})=>started.push(only)};
  vm.runInNewContext(code,context);
  const pass=context.executionRecoveryTick();
  await reading.promise;
  prs.push(due('independent','continue'));
  await context.executionRecoveryTick({refill:true});
  assert.deepEqual(started,['independent']);assert.equal(reads,1);
  if(change==='claim')slow.execution={...slow.execution,state:'running',runId:'new-owner'};
  if(change==='new head')slow.headRefOid='pushed';
  if(change==='new checks')slow.statusCheckRollup=[{name:'Build',conclusion:'FAILURE'}];
  slow.localNote='kept';
  finish.resolve({head:'head'});await pass;
  assert.equal(slow.title,change==='unrelated'?'remote':undefined,change);
  assert.equal(slow.localNote,'kept');
  if(change==='claim')assert.equal(slow.execution.runId,'new-owner');
 }
});

for(const failover of ['','shepherd','repair'])test(failover==='repair'?'Repair hands off mid-turn without changing the dispatch or access':failover?'Shepherd switches on quota and dispatches one repair through the approved backup':'HTTP recovery persists its queue, refreshes unchanged GitHub facts, respects pauses and dispatches one owner under concurrent requests',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'ws-execution-api-')),data=join(dir,'data'),bin=join(dir,'bin'),workspace=join(dir,'workspace'),calls=join(dir,'calls');
 await Promise.all([data,bin,workspace].map(p=>mkdir(p)));
 const head='a'.repeat(40),base='b'.repeat(40),project={id:'example--repo',repo:'example/repo',name:'Fixture',provider:'github',queueTracked:true};
 const pr={id:'p',repo:project.repo,number:7,url:'https://github.com/example/repo/pull/7',title:'Fixture',state:'OPEN',headRefOid:head,baseRefOid:base,baseRefName:'main',headRefName:'feature',author:{login:'fixture'},mergeable:'MERGEABLE',isDraft:true,statusCheckRollup:[]};
 // A previous local writer was downgraded by the host. The next automatic
 // repair must retain publication rights and use a writable sandbox.
 const timestamp=new Date(),stamp=timestamp.toISOString();
 const day=join(dir,'sessions',String(timestamp.getFullYear()),String(timestamp.getMonth()+1).padStart(2,'0'),String(timestamp.getDate()).padStart(2,'0'));
 await mkdir(day,{recursive:true});
 await writeFile(join(day,'rollout-prior.jsonl'),JSON.stringify({timestamp:stamp,type:'turn_context',payload:{sandbox_policy:{type:'read-only'}}}));
 const prior={id:'prior',status:'completed',kind:'command',action:'repair',agent:'codex',threadId:'prior',permissions:{fullAccess:true},startedAt:stamp,finishedAt:stamp,scope:[],prIds:[]};
 await writeFile(join(data,'state.json'),JSON.stringify({assignments:{},projects:[project],prs:[pr],runs:[prior],settings:{agent:'codex',maxAgents:2,workspaces:{[project.repo]:workspace}},monitor:{pausedProjects:[project.id],prs:{}}}));
 await writeFile(join(bin,'package.json'),'{}');
 const tool=`#!/usr/bin/env node
const fs=require('node:fs'),path=require('node:path'),a=process.argv.slice(2),name=path.basename(process.argv[1]);
fs.appendFileSync(${JSON.stringify(calls)},JSON.stringify({name,args:a})+'\\n');
if(name==='gh'){
 if(a.includes('--slurp'))console.log('[]');
 else if(a[0]==='auth'&&a[1]==='token')console.log('fixture-token');
 else if(a[0]==='pr'&&a[1]==='view')console.log(JSON.stringify(${JSON.stringify(pr)}));
 else if(a.includes('graphql'))console.log(JSON.stringify({data:{repository:{pullRequest:{reviewThreads:{nodes:[]}}}}}));
 else if(a.some(x=>x.includes('/actions/runs')))console.log(JSON.stringify({workflow_runs:[]}));
 else console.log(JSON.stringify({login:'fixture',permissions:{pull:true},runs:[],check_runs:[],statuses:[]}));
}else if(name==='git'){
 if(a.includes('get-url'))console.log('https://github.com/example/repo.git');
 else if(a.includes('--git-common-dir')||a.includes('--absolute-git-dir'))console.log(process.env.FIXTURE_GIT_META);
 else if(a.includes('rev-parse'))console.log('${head}');
 else if(a.includes('worktree')&&a.includes('--detach'))fs.mkdirSync(a[a.indexOf('--detach')+1],{recursive:true});
}else if(a.includes('--version'))console.log('fixture codex');
else if(a[0]==='auth')console.log('{"loggedIn":true}');
else if(a[0]==='login')console.log('Logged in using ChatGPT');
else if(name==='codex'&&(${failover==='shepherd'}||${failover==='repair'}&&!a.includes('--ephemeral'))){process.stdin.resume();process.stdin.on('end',()=>{console.error('Usage limit reached');process.exitCode=1;});}
else {process.stdin.resume();process.stdin.on('end',()=>setTimeout(()=>{
 const text='\`\`\`milo-monitor\\n'+JSON.stringify({action:'goal',direction:'Inspect the current draft pull request and repository readiness gates, verify its focused regression and existing local work, then continue using guarded publication and current repository permissions until the PR is ready for review.'})+'\\n\`\`\`';
 console.log(JSON.stringify(name==='claude'?{type:'result',subtype:'success',result:text}:{type:'item.completed',item:{type:'agent_message',text}}));
},600));}
`;
 for(const name of ['gh','git','codex','claude'])await writeFile(join(bin,name),tool,{mode:0o755});
 const listener=net.createServer();await new Promise(r=>listener.listen(0,'127.0.0.1',r));const port=listener.address().port;await new Promise(r=>listener.close(r));
 // Keep the fixture independent of the host's taskpolicy permissions and remote settings.
 await writeFile(join(dir,'default.json'),JSON.stringify({version:1,compute:{priority:'normal',remote:null}}));
 const child=spawn(process.execPath,['server.js'],{cwd:resolve('.'),env:{...process.env,PORT:String(port),CODEX_HOME:dir,MILO_DATA_DIR:data,MILO_FACTORY_DIR:dir,MILO_SETUP:'off',MILO_CODEX_BIN:join(bin,'codex'),MILO_CLAUDE_BIN:join(bin,'claude'),CALL_LOG:calls,FIXTURE_GIT_META:join(dir,'gitmeta'),PATH:bin+':'+process.env.PATH},stdio:['ignore','pipe','pipe']});
 let log='';child.stdout.on('data',b=>log+=b);child.stderr.on('data',b=>log+=b);
 const request=async(path,body)=>{const r=await fetch(`http://127.0.0.1:${port}${path}`,body?{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)}:{});return {status:r.status,data:await r.json(),headers:r.headers};};
 try{
  for(let i=0;i<200&&!log.includes('Milo is ready');i++)await sleep(30);assert.match(log,/Milo is ready/);await sleep(1100);
  let state=(await request('/api/state')).data;assert.equal(state.prs[0].execution.state,'paused');
  assert.equal((await fetch(`http://127.0.0.1:${port}/pr-execution.js`)).status,200);
  await Promise.all([request('/api/execution/reconcile',{}),request('/api/execution/reconcile',{})]);
  assert.equal((await request('/api/state')).data.runs.filter(r=>r.id!==prior.id).length,0,'a paused project is not diagnosed');
  const phone=(await request('/api/mobile/status')).data;
  assert.deepEqual(phone.open,[{repo:project.repo,number:pr.number,status:'Paused'}]);
  assert.equal(phone.runs,undefined);
  assert.equal((await request('/api/prs/p/snooze',{mode:'invalid'})).status,409);
  const snoozed=await request('/api/prs/p/snooze',{mode:'6h'});
  assert.equal(snoozed.status,200,JSON.stringify(snoozed));
  assert.equal(JSON.parse(await readFile(join(data,'state.json'))).prs[0].snooze.mode,'6h');
  if(failover){
   assert.equal((await request('/api/settings',{routing:{mode:'failover',agents:['claude']}})).status,200);
  }
  const released=await request('/api/monitor',{pause:project.id,paused:false});
  // Use the same project pause endpoint as the UI.
  assert.equal(released.status,200,JSON.stringify(released));
  await request('/api/execution/reconcile',{});
  state=(await request('/api/state')).data;
  assert.equal(state.prs[0].execution.blocker,'snooze');
  assert.equal(state.runs.length,1);
  assert.equal((await request('/api/mobile/status')).data.open[0].status,'Snoozed');
  assert.equal((await request('/api/prs/p/snooze',{mode:'wake'})).status,200);
  const first=await request('/api/execution/reconcile',{});assert.equal(first.status,202);
  state=(await request('/api/state')).data;assert.equal(state.prs[0].execution.action,'diagnose',JSON.stringify({pr:state.prs[0],log}));assert.ok(Date.parse(state.prs[0].observedAt)>Date.now()-10000);
  const snapshot=await request('/api/state'),rev=snapshot.headers.get('X-State-Rev'),epoch=snapshot.headers.get('X-State-Epoch');
  const responses=await Promise.all([request('/api/execution/reconcile',{}),request('/api/execution/reconcile',{}),request('/api/execution/reconcile',{})]);
  assert.ok(responses.every(r=>r.status===202),JSON.stringify(responses));
  state=(await request('/api/state')).data;
  assert.equal(state.runs.filter(r=>r.kind==='nudge').length,1,JSON.stringify({runs:state.runs,log}));
  assert.ok(state.runs.some(r=>r.action==='goal'),JSON.stringify({runs:state.runs.map(({action,agent,status,error,handoffs})=>({action,agent,status,error,handoffs})),log}));
  const owners=state.runs.filter(r=>r.action==='goal');
  assert.equal(owners.length,1);
  if(failover==='shepherd'){
   const nudge=state.runs.find(r=>r.kind==='nudge');
   assert.deepEqual(nudge.handoffs?.map(h=>[h.from,h.to]),[['codex','claude']]);
   assert.equal(owners[0].agent,'claude');
   assert.deepEqual(owners[0].prIds,['p']);
  }
  const dispatch=owners[0].checkpoint.dispatch;
  assert.ok(dispatch);
  assert.equal(owners[0].checkpoint.attempt,1);
  const record=(await request('/api/execution')).data.records[0];assert.equal(record.prId,'p');assert.ok(record.execution);
  const delta=await request(`/api/state?since=${rev}&epoch=${epoch}`);assert.equal(delta.headers.get('X-State-Delta'),'1','ledger mutations use the incremental state protocol');assert.ok(delta.data.prs);
  // State writes are debounced, including while the mock worker emits progress.
  const deadline=Date.now()+10000;
  let saved,owner;
  do{
   await sleep(150);
   saved=JSON.parse(await readFile(join(data,'state.json')));
   owner=saved.runs.find(r=>r.id===owners[0].id);
  }while((!owner||failover==='repair'&&!owner.handoffs?.length&&owner.status==='running')&&Date.now()<deadline);
  if(failover==='repair'){
   assert.equal(owner.agent,'claude',JSON.stringify({error:owner.error,phase:owner.phase,log}));
   assert.deepEqual(owner.handoffs.map(h=>[h.from,h.to]),[['codex','claude']]);
   assert.equal(saved.runs.filter(r=>r.action==='goal').length,1);
   assert.ok(saved.routingCooldowns.codex);
  }
  assert.ok(saved.prs[0].execution,'the next action survives server restart');
  assert.equal(owner?.checkpoint?.dispatch,dispatch);
  if(failover!=='shepherd')assert.equal(owner.requestedFullAccess,true);
  assert.equal(owner.permissions.fullAccess,failover==='shepherd');
  assert.equal(owner.permissions.publish,true);
 }finally{
  if(child.exitCode===null&&child.signalCode===null){const end=once(child,'close');child.kill('SIGTERM');await end;}
  await rm(dir,{recursive:true,force:true,maxRetries:5,retryDelay:100});
 }
});
