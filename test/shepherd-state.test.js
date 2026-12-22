// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {projectAutomationHold} from '../public/quota-policy.js';
import {shepherdEntry,repairExecution,agentExecuting,repairStorageMessage} from '../public/shepherd-state.js';

test('a zero-worker summary explains a current disconnected-drive hold without blaming unrelated work',()=>{
 const project={id:'external',repo:'owner/project'},pr={id:'p',repo:project.repo,state:'OPEN',headRefOid:'head',executionHold:{kind:'storage',head:'head',reason:'External project storage is unavailable. Reconnect its drive; Milo keeps the project paused and does not clone it internally.'}};
 const state={projects:[project],prs:[pr],settings:{externalStorage:{volume:'/Volumes/TimeMachine'},priorityRepairOnly:true,priorityRepairScope:'hot',projectPriorities:{external:'hot'}},monitor:{pausedProjects:[]}};
 assert.equal(repairStorageMessage(state),'External projects paused. Reconnect TimeMachine.');
 assert.equal(repairStorageMessage(state,[]),'','a project outside this summary does not describe it');
 pr.executionHold.head='old';assert.equal(repairStorageMessage(state),'');pr.executionHold.head='head';
 state.monitor.pausedProjects=[project.id];assert.equal(repairStorageMessage(state),'','explicitly paused projects do not create an actionable drive warning');
 state.monitor.pausedProjects=[];pr.executionHold.kind='disk';assert.equal(repairStorageMessage(state),'');
 delete pr.executionHold;assert.equal(repairStorageMessage(state),'','successful recovery clears the explanation');
});

test('a current storage move outranks stale diagnosis retry holds and stalled Goal history',()=>{
 const pr={id:'p',repo:'o/r',state:'OPEN',headRefOid:'head',executionHold:{kind:'storage',head:'head',reason:'Project storage is moving or recovering.'}};
 const state={projects:[{id:'project',repo:'o/r'}],monitor:{prs:{p:{state:'held',hold:'Read allowance used',retryAt:'tomorrow'}}},runs:[{id:'old',action:'goal',status:'completed',prIds:['p'],finishedAt:new Date().toISOString(),goal:{end:{kind:'blocked',head:'head',owner:'you',reason:'Unfinished work'}}}]};
 const entry=shepherdEntry(state,pr);assert.equal(entry.state,'held');assert.equal(entry.reason,pr.executionHold.reason);assert.equal(entry.retryAt,undefined);assert.equal(entry.hold,undefined);
 assert.equal(shepherdEntry(state,pr,{running:true}).state,'working','a real worker still takes precedence');
});

test('a waiting Goal owns its PR without claiming an executing agent',()=>{
 const run={id:'goal',action:'goal',status:'running',prIds:['p'],goal:{state:'waiting',waitingFor:'Fork proof 123 is queued'},startedAt:'2026-11-29T17:00:00Z'};
 const state={runs:[run],monitor:{prs:{p:{state:'working'}}}};
 assert.equal(agentExecuting(run),false);
 assert.equal(shepherdEntry(state,{id:'p'}).state,'waiting');
 assert.equal(shepherdEntry(state,{id:'p'}).reason,'Fork proof 123 is queued');
 assert.equal(run.status,'running','lifecycle lock remains active');
 assert.equal(agentExecuting({...run,agentExecuting:true}),true,'a new worker takes precedence over an old waiting phase');
 assert.equal(agentExecuting({...run,goal:{state:'working'},agentExecuting:false}),false,'engine preflight is not a model turn');
 for(const status of ['completed','stopped','interrupted'])assert.equal(agentExecuting({...run,status,agentExecuting:true}),false,'saved execution cannot survive a stopped lifecycle');
});

const home={id:'home',repo:'example/home'},other={id:'other',repo:'example/other'},paused={id:'paused',repo:'example/paused'};
const fixture=()=>({settings:{priorityRepairOnly:true,quotaProtection:{priorityProjects:[home.id],manual:{}}},monitor:{pausedProjects:[paused.id],prs:{p:{state:'stalled',reason:'Old failure',nudges:[{runId:'prior'}]}}}});
const pr={id:'p',state:'OPEN',repo:other.repo};

test('only code-repair execution counts as Repair; diagnosis, reviews and proof remain active agents',()=>{
 for(const action of ['goal','repair','autopilot','chain','fix','launch'])assert.equal(repairExecution({action}),true,action);
 for(const r of [{kind:'nudge',action:'nudge'},{kind:'nudge',action:'explain'},{kind:'review',action:'status'},{action:'review'},{action:'deep'},{action:'status'},{action:'goal',readOnly:true},{action:'repair',intent:'testing'},{action:'repair',intent:'evidence'},{action:'learn',intent:'self-apply'}])assert.equal(repairExecution(r),false,JSON.stringify(r));
});

test('newer completed Goal replaces a stale working diagnosis without mutating saved state',()=>{
 const state=fixture(),p={...pr,headRefOid:'head'};
 state.settings.priorityRepairOnly=false;
 state.monitor.prs.p={state:'working',seenAt:'2026-11-28T23:11:00Z',checkedAt:'2026-11-27T23:11:00Z'};
 const end={kind:'blocked',head:'head',reason:'Generated validator still conflicts.',owner:'you'};
 state.runs=[{kind:'command',action:'goal',prIds:['p'],status:'completed',startedAt:'2026-11-28T23:13:00Z',finishedAt:'2026-11-28T23:20:00Z',goal:{end}}];
 const entry=shepherdEntry(state,p,{project:other});
 assert.equal(entry.state,'stalled');assert.equal(entry.reason,end.reason);
 assert.equal(state.monitor.prs.p.state,'working','projection is read-only');
 assert.equal(shepherdEntry(state,p,{project:other,running:true}).state,'working');
 end.owner='maintainer';assert.equal(shepherdEntry(state,p,{project:other}).state,'waiting');
 assert.equal(shepherdEntry(state,p,{project:other}).owner,'maintainer');
 end.kind='rfr';assert.equal(shepherdEntry(state,p,{project:other}).owner,'reviewers');
 end.kind='blocked';end.head='old';assert.equal(shepherdEntry(state,p,{project:other}).state,'waiting','old-head failures do not override the current head');
 end.head='head';state.monitor.prs.p={state:'waiting',owner:'upstream',reason:'Fresh verified dependency wait',seenAt:'2026-11-28T23:21:00Z',checkedAt:'2026-11-28T23:21:00Z'};
 assert.equal(shepherdEntry(state,p,{project:other}),state.monitor.prs.p,'newer Shepherd decisions retain authority');
});

test('current pauses and Home focus replace stale failures and disk holds without losing history',()=>{
 const state=fixture(),entry=state.monitor.prs.p;
 Object.assign(entry,{state:'held',diskHold:'44 GiB free yesterday',error:'Old error',hold:'Old budget hold',retryAt:'2099-01-01',diagnosing:true});
 assert.equal(projectAutomationHold(state,home),null);
 assert.equal(projectAutomationHold(state,other).kind,'priority');
 assert.equal(projectAutomationHold(state,paused).kind,'paused');
 for(const project of [other,paused]){
  const view=shepherdEntry(state,pr,{project});
  assert.equal(view.state,'held');assert.equal(view.owner,'milo');
  assert.equal(view.reason,projectAutomationHold(state,project).message);
  for(const key of ['diskHold','hold','retryAt','error'])assert.equal(view[key],undefined);
  assert.equal(view.diagnosing,false);assert.equal(view.nudges,entry.nudges);
 }
 assert.equal(entry.diskHold,'44 GiB free yesterday','read-only projection preserves diagnosis history');
 entry.diagnosing=false;
 state.settings.priorityRepairOnly=false;
 assert.equal(shepherdEntry(state,pr,{project:other}),entry,'eligible disk deferrals remain visible until rechecked');
 assert.equal(projectAutomationHold(state,paused).kind,'paused','ending Home focus never resumes an explicit pause');
});

test('a paused project holds Shepherd too, so its PRs are neither read for repair nor restarted',()=>{
 const state=fixture(),project={...home,contributionPaused:true};
 assert.deepEqual(projectAutomationHold(state,project),{kind:'paused',message:'This project is paused.'});
 assert.equal(projectAutomationHold(state,{...home,repairOnly:true}),null,'repair-only projects keep their repairs');
 assert.equal(shepherdEntry(state,pr,{project}).reason,'This project is paused.');
});

test('only live workers imply working, including workers finishing after a project pause',()=>{
 const state=fixture();state.monitor.prs.p.state='working';
 assert.equal(shepherdEntry(state,pr,{project:home}).state,'waiting');
 assert.equal(shepherdEntry(state,pr,{project:paused}).state,'held');
 assert.equal(shepherdEntry(state,pr,{project:paused,running:true}).state,'working');
 assert.equal(shepherdEntry(state,pr,{project:home,running:true}).state,'working');
 state.monitor.prs.p.state='stalled';
 assert.equal(shepherdEntry(state,pr,{project:home}).state,'stalled','eligible failures are still actionable');
});

test('quota holds use the selected provider and release when protection ends',()=>{
 const state=fixture();state.settings.priorityRepairOnly=false;
 state.settings.quotaProtection.manual.codex={until:'2099-01-01T00:00:00Z'};
 assert.equal(projectAutomationHold(state,other).kind,'quota');
 assert.equal(projectAutomationHold(state,home),null);
 state.settings.agent='cursor';assert.equal(projectAutomationHold(state,other),null);
 state.settings.agent='codex';state.settings.quotaProtection.enabled=false;
 assert.equal(projectAutomationHold(state,other),null);
});

test('Home + Hot automation and dashboard holds agree while explicit pauses and quota retain precedence',()=>{
 const state=fixture();state.settings.priorityRepairScope='hot';
 state.settings.projectPriorities={[other.id]:'hot',[paused.id]:'hot'};
 assert.equal(projectAutomationHold(state,other),null);
 assert.equal(shepherdEntry(state,pr,{project:other}).state,'stalled','eligible work is actionable again');
 assert.equal(projectAutomationHold(state,paused).kind,'paused');
 state.settings.quotaProtection.manual.codex={until:'2099-01-01T00:00:00Z'};
 assert.equal(projectAutomationHold(state,other).kind,'quota','Hot repairs do not bypass low allowance protection');
 assert.equal(projectAutomationHold(state,home),null);
 state.settings.quotaProtection.enabled=false;
 state.settings.projectPriorities[other.id]='cold';
 assert.match(projectAutomationHold(state,other).message,/Core \+ Active PR repairs/);
});

test('dashboard partitions consume the canonical workflow once for every eligible PR',async()=>{
 const {prWorkflowStatus}=await import('../public/pr-status.js');
 const projects=[home,other,paused],state={prs:projects.map((p,i)=>({id:p.id,repo:p.repo,number:i+1,state:'OPEN'}))};
 const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
 const source=app.match(/function openPRStates\(prs=state.prs\)\{[\s\S]*?\n\}/)[0];
 let active=false,stop=false;
 const statuses=new Function('state','projectOf','workflowOf',`let renderReads=null;${source};return openPRStates;`)(state,p=>projects.find(q=>q.id===p.id),p=>prWorkflowStatus(p,{paused:stop&&p.id==='paused',run:active&&p.id==='home'?{status:'running',action:'repair',agentExecuting:true}:null}));
 assert.deepEqual([...statuses().values()],['queued','queued','queued']);
 active=true;assert.equal(statuses().get('home'),'repairing');
 stop=true;assert.equal(statuses().get('paused'),'paused');
 state.prs[1].watch=true;assert.equal(statuses().has('other'),false,'outside ownership is not a duplicate repair slot');
});

test('a Shepherd tick skips a PR another tick is diagnosing and keeps itself fresh while it works', () => {
 const src=readFileSync(new URL('../server.js',import.meta.url),'utf8');
 const tick=src.slice(src.indexOf('async function monitorTick('),src.indexOf('let cls=monitorClassify('));
 assert.match(tick,/for\(const pr of store\.state\.prs[\s\S]*monitorBusyAt=Date\.now\(\);if\(m\.prs\[pr\.id\]\?\.diagnosing\)continue;/);
});

test('Shepherd posts no review follow-up comment unless review follow-ups are turned on', () => {
 const src=readFileSync(new URL('../server.js',import.meta.url),'utf8');
 assert.match(src,/const reviewFollowUps=\(\)=>store\.state\.settings\?\.reviewFollowUps===true;/);
 const ask=src.slice(src.indexOf('async function monitorAskReview('),src.indexOf('async function monitorDiagnose('));
 assert.match(ask,/if\(pr\.snooze\|\|pr\.watch\|\|manualGitHubMessages\(pr\.repo\)\|\|!reviewFollowUps\(\)\)return;/);
 const review=src.slice(src.indexOf('async function monitorReviewAction('),src.indexOf('async function monitorAskReview('));
 assert.match(review,/const manual=manualGitHubMessages\(pr\.repo\)\|\|!approval&&!reviewFollowUps\(\);/);
 assert.match(src,/reviewFollowUps\(\)&&reviewPing\(\{pr,entry:e,cls:askCls,now\}\)/);
 assert.match(src,/typeof data\.reviewFollowUps==='boolean'/);
});

test('a Shepherd tick re-checks the diagnosis claim after its last await, so two ticks never diagnose one PR twice', () => {
 const src=readFileSync(new URL('../server.js',import.meta.url),'utf8');
 const gap=src.slice(src.indexOf('try{await diskAdmission.check(diskSpec({command:\'read\''),src.indexOf('e.diagnosing=true;store.save();'));
 const tail=gap.slice(gap.lastIndexOf('await '));
 assert.match(tail,/if\(e\.diagnosing\)continue;/);assert.doesNotMatch(tail.slice(tail.indexOf('if(e.diagnosing)continue;')),/await /);
});
