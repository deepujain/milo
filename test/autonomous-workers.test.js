// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,symlink,rm,realpath,readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {runInNewContext} from 'node:vm';
import {prKey,nudgePlan} from '../lib/monitor.js';
import {mergePR,summarizePR} from '../lib/domain.js';
import {executionRecord,reconcileExecutions} from '../lib/pr-execution.js';
import {beginDispatch,pulse,ownsDispatch,checkpointTrees} from '../lib/worker-checkpoint.js';
import {cacheEnv,compatibleInstall,safeModulePair,selectWorkspace} from '../lib/worker-workspace.js';
import {hostBlocker,issueBlocker,screenedLaunch} from '../lib/automation-precheck.js';

const pr=()=>({id:'p',repo:'o/r',number:1,state:'OPEN',author:{login:'me'},headRefOid:'a'.repeat(40),mergeable:'MERGEABLE',observedAt:new Date().toISOString(),statusCheckRollup:[{name:'lint',status:'COMPLETED',conclusion:'FAILURE',detailsUrl:'run-1'}]});
const fixture=async t=>{
 const dir=await realpath(await mkdtemp(join(tmpdir(),'ws-worker-')));
 t.after(()=>rm(dir,{recursive:true,force:true}));
 return dir;
};

test('a maintainer wait survives polls while new CI, base or human evidence wakes it',()=>{
 const p=pr();p.statusCheckRollup[0].conclusion='SUCCESS';
 const key=prKey(p),entry={waitKey:key,diagnosis:{action:'wait',owner:'maintainer',why:'Needs workflow approval.'},checkedAt:'2025-01-01'};
 const plan=q=>nudgePlan({entry,pr:q,cls:{key:prKey(q),state:'stalled'}});
 assert.equal(plan({...p,observedAt:'2030-01-01'}).externalWait,true);
 for(const change of [{baseRefOid:'changed'},{statusCheckRollup:[{...p.statusCheckRollup[0],detailsUrl:'run-2'}]},
  {comments:[{author:{login:'maintainer'},createdAt:'2026-01-01'}]},{labels:[{name:'approved'}]},
  {parkedRuns:{head:p.headRefOid,approval:true,approvalIds:[1]}}]){
  assert.equal(plan({...p,...change}).act,'diagnose');
 }
 assert.equal(executionRecord({pr:p,entry}).action,'poll');
 const failed=pr();
 assert.equal(executionRecord({pr:failed,entry:{...entry,waitKey:prKey(failed)}}).action,'diagnose');
 assert.equal(executionRecord({pr:{...p,signalPending:true},entry}).action,'refresh');
 assert.equal(executionRecord({pr:p,entry,hold:{kind:'paused'}}).state,'paused');
});

test('live feed coalesces updates and demands complete evidence after a comment',async()=>{
 const s=await readFile(new URL('../server.js',import.meta.url),'utf8');
 const p=pr(),ticks=[],calls=[];
 const context={store:{state:{prs:[p]},save(){},event(){}},broadcast(){},prKey,mergePR,summarizePR,recentClosures:new Set(),
  canCelebrate:()=>false,process:{env:{}},executionReady:true,shuttingDown:false,enabled:()=>true,
  setTimeout:fn=>{ticks.push(fn);return {unref(){return this;}};},executionRecoveryTick:async()=>calls.push(1)};
 const source=['const liveNames=','function updatePR(','function applyLiveStatus(','let wakeTimer,'].map((start,i)=>{
  const a=s.indexOf(start),b=s.indexOf(['function updatePR(','// A PR closed without','/* The latest selected-PR','function pollExecutions()'][i],a);
  assert.ok(a>=0&&b>a);
  return s.slice(a,b);
 }).join('\n');
 const {apply,update}=runInNewContext(source+'\n;({apply:applyLiveStatus,update:updatePR})',context);
 const observe=updatedAt=>apply(new Map([['p',{updatedAt}]]));
 observe('2026-01-02');observe('2026-01-03');
 assert.equal(ticks.length,1);assert.equal(p.signalPending,'2026-01-03');
 ticks.shift()();assert.equal(calls.length,1);
 update(p,{...p},{evidence:{head:p.headRefOid}});
 assert.equal(ticks.length,1);ticks.shift()();
 assert.equal(p.signalPending,undefined);observe('2026-01-03');assert.equal(ticks.length,0);
});

test('automatic selection skips held candidates and retries after expiry without another triage',async()=>{
 const choose=h=>!h.a?{launch:'a'}:!h.b?{launch:'b'}:{triage:true};
 const check=async url=>url==='a'?'waiting for assignment':'';
 const first=await screenedLaunch({choose,check,now:10});
 assert.equal(first.launch,'b');
 assert.equal((await screenedLaunch({choose,check:async()=>'',holds:first.holds,now:20})).launch,'b');
 assert.equal((await screenedLaunch({choose,check:async()=>'',holds:first.holds,now:1900000})).launch,'a');
 assert.equal((await screenedLaunch({choose:()=>({triage:true}),check})).triage,true);
 assert.match((await screenedLaunch({choose,check:async()=>{throw Error();}})).wait,/Retrying/);
 const issue={state:'OPEN',assignees:[]};
 assert.ok(issueBlocker(issue,'me',{assignmentRequired:true}));
 assert.ok(issueBlocker({...issue,assignees:[{login:'other'}]},'me'));
 assert.ok(issueBlocker({...issue,labels:[{name:'needs:triage'}]},'me'));
 assert.equal(issueBlocker({...issue,assignees:[{login:'ME'}]},'me',{assignmentRequired:true}),'');
 assert.equal(issueBlocker({...issue,assignees:[{login:'owner'},{login:'ME'}]},'me',{assignmentRequired:true}),'');
});

test('host checks are bounded, ignore optional tools and never run repository shell commands',async()=>{
 const seen=[],args={project:{provider:'github'},checks:{requirements:[{run:'npm --version && test -d node_modules'},{optional:true,run:'cuda --version'},{run:'cat secrets'}]},probe:async name=>{seen.push(name);return name!=='npm';}};
 assert.match(await hostBlocker(args),/npm/);
 assert.deepEqual(seen,['git','gh','npm']);
 assert.equal(await hostBlocker({...args,probe:async()=>true}),'');
});

test('external validation recovery shares Go caches only inside the same project with space',async t=>{
 const host=await fixture(t),home=join(host,'project');
 await mkdir(home);
 const local=await cacheEnv(home);
 const recovery={host,repo:'org/repo',free:async()=>Infinity};
 const moved={...recovery,existingOnly:true};
 assert.deepEqual(local,await cacheEnv(home,{},moved));
 const warm=await cacheEnv(home,{},recovery);
 assert.deepEqual(warm,await cacheEnv(home,{},moved));
 assert.deepEqual(warm,await cacheEnv(home,{},{...recovery,repo:'ORG/Repo'}));
 assert.equal(warm.PIP_CACHE_DIR,local.PIP_CACHE_DIR);
 assert.equal(warm.GOPATH,join(host,'.ws-tmp/go-recovery/org/repo/go-path'));
 assert.equal(warm.GOTMPDIR,join(host,'.ws-tmp/go-recovery/org/repo/tmp'));
 assert.equal(warm.GOLANGCI_LINT_CACHE,join(host,'.ws-tmp/go-recovery/org/repo/lint'));
 assert.ok(local.GOPATH.startsWith(home+'/'));
 assert.equal((await cacheEnv(home,{GOPATH:'custom'},recovery)).GOPATH,undefined);
 const {githubAgentArgs}=await import('../lib/agent-runtime.js');
 const policy=githubAgentArgs(false).find(x=>x.startsWith('shell_environment_policy.include_only='));
 for(const key of ['GOPATH','GOMODCACHE','GOCACHE','GOTMPDIR','GOLANGCI_LINT_CACHE'])assert.ok(policy.includes('"'+key+'"'));
 assert.equal(warm.GOCACHE,join(host,'.ws-tmp/go-recovery/org/repo/go-build'));
 assert.notEqual(warm.GOMODCACHE,(await cacheEnv(home,{},{...recovery,repo:'org/other'})).GOMODCACHE);
 assert.equal((await cacheEnv(home,{GOCACHE:'custom'},recovery)).GOCACHE,undefined);
 assert.deepEqual(local,await cacheEnv(home,{},{...recovery,free:async()=>0}));
 assert.deepEqual(local,await cacheEnv(home,{},{...recovery,repo:'../foo'}));
 await symlink(home,join(host,'.ws-tmp/go-recovery/foreign'));
 assert.deepEqual(local,await cacheEnv(home,{},{...recovery,repo:'foreign/repo'}));
});

test('mapped storage isolates caches and refuses symlinks or mismatched installs',async t=>{
 const dir=await fixture(t),a=join(dir,'a'),b=join(dir,'b'),link=join(dir,'mount');
 await mkdir(a);await mkdir(b);await symlink(a,link);
 const first=await cacheEnv(link);
 assert.deepEqual(first,await cacheEnv(a));assert.ok(first.GOCACHE.startsWith(a+'/'));
 assert.notEqual(first.GOCACHE,(await cacheEnv(b)).GOCACHE);
 assert.equal((await cacheEnv(a,{GOCACHE:'custom'})).GOCACHE,undefined);
 await symlink(a,join(dir,'.ws-cache'));await assert.rejects(cacheEnv(dir),/Unsafe/);
 for(const root of [a,b])await writeFile(join(root,'package.json'),'{}');
 assert.equal(await compatibleInstall(a,b),false);
 for(const root of [a,b])await writeFile(join(root,'package-lock.json'),'{}');
 assert.equal(await compatibleInstall(a,b),true);
 await writeFile(join(a,'package-lock.json'),'changed');
 assert.equal(await compatibleInstall(a,b),false);
 await symlink(dir,join(a,'node_modules'));
 assert.equal(await safeModulePair(a,b,join(a,'node_modules'),join(b,'node_modules')),false);
});

test('recovery checks the project, branch and exact commit and rejects superseded workers',async t=>{
 const home=await fixture(t),tree=join(home,'issue-42-2');
 await mkdir(tree);await writeFile(join(tree,'.git'),'gitdir: test');
 let head='b'.repeat(40),remote='https://github.com/o/r.git';
 const run={id:'1',action:'launch',progress:[{stage:'checks'}]},tasks=[{label:'issue #42',path:tree}];
 const args={run,home,repo:'o/r',tasks,exec:async(_,a)=>({stdout:a.includes('get-url')?remote:head+'\nfix-42'})};
 const old=beginDispatch(run);
 await checkpointTrees({...args,ticket:old});pulse(run,old,'validating');
 const prior=JSON.parse(JSON.stringify(run)),ticket=beginDispatch(run,prior);
 assert.ok(!ownsDispatch(run,old));assert.equal(pulse(run,old,'completed'),false);
 tasks[0].path=join(home,'issue-42');
 assert.match(await checkpointTrees({...args,ticket,restore:true}),/checks/);
 assert.equal(tasks[0].path,tree);
 head='c'.repeat(40);
 assert.equal(await checkpointTrees({...args,ticket,restore:true}),'');
 head='b'.repeat(40);remote='https://github.com/o/different.git';
 assert.equal(await checkpointTrees({...args,ticket,restore:true}),'');
});

test('lost launch ownership becomes retryable after its lease, explicit stops stay stopped',()=>{
 const run={id:'a',startedAt:new Date(0).toISOString(),kind:'command',action:'launch',issueTask:'implement',status:'running',agentExecuting:true};
 const ticket=beginDispatch(run,null,100000);
 const state={runs:[run,{...run,status:'stopped',id:'b'}],prs:[]};
 reconcileExecutions({state,now:200000});assert.equal(run.status,'running');
 reconcileExecutions({state,now:300000});assert.equal(run.status,'interrupted');
 assert.match(run.error,/Local service stopped/);assert.equal(run.agentExecuting,false);
 assert.equal(state.runs[1].status,'stopped');
 assert.equal(pulse(run,ticket,'completed'),false);
});

test('a colliding folder stays intact and a symlink cannot redirect a worker',async t=>{
 const home=await fixture(t),base=join(home,'pr-1'),task={label:'PR #1',path:base};
 await mkdir(base);await writeFile(join(base,'work'),'uncommitted');await symlink(base,base+'-2');
 await selectWorkspace({home,task,repo:'o/r',exec:async()=>assert.fail('no checkout')});
 assert.equal(task.path,base+'-3');
 assert.equal(await readFile(join(base,'work'),'utf8'),'uncommitted');
});

test('project skills declare a required assignment without a repository allowlist',async t=>{
 const {discoverProjects}=await import('../lib/projects.js');
 const dir=await fixture(t),path=join(dir,'projects','sample');
 await mkdir(path,{recursive:true});
 await writeFile(join(path,'SKILL.md'),'Canonical repository: https://github.com/sample/example\nIssue assignment: required\n');
 const [project]=await discoverProjects(dir);
 assert.equal(project.assignmentRequired,true);
});
