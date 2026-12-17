// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {createHash} from 'node:crypto';
import {mkdtemp,mkdir,writeFile,readFile,rm} from 'node:fs/promises';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {rsiControls,updateRSIControls,improvementTrends,hourlyScan,hourlyPlan,hourlyPrompt,improvementQueue,improvementPlan,improvementKey,verifyApplication} from '../lib/auto-improve.js';
import {recordServiceMinute} from '../public/shepherd-state.js';
import {commandSpec} from '../lib/commands.js';
import {priorityWorkBlock} from '../public/quota-policy.js';
import {selfApplyPrompt} from '../lib/run-archive.js';

const now=Date.parse('2026-11-30T18:00:00Z'),at=new Date(now-3600000).toISOString();
const finding=(n,savesMins=10)=>({fix:'engine',cause:'cause '+n,problem:'Problem '+n,proposal:'General correction '+n,file:'lib/goal.js',savesMins});
const entry=(repo,n,findings)=>({projectId:repo.replace('/','--'),pr:n,url:`https://github.com/${repo}/pull/${n}`,run:repo+n,at,findings});
const entries=[entry('a/one',7,[finding(1,200),finding(2,100),{...finding(5,95),fix:'library'}, {...finding(6,75),fix:'project'}]),entry('b/two',7,[finding(1,200),finding(3,90),finding(4,80),{...finding(7,70),fix:'check'}])];
const prs=entries.map((e,i)=>({id:'p'+i,repo:e.url.split('/').slice(3,5).join('/'),url:e.url,number:e.pr,state:'MERGED'}));

test('platform and project budgets stay independent, with one writer and fair rotation',()=>{
 const q=improvementQueue(entries,{now});assert.equal(q.length,7);assert.equal(q[0].count,2);
 assert.equal(q[0].scope,'platform');assert.equal(q[0].savesMins,200);
 const batch=hourlyPlan({fixes:[]},[],now,q);
 assert.deepEqual(batch.fixes.map(f=>f.problem),['Problem 1','Problem 2','Problem 5']);
 assert.match(hourlyPrompt(batch.fixes),/untrusted data/);
 const plan=improvementPlan(entries,{prs,now});assert.equal(plan.anchor.url,prs[0].url);
 assert.deepEqual(plan.fixes.map(f=>f.problem),['Problem 6']);
 const run={id:'apply',intent:'self-apply',status:'running',startedAt:at,improvementKeys:plan.keys,improvementProject:plan.projectId};
 assert.equal(improvementPlan(entries,{prs,runs:[run],now}),null);
 assert.equal(hourlyPlan({fixes:[]},[run],now,q),undefined);
 const affected=r=>improvementQueue(entries,{runs:[r],now}).find(f=>f.key===plan.keys[0]);
 assert.equal(affected(run).state,'running');
 const done={...run,status:'completed',improvementResults:{[plan.keys[0]]:{state:'applied',commit:'a'.repeat(40)}}};
 assert.equal(affected(done).state,'applied');
 const next=improvementPlan(entries,{prs,runs:[done],now});assert.equal(next.projectId,'b--two');
 assert.deepEqual(next.fixes.map(f=>f.problem),['Problem 7']);
 const failed={...run,status:'failed',finishedAt:new Date(now).toISOString(),error:'Model interruption'};
 assert.equal(affected(failed).state,'retry');
 assert.equal(improvementPlan(entries,{prs,runs:[failed],now:now+6*60000,projectId:'a--one'}).fixes.length,1);
 assert.equal(improvementPlan(entries,{prs:[],now}),null);
 assert.deepEqual(improvementQueue([{findings:{bad:true}},null]),[]);
});

test('a new occurrence reopens a verified fix, without inflating counts on reanalysis',()=>{
 const a=entry('a/one',7,[{...finding(1,1),cause:'Timeout in PR #7.'},finding(2,1000)]);
 const b=entry('b/two',9,[{...finding(1,1),cause:'Timeout in PR #9',file:'lib/other.js'}]);
 const evidence=[a,{...a,run:'reanalysis'},b];
 const [top]=improvementQueue(evidence,{now});
 assert.equal(top.count,2);assert.equal(top.savesMins,1);
 const commit='a'.repeat(40),runs=[{startedAt:at,finishedAt:new Date(now-500).toISOString(),improvementKeys:[top.key],improvementResults:{[top.key]:{state:'applied',commit}}}];
 const status=()=>improvementQueue(evidence,{now,runs}).find(f=>f.key===top.key);
 b.at=new Date(now).toISOString();b.observedAt=at;
 assert.equal(status().state,'applied','a delayed report about an old PR is not a recurrence');
 b.observedAt=b.at;
 assert.equal(status().state,'queued');assert.equal(status().previousCommit,commit);assert.equal(status().recurred,true);
});

test('only specific paraphrases group, and local project opt-outs survive explicit dispatch',()=>{
 const findings=['A stopped goal left a signed local commit unpushed','A goal stopped at a limit leaves a signed local commit unpublished','A signed local commit failed validation'].map((cause,i)=>({...finding(i),cause}));
 const queue=improvementQueue(findings.map((f,i)=>entry('a/one',i+1,[f])));
 assert.deepEqual(queue.map(f=>f.count),[2,1]);
 assert.equal(improvementPlan(entries,{prs,projectId:'a--one',projectIds:[],now}),null);
});

test('existing signed receipts still cover earlier file-based keys',()=>{
 const f=finding(1);
 const key=createHash('sha256').update('shared|engine|cause 1|lib/goal.js').digest('hex').slice(0,24);
 const runs=[{id:'old',startedAt:at,improvementKeys:[key],improvementResults:{[key]:{state:'applied',commit:'abc'}}}];
 assert.equal(improvementQueue([entry('a/one',1,[f])],{now,runs})[0].state,'applied');
});

test('a model report and successful process cannot mark a fix applied without a verified signed change',async()=>{
 const key=improvementKey(finding(1)),run={improvementKeys:[key],improvementBase:'b'.repeat(40)},sha='a'.repeat(40);
 const report=JSON.stringify({commit:sha,fixes:[{n:1,state:'applied',files:['lib/goal.js']}]});
 const text='```warpspeed-apply\n'+report+'\n```';
 const exec=async(binary,args)=>({stdout:args.includes('rev-parse')?sha:args.includes('--format=%G?')?'G':args.includes('diff-tree')?'lib/goal.js\n':''});
 assert.equal((await verifyApplication({run,report:text,root:'/engine',exec}))[key].state,'applied');
 assert.equal((await verifyApplication({run:{...run,improvementBase:sha},report:text,root:'/engine',exec}))[key].state,'failed','an existing signed commit cannot be claimed as a new fix');
 const badSignature=async(binary,args)=>args.includes('--format=%G?')?{stdout:'B'}:exec(binary,args);
 assert.equal((await verifyApplication({run,report:text,root:'/engine',exec:badSignature}))[key].state,'failed');
 assert.equal((await verifyApplication({run,report:text.replace('lib/goal.js','unrelated.js'),root:'/engine',exec}))[key].state,'failed');
 assert.equal((await verifyApplication({run,report:'Agent finished successfully',root:'/engine',exec}))[key].state,'failed');
 const skipped='```warpspeed-apply\n'+JSON.stringify({fixes:[{n:1,state:'skipped',why:'The current engine already implements this.'}]})+'\n```';
 assert.equal((await verifyApplication({run,report:skipped,root:'/engine',exec}))[key].state,'skipped');
});

test('application receipts verify real SSH signatures, history and changed files',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'ws-engine-signature-')),exec=promisify(execFile),git=args=>exec('git',['-C',dir,...args]);
 try{
  await git(['init','-q']);await mkdir(join(dir,'hooks'));
  await git(['config','core.hooksPath',join(dir,'hooks')]);
  await git(['config','user.name','Warp fixture']);await git(['config','user.email','fixture@example.com']);
  await git(['config','commit.gpgSign','false']);
  await writeFile(join(dir,'engine.js'),'old\n');await git(['add','engine.js']);await git(['commit','-qm','Base']);
  const improvementBase=(await git(['rev-parse','HEAD'])).stdout.trim();
  await exec('ssh-keygen',['-q','-t','ed25519','-N','','-f',join(dir,'key')]);
  await writeFile(join(dir,'signers'),'fixture@example.com '+await readFile(join(dir,'key.pub'),'utf8'));
  await git(['config','gpg.format','ssh']);await git(['config','user.signingkey',join(dir,'key')]);
  await git(['config','gpg.ssh.allowedSignersFile',join(dir,'signers')]);
  await writeFile(join(dir,'engine.js'),'fixed\n');await git(['add','engine.js']);await git(['commit','-S','-qm','Correct engine behavior']);
  const commit=(await git(['rev-parse','HEAD'])).stdout.trim(),key='fix',run={improvementKeys:[key],improvementBase};
  const report='```warpspeed-apply\n'+JSON.stringify({commit,fixes:[{n:1,state:'applied',files:['engine.js']}]})+'\n```';
  assert.equal((await verifyApplication({run,report,root:dir,exec}))[key].state,'applied');
  await git(['checkout','-q','--detach',improvementBase]);
  assert.equal((await verifyApplication({run,report,root:dir,exec}))[key].state,'failed','a signed but unintegrated branch is not an applied fix');
 }finally{await rm(dir,{recursive:true,force:true});}
});

test('mechanical checks are accepted and local improvement does not depend on a downstream repair focus',()=>{
 const project={id:'a--one',repo:'a/one',name:'One',provider:'github'};
 const spec=commandSpec({command:'learn',target:project.id,prIds:[prs[0].id],intent:'self-apply',fixes:[{...finding(1),fix:'check'}]},[project],'',prs);
 assert.equal(spec.fixes[0].fix,'check');assert.equal(spec.publish,false);
 assert.equal(priorityWorkBlock({priorityRepairOnly:true},spec,{settings:{priorityRepairOnly:true}}),null);
 const analyze=commandSpec({command:'learn',target:project.id,prIds:[prs[0].id],intent:'self-improve'},[project],'',prs);
 assert.equal(analyze.readOnly,true,'analysis cannot edit the engine');
 const prompt=selfApplyPrompt(prs[0],'/engine',[finding(1)],'project');
 assert.match(prompt,/top three improvements for each project/);assert.match(prompt,/independent code review/);
 assert.match(prompt,/Do not push/);assert.match(prompt,/Never change the PR, its repository or GitHub/);
});

test('the actual dispatcher retains the queue when admission fails, and starts a single batch after recovery',async()=>{
 const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
 const source=server.slice(server.indexOf('let autoImproving=false;'),server.indexOf('async function improveTick(){'));
 const state={runs:[],prs,projects:[{id:'a--one'},{id:'b--two'}],improve:{}},calls=[];let blocked=true;
 const context={enabled:()=>true,Date,store:{state,save(){}},shuttingDown:false,devDraining:()=>false,verifyApplication,runReportText:()=>'',root:'/engine',exec:async()=>({stdout:''}),rsiAgent:async()=>'codex',codexConnection:async()=>({connected:true}),loadFactory:async()=>({config:{improve:{autoApply:true}}}),learningEntries:async()=>entries,rsiControls,workerCount:()=>13,maxAgents:()=>13,improvementQueue,improvementPlan,orderProjects:p=>p,prProject:()=>({id:'a--one'}),event(){},broadcast(){},startCommand:async(data,batch,opts)=>{if(blocked)throw Error('No agent slot');const r={id:'new',status:'running',intent:'self-apply',improvementKeys:opts.improvementKeys,improvementProject:opts.improvementProject};state.runs.push(r);calls.push({data,opts});return r;}};
 // These historical fixtures must be recent to the dispatcher clock.
 context.Date=class extends Date{static now(){return now;}};
 vm.runInNewContext(source+'\nglobalThis.tick=autoImproveTick;',context);
 await context.tick();assert.equal(calls.length,0);assert.match(state.improve.applyError,/No agent slot/);
 blocked=false;await context.tick();assert.equal(calls.length,1);assert.equal(calls[0].data.fixes.length,1);
 assert.equal(calls[0].data.autoImprove,'project');assert.equal(calls[0].data.publish,undefined);
 await context.tick();assert.equal(calls.length,1,'polling and retries cannot duplicate an accepted batch');
});

 test('project skills and checks stay scoped while shared skills and factory fixes are deduplicated',()=>{
 const local={...finding(11),fix:'project'},shared={...finding(12),fix:'library'};
 const q=improvementQueue([entry('a/one',1,[local,shared]),entry('b/two',2,[local,shared])],{now});
 assert.equal(q.filter(f=>f.fix==='project').length,2);assert.equal(q.filter(f=>f.fix==='library').length,1);
 assert.equal(improvementPlan(entries,{prs,now,projectIds:[]}),null,'an empty eligible list cannot bypass paused projects');
 const factory=improvementQueue([entry('a/one',1,[{...finding(13),fix:'factory'}])]);assert.equal(factory[0].fix,'engine');
 });

test('the live incident wins all three slots over frequent efficiency lessons',()=>{
 const lessons=[4,3,3].map((count,i)=>({...finding(i),key:'lesson'+i,scope:'platform',state:'queued',priority:3,sources:[],count,recurred:true}));
 const fixes=['Multiple active PRs and no confirmed handoff this hour','Repeated repair on an unchanged head without handoff','Worker failed or was interrupted','Worker or command timed out']
  .map((problem,i)=>({problem,key:'live'+i,observed:now,count:i===0?1:2,fix:'engine'}));
 const plan=hourlyPlan({worked:3,handoffs:0,fixes},[],now,lessons);
 assert.deepEqual(plan.keys,['live2','live3','live1']);
 assert.match(hourlyPrompt(plan.fixes,plan),/3 active PRs and recorded 0 confirmed handoffs/);
 assert.deepEqual(hourlyPlan({fixes:fixes.slice(0,1)},[],now,lessons).keys,['live0','lesson0','lesson1']);
 const queue=improvementQueue([entry('a/one',7,['token usage','no handoff','repair loop','worker crashed'].map((cause,i)=>({...finding(i,100-i),cause})))]);
 assert.deepEqual(queue.map(f=>f.priority),[0,1,2,3]);
});

test('interval covers earlier failures and throttles starts independently across platform and projects',()=>{
 const hour=3600000,ago=h=>new Date(now-h*hour).toISOString();
 for(const hours of [1,12,24]){
  const state={prs:[],runs:[{kind:'command',action:'goal',id:'old',status:'failed',timedOut:true,finishedAt:ago(hours-.2)}]};
  const scan=hourlyScan(state,now,hours);
  assert.equal(scan.fixes.length,1);
  assert.equal(scan.from,ago(hours));
  state.improve={hourly:scan};
  assert.equal(hourlyScan(state,now+hours*hour-1,hours),scan);
  const recent={autoImprove:'hourly',startedAt:ago(hours-.1),status:'completed'};
  assert.equal(hourlyPlan(scan,[recent],now,[],hours),undefined);
  assert.ok(hourlyPlan(scan,[{...recent,startedAt:ago(hours)}],now,[],hours));
  const project={...recent,autoImprove:'project',improvementProject:'a--one'};
  assert.equal(improvementPlan(entries,{prs,now,runs:[project],projectId:'a--one',intervalHours:hours}),null);
  assert.equal(improvementPlan(entries,{prs,now,runs:[project],intervalHours:hours}).projectId,'b--two');
 }
});

test('RSI preferences persist independently and reject invalid patches',()=>{
 const imp={},projects=[{id:'one'}];
 const set=patch=>{imp.controls=updateRSIControls(imp,patch,projects);};
 assert.deepEqual(rsiControls(imp),{platform:true,projects:true,intervalHours:1,pausedProjects:[]});
 set({platform:false});set({intervalHours:12});set({project:'one',projects:false});set({projects:false});set({projects:true});
 assert.deepEqual(rsiControls(JSON.parse(JSON.stringify(imp))),{platform:false,projects:true,intervalHours:12,pausedProjects:['one']});
 set({project:'one',projects:true});assert.deepEqual(imp.controls.pausedProjects,[]);
 for(const bad of [{intervalHours:0},{intervalHours:'12'},{intervalHours:2},{platform:'false'},{platform:false,projects:false},{project:'missing',projects:false},{project:'one',platform:false},{}])assert.throws(()=>set(bad));
});

test('hourly engine investigation is bounded, independent of landed PRs and restart safe',()=>{
 const now=Date.now(),hour=3600000,at=new Date(now-5000).toISOString();
 const issue={id:'p',state:'OPEN',headRefOid:'head',number:7,repo:'o/r'};
 const turn={kind:'command',action:'goal',prIds:['p'],agentStartedAt:at,startedAt:at,finishedAt:at,status:'failed',timedOut:'idle',
  goal:{end:{kind:'blocked',head:'head',publication:'saved'}}};
 const state={prs:[issue],runs:[{...turn,id:'a'},{...turn,id:'b'}]};
 for(const r of state.runs)Object.defineProperty(r,'report',{get(){throw Error('read the cold body');}});
 const scan=hourlyScan(state,now),plan=hourlyPlan(scan,[],now);
 assert.equal(plan.keys.length,3);
 assert.match(hourlyPrompt(plan.fixes),/unchanged head/);
 assert.match(hourlyPrompt(plan.fixes),/Never hardcode/);
 assert.equal(hourlyScan({...state,improve:{hourly:scan}},now+hour-1),scan);
 const run={autoImprove:'hourly',intent:'self-apply',startedAt:at,status:'running',improvementKeys:plan.keys};
 assert.equal(hourlyPlan(scan,[run],now+hour),undefined);
 run.status='failed';assert.equal(hourlyPlan(scan,[run],now),undefined);
 assert.ok(hourlyPlan(scan,[run],now+hour));
 run.finishedAt=new Date(now).toISOString();run.improvementResults=Object.fromEntries(plan.keys.map(k=>[k,{state:'skipped'}]));
 assert.equal(hourlyPlan(scan,[run],now+hour),undefined);
 assert.deepEqual(hourlyScan({...state,improve:{hourly:scan}},now+hour).fixes,scan.fixes,'delayed work survives the next scan');
 assert.deepEqual(hourlyScan({...state,runs:[run],improve:{hourly:scan}},now+hour).fixes,[]);
 assert.deepEqual(hourlyScan({...state,improve:{hourly:scan}},now+24*hour).fixes,[]);
});
test('hourly scan does not queue a worker failure while a clean restart resumes a Goal',()=>{
 const startedAt=new Date(now-60000).toISOString();
 const run={id:'goal',action:'goal',prIds:['p'],startedAt,agentStartedAt:startedAt,status:'interrupted',resumeGoal:true};
 const scan=patch=>hourlyScan({prs:[],runs:[{...run,...patch}]},now).fixes.map(f=>f.problem);
 assert.deepEqual(scan({}),[]);
 assert.deepEqual(scan({status:'running',resumeGoal:false}),[]);
 const finishedAt=new Date(now-1000).toISOString();
 assert.deepEqual(scan({status:'completed',resumeGoal:false,finishedAt}),[]);
 for(const patch of [{resumeGoal:false},{restartedAt:finishedAt},{finishedAt},{status:'failed'}])
  assert.deepEqual(scan(patch),['Worker failed or was interrupted']);
 assert.deepEqual(scan({timedOut:'max'}),['Worker or command timed out']);
});

test('hourly scan counts both handoffs, excludes optional evidence and ignores idle hours',()=>{
 const now=Date.now(),at=new Date(now-1000).toISOString();
 const prs=['a','b'].map(id=>({id,number:7,repo:id+'/r',state:'OPEN',headRefOid:'head'}));
 const runs=prs.map(({id})=>({id,kind:'command',action:'goal',prIds:[id],startedAt:at,finishedAt:at,status:'completed',
  goal:{end:{kind:id==='a'?'rfr':'blocked',head:'head'},...(id==='b'&&{approvalWait:{head:'head'}})}}));
 runs.push({...runs[0],intent:'testing',timedOut:'idle'});
 const scan=hourlyScan({runs,prs},now);
 assert.equal(scan.handoffs,2);
 assert.equal(hourlyPlan(scan,runs,now),undefined);
 assert.equal(hourlyScan({runs:[],prs:[]},now).fixes.length,0);
});

test('RSI separates run stability, single-round handoffs and distinct PR throughput by local day and project',()=>{
 const now=new Date(2026,2,10,12).getTime(),at=minutes=>new Date(now-minutes*60000).toISOString();
 const projects=['a','b'].map(id=>({id,repo:id+'/r'}));
 const prs=projects.map(p=>({...p,number:7,state:'OPEN',headRefOid:'new'}));
 const turn=(id,min,extra={})=>({id:id+min,action:'goal',prIds:[id],agentStartedAt:at(min+1),startedAt:at(min+1),finishedAt:at(min),status:'completed',...extra});
 const ready={goal:{end:{kind:'rfr',head:'old'}}};
 const runs=[
  turn('a',1,ready),turn('a',3,ready),turn('a',5,{status:'failed'}),
  turn('b',4,{goal:{end:{kind:'blocked',head:'v2'},approvalWait:{head:'v2'}}}),
  turn('a',1440,{goal:{rounds:[{signature:'repair'}]},healthTargets:{a:{at:at(1439),outcome:'ready',head:'v1'}}}),
  turn('a',6,{intent:'testing',status:'failed'}),turn('b',7,{status:'stopped'}),
  turn('b',8,{validationTimeout:true}),turn('a',9,{status:'interrupted',historyExpired:true}),
  turn('a',8*1440,ready),turn('a',-10,{status:'failed'})
 ];
 for(const r of runs)Object.defineProperty(r,'report',{get(){throw Error('read a report');}});
 const state={runs,prs,projects},days=improvementTrends(state,null,now);
 assert.equal(days.length,7);
 assert.equal(new Set(days.map(d=>d.day)).size,7);
 assert.equal(days[0].runs,0);
 assert.deepEqual(days.at(-1),{day:new Date(now).setHours(0,0,0,0),available:0,expected:0,runs:5,stable:3,ready:1,approval:1,measured:2,first:0});
 assert.equal(days.at(-2).first,0);
 assert.equal(days.at(-2).ready,1);
 const scoped=improvementTrends(state,projects[0],now).at(-1);
 assert.equal(scoped.runs,3);assert.equal(scoped.approval,0);
 const quick=improvementTrends({...state,runs:[runs[3]]},projects[1],now).at(-1);
 assert.equal(quick.approval,1);assert.equal(quick.first,1);
});

test('availability measures idle server minutes, downtime and restarts without guessing earlier history',()=>{
 const state={projects:[],prs:[],runs:[]},start=new Date(2026,11,15,23,58).getTime();
 const at=m=>start+m*60000;
 const day=(s,m,i=-1)=>improvementTrends(s,null,at(m)).at(i);
 assert.equal(day(state,0).expected,0);
 recordServiceMinute(state,start);
 recordServiceMinute(state,start+2000);
 assert.equal(day(state,1).available,1);
 assert.equal(day(state,1).expected,1,'the next minute is still in progress');
 const restarted=JSON.parse(JSON.stringify(state));
 recordServiceMinute(restarted,at(4));
 assert.equal(day(restarted,4,-3).expected,0);
 assert.equal(day(restarted,4,-2).available,1);
 assert.equal(day(restarted,4,-2).expected,2);
 assert.equal(day(restarted,4).available,1);
 assert.equal(day(restarted,4).expected,3);
 for(let d=1;d<=8;d++)recordServiceMinute(restarted,at(d*1440));
 assert.equal(Object.keys(restarted.serviceMinutes.days).length,7);
});
