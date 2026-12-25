// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdir,mkdtemp,readdir,readFile,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import vm from 'node:vm';
import {autoTestIdle,pngSize,readTesting,retryAutoTest,savedTestingComparison,savedTestingPlan,settleTesting,testedHead,testingDir,TESTING_IMAGE} from '../lib/testing.js';

test('a previous sandbox failure can retry evidence once after registration changes',()=>{
 const head='b'.repeat(40),pr={id:'pr',number:8,headRefOid:head,autoTest:{head,runId:'t'}};
 const run={id:'t',intent:'testing',prIds:['pr'],head,status:'completed',prNext:{8:{outcome:'tooling',reason:'Sandbox blocked worker registration'}}};
 assert.equal(retryAutoTest(pr,[run]),true);
 assert.equal(testedHead(pr,[run]),null);
 const retry={...run,commandMailboxVersion:2};
 assert.equal(retryAutoTest(pr,[retry]),false);
 assert.equal(testedHead(pr,[retry]),retry);
 const restricted={...retry,permissions:{fullAccess:true},codexSandbox:'read-only'};
 assert.equal(retryAutoTest(pr,[restricted]),true);
 assert.equal(testedHead(pr,[restricted]),null);
});

test('a failed test waits for a new head or a manual start; only a test a restart cut short starts again',()=>{
 const now=Date.parse('2026-11-26T18:00:00Z'),head='a'.repeat(40);
 const pr={id:'pr',headRefOid:head,autoTest:{head,runId:'failed'}};
 const run={id:'failed',intent:'testing',prIds:['pr'],head,status:'failed',error:'Your access token could not be refreshed',startedAt:new Date(now-3600000).toISOString(),finishedAt:new Date(now-3500000).toISOString()};
 assert.equal(retryAutoTest(pr,[run]),false,'a failed test is not retried on the same head, however long ago it failed');
 for(const status of ['completed','running','queued','stopped'])assert.equal(retryAutoTest(pr,[{...run,status}]),false,status);
 const cut={...run,status:'interrupted',error:'Milo restarted. Start a new run to continue.',finishedAt:new Date(now-60000).toISOString()};
 assert.equal(retryAutoTest(pr,[cut]),true,'a test a restart cut short starts again at once');
 assert.equal(retryAutoTest(pr,[{...cut,resumeTest:true}]),false,'a test paused for quota resumes itself');
 assert.equal(retryAutoTest(pr,[{...cut,prIds:['another']}]),false,'another PR cannot authorize a retry');
 assert.equal(retryAutoTest({...pr,headRefOid:'b'.repeat(40)},[cut]),false,'a new head has its own eligibility');
 assert.equal(retryAutoTest({...pr,autoTest:{head,covered:true}},[cut]),false,'a verified coverage stamp is retained');
});

test('a test that ended on this head, started by hand or not, is never started again on it',async()=>{
 const {testedHead}=await import('../lib/testing.js');
 const head='a'.repeat(40),pr={id:'pr',headRefOid:head},run=(id,status,extra={})=>({id,intent:'testing',prIds:['pr'],status,prHeads:{pr:head},...extra});
 for(const status of ['completed','failed','stopped'])assert.equal(testedHead(pr,[run('t',status)])?.id,'t',status);
 for(const status of ['interrupted','running','queued'])assert.equal(testedHead(pr,[run('t',status)]),null,status);
 assert.equal(testedHead(pr,[run('t','failed',{prHeads:{pr:'b'.repeat(40)}})]),null,'a test of another head does not count');
 assert.equal(testedHead(pr,[run('t','failed',{prIds:['other']})]),null);
 assert.equal(testedHead(pr,[{...run('t','failed'),intent:'testing-proof'}]),null);
 assert.equal(testedHead(pr,[run('new','interrupted'),run('old','failed')]),null,'the newest test of the head decides');
});

test('idle time for the test: ready for review, waiting on review or a maintainer; a draft only at a maintainer approval',async()=>{
 const {autoTestIdle}=await import('../lib/testing.js');
 const head='a'.repeat(40),pr={id:'pr',state:'OPEN',headRefOid:head,readiness:{head,state:'blocked'}},approval={kind:'ci-approval'};
 assert.equal(autoTestIdle(pr),false);
 assert.equal(autoTestIdle({...pr,readiness:{head,state:'handoff'}}),true);
 assert.equal(autoTestIdle({...pr,readiness:{head:'old',state:'handoff'}}),false,'readiness of another head says nothing');
 for(const owner of ['reviewers','maintainer'])assert.equal(autoTestIdle(pr,{entry:{state:'waiting',owner}}),true,owner);
 assert.equal(autoTestIdle(pr,{entry:{state:'waiting',owner:'you'}}),false);
 assert.equal(autoTestIdle(pr,{approval}),true);
 assert.equal(autoTestIdle(pr,{approvalWait:()=>true}),true);
 const draft={...pr,isDraft:true};
 assert.equal(autoTestIdle(draft,{approval}),true,'a draft parked at a maintainer approval has nothing else to do');
 assert.equal(autoTestIdle({...draft,readiness:{head,state:'handoff'}},{entry:{state:'waiting',owner:'maintainer'},approvalWait:()=>true}),false,'any other draft still has its own work');
});

const scheduler=async(context)=>{
 const source=await readFile(new URL('../server.js',import.meta.url),'utf8');
 const {autoTestIdle,testedHead}=await import('../lib/testing.js');
 Object.assign(context,{enabled:()=>true,devDraining:()=>false,spareForTesting:()=>true,testsHere:()=>false,maintainerApprovalRequired:()=>null,autoTestIdle,testedHead,retryAutoTest,processes:new Map(),maxAgents:()=>10,cleanDiagnostic:String,...context});
 vm.runInNewContext(source.slice(source.indexOf('const AUTO_TESTS_AT_ONCE'),source.indexOf('setInterval(() => { void autoTest();'))+'\nglobalThis.invoke=autoTest;',context);
 return context;
};
test('automatic evidence only takes capacity left over after ready and starting primary work',async()=>{
 const {executionBatch}=await import('../lib/pr-execution.js');
 const source=await readFile(new URL('../server.js',import.meta.url),'utf8');
 const state={projects:[{id:'project'}],prs:[],runs:[],settings:{},prQueue:{items:[]}};
 let free=0;
 const context={store:{state},maxAgents:()=>13,workerCount:()=>13-free,shuttingDown:false,devDraining:()=>false,
  roundPool:{queue:[]},dispatchingWork:new Set(),executionBatch,backgroundReads:()=>1,onePR:()=>false,
  projectAutomationHeld:()=>false,createContinuationStarts:start=>start,processes:new Map(),sameLine:()=>true};
 vm.runInNewContext(source.slice(source.indexOf('const startingWork='),source.indexOf('async function startCommandRun'))+
  '\nglobalThis.spare=spareForTesting;globalThis.start=startCommand;',context);
 assert.equal(context.spare(),false);
 const scheduled=(id,action,extra={})=>({id,state:'OPEN',execution:{state:'scheduled',action,...extra}});
 state.prs.push(scheduled('read','refresh'),scheduled('poll','poll'),scheduled('later','continue',{retryAt:'2099-01-01'}),
  scheduled('held','diagnose',{blocker:'quota'}),scheduled('disk','diagnose',{blocker:'disk'}),
  scheduled('paused','none',{state:'paused'}),{...scheduled('remote','diagnose'),watch:true});
 free=1;assert.equal(context.spare(),true);
 for(const action of ['recover','continue','publish','diagnose']){
  state.prs.push(scheduled('repair',action));
  assert.equal(context.spare(),false,action);
  free=2;assert.equal(context.spare('idle'),true);
  assert.equal(context.spare('repair'),false);
  free=1;state.prs.pop();
 }
 context.dispatchingWork.add('preparing');assert.equal(context.spare(),false);context.dispatchingWork.clear();
 state.prQueue.items.push({prId:'queued',status:'queued'});assert.equal(context.spare(),false);state.prQueue.items=[];
 state.projects[0].repo='a/b';
 state.runs.push({id:'elsewhere',scope:['c/d'],issueTask:'implement'});context.processes.set('elsewhere',null);
 state.lane={project:{launch:'issue'}};assert.equal(context.spare(),false,'an unrelated active launch cannot hide a pending one');
 state.settings.priorityRepairOnly=true;assert.equal(context.spare(),true,'disabled launches reserve no capacity');
 free=3;
 state.prs.push({...scheduled('same','publish'),repo:'a/b'},{id:'evidence',repo:'a/b',state:'OPEN'});
 context.onePR=repo=>repo==='a/b';context.projectBusy=()=>false;
 assert.equal(context.spare('evidence'),false,'the repair has priority on an exclusive checkout');
 assert.equal(context.spare('other'),true);
 state.prs.splice(-2);free=1;
 for(const command of ['repair','goal','launch']){
  const pending=Promise.withResolvers();
  context.startCommandRun=()=>pending.promise;
  const starting=context.start({command,target:'project'});
  assert.equal(context.spare(),false);
  pending.resolve();await starting;assert.equal(context.spare(),true);
 }
});

test('full pool, a lost race and a busy response leave evidence eligible on the next pass',async()=>{
 const head='a'.repeat(40),pr={id:'p',number:1,state:'OPEN',headRefOid:head,readiness:{head,state:'handoff'}};
 let spare=false,reads=0,starts=0;
 const context=await scheduler({shuttingDown:false,dataDir:'/unused',spareForTesting:()=>spare,
  store:{state:{prs:[pr],runs:[]},save(){}},githubIdentity:async()=>{reads++;return '';},prProject:()=>({id:'project'}),
  savedTestingPlan:async()=>{spare=false;return null;},testingCovered:()=>false,e2eCovered:()=>false,event(){},
  startCommand:async()=>{starts++;if(starts===1)throw Object.assign(Error('busy'),{busy:true,testingDeferred:true});return {id:'test'};}});
 await context.invoke();assert.equal(reads,0);
 spare=true;await context.invoke();assert.equal(starts,0,'a worker was claimed while reading saved proof');
 context.savedTestingPlan=async()=>null;spare=true;
 await context.invoke();assert.equal(pr.testingStartError,undefined);assert.equal(pr.autoTest,undefined);
 await context.invoke();assert.equal(pr.autoTest.runId,'test');
});

test('automatic testing uses a draft parked at a maintainer approval and never restarts a test that failed on the same head',async()=>{
 const head='a'.repeat(40),pr={id:'pr',number:7,headRefOid:head,state:'OPEN',isDraft:true,readiness:{head,state:'blocked'}},runs=[],starts=[];
 const context=await scheduler({dataDir:'/nowhere',shuttingDown:false,store:{state:{prs:[pr],runs,monitor:{prs:{pr:{state:'waiting',owner:'maintainer'}}}},save(){}},
  githubIdentity:async()=>'',prProject:()=>({id:'project'}),savedTestingPlan:async()=>null,e2eCovered:()=>false,testingCovered:()=>false,
  event(){},startCommand:async(...a)=>{starts.push(a);return {id:`t${starts.length}`};}});
 await context.invoke();
 assert.equal(starts.length,0,'a draft that only waits on a maintainer in the monitor is still being worked on');
 context.maintainerApprovalRequired=p=>p.id==='pr'?{kind:'ci-approval'}:null;
 runs.unshift({id:'manual',intent:'testing',prIds:['pr'],status:'failed',prHeads:{pr:head},error:'Your access token could not be refreshed',finishedAt:new Date().toISOString()});
 await context.invoke();
 assert.equal(starts.length,0,'a test that failed on this head waits for a new head or a manual start');
 assert.deepEqual([pr.autoTest.head,pr.autoTest.runId],[head,'manual']);
 await context.invoke();
 assert.equal(starts.length,0,'and stays waiting');
 pr.headRefOid='b'.repeat(40);pr.readiness.head=pr.headRefOid;
 runs.unshift({id:'repair',action:'goal',prIds:['pr'],status:'running'});
 await context.invoke();
 assert.equal(starts.length,0,'never alongside another agent on the same PR');
 runs[0].status='completed';
 await context.invoke();
 assert.equal(starts.length,1,'a new head gets its test in the idle time');
 assert.deepEqual([starts[0][0].intent,[...starts[0][0].prIds],starts[0][0].publish,starts[0][0].origin],['testing',['pr'],false,undefined]);
 assert.equal(pr.autoTest.runId,'t1');
});

test('an automatic test waits while its agent needs signing in again; a test started from the page does not',async()=>{
 const server=await readFile(new URL('../server.js',import.meta.url),'utf8');
 assert.match(server,/if\(spec\.testing&&data\.origin!=='page'\)\{const sick=await currentProviderHealth\(worker\.agent\);if\(sick\?\.kind==='authentication'\)throw busyError\(sick\.message\);\}/);
 const auto=/async function scheduleAutoTests\(\) \{[\s\S]*?\n\}/.exec(server)[0];
 assert.match(auto,/pr\.autoTest = \{head,at,runId:run\.id\}; delete pr\.testingStartError;/,'a start clears the reason an earlier one could not start');
});

test('a failed test keeps its error where testing shows until a later test replaces it',async()=>{
 const app=await readFile(new URL('../public/app.js',import.meta.url),'utf8');
 const source=/function testingError\(pr\)\{[\s\S]*?\n\}/.exec(app)[0],now=Date.parse('2026-12-11T18:40:00Z');
 const c={runs:[],running:null,saved:null,Date:class extends Date{static now(){return now;}}};
 vm.runInNewContext(`${source}\nglobalThis.check=testingError;`,Object.assign(c,{
  evidenceRun:()=>c.running,lastTesting:()=>c.runs.filter(r=>r.finishedAt).sort((a,b)=>b.finishedAt.localeCompare(a.finishedAt))[0],currentTestingCache:()=>c.saved&&{data:{at:c.saved}}}));
 const head='a'.repeat(40),pr={id:'pr',headRefOid:head};
 assert.equal(c.check(pr),null);
 c.runs.push({status:'failed',error:'Error: Your access token could not be refreshed. Please log out and sign in again.',startedAt:'2026-12-11T18:33:01Z',finishedAt:'2026-12-11T18:34:24Z'});
 assert.deepEqual({...c.check(pr)},{failed:true,text:'Your access token could not be refreshed. Please log out and sign in again.',at:'2026-12-11T18:34:24Z'});
 c.saved='2026-12-11T18:20:00Z';assert.equal(c.check(pr).failed,true,'pictures saved before the failure do not hide it');
 c.running={status:'running'};assert.equal(c.check(pr),null,'a later test that is running replaces it');c.running=null;
 c.runs.push({status:'completed',startedAt:'2026-12-11T18:36:00Z',finishedAt:'2026-12-11T18:39:00Z'});assert.equal(c.check(pr),null,'and so does one that finished');
 c.runs.length=0;c.saved=null;
 pr.testingStartError={head,at:'2026-12-11T18:38:00Z',reason:'Codex sign-in needs attention. Reconnect in Settings.'};
 assert.deepEqual({...c.check(pr)},{failed:false,text:'Codex sign-in needs attention. Reconnect in Settings.',at:'2026-12-11T18:38:00Z'});
 assert.equal(c.check({...pr,headRefOid:'b'.repeat(40)}),null,'a start error belongs to its head');
 assert.equal(c.check({...pr,testingStartError:{...pr.testingStartError,at:'2026-12-11T18:00:00Z'}}),null,'the scheduler retries every five minutes, so an old start error is not current');
});

test('a testing run without pictures keeps the pictures an earlier run saved, and one with pictures replaces them', async()=>{
 const root=await mkdtemp(join(tmpdir(),'milo-settle-')),dir=join(root,'testing'),next=join(root,'testing-next');
 await mkdir(dir);await writeFile(join(dir,'1-before.png'),'x');await writeFile(join(dir,'comment.md'),'old');
 await mkdir(next);await writeFile(join(next,'problem.md'),'blocked');
 assert.equal(await settleTesting(next,dir),false);
 assert.deepEqual((await readdir(dir)).sort(),['1-before.png','comment.md']);
 assert.deepEqual(await readdir(root),['testing']);
 await mkdir(next);await writeFile(join(next,'1-after.png'),'y');
 assert.equal(await settleTesting(next,dir),true);
 assert.deepEqual(await readdir(dir),['1-after.png']);
 await mkdir(next);await writeFile(join(next,'problem.md'),'blocked');
 const empty=join(root,'none');
 assert.equal(await settleTesting(next,empty),true);
 assert.deepEqual(await readdir(empty),['problem.md']);
});

test('testing evidence lists before before after, keeps the problem and the comment, and ignores other files', async()=>{
 const dir=await mkdtemp(join(tmpdir(),'milo-testing-'));
 for(const n of ['14049-after.png','14049-before.png','notes.txt','extra.jpg'])await writeFile(join(dir,n),'x');
 await writeFile(join(dir,'comment.md'),'Before and after.\n');
 await writeFile(join(dir,'problem.md'),'Calls fail and the docs do not say why.\n');
 const t=await readTesting(dir);
 assert.deepEqual(t.images.map(f=>[f.name,f.side]),[['14049-before.png','before'],['14049-after.png','after'],['extra.jpg','']]);
 assert.equal(t.comment,'Before and after.');
 assert.equal(t.problem,'Calls fail and the docs do not say why.');
 assert.ok(t.at);
});

test('a PR with no testing folder has no evidence', async()=>{
 const t=await readTesting(join(tmpdir(),'milo-testing-missing-'+Date.now()));
 assert.deepEqual([t.images,t.problem,t.comment,t.at],[[],'','',null]);
});

test('saved testing comments use the same format in the API as copying and publication',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'milo-testing-format-'));t.after(()=>rm(dir,{recursive:true,force:true}));
 const original='> AI-assisted local testing ran the same case.\n>\n> Before (base of this PR): failed.\n>\n> After (this PR): returned the expected value.\n';
 await writeFile(join(dir,'comment.md'),original);await writeFile(join(dir,'problem.md'),'The real problem.\n');
 const saved=await readTesting(dir);
 assert.equal(saved.comment,'Local testing ran the same case.\n\nBefore (base of this PR): failed.\n\nAfter (this PR): returned the expected value.');
 assert.equal(saved.problem,'The real problem.');
 assert.equal(await readFile(join(dir,'comment.md'),'utf8'),original,'a read does not rewrite agent evidence');
});

test('a saved comparison uses only a complete pair belonging to this PR and exact head',async()=>{
 const root=await mkdtemp(join(tmpdir(),'milo-testing-evidence-'));
 const head='a'.repeat(40),pr={id:'pr',number:7,headRefOid:head},id='run';
 const before=Buffer.alloc(24);before.writeUInt32BE(0x89504e47,0);before.write('IHDR',12);before.writeUInt32BE(40,16);before.writeUInt32BE(20,20);
 const after=Buffer.from(before);after[23]=19;
 const dir=join(root,'evidence',id),names=[`${head.slice(0,12)}-0.png`,`${head.slice(0,12)}-1.png`];
 const shots=[{kept:names[0],label:'Before: canvas crop'},{kept:names[1],label:'After: app cursor rendered at its hotspot'}];
 const run={id,status:'completed',prIds:[pr.id],evidence:{[head]:{shots}}};
 try{
  await mkdir(dir,{recursive:true});await writeFile(join(dir,names[0]),before);
  assert.equal(await savedTestingComparison(root,pr,[run]),null,'one available image is not a comparison');
  await writeFile(join(dir,names[1]),before);
  assert.equal(await savedTestingComparison(root,pr,[run]),null,'identical frames do not show a change');
  await writeFile(join(dir,names[1]),after);
  const comparison=await savedTestingComparison(root,pr,[run]);
  assert.equal(comparison.head,head);
  assert.deepEqual(comparison.images.map(f=>[f.name,f.label,f.width,f.height]),[
   ['7-before.png',shots[0].label,40,20],['7-after.png',shots[1].label,40,19]
  ]);
  assert.deepEqual(comparison.images[1].body,after);
  assert.equal(await savedTestingComparison(root,{...pr,headRefOid:'b'.repeat(40)},[run]),null);
  assert.equal(await savedTestingComparison(root,pr,[{...run,prIds:['other']}]),null);
 }finally{await rm(root,{recursive:true,force:true});}
});

test('automatic testing reuses a same-head app comparison and regression and scopes a partial follow-up',async t=>{
 const root=await mkdtemp(join(tmpdir(),'milo-auto-test-'));
 t.after(()=>rm(root,{recursive:true,force:true}));
 const head='a'.repeat(40),pr={id:'pr',number:7,headRefOid:head,state:'OPEN',readiness:{head,state:'handoff'}};
 const repro={command:'test hover',before:'Failed: ordinary hover returned the wrong cursor.',after:'Passed: 1 test, 0 failures.'};
 const kept=['aaaaaaaaaaaa-0.png','aaaaaaaaaaaa-1.png'];
 const launch={id:'launch',status:'completed',prIds:[pr.id],evidence:{[head]:{repro,shots:kept.map((name,i)=>({kept:name,label:i?'After: app cursor output':'Before: app canvas'}))}}};
 const dir=join(root,'evidence',launch.id);
 await mkdir(dir,{recursive:true});
 await Promise.all(kept.map((name,i)=>writeFile(join(dir,name),Buffer.from([i]))));
 const before=[launch],starts=[],source=await readFile(new URL('../server.js',import.meta.url),'utf8');
 const context={enabled:()=>true,dataDir:root,shuttingDown:false,devDraining:()=>false,store:{state:{prs:[pr],runs:before},save(){}},
  githubIdentity:async()=>'',prProject:()=>({id:'project'}),retryAutoTest,savedTestingPlan,e2eCovered:()=>false,testingCovered:()=>false,
  spareForTesting:()=>true,testsHere:()=>false,maintainerApprovalRequired:()=>null,autoTestIdle,testedHead,
  event(){},startCommand:async (...args)=>{starts.push(args);return {id:'new-test'};}};
 vm.runInNewContext(source.slice(source.indexOf('const AUTO_TESTS_AT_ONCE'),source.indexOf('setInterval(() => { void autoTest();'))+
  '\nglobalThis.invoke=autoTest;',context);
 assert.equal(await savedTestingPlan(root,pr,[{...launch,prIds:['other']}]),null);
 assert.equal(await savedTestingPlan(root,{...pr,headRefOid:'b'.repeat(40)},before),null);
 await context.invoke();
 assert.equal(pr.autoTest.covered,true);
 assert.equal(starts.length,0);
 delete pr.autoTest;
 launch.prNext={7:{proof:[{step:'acceptance',state:'not-run',detail:'Check compositor rendering on the required platform.'}]}};
 before.push({id:'old-test',intent:'testing',head:'b'.repeat(40),status:'completed',finishedAt:new Date().toISOString(),prIds:[pr.id],prNext:{7:{outcome:'nothing-to-fix'}}});
 await context.invoke();
 assert.equal(starts.length,1);
 assert.equal(starts[0][0].publish,false);
 assert.deepEqual(starts[0][2].testingFollowUp,{head,regression:repro,comparison:true,gaps:['Check compositor rendering on the required platform.']});
 assert.equal(pr.autoTest.runId,'new-test');
 const rejected=[
  {before:'Passed: 1 test, 0 failures.'},
  {before:'Failed: permission denied before the test ran.'},
  {after:'Passed: 1 test. Failed: assertion on the second case.'},
  {after:'Permission denied before the test ran.'}
 ];
 for(const patch of rejected){
  const invalid={...launch,evidence:{[head]:{...launch.evidence[head],repro:{...repro,...patch}}}};
  assert.equal(await savedTestingPlan(root,pr,[invalid]),null,JSON.stringify(patch));
 }
});

test('only plain image names can be served from the folder', ()=>{
 assert.ok(TESTING_IMAGE.test('14049-before.png'));
 for(const n of ['../pr.json','a/b.png','comment.md','x.svg'])assert.equal(TESTING_IMAGE.test(n),false,n);
 assert.match(testingDir('/d',{repo:'NVIDIA/NemoClaw',number:14049},[{id:'nvidia--nemoclaw',repo:'NVIDIA/NemoClaw'}]),/archive\/nvidia--nemoclaw\/14049\/testing$/);
});

test('a PNG header gives the picture size the window lays out with', ()=>{
 const buf=Buffer.alloc(24);buf.writeUInt32BE(0x89504e47,0);buf.write('IHDR',12,'latin1');buf.writeUInt32BE(2200,16);buf.writeUInt32BE(1102,20);
 assert.deepEqual(pngSize(buf),{width:2200,height:1102});
 assert.equal(pngSize(Buffer.from('not a png at all, really')),null);
});

test('with no pictures, the testing comment shows the scenarios that ran on the head, not check status or excuses',async()=>{
 const {testingDraft}=await import('../lib/testing.js');
 const run=(extra)=>({status:'completed',url:'https://github.com/o/r/actions/runs/7/attempts/1',list:[{name:'generate-matrix',state:'passed',phase:'setup'},{name:'hermes-e2e',state:'passed',phase:'runtime'},{name:'onboard-resume',state:'failed',phase:'runtime'},{name:'gpu',state:'skipped',phase:'runtime'}],...extra});
 const pr={headRefOid:'1274fd8efb32aa',statusCheckRollup:[{name:'unit',conclusion:'SUCCESS'}],evidence:{head:'1274fd8efb32aa',dispatched:[run(),run({earlier:true,url:'old'})]}};
 const runs=[{evidence:{'1274fd8efb32aa':{repro:{command:'npm test',before:'2 tests failed',after:'all pass \u2014 green'},preflight:{passed:['CLI type check']}}}}];
 const d=testingDraft({pr,runs});
 assert.equal(d.body,'Testing on 1274fd8:\n\nThe E2E dispatched for this change ran 2 scenarios in GitHub Actions; 1 failed ([run](https://github.com/o/r/actions/runs/7/attempts/1)).\n\n**Other**\n- Hermes-e2e\n- Onboard-resume: failed\n\nReproduced locally with `npm test`: before the change, 2 tests failed; after it, all pass, green');
 assert.doesNotMatch(d.body,/CI on|checks passed|Checks run locally|not possible|screenshots|old/);
 const noted=testingDraft({pr:{headRefOid:'1274fd8'},runs:[{evidence:{'1274fd8':{repro:{command:'npm test',before:'the description cited old files',after:'all pass'}}}}]});
 assert.equal(noted.body,'Testing on 1274fd8:\n\nReproduced locally with `npm test`: all pass');
 assert.equal(testingDraft({pr:{...pr,evidence:{head:'old',dispatched:[run()]}},runs:[]}),null,'a run on another head tests nothing here');
 assert.equal(testingDraft({pr:{headRefOid:'abc',statusCheckRollup:[{name:'unit',conclusion:'SUCCESS'}]},runs:[]}),null,'passing checks alone are not a testing comment');
});

test('a passing E2E on the head covers Testing, so no separate test is started',async()=>{
 const {e2eCovered}=await import('../public/readiness.js');
 const job=(name,state,phase='runtime')=>({name,state,phase});
 const pr=list=>({headRefOid:'h',evidence:{head:'h',dispatched:[{status:'completed',url:'u',list}]}});
 assert.deepEqual(e2eCovered(pr([job('m','passed','setup'),job('hermes','passed'),job('gpu','skipped')])),{url:'u',names:['hermes']});
 assert.equal(e2eCovered(pr([job('hermes','passed'),job('resume','failed')])),null,'a failed scenario is not coverage');
 assert.equal(e2eCovered(pr([job('m','passed','setup')])),null,'setup alone tests nothing');
 assert.equal(e2eCovered({...pr([job('hermes','passed')]),headRefOid:'new'}),null,'another head is not covered');
 const server=(await import('node:fs')).readFileSync(new URL('../server.js',import.meta.url),'utf8');
 assert.match(server,/if \(testingCovered\(pr\)\) \{ pr\.autoTest = \{[^}]*covered: true \}/);
});

test('E2E scenarios group by area and merge the same check across runtimes',async()=>{
 const {e2eScenarios}=await import('../public/readiness.js');
 const g=e2eScenarios(['Onboarding: repairs a missing sandbox (podman) / no provider credential','Onboarding: repairs a missing sandbox (docker) / no provider credential','Onboarding: Hermes resumes its sandbox (docker) / no provider credential','Portable Hermes finalization (Podman 5.7, NVIDIA GPU)']);
 assert.deepEqual(g,[{area:'Onboarding',items:[{what:'Repairs a missing sandbox',tags:['podman','docker'],when:['no provider credential'],failed:false},{what:'Hermes resumes its sandbox',tags:['docker'],when:['no provider credential'],failed:false}]},{area:'Other',items:[{what:'Portable Hermes finalization',tags:['Podman 5.7, NVIDIA GPU'],when:[],failed:false}]}]);
});

test('the testing comment says why the scenarios test the fix, from a turn that names only listed scenarios',async()=>{
 const {testingDraft,parseExplain,explainPrompt}=await import('../lib/testing.js');
 const {e2eScenarios}=await import('../public/readiness.js');
 const groups=e2eScenarios(['Onboarding: repairs a missing sandbox (docker)','Hermes E2E (docker)']);
 const text='```json\n{"summary":"The fix makes resume recognize the proxy \u2014 so onboarding completes.","scenarios":{"Repairs a missing sandbox":"Runs the resume path the PR changes.","Made up":"x"}}\n```';
 const why=parseExplain(text,groups);
 assert.deepEqual(why,{covers:false,summary:'The fix makes resume recognize the proxy, so onboarding completes.',scenarios:{'Repairs a missing sandbox':'Runs the resume path the PR changes.'}});
 assert.equal(parseExplain('no json',groups),null);
 assert.match(explainPrompt({pr:{repo:'o/r',number:1,title:'t'},diff:'+x',problem:'p',groups}),/- Repairs a missing sandbox\n- Hermes E2E/);
 const pr={headRefOid:'h1234567',evidence:{head:'h1234567',dispatched:[{status:'completed',url:'u',list:[{name:'Onboarding: repairs a missing sandbox (docker)',state:'passed',phase:'runtime'},{name:'Hermes E2E (docker)',state:'passed',phase:'runtime'}]}]}};
 const body=testingDraft({pr,runs:[],explain:{head:'h1234567',...why,covers:true}}).body;
 assert.match(body,/all passed \(\[run\]\(u\)\)\. The fix makes resume recognize the proxy, so onboarding completes\./);
 assert.match(body,/- Repairs a missing sandbox \(docker\)\. Runs the resume path the PR changes\./);
 assert.match(body,/- Hermes E2E \(docker\)$/);
 assert.doesNotMatch(testingDraft({pr,runs:[],explain:{head:'old',...why,covers:true}}).body,/recognize the proxy/,'an explanation for another head is not used');
});

test('a passing E2E stands in for Testing only when the check says it reaches the fix',async()=>{
 const {testingCovered}=await import('../public/readiness.js');
 const {testingDraft}=await import('../lib/testing.js');
 const pr={headRefOid:'h1234567',evidence:{head:'h1234567',dispatched:[{status:'completed',url:'u',list:[{name:'Hermes E2E (docker)',state:'passed',phase:'runtime'}]}]}};
 assert.equal(testingCovered(pr),null,'not checked yet');
 assert.equal(testingCovered({...pr,testingWhy:{head:'h1234567',covers:false}}),null);
 assert.ok(testingCovered({...pr,testingWhy:{head:'h1234567',covers:true}}));
 assert.equal(testingDraft({pr,runs:[],explain:{head:'h1234567',covers:false,summary:'misses it',scenarios:{}}}),null,'scenarios that miss the fix are not posted as its testing');
 const server=(await import('node:fs')).readFileSync(new URL('../server.js',import.meta.url),'utf8');
 assert.match(server,/if \(testingCovered\(pr\)\) \{ pr\.autoTest/);
});

test('a paused project starts no automatic testing or testing explanation',async()=>{
 const head='a'.repeat(40),pr={id:'pr',number:7,headRefOid:head,state:'OPEN',readiness:{head,state:'handoff'}},starts=[],explained=[];
 const source=await readFile(new URL('../server.js',import.meta.url),'utf8');
 const context={enabled:()=>true,dataDir:'/nowhere',shuttingDown:false,devDraining:()=>false,store:{state:{prs:[pr],runs:[],monitor:{pausedProjects:['project']}},save(){}},
  githubIdentity:async()=>'',prProject:()=>({id:'project'}),retryAutoTest,savedTestingPlan:async()=>null,e2eCovered:()=>true,testingCovered:()=>false,
  spareForTesting:()=>true,testsHere:()=>false,maintainerApprovalRequired:()=>null,autoTestIdle,testedHead,
  explainTesting:p=>explained.push(p.id),event(){},startCommand:async(...a)=>{starts.push(a);return {id:'t'};}};
 vm.runInNewContext(source.slice(source.indexOf('const AUTO_TESTS_AT_ONCE'),source.indexOf('setInterval(() => { void autoTest();'))+'\nglobalThis.invoke=autoTest;',context);
 await context.invoke();
 assert.deepEqual([explained,starts],[[],[]]);
 context.store.state.monitor.pausedProjects=[];await context.invoke();
 assert.deepEqual(explained,['pr']);
});

test('autoTest and leanTick skip devDraining and contributionPaused projects unless tested here for another machine',async()=>{
 const head='a'.repeat(40),pr={id:'pr',number:7,headRefOid:head,state:'OPEN',readiness:{head,state:'handoff'}},starts=[];
 let draining=true,paused=true,here=false;
 const context=await scheduler({dataDir:'/nowhere',shuttingDown:false,devDraining:()=>draining,store:{state:{prs:[pr],runs:[],monitor:{pausedProjects:[]}},save(){}},
  githubIdentity:async()=>'',prProject:()=>({id:'project',contributionPaused:paused}),savedTestingPlan:async()=>null,e2eCovered:()=>false,testingCovered:()=>false,
  testsHere:()=>here,event(){},startCommand:async(...a)=>{starts.push(a);return {id:`t${starts.length}`};}});
 await context.invoke();
 assert.equal(starts.length,0,'devDraining blocks automatic testing');
 draining=false;
 await context.invoke();
 assert.equal(starts.length,0,'contributionPaused blocks automatic testing on local PRs');
 here=true;
 await context.invoke();
 assert.equal(starts.length,1,'remote testsHere PRs still test even when local contributions are paused');
 const source=await readFile(new URL('../server.js',import.meta.url),'utf8');
 assert.match(source,/async function leanTick\(\)\{\n\s*if\(shuttingDown\|\|leanBusy\|\|devDraining\(\)\)return;/);
 assert.match(source,/const testedForAnotherPlace=p=>Boolean\(p\)&&\(store\.state\.testsHere\|\|\[\]\)\.includes\(p\.id\)&&store\.state\.prs\.some\(pr=>pr\.state==='OPEN'&&pr\.watch\?\.runsOn&&pr\.repo\.toLowerCase\(\)===p\.repo\.toLowerCase\(\)\);/);
 assert.match(source,/const idleHere=p=>Boolean\(p\)&&\(\(store\.state\.monitor\?\.pausedProjects\|\|\[\]\)\.includes\(p\.id\)\|\|p\.contributionPaused\)&&!testedForAnotherPlace\(p\);/);
});

test('a browser-blocked terminal comparison retries only on an old worker',()=>{
 const head='b'.repeat(40),pr={id:'pr',number:8,headRefOid:head,autoTest:{head,runId:'t'}};
 const run={id:'t',intent:'testing',prIds:['pr'],head,status:'completed',prNext:{8:{outcome:'tooling',reason:'macOS worker prohibits browser screenshots for the evidence cards'}}};
 assert.equal(retryAutoTest(pr,[run]),true);
 assert.equal(testedHead(pr,[run]),null);
 run.nativeTestingCards=true;
 assert.equal(retryAutoTest(pr,[run]),false);
 assert.equal(testedHead(pr,[run]),run);
});

test('testing archive migration keeps the original pair and never overwrites a local report',async t=>{
 const {restoreTestingPair}=await import('../lib/testing.js');
 const root=await mkdtemp(join(tmpdir(),'milo-archive-'));
 t.after(()=>rm(root,{recursive:true,force:true}));
 const src=join(root,'external'),dest=join(root,'internal','testing');
 await mkdir(src);
 await writeFile(join(src,'7-before.png'),'before');
 assert.equal(await restoreTestingPair(src,dest,7),false);
 await writeFile(join(src,'7-after.png'),'after');
 await writeFile(join(src,'comment.md'),'report');
 await writeFile(join(src,'unrelated'),'private');
 assert.equal(await restoreTestingPair(src,dest,7),true);
 assert.deepEqual((await readdir(dest)).sort(),['7-after.png','7-before.png','comment.md']);
 assert.equal(await readFile(join(src,'7-before.png'),'utf8'),'before');
 await writeFile(join(dest,'comment.md'),'newer');
 assert.equal(await restoreTestingPair(src,dest,7),false);
 assert.equal(await readFile(join(dest,'comment.md'),'utf8'),'newer');
});

test('an interrupted card render cannot overwrite a complete comparison',async t=>{
 const root=await mkdtemp(join(tmpdir(),'milo-incomplete-'));
 t.after(()=>rm(root,{recursive:true,force:true}));
 const next=join(root,'testing-next'),dir=join(root,'testing');
 await mkdir(dir);await mkdir(next);
 for(const side of ['before','after']){
  await writeFile(join(dir,'7-'+side+'.png'),'original');
  await writeFile(join(next,'7-'+side+'.png'),side==='before'?'fresh':'');
 }
 assert.equal((await readTesting(next)).images.length,1);
 assert.equal(await settleTesting(next,dir),false);
 assert.equal(await readFile(join(dir,'7-before.png'),'utf8'),'original');
});
