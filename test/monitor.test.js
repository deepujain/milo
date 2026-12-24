// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {agentStateKey,executionFacts} from '../public/pr-status.js';
import {savedRepairContext,deferredDirection,reviewNoteHeld,monitorWait,shepherdDependency,groundedFallback,reconcileMonitorLooks,lookHold,correctedNudgeOutcome} from '../lib/monitor.js';
import {CHARTER,askable,waitClock,reviewPingComment as pingText,nudgeReward,nudgeExperience,REWARD,reviewPing,reviewPingComment,humanReviewsAfter,classify,nudgePlan,parseMonitor,monitorPrompt,fallbackDirection,weakDirection,nudgeOutcome,nudgeFacts,LESSONS,NUDGES_PER_DAY,RECHECK_WAIT_MS} from '../lib/monitor.js';

const ok=n=>({__typename:'CheckRun',name:n,status:'COMPLETED',conclusion:'SUCCESS'});
const bad=n=>({__typename:'CheckRun',name:n,status:'COMPLETED',conclusion:'FAILURE'});
const pr=(o={})=>({id:'p',number:7,url:'https://github.com/o/r/pull/7',repo:'o/r',title:'t',state:'OPEN',headRefOid:'a'.repeat(40),baseRefName:'main',mergeable:'MERGEABLE',reviewDecision:'REVIEW_REQUIRED',statusCheckRollup:[ok('unit')],reviews:[],...o});
const goal=(end,o={})=>({action:'goal',status:'completed',startedAt:'2026-11-14T10:00:00Z',finishedAt:'2026-11-14T11:00:00Z',goal:{end:{head:'a'.repeat(40),...end},rounds:[]},...o});

test('a confirmed conflict can go straight to Repair once while stale evidence and retries need diagnosis',()=>{
 const now=Date.now(),p=pr({mergeable:'CONFLICTING',observedAt:new Date(now).toISOString()});
 const cls={state:'stalled',key:'conflict',reason:'The base moved.'};
 const ctx={pr:p,cls,now};
 const direct=deferredDirection({},ctx);
 assert.equal(direct.action,'goal');
 assert.match(direct.direction,/merge conflict/);
 assert.equal(weakDirection(direct,{pr:p}),'');
 for(const change of [{signalPending:true},{observedAt:'2020-01-01'},{mergeable:'MERGEABLE'},{watch:true},{snooze:{}},{state:'CLOSED'}])
  assert.equal(deferredDirection({},{...ctx,pr:{...p,...change}}),undefined);
 assert.equal(deferredDirection({nudges:[{key:cls.key}]},ctx),undefined);
 assert.equal(deferredDirection({},{...ctx,repeat:true}),undefined);
 assert.equal(deferredDirection({},{...ctx,cls:{...cls,publication:true}}),undefined);
});

test('a diagnosed restart retains the matching candidate after spending stops without treating it as push authority',()=>{
 const p=pr(),head=p.headRefOid,commit='b'.repeat(40);
 const publication={head,commit,repo:p.repo,number:p.number,path:'/external/repo/pr-7-staged'};
 const entry={outcome:'local',localCommit:commit,next:'wait-review'};
 const run={...goal({kind:'spend'}),scope:[p.repo],prIds:[p.id],permissions:{publish:true},prNext:{7:entry}};
 Object.assign(run.goal,{savedPublication:{commit,head},rounds:[{publication}]});
 const beforeDispatch={...run,goal:{end:{kind:'blocked',head,publication:commit}},prHeads:{p:head}};
 assert.ok(savedRepairContext(p,beforeDispatch).includes(commit));
 assert.equal(savedRepairContext(p,{...beforeDispatch,prHeads:{p:'other'}}),'');
 const text=savedRepairContext(p,run);
 assert.ok(text.includes(commit+' in pr-7-staged'));
 assert.match(text,/superseded or rejected/);
 assert.ok(monitorPrompt({pr:p,cls:{last:run}}).includes(text));
 for(const change of [{headRefOid:'c'.repeat(40)},{id:'another'},{watch:true},{state:'CLOSED'}])
  assert.equal(savedRepairContext({...p,...change},run),'');
 for(const change of [{scope:['other/repo']},{permissions:{publish:false}},{status:'stopped'},
   {prNext:{7:{...entry,localCommit:'c'.repeat(40)}}},{prNext:{7:{...entry,outcome:'pushed'}}},
   {goal:{...run.goal,end:{kind:'blocked',head,publicationCode:'publication-authority'}}}])
  assert.equal(savedRepairContext(p,{...run,...change}),'');
});

test('a worker race preserves only a current repair direction for the same problem',()=>{
 const p=pr(),ctx={pr:p,cls:{state:'stalled',key:'ci'},context:'model',parent:'last',now:100};
 const d={action:'goal',direction:'repair unit',why:'failure'};
 const entry={pendingRepair:{...d,at:50,key:'ci',context:'model',parent:'last',facts:executionFacts(p)}};
 assert.deepEqual(deferredDirection(entry,ctx),d);
 assert.deepEqual(deferredDirection(entry,{...ctx,pr:{...p,observedAt:new Date().toISOString()}}),d);
 assert.equal(deferredDirection(entry,{...ctx,pr:{...p,signalPending:true}}),undefined);
 for(const change of [{pr:pr({comments:[{body:'new request'}]})},{parent:'other'},{context:'changed'},
  {cls:{state:'waiting',key:'ci'}},{now:3600000}])assert.equal(deferredDirection(entry,{...ctx,...change}),undefined);
});

test('Shepherd receives current physical storage and cannot turn an old placement recommendation into a repair gate',()=>{
 const prompt=monitorPrompt({pr:pr(),cls:{state:'stalled',reason:'Old replay wanted an internal SSD'},storage:{location:'external drive',checkout:'/Volumes/External/project/checkout'}});
 assert.match(prompt,/Current configured storage for Repair: external drive; physical checkout: \/Volumes\/External\/project\/checkout/);
 assert.match(prompt,/Do not require relocation to an internal SSD/);
 assert.match(prompt,/A real failing command remains a blocker/);
 assert.match(prompt,/You do not edit files, push, comment or merge/);
});

test('Shepherd is told an unverified commit is Milo\'s to re-sign, not the reviewers\'',()=>{
 const base=pr(),red={...base,readiness:{head:base.headRefOid,rows:[{id:'signatures',state:'failed',reason:'1 of 2 commits are not verified.'}]}};
 assert.match(monitorPrompt({pr:red,cls:{state:'stalled',reason:'Commit signatures failed'}}),/Re-signing is Milo's work, not the author's or the reviewers'/);
 assert.doesNotMatch(monitorPrompt({pr:base,cls:{state:'stalled',reason:'x'}}),/Re-signing is Milo's work/);
});

test('a recorded dependency waits deterministically without hiding new failures or review work',()=>{
 const head='a'.repeat(40),run=goal({kind:'blocked',owner:'upstream'});
 const target=pr({statusCheckRollup:[bad('images')],dependsOn:{head,numbers:[8],jobs:['images'],at:run.finishedAt}});
 const cls=classify({pr:target,runs:[run]});
 assert.equal(cls.state,'waiting');assert.equal(cls.owner,'upstream');assert.equal(cls.dependencyHandoff,true);
 assert.match(cls.reason,/#8/);assert.equal(nudgePlan({cls}).act,'skip','the existing dependency controller owns resumption');
 for(const patch of [
  {headRefOid:'new'},
  {mergeable:'CONFLICTING'},
  {statusCheckRollup:[bad('images'),bad('unit')]},
  {statusCheckRollup:[{...bad('images'),completedAt:'2026-11-14T12:00:00Z'}]},
  {dependsOn:{...target.dependsOn,carried:true}},
  {reviews:[{author:{login:'reviewer'},state:'CHANGES_REQUESTED',submittedAt:'2026-11-14T12:00:00Z'}]},
  {readiness:{head,rows:[{id:'findings',kind:'review',state:'failed'}]}}
 ])assert.equal(classify({pr:{...target,...patch},runs:[run]}).state,'stalled',JSON.stringify(patch));
 assert.equal(classify({pr:target,runs:[goal({kind:'rfr'})]}).state,'stalled','an obsolete dependency cannot hide a new failure after readiness');
 assert.equal(target.statusCheckRollup[0].conclusion,'FAILURE');
});

test('Shepherd dependency recovery uses only current waits on tracked PRs in the same repo',()=>{
 const target=pr({statusCheckRollup:[bad('images')]}),key=`${target.headRefOid}|REVIEW_REQUIRED|MERGEABLE|0|images|blocked|`;
 const entry={state:'waiting',owner:'upstream',key,waitKey:key,diagnosis:{action:'wait',direction:'Watch o/r#8 for merge. Earlier #9 reproduced it.'}};
 const parents=[{repo:'o/r',number:8,state:'OPEN'},{repo:'o/r',number:9,state:'OPEN'}];
 const dep=shepherdDependency(target,entry,parents);assert.deepEqual(dep.numbers,[8]);assert.deepEqual(dep.jobs,['images']);
 assert.equal(shepherdDependency(target,{...entry,dependencyCarried:dep.key},parents),null);
 assert.equal(shepherdDependency({...target,headRefOid:'new'},entry,parents),null);
 assert.equal(shepherdDependency({...target,statusCheckRollup:[bad('images'),bad('unit')]},entry,parents),null);
 assert.equal(shepherdDependency(target,entry,[]),null);
 assert.equal(shepherdDependency(target,entry,[{...parents[0],state:'CLOSED'}]),null);
 assert.equal(shepherdDependency(target,{...entry,diagnosis:{action:'wait',direction:'Wait for other/repo#8 to land.'}},parents),null);
 assert.equal(shepherdDependency(target,{...entry,owner:'reviewers'},parents),null);
 assert.deepEqual(shepherdDependency(target,entry,[{...parents[0],state:'MERGED'}]).numbers,[8]);
});

test('interrupted Shepherd diagnoses do not consume the read cap after restart, including legacy look records',()=>{
 const looks=[{at:'2026-11-26T10:00:00Z'},{at:'2026-11-26T11:00:00Z',runId:'done'},{at:'2026-11-26T12:00:00Z',runId:'cut'},{at:'2026-11-26T13:00:00Z'}];
 const runs=[{id:'legacy',kind:'nudge',startedAt:'2026-11-26T10:00:05Z',status:'interrupted'},{id:'done',kind:'nudge',startedAt:'2026-11-26T11:00:05Z',status:'completed'},{id:'cut',kind:'nudge',startedAt:'2026-11-26T12:00:05Z',status:'interrupted'}];
 assert.deepEqual(reconcileMonitorLooks({looks},runs),[looks[1],looks[3]]);
 assert.deepEqual(reconcileMonitorLooks({looks},[]),looks,'missing history does not disable the cap');
});

test('a diagnosis whose Repair was refused a busy agent slot does not consume the read cap',()=>{
 const head='abc',looks=['a','b','c','d'].map((id,i)=>({at:`2026-12-08T19:2${i}:00Z`,head,runId:id}));
 const busy='Why Shepherd looked: a review\n\n**Could not start the agent:** Airflow works on one PR at a time, and an agent is working there now. Start this when it finishes.';
 const runs=[{id:'a',kind:'nudge',status:'failed',output:busy},{id:'b',kind:'nudge',status:'failed',refused:true},{id:'c',kind:'nudge',status:'failed',output:'**Could not start the agent:** An agent is already working on #1 in apache/airflow.'},{id:'d',kind:'nudge',status:'failed',output:'**Could not start the agent:** GitHub returned 502.'}];
 const kept=reconcileMonitorLooks({looks},runs);
 assert.deepEqual(kept,[looks[3]],'only a start that failed for another reason keeps its charge');
 assert.equal(lookHold({looks:kept},head,Date.parse('2026-12-08T20:00:00Z')),null);
 assert.ok(lookHold({looks},head,Date.parse('2026-12-08T20:00:00Z')),'the same four looks held the PR before');
});

test('Shepherd does not diagnose a PR while its one-PR project is busy, and a refused start keeps no look',()=>{
 const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
 const skip=server.indexOf('if(onePR(pr.repo)&&projectBusy(pr.repo.toLowerCase()))'),diagnose=server.indexOf("const look={at:new Date(now).toISOString(),head:pr.headRefOid");
 assert.ok(skip>0&&skip<diagnose,'the busy check comes before the look and the paid diagnosis');
 assert.match(server,/if\(err\.busy\)\{\s*e\.looks=e\.looks\.filter\(l=>l!==look\);diag\.refused=true;delete e\.error;[\s\S]*?e\.pendingRepair=[\s\S]*?closeDiag\(\[e\.reason\]\);continue;/);
});

test('a current saved repair belongs to publication recovery instead of another Shepherd diagnosis',()=>{
 const run=goal({kind:'blocked',owner:'upstream',reason:'The retry budget is exhausted'},
  {permissions:{publish:true},prNext:{7:{outcome:'nothing-to-fix',reported:'local',reason:'Signed commit bbbbbbbbbbbb passed preflight.'}}});
 const target=pr({statusCheckRollup:[bad('images')]});
 const cls=classify({pr:target,runs:[run]});
 assert.equal(cls.state,'stalled');assert.match(cls.reason,/saved locally at bbbbbbb/);
 assert.equal(nudgePlan({cls}).act,'skip');
 const changed=classify({pr:{...target,headRefOid:'c'.repeat(40)},runs:[run]});
 assert.equal(nudgePlan({cls:changed}).act,'diagnose');
});

test('a Goal that stopped on its own problem is stalled; one that ended ready for review is waiting on reviewers', ()=>{
  assert.equal(classify({pr:pr(),runs:[goal({kind:'stuck',reason:'Advisor after CI came back'})]}).state,'stalled');
  assert.match(classify({pr:pr(),runs:[goal({kind:'stuck',reason:'Advisor after CI came back'})]}).reason,/kept hitting the same problem: Advisor after CI came back/);
  assert.equal(classify({pr:pr(),runs:[goal({kind:'blocked',owner:'you',reason:'x'})]}).state,'stalled');
  const w=classify({pr:pr(),runs:[goal({kind:'rfr',reason:'Every check is green'})]});
  assert.deepEqual([w.state,w.owner],['waiting','reviewers']);
  assert.equal(classify({pr:pr(),runs:[goal({kind:'blocked',owner:'maintainer',reason:'needs ok-to-test'})]}).state,'waiting');
  assert.equal(classify({pr:pr(),runs:[]}).state,'stalled','a PR no Goal ever carried is stalled');
});

test('a PR that was ready for review stalls again when something on it changes', ()=>{
  const end={kind:'rfr',reason:'green'};
  assert.match(classify({pr:pr({statusCheckRollup:[bad('cli-tests')]}),runs:[goal(end)]}).reason,/cli-tests now fails on aaaaaaa/);
  assert.match(classify({pr:pr({mergeable:'CONFLICTING'}),runs:[goal(end)]}).reason,/conflicts with main/);
  assert.match(classify({pr:pr({reviews:[{author:{login:'cv'},state:'CHANGES_REQUESTED',submittedAt:'2026-11-14T12:00:00Z'}]}),runs:[goal(end)]}).reason,/cv reviewed after its last Goal/);
  assert.equal(classify({pr:pr({reviews:[{author:{login:'cv'},state:'CHANGES_REQUESTED',submittedAt:'2026-11-14T09:00:00Z'}]}),runs:[goal(end)]}).state,'waiting','a change request the Goal already saw');
  assert.match(classify({pr:pr({headRefOid:'b'.repeat(40)}),runs:[goal(end)]}).reason,/head moved to bbbbbbb/);
  const gone=classify({pr:pr({statusCheckRollup:[]}),runs:[goal(end)]});
  assert.deepEqual([gone.state,gone.owner],['waiting','maintainer'],'checks that vanished from the head are not ready for review');
  assert.match(gone.reason,/No tests have run on aaaaaaa/);
  assert.equal(classify({pr:pr({statusCheckRollup:[ok('DCO')]}),runs:[goal(end)]}).owner,'maintainer','a bookkeeping check alone is not tested');
});

test('working, held and landed PRs are left alone', ()=>{
  assert.equal(classify({pr:pr(),runs:[goal({kind:'stuck'})],busy:true}).state,'working');
  assert.equal(classify({pr:pr(),runs:[goal({kind:'stuck'},{resumeGoal:true})]}).state,'working');
  assert.equal(classify({pr:pr(),runs:[goal({kind:'spend',reason:'$31 of $25'})]}).state,'held');
  const stoppedAt=Date.parse('2026-11-14T11:00:00Z');
  assert.equal(classify({pr:pr(),runs:[goal({kind:'stuck'},{status:'stopped'})],now:stoppedAt+3600000}).state,'held');
  assert.equal(classify({pr:pr(),runs:[goal({kind:'stuck'},{status:'stopped'})],now:stoppedAt+7*3600000}).state,'stalled','a stop holds Shepherd for 6 hours, then the PR is work again');
  assert.equal(classify({pr:pr({state:'MERGED'}),runs:[]}).state,'landed');
  for(const state of ['working','held','landed'])assert.equal(nudgePlan({cls:{state}}).act,'skip');
});

test('Shepherd nudges a stalled PR, spaces nudges out, caps them per day, and tries a different approach on an unchanged PR', ()=>{
  const now=Date.parse('2026-11-14T12:00:00Z'),cls={state:'stalled',key:'k',reason:'stuck'},at=m=>new Date(now-m*60000).toISOString();
  assert.equal(nudgePlan({cls,now}).act,'diagnose');
  assert.equal(nudgePlan({entry:{nudges:[{at:at(10),key:'old'}]},cls,now}).act,'skip','30 minutes between nudges');
  assert.equal(nudgePlan({entry:{nudges:[{at:at(120),key:'old'},{at:at(60),key:'other'}]},cls,now}).act,'diagnose');
  assert.match(nudgePlan({entry:{nudges:[{at:at(120),key:'k'},{at:at(60),key:'k'}]},cls,now}).repeat,/different approach/,'two nudges that changed nothing get a different approach, not you');
  assert.equal(nudgePlan({entry:{nudges:Array.from({length:NUDGES_PER_DAY},(_,i)=>({at:at(60*(i+1)),key:String(i)}))},cls,now}).act,'skip');
  assert.equal(nudgePlan({entry:{escalated:{key:'k'}},cls,now}).act,'diagnose','an old escalation no longer parks a PR');
  const waiting={state:'waiting',owner:'maintainer',key:'k'};
  assert.equal(nudgePlan({cls:waiting,now}).act,'diagnose');
  assert.equal(nudgePlan({entry:{checkedAt:new Date(now-RECHECK_WAIT_MS+60000).toISOString()},cls:waiting,now}).act,'skip');
  assert.equal(nudgePlan({cls:{state:'waiting',owner:'reviewers'},now}).act,'skip','reviewers are not rechecked by an agent');
});

test('the diagnosis is a fenced decision; anything else falls back to what Shepherd saw', ()=>{
  assert.deepEqual(parseMonitor('x\n```milo-monitor\n{"action":"goal","direction":"Commit the staged repair.","why":"staged"}\n```'),{action:'goal',direction:'Commit the staged repair.',why:'staged'});
  assert.equal(parseMonitor('```json\n{"action":"wait","why":"reviewers"}\n```').action,'wait');
  assert.equal(parseMonitor('```milo-monitor\n{"action":"goal","direction":""}\n```'),null);
  assert.equal(parseMonitor('no block'),null);
  assert.match(fallbackDirection({reason:'Its last Goal kept hitting the same problem.'}),/Shepherd found this PR stalled: Its last Goal kept hitting/);
  const prompt=monitorPrompt({pr:pr({statusCheckRollup:[bad('cli-tests')]}),cls:{state:'stalled',reason:'stuck'},report:'agent said x'});
  assert.match(prompt,/read-only agent[\s\S]*Failed checks: cli-tests[\s\S]*agent said x[\s\S]*```milo-monitor/);
});

test('the server runs Shepherd on its own timer and only starts a Goal when nothing is working on the PR', ()=>{
  const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
  assert.match(server,/setInterval\(\(\)=>\{void monitorTick\(\)/);
  assert.match(server,/if\(store\.state\.runs\.some\(r=>r\.kind==='command'&&\(r\.prIds\|\|\[\]\)\.includes\(pr\.id\)&&processes\.has\(r\.id\)\)\)\{closeDiag\(/);
  assert.match(server,/startCommand\(\{command:'goal',target,prIds:\[pr\.id\],prUrls:'',publish:last\?\.permissions\?\.publish\?\?!advisorNudge,merge:false/,'Shepherd never merges');
  assert.match(server,/startCommand\(\{command:'goal',target,prIds:\[pr\.id\],publish:permissions\.publish===true,merge:false/,'an Advisor strategy never merges');
});

test('a nudge is a win only when its Goal moved the PR: landed, ready for review, a conflict cleared, checks fixed or a new head', ()=>{
  const before=pr({mergeable:'CONFLICTING',statusCheckRollup:[bad('unit')]}),nudge={facts:nudgeFacts(before)},done=goal({kind:'stuck'});
  assert.equal(nudgeOutcome({nudge,run:{...done,status:'running'},pr:before}),null,'graded once its Goal finished');
  assert.deepEqual(nudgeOutcome({nudge,run:done,pr:before}),{win:false,rfr:false,text:'Its Goal kept hitting the same problem; nothing on the PR moved.'});
  const after=pr({headRefOid:'b'.repeat(40),statusCheckRollup:[ok('unit')]});
  assert.deepEqual(nudgeOutcome({nudge,run:done,pr:after}),{win:true,rfr:false,text:'Cleared its conflict, fixed unit, pushed bbbbbbb.'});
  assert.match(nudgeOutcome({nudge,run:goal({kind:'rfr',head:after.headRefOid}),pr:after}).text,/^Reached ready for review/);
  assert.deepEqual(nudgeOutcome({nudge,run:null,pr:pr({state:'MERGED'})}),{win:true,rfr:true,text:'Landed.'});
});

test('Shepherd carries what nudging PRs by hand taught into every diagnosis', ()=>{
  const p=monitorPrompt({pr:pr(),cls:{state:'stalled',reason:'x'}});
  for(const l of LESSONS)assert.ok(p.includes(l));
  assert.ok(LESSONS.some(l=>/\.commit\.txt/.test(l))&&LESSONS.some(l=>/stale/.test(l))&&LESSONS.some(l=>/bot commands/.test(l)));
  assert.doesNotMatch(LESSONS.join(' '),/\u2014/);
});

test('Shepherd starts an agent only on a direction grounded in the failing checks and their logs', ()=>{
  const failing=pr({statusCheckRollup:[bad('cli-tests')]}),failures=[{name:'cli-tests',cause:'AssertionError: expected 3 sandboxes, got 2',tests:['test/cli/list.test.ts']}];
  assert.match(weakDirection(null,{pr:failing}),/no fenced/);
  assert.match(weakDirection({action:'goal',direction:'Fix CI.'},{pr:failing}),/too short/);
  const vague={action:'goal',direction:'Read the PR again from scratch, look at everything that might be wrong, and push a repair that makes the pull request ready for review soon.'};
  assert.match(weakDirection(vague,{pr:failing,failures}),/names neither a failing check nor its error/);
  const grounded={action:'goal',direction:'test/cli/list.test.ts fails with AssertionError: expected 3 sandboxes, got 2 because listSandboxes drops the stopped one; keep stopped sandboxes in the filter and run npx vitest run test/cli/list.test.ts.'};
  assert.equal(weakDirection(grounded,{pr:failing,failures}),'');
  assert.equal(weakDirection({action:'wait',direction:'',why:'reviewers'},{pr:failing}),'','a wait needs no direction');
  const p=monitorPrompt({pr:failing,cls:{state:'stalled',reason:'x'},failures,retry:'the direction was too short'});
  assert.match(p,/AssertionError: expected 3 sandboxes[\s\S]*test\/cli\/list\.test\.ts/);
  assert.match(p,/--log-failed[\s\S]*flaky or infrastructure[\s\S]*how to reproduce or verify it locally/);
  assert.match(p,/Your last answer was not usable: the direction was too short/);
  const cls={state:'stalled',reason:'Its last Goal stopped blocked.',key:'k'},weak=weakDirection(vague,{pr:failing,failures});
  assert.equal(groundedFallback(vague,{cls,pr:failing,weak}),null,'a first ungrounded answer is sent back before any fallback');
  const fall=groundedFallback(vague,{cls,pr:failing,weak,retried:true});
  assert.equal(fall.action,'goal','still ungrounded after being sent back, the stalled PR gets the general direction in the same check');
  assert.equal(weakDirection(fall,{pr:failing,failures}),'','the general direction names the failing checks, so it grounds');
});

test('a Goal that stopped while checks still run is read once they finish, not nudged blind', ()=>{
  const running=pr({statusCheckRollup:[ok('unit'),{__typename:'CheckRun',name:'e2e',status:'IN_PROGRESS',conclusion:null}]});
  const c=classify({pr:running,runs:[goal({kind:'stuck',reason:'x'})]});
  assert.equal(c.state,'waiting');assert.equal(c.owner,'ci');assert.match(c.reason,/1 check is still running/);
  assert.equal(nudgePlan({cls:c}).act,'skip');
});

test('the lessons cover what had to be nudged by hand', ()=>{
  const all=LESSONS.join(' ');
  for(const re of [/leaves draft/,/dispatch those E2E/,/no new round/,/saved locally is pushed/,/invent a permission/,/setup failure/,/fixed in this PR/,/Test before pushing/,/did not run there/])assert.match(all,re);
});

test('a PR Shepherd judged waiting is not diagnosed again until it changes or half a day passes', ()=>{
  const now=Date.parse('2026-11-14T12:00:00Z'),cls={state:'stalled',key:'k1',reason:'head moved'};
  assert.equal(nudgePlan({entry:{waitKey:'k1',diagnosis:{action:'wait'},checkedAt:'2026-11-14T11:50:00Z'},cls,now}).act,'skip');
  assert.equal(nudgePlan({entry:{waitKey:'k0',checkedAt:'2026-11-14T11:50:00Z'},cls,now}).act,'diagnose','the PR changed');
  assert.equal(nudgePlan({entry:{waitKey:'k1',checkedAt:'2026-11-13T20:00:00Z'},cls,now}).act,'diagnose','rechecked twice a day');
});

test('an obsolete wait cannot hide a newer Repair decision or an internal checkout failure',()=>{
 const now=Date.parse('2026-11-26T19:00:00Z'),cls=classify({pr:pr(),runs:[goal({kind:'blocked',owner:'you',reason:'The checkout is missing the live head.'})]});
 const entry={waitKey:cls.key,checkedAt:new Date(now-3600000).toISOString(),diagnosis:{action:'goal',why:'Repair the five unresolved review findings.'}};
 assert.equal(nudgePlan({entry,cls,now}).act,'diagnose');
 assert.equal(nudgePlan({entry:{...entry,diagnosis:undefined},cls,now}).act,'diagnose','an unattributed legacy token is rechecked');
});

test('a CI approval wait cannot suppress an independent merge conflict or technical findings',()=>{
 const wait={action:'wait',owner:'maintainer',why:'CI needs workflow approval.',direction:'Wait for the maintainer to approve CI.'};
 assert.match(weakDirection(wait,{pr:pr({mergeable:'CONFLICTING'})}),/conflict/i);
 const findings=pr({readiness:{head:'a'.repeat(40),rows:[{id:'findings',state:'failed',reason:'Five open threads.'}]}});
 assert.match(weakDirection(wait,{pr:findings}),/finding|thread/i);
 assert.equal(weakDirection(wait,{pr:findings,quiet:true}),'','a real no-reply policy is preserved');
 assert.equal(weakDirection(wait,{pr:pr()}),'','genuine approval-only waits remain valid');
 const upstream={action:'wait',owner:'upstream',why:'An upstream artifact is unavailable.',direction:'Wait for the owning upstream repair.'};
 assert.equal(weakDirection(upstream,{pr:pr({statusCheckRollup:[bad('arm64 image')]})}),'','an external failing job is not automatically repairable');
 const target=pr({mergeable:'CONFLICTING'}),cls={state:'stalled',key:'same'};
 const fallback=groundedFallback(wait,{pr:target,cls,weak:weakDirection(wait,{pr:target})});
 assert.equal(fallback.action,'goal','an invalid repeated wait starts independent work in this tick');
 assert.equal(weakDirection(fallback,{pr:target}),'');
 assert.equal(monitorWait({waitKey:'same',diagnosis:wait},cls,{pr:target}),false);
 assert.equal(monitorWait({waitKey:'same',diagnosis:wait},cls,{pr:pr()}),true);
});

test("Shepherd's own diagnosis does not count as an agent already on the PR", ()=>{
  const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
  assert.match(server,/owner=pr&&store\.state\.runs\.find\(r=>r\.kind!=='nudge'&&/);
});

test('Shepherd has full authority: it hands nobody a decision, owns maintainer steps where you maintain, and closes only with evidence', ()=>{
  for(const why of ['The remaining JIRA workflow changes require authorization that has not been granted.','The project requires a signed CLA before CI runs.'])
    assert.match(weakDirection({action:'needs-you',why,direction:''}),/full authority/);
  assert.match(weakDirection({action:'close',why:'It is obsolete.',direction:''}),/names no merged PR/);
  assert.equal(weakDirection({action:'close',why:'Superseded by #194112, landed as 60f968a.',direction:''}),'');
  assert.match(weakDirection({action:'wait',why:'A maintainer must waive the advisory E2E.',direction:''},{role:'maintain'}),/you are a maintainer/);
  assert.equal(weakDirection({action:'wait',why:'Hadoop maintainers own the JIRA workflow and merge.',direction:''}),'');
  const p=monitorPrompt({pr:pr(),cls:{state:'stalled',reason:'x'}});
  assert.match(p,/full authority/);assert.doesNotMatch(p,/needs-you/);
  assert.match(monitorPrompt({pr:pr(),cls:{state:'stalled',reason:'x'}}),/contributor \(no maintainer rights\)/);
  assert.match(monitorPrompt({pr:pr(),cls:{state:'stalled',reason:'x'},role:'maintain'}),/maintainer \(maintain access\)/);
});

test('a nudge records RFR only for qualified current-head readiness, never green checks alone', ()=>{
  const done={status:'completed',finishedAt:new Date(0).toISOString(),goal:{end:{kind:'blocked'}}};
  const was={facts:{head:'a',failed:['lint'],conflict:false,draft:true}};
  const green={state:'OPEN',isDraft:false,headRefOid:'b',mergeable:'MERGEABLE',statusCheckRollup:[{name:'lint',status:'COMPLETED',conclusion:'SUCCESS'}]};
  assert.equal(nudgeOutcome({nudge:was,run:done,pr:green}).rfr,false,'completed validation blockers are not RFR');
  const ready={...done,goal:{end:{kind:'rfr',head:'b'}}};
  assert.equal(nudgeOutcome({nudge:was,run:ready,pr:green}).rfr,true);
  assert.equal(nudgeOutcome({nudge:was,run:ready,pr:{...green,mergeable:'UNKNOWN'}}).rfr,false,'GitHub recomputation is not conflict clearance');
  assert.equal(nudgeOutcome({nudge:was,run:ready,pr:{...green,parkedRuns:{head:'b',approval:[{}]}}}).rfr,false,'unstarted approval-gated CI is not passing');
  assert.equal(nudgeOutcome({nudge:was,run:ready,pr:{...green,headRefOid:'different'}}).rfr,false,'another head cannot inherit RFR');
  assert.equal(nudgeOutcome({nudge:was,run:done,pr:{...green,isDraft:true}}).rfr,false);
  const running={...green,statusCheckRollup:[{name:'lint',status:'IN_PROGRESS'}]};
  assert.equal(nudgeOutcome({nudge:was,run:{...done,finishedAt:new Date().toISOString()},pr:running}),null);
  assert.equal(nudgeOutcome({nudge:was,run:done,pr:{state:'MERGED'}}).rfr,true);
});

test('legacy inferred RFR is corrected on an unchanged blocked head, preserving real history',()=>{
 const p=pr({mergeable:'UNKNOWN'}),run=goal({kind:'blocked',reason:'Proof ref cannot be published'});
 const nudge={facts:{...nudgeFacts(p),conflict:true},outcome:{win:true,rfr:true,text:'Reached ready for review, cleared its conflict.'}};
 const fixed=correctedNudgeOutcome({nudge,run,pr:p});
 assert.equal(fixed.rfr,false);assert.equal(fixed.win,false);assert.doesNotMatch(fixed.text,/cleared its conflict/);
 assert.equal(nudge.outcome.rfr,true,'caller owns persistence');
 assert.equal(correctedNudgeOutcome({nudge,run:goal({kind:'rfr'}),pr:p}),null,'certified historical readiness is retained');
 assert.equal(correctedNudgeOutcome({nudge,run,pr:{...p,headRefOid:'new'}}),null,'a later head cannot rewrite this run history');
 assert.equal(correctedNudgeOutcome({nudge:{...nudge,outcome:{...nudge.outcome,verifiedHead:p.headRefOid}},run,pr:p}),null);
});

test('fresh exact-head qualification can establish RFR after a previously blocked Goal',()=>{
 const run=goal({kind:'blocked',reason:'Native proof is pending'}),p=pr(),nudge={facts:nudgeFacts(p)};
 const qualified={...p,readiness:{head:p.headRefOid,key:agentStateKey(p),state:'handoff',at:'2026-11-14T11:05:00Z'}};
 assert.deepEqual(nudgeOutcome({nudge,run,pr:qualified}),{win:true,rfr:true,text:'Reached ready for review.'});
 for(const patch of [{at:'2026-11-14T10:55:00Z'},{head:'old'},{state:'blocked'}]){
  const stale={...qualified,readiness:{...qualified.readiness,...patch}};
  assert.equal(nudgeOutcome({nudge,run,pr:stale}).rfr,false,JSON.stringify(patch));
 }
 assert.equal(nudgeOutcome({nudge,run:goal({kind:'rfr'}),pr:{...qualified,readiness:{...qualified.readiness,state:'blocked'}}}).rfr,false,'a current qualification blocker overrides an earlier Goal result');
});

test('after two quiet days ready for review, Shepherd asks reviewers politely, twice at most; a human review starts over', ()=>{
  const day=864e5,now=Date.parse('2026-11-14T12:00:00Z');
  const ready=pr({isDraft:false,statusCheckRollup:[ok('unit')],reviewRequests:[{login:'rev1'}],reviews:[]});
  const cls={state:'waiting',owner:'reviewers'},entry={rfrSince:new Date(now-3*day).toISOString()};
  assert.deepEqual(reviewPing({pr:ready,entry,cls,now}),{again:false,kind:'review',reviewers:['rev1']});
  assert.equal(reviewPing({pr:ready,entry:{rfrSince:new Date(now-day).toISOString()},cls,now}),null,'not before two days');
  assert.equal(reviewPing({pr:{...ready,statusCheckRollup:[bad('unit')]},entry,cls,now}),null,'only with every check passing');
  const pinged={...entry,pings:[{at:new Date(now-day).toISOString()}]};
  assert.equal(reviewPing({pr:ready,entry:pinged,cls,now}),null,'five days between asks');
  assert.equal(reviewPing({pr:ready,entry:pinged,cls,now:now+5*day}).again,true);
  assert.equal(reviewPing({pr:ready,entry:{...entry,pings:[{at:new Date(now-9*day+day*7).toISOString()},{at:new Date(now-day).toISOString()}]},cls,now:now+6*day}),null,'two asks at most');
  const reviewed={...ready,reviews:[{state:'APPROVED',author:{login:'rev1'},submittedAt:new Date(now-day).toISOString()}]};
  assert.equal(reviewPing({pr:reviewed,entry,cls,now}),null,'a human already reviewed');
  const pushed={rfrSince:new Date(now-3*day).toISOString(),pings:[{at:new Date(now-12*day).toISOString(),head:'old1'},{at:new Date(now-4*day).toISOString(),head:'old2'}]};
  assert.equal(reviewPing({pr:ready,entry:pushed,cls,now}),null,'a new push does not restart the asking: five days since the last ask');
  assert.equal(reviewPing({pr:ready,entry:pushed,cls,now:now+day}),null,'and two asks in two weeks at most');
  assert.ok(reviewPing({pr:ready,entry:pushed,cls,now:now+3*day}),'the oldest ask has aged out of the two weeks');
  const c=reviewPingComment({pr:ready,reviewers:['rev1']});
  assert.match(c,/^Hi @rev1, this PR is ready for review/);assert.match(c,/Thank you!$/);assert.doesNotMatch(c,/\u2014|maintainer/i);
  assert.equal(humanReviewsAfter({...ready,reviews:[{state:'COMMENTED',author:{login:'coderabbitai'},submittedAt:new Date(now).toISOString()}]},0).length,0,'bots are not reviewers');
});

test('where AI replies are off, Shepherd drafts the review request for you to edit and post as your own comment', ()=>{
  const src=readFileSync(new URL('../server.js',import.meta.url),'utf8'),app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
  assert.match(src,/if\(own\)\{e\.pingDraft=/);
  assert.match(src,/data\.nudge===true/);
  assert.match(app,/data-do="nudgePost"/);
  assert.match(app,/commentOnly:true,nudge:true/);
});

test('Shepherd is rewarded for moving a stalled PR, more for ready for review, most for landing, is charged for each run, and learns from the score', ()=>{
  assert.deepEqual(REWARD,{moved:1,rfr:3,landed:5,run:-1});
  assert.equal(nudgeReward({}),null,'ungraded');
  assert.equal(nudgeReward({outcome:{win:false,text:'nothing moved'}}),-1);
  assert.equal(nudgeReward({outcome:{win:true,text:'Pushed abc.'}}),0);
  assert.equal(nudgeReward({outcome:{win:true,rfr:true,text:'Reached ready for review.'}}),3);
  assert.equal(nudgeReward({outcome:{win:true,rfr:true,text:'Reached ready for review.'},landed:true}),8);
  const entries=[{repo:'o/r',number:1,nudges:[{at:'2',direction:'Rerun the flaky e2e',outcome:{win:true,rfr:true,text:'Reached ready for review.'}},{at:'3',why:'Retry the same fix',outcome:{win:false,text:'Nothing moved.'}}]}];
  const x=nudgeExperience(entries,'o/r');
  assert.match(x.best[0],/^3 points on o\/r#1: Rerun the flaky e2e/);
  assert.match(x.none[0],/^-1 points on o\/r#1: Retry the same fix/);
  const p=monitorPrompt({pr:pr(),cls:{state:'stalled',reason:'x'},experience:x});
  assert.match(p,/Favor what earned points; do not repeat what earned none/);
  assert.ok(p.includes(x.best[0])&&p.includes(x.none[0]));
});

test('Shepherd\'s charter is set: every open PR, always; ready for review, then human review, then landed; full authority; done once landed', ()=>{
  assert.deepEqual(CHARTER,[
   'Shepherd is the babysitter of every open PR, across every project, around the clock, every day of the year.',
   'Its goal for each PR, in order: carry it to ready for review (out of draft, every check passing); then push for human review, asking the reviewers politely once it has waited two days; then carry every round of review comments with a fresh Repair until the PR lands.',
   'Every check, it audits each PR called ready for review against GitHub itself: every check green, the review gate passed on the current head, no open review thread (a minor one included), no requested change unanswered. A PR that misses any of these is not ready; it is stalled and gets a Repair.',
   'It has full authority to reach that goal and hands nobody a decision. Nobody has to nudge the nudger.',
   'Its reward: points when a nudge moves a stalled PR, more when it reaches ready for review, the most when it lands, less a point for every agent run it starts.',
   'Once a PR lands, Shepherd\'s work on that PR is over.'
  ]);
  const p=monitorPrompt({pr:pr(),cls:{state:'stalled',reason:'x'}});
  assert.ok(p.startsWith('Your charter:'));for(const l of CHARTER)assert.ok(p.includes(l));
});

test('Shepherd moves what used to park: a maintainer step where you maintain, any wait on people, and a spent-out PR', ()=>{
  const blocked={action:'goal',status:'completed',finishedAt:new Date(0).toISOString(),goal:{end:{kind:'blocked',owner:'maintainer',reason:'Needs a maintainer to waive it.'}}};
  const p=pr({statusCheckRollup:[ok('unit')]});
  assert.equal(classify({pr:p,runs:[blocked]}).state,'waiting','a contributor waits on maintainers');
  assert.equal(classify({pr:p,runs:[blocked],role:'maintain'}).state,'stalled','where you maintain, Shepherd takes the step');
  assert.ok(askable({state:'waiting',owner:'maintainer'})&&askable({state:'waiting',owner:''})&&!askable({state:'waiting',owner:'ci'})&&!askable({state:'waiting',owner:'upstream'}));
  assert.match(pingText({pr:p,kind:'approval'}),/waiting for workflow approval/);
  assert.match(pingText({pr:p,kind:'rereview',reviewers:['a']}),/^Hi @a, the requested changes are addressed/);
  assert.match(weakDirection({action:'review',comment:'short'},{pr:p}),/needs the comment/);
  assert.match(weakDirection({action:'review',comment:'x'.repeat(80)},{pr:{...p,isDraft:true}}),/not for a draft/);
  assert.equal(weakDirection({action:'review',comment:'x'.repeat(80)},{pr:p}),'');
  for(const t of [pingText({pr:p}),pingText({pr:p,kind:'approval'}),pingText({pr:p,kind:'rereview'})])assert.doesNotMatch(t,/\u2014|maintainer of/);
});

test('the Shepherd page uses one single filterable table and keeps its project filter in the URL', ()=>{
  const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
  assert.match(app,/const MONITOR_STATES=Object.fromEntries\(PR_WORKFLOW/);
  assert.match(app,/segmented\('nudgeFilter',\[\['watching','Watching',watchingRows\.length\],\['paused','Paused',pausedRows\.length\],\['merged','Merged',mergedRows\.length\]\],filter\)/);
  assert.match(app,/badge\(e.workflow.label,e.workflow.tone\)/);
  assert.doesNotMatch(app,/\['stalled','Stalled'|\['held','Held'|\['waiting','Waiting on others'/);
  assert.match(app,/\['workspace','prs','activity','nudge',/,'the project filter is in the URL');
  assert.match(app,/case 'nudge':return pageHeader\('Shepherd',shepherdOff\(\)\?'Shepherd is off\. GitHub monitoring continues\.':'Shepherds every open PR until it lands\.',projectSelect\('nudge-project'\)\+shepherdPause\(\)\)/);
});

test('a closed PR leaves the Shepherd page, and a landed one shows under Merged', ()=>{
  const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
  assert.match(app,/mergedRows=Object\.entries\(m\.prs\|\|\{\}\)\.map\(\(\[id,saved\]\)=>toRow\(state\.prs\.find\(x=>x\.id===id\),\{id,\.\.\.saved\}\)\)\.filter\(e=>e\.state==='merged'/);
  assert.doesNotMatch(app,/\['closed','Closed',''\]/);
  assert.match(app,/state:workflow.key,reason:workflow.detail/);
});

test('the Shepherd table has the same Screenshot button as the Pull requests table', ()=>{
  const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
  assert.match(app,/<div class="mon-prs-bar">\$\{tabs\}<button type="button" class="button ghost small" data-do="nudgeShot" data-shot-hide title="Copy a picture of these PRs"/);
  assert.match(app,/nudgeShot:t=>\{const panel=t\.closest\('\.mon-prs'\);if\(panel\)shoot\(t,panel,'Shepherd','nudge'\);\}/);
});

test('Shepherd audits a PR its Goal called ready: a red review gate or any open thread, a minor one included, is work', ()=>{
  const h='a'.repeat(40),read=rows=>pr({readiness:{head:h,rows}});
  const clean=classify({pr:read([{id:'gate:Advisor after CI',state:'passed'},{id:'findings',state:'passed'},{id:'human',state:'pending'}]),runs:[goal({kind:'rfr',reason:'green'})]});
  assert.equal(clean.state,'waiting');
  const minor=classify({pr:read([{id:'findings',name:'Open inline threads',state:'advisory',reason:'3 minor CodeRabbit threads still open.'}]),runs:[goal({kind:'rfr',reason:'green'})]});
  assert.equal(minor.state,'stalled');assert.match(minor.reason,/3 minor CodeRabbit threads/);
  const gate=classify({pr:read([{id:'gate:Advisor after CI',name:'Advisor after CI',state:'failed',reason:'E2E coverage unresolved'}]),runs:[goal({kind:'rfr',reason:'green'})]});
  assert.equal(gate.state,'stalled');assert.match(gate.reason,/Advisor after CI: E2E coverage unresolved/);
});

test('Shepherd keeps the comment it writes, so a review decision is not rejected for having none', ()=>{
  const d=parseMonitor('```milo-monitor\n{"action":"review","why":"ci waits","comment":"Could a maintainer approve the workflow runs for this first-time contribution so CI can run on the current head?","reviewers":["a"]}\n```');
  assert.match(d.comment,/approve the workflow runs/);
  assert.deepEqual(d.reviewers,['a']);
  assert.equal(weakDirection(d,{pr:{isDraft:false}}),'');
});

test('a mergeable state GitHub is still computing does not undo a wait, and Shepherd reads one head at most four times a day', async ()=>{
  const {sameKey,lookCap,LOOKS_PER_HEAD_DAY}=await import('../lib/monitor.js');
  assert.equal(sameKey('h||MERGEABLE|1||blocked|t','h||UNKNOWN|1||blocked|t'),true);
  assert.equal(sameKey('h||MERGEABLE|1||blocked|t','h||CONFLICTING|1||blocked|t'),false);
  assert.equal(sameKey('h||MERGEABLE|1||blocked|t','g||MERGEABLE|1||blocked|t'),false);
  assert.equal(sameKey(undefined,'h'),false);
  const now=Date.parse('2026-11-17T04:00:00Z'),looks=Array.from({length:LOOKS_PER_HEAD_DAY},(_,i)=>({head:'h',at:new Date(now-i*600000).toISOString()}));
  assert.match(lookCap({looks},'h',now),/4 times in 24 hours/);
  assert.equal(lookCap({looks},'g',now),'');
  assert.equal(lookCap({looks:looks.map(l=>({...l,at:'2026-11-15T00:00:00Z'}))},'h',now),'');
  const keyed=looks.map(l=>({...l,key:'h|APPROVED|MERGEABLE'}));
  assert.equal(lookCap({looks:keyed},'h',now,'h|APPROVED|CONFLICTING'),'','a new conflict on the same head is read again');
  assert.match(lookCap({looks:keyed},'h',now,'h|APPROVED|UNKNOWN'),/this problem/,'a mergeability Shepherd has not computed is the same problem');
  assert.match(lookCap({looks:[...keyed,...keyed.map(l=>({...l,key:'h|APPROVED|CONFLICTING'}))]},'h',now,'h|X|Y'),/on this head/,'a head is read at most twice the cap a day');
});

test('a wait Shepherd decides on says who holds it, so the page does not blame you for a reviewer or maintainer step',()=>{
 const block=o=>'```milo-monitor\n'+JSON.stringify(o)+'\n```';
 assert.equal(parseMonitor(block({action:'wait',why:'codeowners must approve',owner:'reviewers'})).owner,'reviewers');
 assert.equal(parseMonitor(block({action:'wait',why:'x',owner:'someone'})).owner,undefined);
 assert.equal(parseMonitor(block({action:'goal',direction:'fix it',why:'x',owner:'you'})).owner,undefined);
 const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
 assert.match(server,/e\.owner=d\.owner\|\|''/);assert.match(server,/e\.owner=e\.diagnosis\?\.owner\|\|''/);
});

test('a PR repair gets its worktree from Milo, outside an agent sandbox that may not add one',()=>{
 const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
 const fn=server.slice(server.indexOf('async function preparePRTree'),server.indexOf('// A Cursor launch'));
 assert.match(fn,/if\(!hasHead\)await git\(\['fetch','--quiet','--no-tags','--no-auto-maintenance','--no-recurse-submodules','origin',`pull\/\$\{pr\.number\}\/head`\],SLOW_GIT_MS/);
 assert.match(fn,/'worktree','add','--quiet',\.\.\.\(named\?\['-b',pr\.headRefName,path,pr\.headRefOid\]:\['--detach',path,pr\.headRefOid\]\)/);
  assert.match(fn,/existsSync\(path\)&&existsSync\(join\(path,'\.git'\)\)\)\)return/,'an existing valid worktree is left as it is and a broken .git-less directory is recreated');
 assert.match(server,/\['repair','goal'\]\.includes\(spec\.command\)&&!spec\.reviewTask\)for\(const \[i,p\] of spec\.scope\.entries\(\)\)if\(dirs\[i\]\)/);
});

test('a project paused on the Shepherd page is skipped by every Shepherd read until it is resumed',()=>{
 const server=readFileSync(new URL('../server.js',import.meta.url),'utf8'),app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
 assert.match(server,/if\(data\.pause\)\{[\s\S]*?if\(data\.paused===false\)s\.delete\(q\.id\);else s\.add\(q\.id\);m\.pausedProjects=\[\.\.\.s\];/);
 assert.match(server,/function projectAutomationHeld\(project\)\{return Boolean\(dispatchHold\(store\.state,project\)\);\}/);
 assert.match(server,/held=pr=>pr\.snooze\|\|projectAutomationHeld\(prProject\(pr\)\|\|\{repo:pr\.repo\}\)\|\|\s*Boolean\(health[^;]+;\n    for\(const pr of store\.state\.prs\.filter\(p=>mine\(p\)&&!held\(p\)&&/);
 assert.match(app,/projectSelect\('nudge-project'\)\+shepherdPause\(\)/,'the pause sits beside the project picker');
 assert.match(app,/pause\?await api\('\/api\/monitor',\{pause:id,paused:true\}\):await api\('\/api\/projects\/group',\{projectIds:\[id\],act:'start'\}\)/);
 assert.match(app,/await load\(\);\s*const q=state.projects.find\(p=>p.id===id\);\s*if\(!q\|\|result\?\.skipped\?\.length\|\|\(pause\?!shepherdPaused\(q\):!repairsOn\(q\)\)\)throw new Error/,'verify the saved pause or repair-only state after reloading');
});

test('Shepherd posts its review note once per head, two days apart, and again only after a person answers',()=>{
 const head='6362c63'.padEnd(40,'0'),now=Date.parse('2026-11-20T16:54:00Z'),pr={headRefOid:head,author:{login:'me'},reviews:[],comments:[]};
 const pings=[{at:'2026-11-17T03:44:07Z',head,kind:'review'}];
 assert.equal(reviewNoteHeld({pr,entry:{},now}),'');
 assert.match(reviewNoteHeld({pr,entry:{pings},now}),/already asked the reviewers on 6362c63/);
 assert.match(reviewNoteHeld({pr:{...pr,headRefOid:'a'.repeat(40)},entry:{pings:[{at:'2026-11-20T10:00:00Z',head}]},now}),/next note waits two days/);
 assert.equal(reviewNoteHeld({pr:{...pr,headRefOid:'a'.repeat(40)},entry:{pings},now}),'');
 const answered={...pr,comments:[{author:{login:'maint'},createdAt:'2026-11-18T00:00:00Z'}]};
 assert.equal(reviewNoteHeld({pr:answered,entry:{pings},now}),'');
});


test('Shepherd separates old worker permissions and a human declaration from authorized technical replies',()=>{
 const prompt=monitorPrompt({pr:pr(),cls:{state:'stalled',reason:'six unanswered review threads'},report:'The old run forbids inline replies.'});
 assert.match(prompt,/historical evidence, not current authorization/);
 assert.match(prompt,/read-only restriction applies to this diagnosis/);
 assert.match(prompt,/human-only readiness declaration[\s\S]*does not block independent technical follow-through/);
 assert.match(prompt,/Preserve any actual repository restriction on AI replies/);
});

test('a draft GitHub refused to promote on its head waits instead of starting Goals',()=>{
 const h='a'.repeat(40),d=(o={})=>pr({isDraft:true,draftExitTried:{head:h,permissionDenied:true},...o});
 for(const runs of [[],[goal({kind:'blocked',owner:'upstream'})]]){const c=classify({pr:d(),runs});assert.equal(c.state,'waiting');assert.equal(c.owner,'maintainer');assert.match(c.key,/draft-denied$/);assert.equal(askable(c)&&!d().isDraft,false);}
 assert.equal(classify({pr:d({draftExitTried:{head:'old',permissionDenied:true}})}).state,'stalled','a new head is tried again');
 assert.equal(classify({pr:d({draftExitTried:{head:h,permissionDenied:false}})}).state,'stalled','a transport failure is not a refusal');
 assert.equal(classify({pr:d({statusCheckRollup:[bad('unit')]})}).state,'stalled','failing checks still get a Repair');
 assert.equal(classify({pr:d({mergeable:'CONFLICTING'})}).state,'stalled','a conflict still gets a Repair');
 assert.equal(classify({pr:pr({draftExitTried:{head:h,permissionDenied:true}})}).state,'stalled','a ready PR is unaffected');
});

test('a Goal blocked because this machine cannot sign the commit waits on you instead of starting another Goal',()=>{
 const g=goal({kind:'blocked',reason:'Milo could not publish the saved repair. error: gpg failed to sign the data:'});
 const c=classify({pr:pr(),runs:[g]});assert.equal(c.state,'waiting');assert.equal(c.owner,'you');assert.match(c.key,/signer$/);
 assert.equal(classify({pr:pr({headRefOid:'b'.repeat(40)}),runs:[g]}).state,'stalled','a new head is carried again');
});

test('a Goal stopped only by a missing Git author is carried again once Git names one',()=>{
 const g=goal({kind:'blocked',reason:"Milo could not publish the saved repair. Author identity unknown fatal: unable to auto-detect email address (got 'u@box.(none)')"});
 assert.equal(classify({pr:pr(),runs:[g]}).state,'waiting');
 assert.equal(classify({pr:pr(),runs:[g],author:true}).state,'stalled');
 const key=goal({kind:'blocked',reason:'Author identity unknown; error: gpg failed to sign the data'});
 assert.equal(classify({pr:pr(),runs:[key],author:true}).state,'waiting','a missing signing key still waits');
});

test('a Shepherd block with an escape JSON does not allow still parses',()=>{
 const d=parseMonitor('```milo-monitor\n{"action":"goal","direction":"Document \\`decompose_complex_add\\` in the PR body; keep C:\\\\path and \\"quotes\\".","why":"x"}\n```');
 assert.equal(d.action,'goal');assert.equal(d.direction,'Document `decompose_complex_add` in the PR body; keep C:\\path and "quotes".');
});

test('a failed or interrupted Shepherd look on the same head keeps how long the PR has waited on reviewers',()=>{
 const pr={headRefOid:'h1'},wait={state:'waiting',owner:'reviewers',last:{finishedAt:'2026-12-05T10:00:00Z'}},e={};
 waitClock(e,wait,pr,Date.parse('2026-12-05T12:00:00Z'));
 assert.deepEqual(e,{rfrSince:'2026-12-05T10:00:00Z',rfrHead:'h1'});
 waitClock(e,{state:'stalled',last:{finishedAt:'2026-12-11T06:28:53Z'}},pr);
 waitClock(e,{...wait,last:{finishedAt:'2026-12-11T06:28:53Z'}},pr);
 assert.equal(e.rfrSince,'2026-12-05T10:00:00Z','the timeout did not restart the two days');
 waitClock(e,{state:'stalled'},{headRefOid:'h2'});assert.deepEqual(e,{},'a new head stalled restarts it');
 waitClock(e,wait,pr);waitClock(e,{state:'waiting',owner:'ci'},pr);assert.deepEqual(e,{},'a wait on CI is not a wait on people');
});

test('Shepherd treats mergeable UNKNOWN with mergeStateStatus DIRTY as a merge conflict',()=>{
 const head='a'.repeat(40),g=goal({kind:'rfr',head});
 const dirty=pr({headRefOid:head,mergeable:'UNKNOWN',mergeStateStatus:'DIRTY'});
 const c=classify({pr:dirty,runs:[g]});
 assert.equal(c.state,'stalled');
 assert.match(c.reason,/conflicts with/);
 assert.match(c.key,/\|CONFLICTING\|/);
});

test('a superseded comment does not wake Repair while CI awaits approval, but a conflict does',()=>{
 const target=pr({reviews:[
  {author:{login:'reviewer'},state:'COMMENTED',submittedAt:'2026-11-14T12:00:00Z'},
  {author:{login:'reviewer'},state:'APPROVED',submittedAt:'2026-11-14T13:00:00Z'}
 ]});
 const run=goal({kind:'blocked',owner:'maintainer'});
 run.goal.approvalWait={head:target.headRefOid};
 const cls=classify({pr:target,runs:[run]});
 assert.equal(cls.approval,true);assert.equal(cls.owner,'maintainer');
 assert.equal(nudgePlan({cls}).act,'skip');
 assert.equal(classify({pr:{...target,mergeable:'CONFLICTING'},runs:[run]}).state,'stalled');
});

test('a standalone review offer does not reopen a verified approval gate or earn repeated credit',()=>{
 const target=pr(),before=nudgeFacts(target),run=goal({kind:'blocked'});
 target.evidence={head:target.headRefOid,workflows:[{status:'completed',conclusion:'action_required'}]};
 target.comments=[{author:{login:'reviewer'},createdAt:'2026-11-14T12:00:00Z',body:'Happy to review this PR!'}];
 const cls=classify({pr:target,runs:[run]});
 assert.equal(cls.approval,true);assert.equal(nudgePlan({cls}).act,'skip');
 const outcome=nudgeOutcome({nudge:{facts:before},run,pr:target});
 assert.equal(outcome.approval,true);
 assert.equal(nudgeReward({outcome}),nudgeReward({outcome:{win:true,rfr:true}}));
 assert.equal(nudgeOutcome({nudge:{facts:nudgeFacts(target)},run,pr:target}).win,false);
 target.comments[0].body='Happy to review this PR! Can you add a regression?';
 assert.equal(classify({pr:target,runs:[run]}).state,'stalled');
});
test('publication retries use the typed blocker and candidate, independent of agent wording',()=>{
 const key=(reason,code='base-moved',commit='b'.repeat(40))=>classify({pr:pr(),runs:[goal({kind:'blocked',publication:commit,publicationCode:code,reason},{permissions:{publish:true}})]}).key;
 assert.equal(key('first'),key('second'));
 assert.notEqual(key('first'),key('first','signature'));
 assert.notEqual(key('first'),key('first','base-moved','c'.repeat(40)));
});

test('approval alone needs no diagnosis, including first observation and a failed prior run',()=>{
 const p=pr({parkedRuns:{head:'a'.repeat(40),approval:['unit'],approvalIds:[15]}});
 for(const runs of [[],[goal({kind:'spend'})]]){
  const cls=classify({pr:p,runs});
  assert.equal(cls.approval,true);
  assert.equal(nudgePlan({cls}).act,'skip');
 }
 assert.notEqual(classify({pr:{...p,mergeable:'CONFLICTING'}}).approval,true);
 assert.notEqual(classify({pr:{...p,statusCheckRollup:[bad('lint')]}}).approval,true);
});

test('a repeat publication diagnosis backs off on the same cause and wakes on new evidence',()=>{
 const now=Date.now(),run=goal({kind:'blocked',publication:'c'.repeat(40),publicationCode:'saved-object'},{permissions:{publish:true},publicationNeedsDiagnosis:true});
 const cls=classify({pr:pr(),runs:[run]}),entry={nudges:[{key:cls.key,at:new Date(now-31*60000).toISOString()}]};
 const plan=nudgePlan({entry,cls,now});
 assert.equal(plan.act,'skip');
 assert.equal(nudgePlan({entry,cls,now:Date.parse(plan.retryAt)}).act,'diagnose');
 run.goal.end.publicationCode='signature';
 assert.equal(nudgePlan({entry,cls:classify({pr:pr(),runs:[run]}),now}).act,'diagnose');
});
