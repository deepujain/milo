// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import {preparationRecovery} from '../lib/agent-preparation.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {parsePrNext,preparedPrerequisite,savedRepairCommit} from '../public/live-journey.js';
import {prerequisiteDecision,prerequisiteSignature,goalDecision,resumePrompt} from '../lib/goal.js';
import {parseMonitor,classify,nudgePlan} from '../lib/monitor.js';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const head='a'.repeat(40),commit='b'.repeat(40);
const pr={id:'p',number:7,repo:'o/r',url:'https://github.com/o/r/pull/7',headRefOid:head,state:'OPEN'};
const entry={outcome:'upstream',next:'wait-upstream',owner:'upstream',reason:`The build needs the separate fix in ${commit.slice(0,7)}, tested locally but not published.`};
const run={id:'old',permissions:{publish:true},goal:{end:{kind:'blocked',head},round:1,rounds:[]},prNext:{7:entry},evidence:{[commit]:{}}};

test('a prepared upstream prerequisite retains its own identity, never the selected PR repair identity',()=>{
 assert.deepEqual(preparedPrerequisite(run,pr),{commit});
 assert.equal(savedRepairCommit(run,pr),'');
 const typed={...entry,prerequisite:{commit}};
 const parsed=parsePrNext('```warpspeed-prs\n'+JSON.stringify([{number:7,...typed}])+'\n```',[7]);
 assert.deepEqual(parsed[7].prerequisite,{commit});
 assert.deepEqual(preparedPrerequisite({...run,evidence:{},prNext:parsed},pr),{commit});
});

test('ordinary upstream waits, stale heads and ambiguous legacy SHAs are not publication candidates',()=>{
 assert.equal(preparedPrerequisite({...run,prNext:{7:{...entry,reason:'Waits on #8, which is open.'}}},pr),null);
 assert.equal(preparedPrerequisite({...run,goal:{end:{head:'c'.repeat(40)}}},pr),null);
 assert.equal(preparedPrerequisite({...run,evidence:{[commit]:{},[commit.slice(0,7)+'c'.repeat(33)]:{}}},pr),null);
 const parsed=parsePrNext('```warpspeed-prs\n'+JSON.stringify([{number:7,...entry,prerequisite:{commit:'../../bad'}}])+'\n```',[7]);
 assert.equal(parsed[7].prerequisite,undefined);
});

test('prepared prerequisite gets one publication turn, independent of old CI retries',()=>{
 const args={pr,candidate:{commit},entry,publish:true,allowed:true,round:1,max:12,rounds:[]};
 const d=prerequisiteDecision(args);
 assert.equal(d.resume,true);
 assert.equal(d.prerequisite,true);
 assert.match(d.message,/first push/);
 assert.match(d.message,/independent review/);
 assert.match(d.message,/Do not rerun/);
 const prompt=resumePrompt({round:2,message:d.message,prerequisite:true});
 assert.doesNotMatch(prompt,/report outcome local|update from the base/,'existing-PR publication instructions do not override the first-push contract');
 const tried=prerequisiteDecision({...args,rounds:[{head,signature:d.signature}]});
 assert.equal(tried.stop,'blocked');
 assert.match(tried.reason,/prerequisite.*publication/i);
 assert.ok(tried.reason.includes(entry.reason));
 assert.equal(prerequisiteDecision({...args,rounds:[{head,signature:d.signature,interrupted:true}]}).resume,true);
 for(const auth of [{publish:false,allowed:true},{publish:true,allowed:false}]){
  const denied=prerequisiteDecision({...args,...auth});
  assert.equal(denied.resume,undefined);
  assert.equal(denied.stop,'blocked');
 }
 assert.equal(prerequisiteDecision({...args,round:12}).stop,'cap');
});

test('a corrected Git probe environment gets one distinct recovery, never an unchanged retry',()=>{
 const blocked={...entry,prerequisite:{commit},reason:'The separate prerequisite remains unpublished because pre-push build Git is denied access to /etc/gitconfig.'};
 const candidate=preparedPrerequisite({...run,prNext:{7:blocked}},pr);
 assert.deepEqual(candidate,{commit,recovery:'git-config-probe-v1'});
 const original=prerequisiteSignature(pr,{commit});
 const rounds=[{head,signature:original}];
 const args={pr,candidate,entry:blocked,publish:true,allowed:true,round:2,max:12,rounds};
 const d=prerequisiteDecision(args);
 assert.equal(d.resume,true);
 assert.notEqual(d.signature,original);
 assert.match(d.message,/ws-hook-isolation\.mjs/);
 assert.match(d.message,/all GIT_\* variables removed/);
 assert.match(d.message,/remote branch and PR refs unchanged/);
 assert.equal(prerequisiteDecision({...args,rounds:[...rounds,{head,signature:d.signature}]}).stop,'blocked');
 assert.equal(prerequisiteDecision({...args,publish:false}).resume,undefined);
 assert.equal(prerequisiteDecision({...args,allowed:false}).resume,undefined);
 assert.equal(prerequisiteSignature(pr,{commit,recovery:'untrusted-other-allowance'}),original);
});

test('Shepherd keeps the publication instruction at the end of a grounded direction',()=>{
 const direction='Read the failed build logs. '+('The pinned input returns 404. '.repeat(62))+'Publish the prepared prerequisite as a separate PR after validation.';
 const d=parseMonitor('```warpspeed-monitor\n'+JSON.stringify({action:'goal',direction,why:'Build prerequisite is prepared.'})+'\n```');
 assert.equal(d.direction,direction);
});

test('exhausted unchanged CI yields to prerequisite publication and then retains the real upstream wait',()=>{
 const failed={...pr,statusCheckRollup:[{name:'arm64 build',status:'COMPLETED',conclusion:'FAILURE',detailsUrl:'https://github.com/o/r/actions/runs/42/job/100'}],
  goalFailures:{head,items:[{id:'42',name:'arm64 build',key:'same-cause-and-inputs'}]}};
 const rounds=[{head,signature:'rerun failed jobs',retryKeys:['same-cause-and-inputs']}];
 const args={pr:failed,round:2,rounds,entry,publish:true};
 const before=goalDecision(args);
 assert.equal(before.stop,'blocked');
 assert.match(before.reason,/automatic CI retry limit/);
 assert.match(before.reason,/separate from the spending limit/);
 const recovery=goalDecision({...args,prerequisite:{commit},prerequisitesAllowed:true});
 assert.equal(recovery.resume,true);
 assert.equal(recovery.rerun,undefined);
 assert.equal(goalDecision({...args,prerequisite:{commit},prerequisitesAllowed:false}).resume,undefined);
 const published={outcome:'upstream',next:'wait-upstream',reason:'The arm64 package URL needs #8, still open.'};
 const waiting=goalDecision({...args,entry:published});
 assert.equal(waiting.stop,'blocked');
 assert.deepEqual(waiting.dependsOn,[8]);
 assert.ok(waiting.reason.includes(published.reason));
 assert.equal(waiting.rerun,undefined);
});

test('actual Shepherd continuation preserves authority, pauses, admission failure and single ownership',async()=>{
 const source=readFileSync(new URL('../server.js',import.meta.url),'utf8');
 const permissions={publish:true,merge:false,markReady:false,fullAccess:false};
 const last={...run,kind:'command',action:'goal',status:'completed',prIds:[pr.id],scope:[pr.repo],permissions,carriedOn:true};
 const state={prs:[pr],runs:[last],projects:[{id:'project',repo:pr.repo}],monitor:{pausedProjects:['project']}};
 const calls=[];let authorized=false,admitted=false;
 const context={enabled:()=>true,existingPRsOnly:()=>false,preparedPrerequisite,prerequisiteSignature,store:{state,save(){}},shuttingDown:false,
  maintainerRole:async()=>authorized?'maintain':'',broadcast(){},event(){},
  startCommand:async(data,batch,opts)=>{
   calls.push({data,opts});
   if(!admitted)throw new Error('Disk admission waiting');
   const accepted={...last,id:'new',status:'running',prerequisiteRecovery:opts.prerequisiteRecovery};
   state.runs.unshift(accepted);return accepted;
  }};
 vm.runInNewContext(source.slice(source.indexOf('async function carryOnGoals('),source.indexOf('setInterval(() => { void carryOnGoals();'))+'\nglobalThis.invoke=carryOnGoals;',Object.assign(context,{preparationRecovery}));
 await context.invoke();assert.equal(calls.length,0,'paused project stays paused');
 state.monitor.pausedProjects=[];
 await context.invoke();assert.equal(calls.length,0,'no live maintainer authority');
 authorized=true;
 const sibling={id:'sibling',status:'running',scope:[pr.repo],prerequisiteRecovery:{commit},prIds:['another-parent']};
 state.runs.unshift(sibling);
 await context.invoke();assert.equal(calls.length,0,'one worker owns the same prerequisite across parent PRs');
 state.runs.shift();
 await context.invoke();assert.equal(calls.length,1);
 assert.equal(last.prerequisiteRecovery,undefined,'failed admission does not consume recovery');
 admitted=true;
 await context.invoke();assert.equal(calls.length,2);
 const {data,opts}=calls[1];
 for(const [key,value] of Object.entries(permissions))assert.equal(data[key],value);
 assert.equal(data.target,'project');
 assert.deepEqual(Array.from(data.prIds),[pr.id]);
 assert.equal(opts.prerequisiteRecovery.commit,commit);
 assert.equal(opts.prerequisiteRecovery.entry.outcome,'upstream');
 await context.invoke();assert.equal(calls.length,2,'no duplicate active worker');
 state.runs[0].status='completed';
 await context.invoke();assert.equal(calls.length,2,'no repeated publication of unchanged candidate');
 const blocked='The separate prerequisite is unpublished: isolated pre-push Git is denied access to /etc/gitconfig.';
 state.runs[0].prNext={7:{...entry,reason:blocked,prerequisite:{commit}}};
 await context.invoke();assert.equal(calls.length,3,'the proven environment correction has its own bounded recovery');
 assert.equal(calls[2].opts.prerequisiteRecovery.recovery,'git-config-probe-v1');
 await context.invoke();assert.equal(calls.length,3,'only one corrected worker is active');
 state.runs[0].status='completed';
 await context.invoke();assert.equal(calls.length,3,'the corrected environment cannot loop on the same failure');
 const cls=classify({pr,runs:[last],role:'maintain'});
 assert.equal(cls.publication,true);
 assert.equal(nudgePlan({cls}).act,'skip','dedicated continuation owns this work, no diagnosis loop');
});
