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

test('API defers low-space jobs before cloning or spawning and accepts the same request after recovery',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'ws-disk-api-')),bin=join(dir,'bin'),data=join(dir,'data'),workspace=join(dir,'repo');
 await Promise.all([mkdir(bin),mkdir(data),mkdir(workspace)]);
 const free=join(dir,'free'),calls=join(dir,'calls'),preload=join(dir,'preload.mjs');
 await writeFile(free,String(19*2**30));
 await writeFile(preload,`import fs from 'node:fs/promises';fs.statfs=async()=>({bavail:Number(await fs.readFile(process.env.DISK_FIXTURE,'utf8')),bsize:1});`);
 await writeFile(join(bin,'package.json'),'{}');
 const tool=`#!/usr/bin/env node
const fs=require('node:fs'),p=require('node:path'),name=p.basename(process.argv[1]),a=process.argv.slice(2);
fs.appendFileSync(process.env.CALL_LOG,JSON.stringify({name,args:a})+'\\n');
if(name==='gh'){
 if(a[0]==='api')console.log(JSON.stringify({login:'fixture'}));
 else if(a[1]==='diff')console.log('diff --git a/a.js b/a.js');
 else console.log(JSON.stringify({number:7,url:'https://github.com/example/repo/pull/7',title:'Fixture',author:{login:'fixture'},state:'OPEN',headRefOid:'abc123',baseRefOid:'base456',baseRefName:'main',headRefName:'feature',body:'Fixture',statusCheckRollup:[]}));
}else if(name==='git'){
 if(a.includes('get-url'))console.log('https://github.com/example/repo.git');
 if(a.includes('rev-parse'))console.log('abc123');
 if(a.includes('worktree')&&a.includes('--detach'))fs.mkdirSync(a[a.indexOf('--detach')+1],{recursive:true});
}else if(a.includes('--version')||a[0]==='login'){console.log('Fixture signed in');}
else{let input='';process.stdin.on('data',b=>input+=b);process.stdin.on('end',()=>{fs.appendFileSync(process.env.CALL_LOG,JSON.stringify({name:'codex-input',input})+'\\n');setTimeout(()=>console.log(JSON.stringify({type:'item.completed',item:{type:'agent_message',text:'Fixture review complete.'}})),120);});}
`;
 for(const name of ['gh','git','codex'])await writeFile(join(bin,name),tool,{mode:0o755});
 const project={id:'example--repo',name:'Fixture',repo:'example/repo',provider:'github'};
 const pr={id:'p',repo:project.repo,number:7,url:'https://github.com/example/repo/pull/7',state:'OPEN',author:{login:'fixture'},headRefOid:'abc123',baseRefName:'main',body:'Fixture',statusCheckRollup:[]};
 const other={id:'other--repo',repo:'other/repo',name:'Other',provider:'github'};
 const saved={id:'saved-launch',issueTask:'implement',action:'launch',scope:[other.repo],issueUrls:['https://github.com/other/repo/issues/694'],status:'stopped',permissions:{publish:false,merge:false},output:''};
 const savedHere={...saved,id:'saved-here',scope:[project.repo],issueUrls:['https://github.com/example/repo/issues/694']};
 await writeFile(join(data,'state.json'),JSON.stringify({assignments:{},projects:[project,other],prs:[pr,{...pr,id:'p2',number:8,url:'https://github.com/example/repo/pull/8'},{...pr,id:'other',repo:other.repo,url:'https://github.com/other/repo/pull/7'}],runs:[saved,savedHere],settings:{workspaces:{'example/repo':workspace},externalStorage:{volume:'/fixture/disconnected',root:'/fixture/disconnected/Warp Speed',id:'fixture',autoCold:false},projectStorage:{[other.repo]:{location:'external'}}}}));
 const probe=net.createServer();await new Promise(r=>probe.listen(0,'127.0.0.1',r));const port=probe.address().port;await new Promise(r=>probe.close(r));
 const child=spawn(process.execPath,['--import',preload,'server.js'],{cwd:resolve('.'),env:{...process.env,PORT:String(port),WARPSPEED_SETUP:'off',WARPSPEED_DATA_DIR:data,PATH:bin+':'+process.env.PATH,DISK_FIXTURE:free,CALL_LOG:calls},stdio:['ignore','pipe','pipe']});
 let output='';child.stdout.on('data',b=>output+=b);child.stderr.on('data',b=>output+=b);
 try{
  for(let i=0;i<500&&!output.includes('Warp Speed is ready');i++)await new Promise(r=>setTimeout(r,20));
  assert.match(output,/Warp Speed is ready/);
  const request=async(path,body,headers={})=>{const r=await fetch(`http://127.0.0.1:${port}${path}`,body?{method:'POST',headers:{'content-type':'application/json',...headers},body:JSON.stringify(body)}:{});return {status:r.status,data:await r.json()};};
  const capacity=await request('/api/settings',{maxAgents:50});
  assert.equal(capacity.status,200);assert.equal(capacity.data.maxAgents,50);
  const authority=await request('/api/settings',{repairAuthority:{projectId:project.id,enabled:true}});
  assert.equal(authority.status,200);assert.deepEqual(authority.data.repairAuthority[project.id].reviewedHeads,{p:'abc123',p2:'abc123'});
  for(const value of [{projectId:'unknown',enabled:true},{projectId:project.id,enabled:'yes'}])assert.equal((await request('/api/settings',{repairAuthority:value})).status,400);
  assert.equal((await request('/api/state')).data.settings.repairAuthority[project.id].enabled,true);
  for(const value of [0,51,25.5,'invalid'])assert.equal((await request('/api/settings',{maxAgents:value})).status,400);
  assert.equal((await request('/api/state')).data.settings.maxAgents,50,'invalid edits preserve the accepted concurrency limit');
  for(const [path,body] of [['/api/commands',{command:'goal',target:project.id,prIds:['p']}],['/api/prs/p/run',{action:'review'}]]){
   const r=await request(path,body);assert.equal(r.status,507,JSON.stringify(r.data));assert.equal(r.data.deferred,true);assert.match(r.data.error,/disk space/i);
  }
  const blocked=(await request('/api/state')).data;assert.equal(blocked.runs.filter(r=>r.status==='running').length,0);assert.equal(blocked.diskPressure.blocked,true);
  assert.equal((await request('/api/settings',{priorityRepairOnly:'yes'})).status,400);
  for(const scope of ['invalid',true,null])assert.equal((await request('/api/settings',{priorityRepairScope:scope})).status,400);
  const invalidScope=await request('/api/settings',{priorityRepairOnly:true,priorityRepairScope:'invalid'});
  assert.equal(invalidScope.status,400);assert.equal((await request('/api/state')).data.settings.priorityRepairOnly,undefined,'invalid scope cannot partially enable focus');
  for(const n of [0,31,7.5,'7'])assert.equal((await request('/api/settings',{projectActivityDays:n})).status,400);
  assert.equal((await request('/api/settings',{projectActivityDays:7})).data.projectActivityDays,7);
  const focused=await request('/api/settings',{priorityRepairOnly:true,quotaProtection:{priorityProjects:[project.id]}});
  assert.equal(focused.status,200);assert.equal(focused.data.priorityRepairOnly,true);
  for(const [path,body] of [
   ['/api/commands',{command:'status',target:project.id,issueTask:'discover',issueUrls:[]}],
   ['/api/commands',{command:'launch',target:project.id}],
   ['/api/commands',{command:'train',target:project.id}],
   ['/api/commands',{command:'goal',target:other.id,prIds:['other']}],
   ['/api/prs/other/run',{action:'review'}]
  ]){const r=await request(path,body);assert.equal(r.status,409,JSON.stringify(r.data));assert.match(r.data.error,/Priority PR repair focus/);}
  const expanded=await request('/api/settings',{priorityRepairScope:'hot',projectPriority:{id:other.id,tier:'hot'}});
  assert.equal(expanded.data.priorityRepairOnly,true);assert.equal(expanded.data.priorityRepairScope,'hot');
  assert.deepEqual(expanded.data.quotaProtection.priorityProjects,[project.id],'Hot is not promoted to Home');
  const hot=await request('/api/commands',{command:'goal',target:other.id,prIds:['other']});
  assert.equal(hot.status,409);assert.match(hot.data.error,/External project storage is unavailable/,'Hot goal passes focus and reaches the next real admission gate');
  const hotNew=await request('/api/commands',{command:'launch',target:other.id});
  assert.equal(hotNew.status,409);assert.match(hotNew.data.error,/Priority PR repair focus/);
  const forgedContinuation=await request('/api/commands',{command:'launch',target:other.id,continuation:true});
  assert.equal(forgedContinuation.status,409);assert.match(forgedContinuation.data.error,/Priority PR repair focus/,'only a validated saved run can continue');
  const resume={command:'launch',target:other.id,resumeRunId:saved.id,resumeConversation:true};
  const manualResume=await request('/api/commands',resume,{'sec-fetch-site':'same-origin'});
  assert.equal(manualResume.status,409);assert.match(manualResume.data.error,/External project storage is unavailable/,'manual Resume of an Active project passes focus and reaches the real storage gate');
  await request('/api/settings',{projectPriority:{id:other.id,tier:'cold'}});
  assert.match((await request('/api/commands',{command:'goal',target:other.id,prIds:['other']})).data.error,/Priority PR repair focus/);
  const all=await request('/api/settings',{priorityRepairScope:'all'});
  assert.equal(all.status,200);assert.equal(all.data.priorityRepairScope,'all');
  assert.match((await request('/api/commands',{command:'goal',target:other.id,prIds:['other']})).data.error,/External project storage is unavailable/,'all-project repairs reach storage admission even for Cold projects');
  assert.match((await request('/api/commands',{command:'launch',target:other.id})).data.error,/Priority PR repair focus/);
  const campaign={primaryPRIds:['p'],laterProjectIds:[other.id]};
  assert.equal((await request('/api/settings',{repairCampaign:campaign})).status,200);
  assert.match((await request('/api/commands',{command:'goal',target:other.id,prIds:['other']})).data.error,/earlier PR.*Ready for review/);
  const malformed=await request('/api/settings',{priorityRepairOnly:false,repairCampaign:{...campaign,primaryPRIds:['unknown']}});
  assert.equal(malformed.status,400);
  const unchanged=(await request('/api/state')).data.settings;
  assert.equal(unchanged.priorityRepairOnly,true,'invalid campaign cannot partly disable repair focus');
  assert.deepEqual(unchanged.repairCampaign.primaryPRIds,['p']);
  assert.equal((await request('/api/settings',{repairCampaign:null})).status,200);
  assert.equal((await fetch(`http://127.0.0.1:${port}/project-home.js`)).status,200,'browser dependency is served');
  await request('/api/settings',{priorityRepairOnly:false});
  const offline=await request('/api/commands',{command:'goal',target:other.id,prIds:['other']});
  assert.equal(offline.status,409);assert.match(offline.data.error,/External project storage is unavailable/);
  await request('/api/settings',{priorityRepairOnly:true});
  const schedule=await request('/api/schedules',{projectId:project.id,kind:'triage',cadence:{every:'hours',hours:1}});
  assert.equal(schedule.status,200,JSON.stringify(schedule.data));
  const scheduled=await request(`/api/schedules/${schedule.data.id}/run`,{});
  assert.equal(scheduled.status,409);assert.match(scheduled.data.error,/Priority PR repair focus/,'scheduled work uses the same gate');
  const invoked=(await readFile(calls,'utf8')).trim().split('\n').map(JSON.parse);
  assert.equal(invoked.some(c=>c.name==='codex'||c.name==='git'&&c.args.some(a=>['clone','fetch','worktree'].includes(a))),false,'nothing heavy ran before admission: '+JSON.stringify(invoked.filter(c=>c.name==='codex'||c.name==='git'&&c.args.some(a=>['clone','fetch','worktree'].includes(a)))));
  await writeFile(free,String(80*2**30));
  const started=await request('/api/prs/p/run',{action:'review'});assert.equal(started.status,202,JSON.stringify(started.data));
  let state;
  for(let i=0;i<400;i++){state=(await request('/api/state')).data;if(state.runs.find(r=>r.id===started.data.id)?.finishedAt)break;await new Promise(r=>setTimeout(r,20));}
  const run=state.runs.find(r=>r.id===started.data.id);assert.equal(run.status,'completed',JSON.stringify(run));
  assert.equal(state.diskPressure.reservedBytes,0);assert.equal(state.diskPressure.blocked,false);
  await writeFile(join(data,'disk-usage.json'),JSON.stringify({projects:[{repo:project.repo,checkout:2**30,trees:[{number:7,bytes:2*2**30},{number:99,bytes:80*2**30}]}]}));
  await writeFile(free,String(60*2**30));
  const repair=await request('/api/commands',{command:'goal',target:project.id,prIds:['p'],publish:true});
  assert.equal(repair.status,202,JSON.stringify(repair.data));
  const recovering=(await request('/api/state')).data;
  assert.equal(recovering.diskPressure.reservedBytes,0,'repairs use what they need without reserving space');
  let authorityInput;
  for(let i=0;i<400;i++){authorityInput=(await readFile(calls,'utf8')).split('\n').filter(Boolean).map(JSON.parse).find(c=>c.name==='codex-input'&&c.input.includes('TRUSTED STANDING USER AUTHORIZATION'));if(authorityInput)break;await new Promise(r=>setTimeout(r,20));}
  assert.ok(authorityInput,'the persisted user authorization reaches the real Repair launch prompt');
  await writeFile(free,String(200*2**30));
  const keyed={command:'launch',target:project.id,resumeRunId:savedHere.id,resumeConversation:true,resumeRequestId:'10bed183-1840-43d2-9ea5-222222222222'};
  const heldResume=await request('/api/commands',keyed);
  assert.equal(heldResume.status,409);assert.match(heldResume.data.error,/Priority PR repair focus/);
  await request('/api/settings',{priorityRepairOnly:false});
  const duplicates=await Promise.all([request('/api/commands',keyed),request('/api/commands',keyed)]);
  assert.deepEqual(duplicates.map(r=>r.status),[202,202],JSON.stringify(duplicates));
  assert.equal(duplicates[0].data.id,duplicates[1].data.id,'concurrent HTTP retries start one run');
  const resumed=(await request('/api/state')).data.runs.filter(r=>r.resumeRequestId===keyed.resumeRequestId);
  assert.equal(resumed.length,1);assert.equal(resumed[0].permissions.publish,false,'Resume preserves the original publication choice');
  const retried=await request('/api/commands',keyed);
  assert.equal(retried.status,202);assert.equal(retried.data.id,resumed[0].id,'accepted request identity is stored on the run');
 }finally{
  const ended=once(child,'close');child.kill('SIGTERM');await ended;await rm(dir,{recursive:true,force:true,maxRetries:5,retryDelay:100});
 }
});
