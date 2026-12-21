// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, readFile, rm, copyFile, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { spawn } from 'node:child_process';
import net from 'node:net';
const sleep = ms => new Promise(r=>setTimeout(r,ms));

test('local API: exact-head worker, sandbox selection, stale protection, persistence, origin boundary',async()=>{
 const temp=await mkdtemp(join(tmpdir(),'milo-server-'));
 // Discovery replaces saved projects. Use a private fixture registry so this
 // test also runs in a clean release where every real project starts paused.
 const app=join(temp,'app');
 await mkdir(join(app,'library','references'),{recursive:true});
 await mkdir(join(app,'library','projects'));
 for(const file of ['server.js','package.json'])await copyFile(resolve(file),join(app,file));
 for(const dir of ['lib','public','scripts','factory','library/scripts','library/milo','library/skills','library/workflows','library/playbooks'])await symlink(resolve(dir),join(app,dir),'dir');
 await writeFile(join(app,'library/references/project-contribution-limits.md'),'| Batch | example/batch | 5 | Unknown | Test fixture |\n');
 // An automatic lane refill would race the explicit one-slot admissions below.
 const fixtureFactory=join(temp,'factory');
 await mkdir(fixtureFactory);
 const config=JSON.parse(await readFile(resolve('factory/default.json'),'utf8'));
 config.lane.own.auto=config.lane.upstream.auto=false;
 await writeFile(join(fixtureFactory,'default.json'),JSON.stringify(config));
 const bin=join(temp,'bin'),workspace=join(temp,'repo');await mkdir(bin);await mkdir(workspace);
 const tool=`#!/usr/bin/env node
import {basename,dirname,join} from 'node:path';
import {mkdirSync,appendFileSync,existsSync} from 'node:fs';
const name=basename(process.argv[1]),a=process.argv.slice(2);
// The API fixture does not need access to the host's process table.
if(name==='ps')process.exit(0);
appendFileSync(process.env.CALL_LOG||join(dirname(process.argv[1]),'..','calls.jsonl'),JSON.stringify({name,args:a,envKeys:Object.keys(process.env)})+'\\n');
if(name==='cursor-agent'){
 if(existsSync(join(dirname(process.argv[1]),'quota'))){console.error("ActionRequiredError: You've reached your monthly usage limit Request higher limits to continue using Cursor");process.exit(1);}
 if(a.at(-1)?.includes('Reply only OK.')){
  const result=existsSync(join(dirname(process.argv[1]),'uncertain'))?'No answer':'OK';
  console.log(JSON.stringify({type:'result',subtype:'success',result}));process.exit(0);
 }
 console.log(JSON.stringify({type:'system',subtype:'init',session_id:'s1',model:'Fixture Opus'}));
 console.log(JSON.stringify({type:'assistant',message:{role:'assistant',content:[{type:'text',text:'Fixture report from Cursor.'}]}}));
 console.log(JSON.stringify({type:'result',subtype:'success',is_error:false,result:'done'}));
 process.exit(0);
}
if(name==='gh') {
 if(a[1]==='rate_limit'){const r=Date.parse('2099-01-01T00:00:00Z')/1000;console.log(JSON.stringify({resources:{core:{limit:5000,remaining:5000,reset:Math.floor(Date.now()/1000)+3600},graphql:{limit:5000,remaining:0,used:5000,reset:r}}}));process.exit(0);}
 if(a[1]==='graphql'){console.log(JSON.stringify({data:{rateLimit:{remaining:0,resetAt:'2099-01-01T00:00:00Z'}}}));process.exit(0);}
 if(a[0]==='pr'&&a[2]==='9'){console.error('GraphQL: API rate limit already exceeded');process.exit(1);}
 if(a[0]==='api') console.log(JSON.stringify({login:'fixture'}));
 else if(a[1]==='diff') console.log('diff --git a/example.js b/example.js');
 else console.log(JSON.stringify({number:Number(a[2]),title:'Fixture PR',author:{login:'fixture'},url:'https://github.com/example/repo/pull/7',state:'OPEN',headRefOid:a[2]==='8'?'changed':'abc123',baseRefOid:'base456',baseRefName:'main',headRefName:'feature',body:'Example',statusCheckRollup:[]}));
} else if(name==='git') {
 if(a.includes('get-url')) console.log('git@github.com:example/repo.git');
 if(a.includes('rev-parse')) console.log('abc123');
 if(a.includes('worktree')) mkdirSync(a[a.indexOf('--detach')+1],{recursive:true});
 if(a.includes('--stat')) console.log(' example.js | 1 +');
} else {
 process.stdin.resume();process.stdin.on('end',()=>setTimeout(()=>{
 console.log(JSON.stringify({type:'item.completed',item:{type:'agent_message',text:'Fixture report: reviewed the current head.'}}));
 },existsSync(join(dirname(process.argv[1]),'slow'))?1800:80));
}
`;
 // Node treats extensionless fixture executables as ES modules because of this nearby package.
 await writeFile(join(bin,'package.json'),'{"type":"module"}');
 for(const name of ['gh','git','codex','cursor-agent','ps'])await writeFile(join(bin,name),tool,{mode:0o755});
 const probe=net.createServer();await new Promise(r=>probe.listen(0,'127.0.0.1',r));const port=probe.address().port;await new Promise(r=>probe.close(r));
 const log=join(temp,'calls.jsonl');
 const savedReport='Historical report.\n'.repeat(2000)+'FINAL EVIDENCE';
 await mkdir(join(temp,'data'));await writeFile(join(temp,'data','state.json'),JSON.stringify({settings:{workerPool:{schedule:false}},assignments:{},projects:[{id:'example--repo',name:'Example',repo:'example/repo',provider:'github',queueTracked:true}],runs:[{id:'history-body',status:'completed',report:savedReport,output:savedReport,progress:[{kind:'message',text:savedReport}]},{id:'triage-old',issueTask:'discover',status:'completed',action:'command',startedAt:'2026-01-01T00:00:00.000Z',output:''}]}));
 const child=spawn(process.execPath,['--import',new URL('./helpers/available-disk.mjs',import.meta.url).href,'server.js'],{cwd:app,env:{...process.env,PORT:String(port),MILO_SETUP:'off',MILO_FACTORY_DIR:fixtureFactory,MILO_DATA_DIR:join(temp,'data'),PATH:bin+':'+process.env.PATH,CALL_LOG:log},stdio:['ignore','pipe','pipe']});
 let output='';child.stdout.on('data',d=>output+=d);child.stderr.on('data',d=>output+=d);
 const base=`http://127.0.0.1:${port}`;
 const request=async(path,data,headers={})=>{const r=await fetch(base+path,data===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json',...headers},body:JSON.stringify(data)});return {status:r.status,data:await r.json()};};
 try {
 for(let i=0;i<500&&!output.includes('Milo is ready');i++)await sleep(20);
 assert.match(output,/Milo is ready/);
 const history=(await request('/api/state')).data.runs.find(r=>r.id==='history-body');
 assert.equal(history.detailsFile,true);assert.ok(history.report.length<1000);
 assert.equal((await request('/api/runs/history-body/details')).data.report,savedReport);
 assert.match(await (await fetch(base+'/api/runs/history-body/report.txt')).text(),/FINAL EVIDENCE/);
 assert.equal((await request('/api/runs/history-body/progress')).data.progress[0].text,savedReport);
 assert.equal((await request('/api/settings',{}, {Origin:'https://untrusted.test'})).status,403);
 assert.equal((await request('/.milo/state.json')).status,404);
 assert.equal((await request('/api/prs',{url:'https://untrusted.test/repo/pull/7'})).status,400);
 const pr=(await request('/api/prs',{url:'https://github.com/example/repo/pull/7'})).data;
 assert.equal(pr.summary.merged,false);
 await request('/api/settings',{workspace});
 for(const action of ['review','deep','fix']){
 const started=await request(`/api/prs/${pr.id}/run`,{action});assert.equal(started.status,202,started.data.error);
 let run;
 for(let i=0;i<500;i++){run=(await request('/api/state')).data.runs.find(r=>r.id===started.data.id);if(run.status!=='running')break;await sleep(100);}
 assert.equal(run.status,'completed',run.error||run.phase||run.status);assert.equal(run.head,'abc123');assert.match(run.output,/Fixture report/);assert.equal(run.report,'Fixture report: reviewed the current head.');assert.ok(run.workspace.startsWith(temp));
 if(action==='fix')assert.match(run.patch,/example.js/);
 }
 const first=await fetch(base+'/api/state'),tag=first.headers.get('ETag');await first.arrayBuffer();
 assert.ok(tag,'state carries an ETag');
 assert.equal((await fetch(base+'/api/state',{headers:{'If-None-Match':tag}})).status,304,'an unchanged state is not sent again');
 const rev=first.headers.get('X-State-Rev'),epoch=first.headers.get('X-State-Epoch');
 assert.ok(rev&&epoch,'state names its revision');
 assert.equal((await fetch(`${base}/api/state?since=${rev}&epoch=${epoch}`)).status,304,'nothing newer than the revision held');
 const fallback=await fetch(`${base}/api/state?since=${rev}&epoch=other`);
 assert.equal(fallback.headers.get('X-State-Delta'),null,'another server start sends the full state');assert.ok(Array.isArray((await fallback.json()).runs));
 const script=await fetch(base+'/app.js'),stag=script.headers.get('ETag');await script.arrayBuffer();
 assert.equal((await fetch(base+'/app.js',{headers:{'If-None-Match':stag}})).status,304,'an unchanged file is not sent again');
 const page=await fetch(base+'/'),html=await page.text();
 assert.doesNotMatch(html,/importmap/);
 assert.match(page.headers.get('content-security-policy'),/script-src 'self';/);
 for(const file of ['src/charts.js','src/record.js','src/crayon.js','src/whiskers/index.js','src/whiskers/cat-physics.js','themes/aura.css','src/whiskers/meow.m4a']){
   const asset=await fetch(base+'/orbit/'+file);
   assert.equal(asset.status,200,file);
   assert.ok((await asset.arrayBuffer()).byteLength,file);
 }
 for(const file of ['LICENSE','src/charts.d.ts','src/missing.js'])assert.equal((await fetch(base+'/orbit/'+file)).status,404,file);
 assert.match((await fetch(base+'/app.js')).headers.get('content-security-policy'),/script-src 'self';/,'nothing inline elsewhere');
 const done=(await request('/api/state')).data.runs[0];
 assert.ok(Array.isArray((await request(`/api/runs/${done.id}/progress`)).data.progress),'a run serves its full progress');
 assert.equal((await request('/api/runs/missing/progress')).status,404);
 assert.equal((await request('/api/runs/delete',{ids:[done.id]})).status,400,'only triage runs can be deleted');
 assert.equal((await request('/api/runs/delete',{ids:['triage-old',done.id]})).data.deleted,1);
 const left=(await request('/api/state')).data.runs;assert.ok(!left.some(r=>r.id==='triage-old'));assert.ok(left.some(r=>r.id===done.id));
 assert.equal((await request('/api/settings',{agent:'other'})).status,400);
 assert.equal((await request('/api/settings',{model:'bad model; rm'})).status,400);
 const routes=async()=>JSON.parse(await readFile(join(fixtureFactory,'default.json'),'utf8')).routing;
 for(const [payload,model,write,testing] of [
  [{provider:'grok'},'cursor-grok-4.6-high','cursor-grok-4.6-xhigh','cursor-grok-4.6-high'],
  [{model:'gemini-4-carbon-high'},'gemini-4-carbon-high','gemini-4-neon-xhigh','gemini-4-neon-high'],
  [{model:'cursor-grok-4.5-high'},'cursor-grok-4.5-high','cursor-grok-4.6-xhigh','cursor-grok-4.6-high'],
  [{model:''},'',undefined,undefined],
  [{agent:'cursor',model:'claude-opus-5-5-high'},'claude-opus-5-5-high','claude-opus-5-5-xhigh','claude-sonnet-5-5-high']
 ]){
  const saved=(await request('/api/settings',payload)).data;
  assert.equal(saved.agent,'cursor');assert.equal(saved.model,model);
  assert.equal(saved.cursorModels.testing,testing);
  const routing=await routes();
  for(const k of ['build','repair'])assert.equal(routing[k]?.cursorModel,write);
  assert.equal(routing.default.effort,config.routing.default.effort);
  if(testing)await request('/api/settings',{cursorModels:{testing:'composer-2.5'}});
 }
 for(const action of ['review','fix']){
 const started=await request(`/api/prs/${pr.id}/run`,{action});assert.equal(started.status,202,started.data.error);
 let run;
 for(let i=0;i<500;i++){run=(await request('/api/state')).data.runs.find(r=>r.id===started.data.id);if(run.status!=='running')break;await sleep(100);}
 assert.equal(run.status,'completed',run.error||run.phase||run.status);assert.match(run.output,/Fixture report from Cursor/);assert.equal(run.report,'Fixture report from Cursor.');
 assert.equal(run.agent,'cursor');assert.equal(run.model,action==='fix'?'claude-opus-5-5-xhigh':'claude-opus-5-5-high');assert.equal(run.agentModel,'Fixture Opus');
 }
 await writeFile(join(bin,'quota'),'blocked');
 const beforeNudge=(await request('/api/state')).data.runs.length;
 await request('/api/monitor',{check:pr.id});
 let diagnosed;
 for(let i=0;i<300;i++){diagnosed=(await request('/api/state')).data.runs.find(r=>r.kind==='nudge'&&r.prId===pr.id);if(diagnosed?.finishedAt)break;await sleep(100);}
 assert.equal(diagnosed?.status,'failed','quota is a failed diagnosis, never a completed ungrounded read: '+JSON.stringify((await request('/api/state')).data.monitor));
 assert.match(diagnosed.error,/monthly usage limit/);
 let afterNudge=(await request('/api/state')).data;
 assert.equal(afterNudge.runs.length,beforeNudge+1,'a failed diagnosis starts no repair agent');
 assert.match(afterNudge.monitor.error,/Grok Build usage limit reached/);
 const checkModel=model=>request('/api/quota/check-model',{model});
 await request('/api/settings',{model:'composer-2.5'});
 assert.equal((await checkModel('old-model')).status,400);
 const blocked=await checkModel('composer-2.5');
 assert.equal(blocked.data.ok,false);assert.match(blocked.data.message,/composer-2.5/);
 await rm(join(bin,'quota'));
 await writeFile(join(bin,'uncertain'),'unknown');
 assert.equal((await checkModel('composer-2.5')).status,400);
 assert.equal((await request('/api/quota')).data.active,true);
 await rm(join(bin,'uncertain'));
 assert.equal((await checkModel('composer-2.5')).data.ok,true);
 assert.equal((await request('/api/quota')).data.active,false);
 assert.equal((await request('/api/state')).data.runs.length,beforeNudge+1);
 await request('/api/settings',{model:'claude-opus-5-5-high'});
 const switched=(await request('/api/settings',{agent:'codex'})).data;
 assert.equal(switched.model,'claude-opus-5-5-high','Cursor choice is kept for switching back');
 assert.equal(switched.codexModels.repair,'gpt-6.3-astra');
 assert.equal(switched.codexModels.shepherd,'gpt-6.3-astra');
 assert.equal((await request('/api/settings',{codexModels:{repair:'claude-opus-5.5'}})).status,400);
 const custom=(await request('/api/settings',{codexModels:{repair:'gpt-6.1-sol'}})).data;
 assert.equal(custom.codexModels.repair,'gpt-6.1-sol');
 assert.equal(custom.codexModels.shepherd,'gpt-6.3-astra');

 const stale=(await request('/api/prs',{url:'https://github.com/example/repo/pull/8'})).data;
 const started=await request(`/api/prs/${stale.id}/run`,{action:'review'});
 let staleRun;
 for(let i=0;i<100;i++){staleRun=(await request('/api/state')).data.runs.find(r=>r.id===started.data.id);if(staleRun.status!=='running')break;await sleep(100);}
 assert.equal(staleRun.status,'failed');assert.match(staleRun.error,/changed during preparation/);
 await request('/api/projects/discover',{});
 const command=await request('/api/commands',{command:'status',target:'all',publish:true,merge:true});
 assert.equal(command.status,202);assert.equal(command.data.permissions.publish,false);assert.equal(command.data.permissions.merge,false);
 let commandRun;for(let i=0;i<100;i++){commandRun=(await request('/api/state')).data.runs.find(r=>r.id===command.data.id);if(commandRun.finishedAt)break;await sleep(100);}
 assert.ok(commandRun.finishedAt,'cleanup released the worker before batch admission');
 assert.equal(commandRun.status,'completed',commandRun.error);assert.ok(Array.isArray(commandRun.prResults));
 assert.equal((await request('/api/commands',{command:'fill',target:'all'})).status,400);
 const project=(await request('/api/state')).data.projects.find(p=>p.id==='example--batch');
 assert.ok(project?.queueTracked&&!project.contributionPaused,'discovered the active test project');
 if(project.provider==='github'){
  const url=`https://github.com/${project.repo}/issues/688`;
  assert.equal((await request('/api/issues/drop',{project:project.id,issue:'not an issue'})).status,400);
  assert.equal((await request('/api/issues/drop',{project:project.id,issue:url})).data.dropped,true);
  assert.equal((await request('/api/state')).data.droppedIssues[url].number,688);
  await request('/api/issues/drop',{project:project.id,issue:url,undo:true});
  assert.equal((await request('/api/state')).data.droppedIssues[url],undefined);
 }
 const batch=await request('/api/project-runs',{command:'status',projectIds:[project.id],publish:true});
 assert.equal(batch.status,202,batch.data.error);assert.equal(batch.data.publish,false);assert.equal(batch.data.projects.length,1);
 let finished;for(let i=0;i<500;i++){finished=(await request('/api/state')).data.batches.find(b=>b.id===batch.data.id);if(finished.status!=='running')break;await sleep(100);}
 assert.equal(finished.status,'failed','fixture returns invalid PR list: failure is surfaced per project');
 assert.equal(finished.projects[0].status,'failed');assert.ok(finished.projects[0].runId);
 assert.equal((await request('/api/project-runs',{command:'repair',projectIds:['missing']})).status,400);
 const calls=(await readFile(log,'utf8')).trim().split('\n').map(JSON.parse);
 const workers=calls.filter(c=>c.name==='codex'&&c.args[0]==='exec');assert.equal(workers.length,3);
 assert.deepEqual(workers.map(w=>w.args[w.args.indexOf('--model')+1]),['gpt-6.3-astra','gpt-6.3-astra','gpt-6.3-astra'],'review and repair models reach the real worker process argv');
 assert.ok(calls.some(c=>c.name==='codex'&&c.args[0]==='--version'),'the log header asks the agent its version');


 assert.ok(workers[0].args.includes('default_permissions="milo-read"'));
 assert.equal(workers[2].args[workers[2].args.indexOf('-s')+1],'workspace-write');
 const turns=calls.filter(c=>c.name==='cursor-agent'&&c.args[0]==='-p');
 const checks=turns.filter(c=>c.args.at(-1).includes('Reply only OK.'));
 assert.equal(checks.length,3);
 for(const check of checks){
  assert.equal(check.args[check.args.indexOf('--model')+1],'composer-2.5');
  assert.ok(check.args.includes('ask')&&!check.args.includes('--force'));
  assert.ok(!check.envKeys.includes('GH_TOKEN'));
 }
 const cursors=turns.filter(c=>!checks.includes(c));assert.equal(cursors.length,3);
 assert.deepEqual(cursors[0].args.slice(0,9),['-p','--output-format','stream-json','--trust','--sandbox','enabled','--mode','ask','--model']);
 assert.ok(!cursors[0].args.includes('--force'));assert.ok(cursors[1].args.includes('--force'));assert.ok(!cursors[1].args.includes('--mode'));
 assert.equal(cursors[1].args[cursors[1].args.indexOf('--model')+1],'claude-opus-5-5-xhigh');
 assert.match(cursors[0].args.at(-1),/Milo review worker/);
 assert.ok(cursors[0].envKeys.includes('GH_TOKEN'));assert.ok(!cursors[0].envKeys.includes('CALL_LOG'),'Cursor child gets only the allowlisted environment');
 assert.equal(calls.some(c=>c.args.includes('push')||c.args.includes('merge')),false);

 // Use the real admission path with fixture workers only. A full pool
 // permits one explicit project setup, never a concurrent second setup.
 const pool=async patch=>(await request('/api/settings',{workerPool:patch})).data.workerPool;
 assert.equal((await pool({schedule:true,mode:'night',dayAgents:8,nightAgents:12,heavySlots:3})).mode,'night');
 assert.equal((await request('/api/state')).data.settings.workerPool.heavySlots,undefined);
 const compute=(await request('/api/factory/compute')).data;
 assert.equal(compute.maxAgents,12);
 assert.deepEqual(compute.localCommands,{busy:0,runningRuns:0});
 assert.equal((await request('/api/worker/heavy',{})).status,403,'only a live run can register commands');
 assert.equal((await pool({mode:'day'})).mode,'day');
 assert.equal((await request('/api/state')).data.activeHeavySlots,undefined);
 assert.equal((await pool({mode:'auto'})).mode,'auto');
 assert.equal((await request('/api/settings',{workerPool:{mode:'other'}})).status,400);
 const fixed=await request('/api/settings',{maxAgents:1,workerPool:{schedule:false}});
 assert.equal(fixed.data.maxAgents,1);assert.equal(fixed.data.workerPool.schedule,false);
 await writeFile(join(bin,'slow'),'hold');
 const endpoint='/api/commands',pageHeaders={'Sec-Fetch-Site':'same-origin'},add={command:'bootstrap',repository:'https://github.com/example/setup',publish:false,merge:false};
 const hold=await request(`/api/prs/${pr.id}/run`,{action:'review'},pageHeaders);
 assert.equal(hold.status,202,JSON.stringify(hold.data.error));
 const ordinary=await request(endpoint,add,pageHeaders);
 assert.equal(ordinary.data.workerCapacity,true,JSON.stringify([ordinary.status,ordinary.data.error,output.slice(-500)]));
 const override={...add,overrideCapacity:true};
 const setup=await request(endpoint,override,pageHeaders);
 assert.equal(setup.status,202,JSON.stringify(setup.data.error));assert.equal(setup.data.onboardingOverride,true);
 assert.equal(setup.data.permissions.publish,false);
 const twin=await request(endpoint,override,pageHeaders);
 assert.match(twin.data.error,/being added/);
 assert.equal((await request(endpoint,{command:'status',target:'all',overrideCapacity:true},pageHeaders)).data.workerCapacity,true);

 await rm(join(bin,'slow'));
 // Cleanup may still be closing commands after their worker exits.
 const released=async()=>!(await request('/api/state')).data.runs.some(r=>[hold.data.id,setup.data.id].includes(r.id)&&!r.finishedAt);
 const deadline=Date.now()+15000;
 while(Date.now()<deadline&&!await released())await sleep(100);
 assert.ok(await released(),'the review and setup workers both finished before the next admission test');
 // An explicit triage override is scoped to a single read-only scan.
 await writeFile(join(bin,'slow'),'hold');
 const occupied=await request(`/api/prs/${pr.id}/run`,{action:'review'},pageHeaders);
 assert.equal(occupied.status,202,occupied.data.error);
 const triage={command:'status',target:project.id,issueTask:'discover',issueUrls:[]};
 const refused=await request(endpoint,triage,pageHeaders);
 assert.equal(refused.status,409);assert.equal(refused.data.workerCapacity,true);
 const scan=await request(endpoint,{...triage,overrideCapacity:true},pageHeaders);
 assert.equal(scan.status,202,scan.data.error);assert.equal(scan.data.triageOverride,true);
 assert.equal(scan.data.readOnly,true);assert.equal(scan.data.permissions.publish,false);
 const duplicate=await request(endpoint,{...triage,overrideCapacity:true},pageHeaders);
 assert.match(duplicate.data.error,/already running/);assert.equal(duplicate.data.workerCapacity,undefined);
 await rm(join(bin,'slow'));
 await request('/api/settings',{maxAgents:10});
 const limited=await request('/api/prs',{url:'https://github.com/example/repo/pull/9'});
 assert.match(limited.data.error,/rate limit/);
 assert.equal((await request('/api/state')).data.syncStatus.retryAt,'2099-01-01T00:00:00.000Z');
 await request('/api/prs',{url:'https://github.com/example/repo/pull/9'});
 const protectedSettings=(await request('/api/settings',{quotaProtection:{conserve:true,threshold:20}})).data;
 assert.equal(protectedSettings.quotaProtection.priorityProjects.includes('nvidia--nemoclaw--v1'),true);
 const guarded=await request(`/api/prs/${pr.id}/run`,{action:'fix'});
 assert.equal(guarded.status,400,'direct repair admission is held before a worker starts');
 assert.match(guarded.data.error,/Quota protection/);
 const qstatus=(await request('/api/quota')).data;assert.equal(qstatus.active,true);
 assert.equal(qstatus.settings.manual.codex.until.length>0,true);
 assert.equal((await request('/api/settings',{quotaProtection:{threshold:101}})).status,400);
 const unprotected=(await request('/api/settings',{quotaProtection:{enabled:false}})).data;
 assert.equal(unprotected.quotaProtection.enabled,false);
 assert.equal((await request('/api/quota')).data.active,false);
 assert.equal((await readFile(log,'utf8')).trim().split('\n').map(JSON.parse).filter(c=>c.name==='gh'&&c.args[2]==='9').length,1,'quota pause prevents repeat GitHub requests');
 }finally{child.kill('SIGTERM');await new Promise(r=>child.once('close',r));await rm(temp,{recursive:true,force:true,maxRetries:4});}
});
