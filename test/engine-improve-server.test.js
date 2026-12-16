// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,readFile,rm} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import net from 'node:net';

test('All projects aggregates lessons and the real dispatcher automatically applies three project skills and checks per project without touching downstream worktrees',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'ws-engine-queue-')),data=join(dir,'data'),bin=join(dir,'bin'),meta=join(dir,'gitmeta');
 await Promise.all([join(data,'learning'),bin,meta].map(p=>mkdir(p,{recursive:true})));
 const projects=['a/one','b/two'].map(repo=>({id:repo.replace('/','--'),name:repo,repo,provider:'github'}));
 const prs=projects.map((p,i)=>({id:'p'+i,repo:p.repo,number:7,url:`https://github.com/${p.repo}/pull/7`,state:'MERGED',headRefOid:'a'.repeat(40),mergedAt:new Date().toISOString()}));
 for(const [i,p] of projects.entries())await writeFile(join(data,'learning',p.id+'.jsonl'),JSON.stringify({pr:7,url:prs[i].url,run:'learn'+i,at:new Date().toISOString(),findings:[0,1,2,3].map(j=>({fix:['engine','project','project','check'][j],problem:`Issue ${i}-${j}`,proposal:'A general engine correction',file:'lib/goal.js',savesMins:100-i*10-j}))})+'\n');
 await writeFile(join(data,'state.json'),JSON.stringify({assignments:{},projects,prs,runs:[{id:'timeout',action:'goal',kind:'command',status:'failed',timedOut:'idle',startedAt:new Date(Date.now()-60000).toISOString(),finishedAt:new Date().toISOString()}],settings:{agent:'codex',herdr:false,priorityRepairOnly:true,externalStorage:{volume:'/missing',id:'missing'},projectStorage:{'a/one':{location:'external'}}}}));
 await writeFile(join(bin,'package.json'),'{}');
 const factory=join(dir,'factory'),config=JSON.parse(await readFile(resolve('factory','default.json'),'utf8'));
 await mkdir(factory);await writeFile(join(factory,'default.json'),JSON.stringify({...config,improve:{afterLand:true,weekly:true,prune:true,autoApply:true}}));
 const script=`#!/usr/bin/env node
const name=require('node:path').basename(process.argv[1]),a=process.argv.slice(2);
if(name==='gh'){
 if(a[0]==='auth'&&a[1]==='token')console.log('fixture-token');
 else if(a[0]==='api')console.log(JSON.stringify({login:'fixture',permissions:{}}));
 else console.log('{}');
}else if(name==='git'){
 if(a.includes('rev-parse'))console.log(a.includes('--git-common-dir')||a.includes('--absolute-git-dir')?process.env.FIXTURE_GIT_META:'${'a'.repeat(40)}');
}else if(a.includes('--version'))console.log('codex fixture');
else if(a.includes('default_permissions="warpspeed-read"')){
 const fs=require('node:fs');
 process.stdin.resume();
 const timer=setInterval(()=>{if(!fs.existsSync(__dirname+'/hold')){clearInterval(timer);process.exit(0);}},50);
 setTimeout(()=>process.exit(1),30000).unref();
}
else{if(!a.includes('sandbox_workspace_write.network_access=false')||process.env.GH_TOKEN||!a.includes('gpt-6.3-astra'))process.exit(2);
process.stdin.resume();process.stdin.on('end',()=>console.log(JSON.stringify({type:'item.completed',item:{type:'agent_message',text:'\\\`\\\`\\\`warpspeed-apply\\n'+JSON.stringify({fixes:[1,2,3].map(n=>({n,state:'skipped',why:'The fixture already implements this correction.'})),commit:''})+'\\n\\\`\\\`\\\`'}})));}
`;
 for(const name of ['gh','git','codex'])await writeFile(join(bin,name),script,{mode:0o755});
 const probe=net.createServer();await new Promise(ok=>probe.listen(0,'127.0.0.1',ok));const port=probe.address().port;await new Promise(ok=>probe.close(ok));
 const child=spawn(process.execPath,['server.js'],{cwd:resolve('.'),env:{...process.env,PORT:String(port),WARPSPEED_DATA_DIR:data,WARPSPEED_FACTORY_DIR:factory,WARPSPEED_SETUP:'off',WARPSPEED_CODEX_BIN:join(bin,'codex'),FIXTURE_GIT_META:meta,PATH:bin+':'+process.env.PATH},stdio:['ignore','pipe','pipe']});
 let log='';child.stdout.on('data',b=>log+=b);child.stderr.on('data',b=>log+=b);
 const sleep=()=>new Promise(ok=>setTimeout(ok,50));
 try{
  for(let i=0;i<200&&!log.includes('Warp Speed is ready');i++)await sleep();
  assert.match(log,/Warp Speed is ready/);
  const get=async path=>{const r=await fetch(`http://127.0.0.1:${port}${path}`);assert.equal(r.status,200);return r.json();};
  const post=async(path,data)=>fetch(`http://127.0.0.1:${port}/api/${path}`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
  const change=async patch=>{const response=await post('factory/improve/settings',patch);assert.equal(response.status,200);return response.json();};
  assert.equal((await post('factory/improve/settings',{intervalHours:6})).status,400);
  await change({projects:false});await change({intervalHours:12});
  await post('factory/improve/run',{});
  const paused=await get('/api/factory/improve');
  assert.equal(paused.automatic,false);
  assert.equal(paused.controls.intervalHours,12);
  assert.equal(JSON.parse(await readFile(join(data,'state.json'),'utf8')).improve.controls.intervalHours,12);
  assert.equal(paused.runs.length,0);
  await change({projects:true});await change({project:'a--one',projects:false});
  assert.equal((await get('/api/factory/improve?project=a--one')).automatic,false);
  assert.equal((await get('/api/factory/improve?project=b--two')).automatic,true);
  await change({project:'a--one',projects:true});
  const all=await get('/api/factory/improve');assert.equal(all.findings.length,8);assert.equal(all.automaticTop,3);assert.equal(all.platformAutomatic,false);
  const one=await get('/api/factory/improve?project=a--one');assert.equal(one.findings.length,4,'a project view shows all fix types for that project');
  assert.deepEqual(new Set(all.findings.map(f=>f.url)),new Set(prs.map(p=>p.url)),'identical PR numbers in different repositories keep distinct provenance');
  const r=await fetch(`http://127.0.0.1:${port}/api/factory/improve/run`,{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'});assert.equal(r.status,202);
  let state,job;
  for(let i=0;i<300;i++){state=await get('/api/state');job=state.runs.find(r=>r.improvementKeys?.length);if(job?.finishedAt&&job.improvementResults)break;await sleep();}
  assert.equal(job?.improvementKeys.length,3,JSON.stringify({job,log}));assert.equal(job.autoImprove,'project');
  assert.equal(job.rsiWorker,true);
  assert.equal(job.agent,'codex');assert.equal(job.model,'gpt-6.3-astra');
  assert.equal(job.status,'completed',JSON.stringify({job,log}));
  assert.ok(job.improvementResults,JSON.stringify({status:job.status,error:job.error,log}));
  assert.deepEqual(Object.values(job.improvementResults).map(r=>r.state),['skipped','skipped','skipped']);
  assert.equal(job.improvementProject,'a--one');
  assert.ok(job.finishedAt,'the first project releases the worker before the next dispatch: '+log);
  const again=await fetch(`http://127.0.0.1:${port}/api/factory/improve/run`,{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'});assert.equal(again.status,202);
  let second;
  for(let i=0;i<300;i++){state=await get('/api/state');second=state.runs.find(r=>r.improvementProject==='b--two');if(second?.finishedAt&&second.improvementResults)break;await sleep();}
  assert.equal(second?.improvementKeys.length,3,'the second project gets its own three-fix pass: '+JSON.stringify({log,error:(await get('/api/factory/improve')).error}));
  assert.equal((await get('/api/factory/improve')).findings.filter(f=>f.state==='queued').length,2);
  assert.equal(state.settings.projectStorage['a/one'].location,'external','a local engine improvement does not move or repair the source repository');
  // Hold the only ordinary slot while the platform worker starts.
  const fixed=await post('settings',{maxAgents:1,workerPool:{schedule:false},priorityRepairOnly:false});
  assert.equal(fixed.status,200,await fixed.text());
  await writeFile(join(bin,'hold'),'hold');
  const triage=await post('commands',{command:'status',target:'b--two',issueTask:'discover',issueUrls:[]});
  const regular=await triage.json();
  assert.equal(triage.status,202,regular.error);
  let executing=false;
  for(let i=0;i<120;i++){
   executing=(await get('/api/state')).runs.find(r=>r.id===regular.id)?.agentExecuting;
   if(executing)break;
   await sleep();
  }
  assert.ok(executing,log);
  const blocked=await post('commands',{command:'status',target:'a--one',rsiWorker:true,autoImprove:'hourly'});
  assert.equal((await blocked.json()).workerCapacity,true,'client flags cannot grant extra capacity');
  // One hourly batch combines eligible platform lessons with live signals.
  await writeFile(join(factory,'default.json'),JSON.stringify({...config,improve:{hourly:true,autoApply:true}}));
  await change({platform:false});await change({projects:false});
  await post('factory/improve/run',{});
  const snapshotPaused=await get('/api/factory/improve');
  assert.equal(snapshotPaused.platformAutomatic,false);
  assert.ok(snapshotPaused.hourly.fixes.length,'the passive scan still finds problems');
  assert.equal(snapshotPaused.hourly.last,undefined,'pause stops the platform worker');
  await change({intervalHours:24});await change({platform:true});
  await fetch(`http://127.0.0.1:${port}/api/factory/improve/run`,{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'});
  let hourly;
  for(let i=0;i<160;i++){state=await get('/api/state');hourly=state.runs.find(r=>r.autoImprove==='hourly');if(hourly?.finishedAt&&hourly.improvementResults)break;await sleep();}
  assert.ok(hourly,JSON.stringify((await get('/api/factory/improve')).hourly));
  assert.equal(hourly.status,'completed',hourly.error||log);
  assert.equal(hourly.rsiWorker,true);
  assert.equal(state.runs.find(r=>r.id===regular.id).agentExecuting,true,'RSI executed alongside a saturated pool');
  const analysis=await post('commands',{command:'learn',target:'b--two',prIds:['p1'],intent:'self-improve'});
  const analysisJob=await analysis.json();
  assert.equal(analysis.status,202,analysisJob.error);
  assert.equal(analysisJob.rsiWorker,true,'manual analysis uses the same dedicated worker');
  const overlap=await post('commands',{command:'learn',target:'a--one',prIds:['p0'],intent:'self-apply',fixes:[{fix:'project',problem:'Example',proposal:'Check the example'}]});
  assert.match((await overlap.json()).error,/RSI worker is busy/);
  await rm(join(bin,'hold'));
  assert.equal(hourly.agent,'codex');assert.equal(hourly.model,'gpt-6.3-astra');
  assert.deepEqual(hourly.scope,[]);assert.deepEqual(hourly.prIds,[]);
  assert.equal(hourly.permissions.publish,false);assert.equal(hourly.permissions.fullAccess,false);
  const {hourly:snapshot,trends,platformAutomatic}=await get('/api/factory/improve');
  assert.equal(platformAutomatic,true);
  assert.equal(trends.length,7);
  assert.ok(trends.some(d=>d.available>0&&d.expected>=d.available),'the server records availability without an open browser');
  assert.equal(trends.reduce((n,d)=>n+d.runs,0),1);
  assert.equal(trends.reduce((n,d)=>n+d.stable,0),0);
  assert.equal(snapshot.last.id,hourly.id);
  assert.equal(snapshot.last.results.length,3,'the live signal shares a single batch with two engine lessons');
  assert.equal((await get('/api/factory/improve')).findings.filter(f=>f.state==='queued').length,0);
  assert.equal(snapshot.last.results[0].state,'skipped');
  assert.equal(snapshot.last.results[0].key,snapshot.fixes[0].key);
  assert.equal(snapshot.last.results[0].problem,snapshot.fixes[0].problem);
  assert.match(snapshot.fixes[0].problem,/timed out/);
  assert.equal((await get('/api/factory/improve?project=a--one')).hourly,null);
 }finally{
  await rm(join(bin,'hold'),{force:true});
  if(child.exitCode===null&&child.signalCode===null){const end=once(child,'close');child.kill('SIGTERM');await end;}
  await rm(dir,{recursive:true,force:true});
 }
});
