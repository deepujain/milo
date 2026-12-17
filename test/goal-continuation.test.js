// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import {preparationRecovery} from '../lib/agent-preparation.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {dependencies,dependencyLanded,codeRabbitReceipt,savedPublicationHold,savedPublicationDecision,savedReviewNeedsRepair,savedRepairSignature,incompleteAdvisor,legacyPublicationVerification,prerequisiteSignature} from '../lib/goal.js';
import {hostPublicationBlocked,signerMissing} from '../lib/git-hooks.js';
import {classify,askable,shepherdDependency} from '../lib/monitor.js';
import {publicationHookBlocker,savedRepairCommit,preparedPrerequisite} from '../public/live-journey.js';
import {parseProofReply,proofNeedsAttempt,proofPublishable} from '../lib/testing.js';
const source=readFileSync(new URL('../server.js',import.meta.url),'utf8');

test('the fixed symlink executor failure gets one recovery after admission, with its original scope and permissions',async()=>{
 const pr={id:'p',number:7,repo:'o/r',state:'OPEN',headRefOid:'head',mergeable:'CONFLICTING'};
 const permissions={publish:true,merge:false,markReady:false,fullAccess:false};
 const last={id:'old',agent:'codex',kind:'command',action:'goal',status:'completed',carriedOn:true,finishedAt:'2026-01-01',prIds:['p'],scope:['o/r'],permissions,
  diagnostics:'UnsupportedOperation: writable root contains symlink component; symlinked writable roots are not supported.',
  goal:{end:{kind:'blocked',head:'head',owner:'you',reason:'The executor rejected its symlinked writable root.'}}};
 const state={prs:[pr],projects:[{id:'project',repo:'o/r'}],runs:[last],monitor:{pausedProjects:['project']}};
 const calls=[];let admit=false;
 const context={enabled:()=>true,preparedPrerequisite,prerequisiteSignature,store:{state,save(){}},shuttingDown:false,CARRY_DAY:864e5,CARRY_MAX:0,SANDBOX_BLOCK:/sandbox/,dependencies,
  hostPublicationBlocked,signerMissing,savedRepairCommit,savedPublicationHold,savedReviewNeedsRepair,legacyPublicationVerification,publicationHookBlocker,incompleteAdvisor,
  startCommand:async data=>{if(!admit)throw Error('storage not ready');calls.push(data);const run={...last,id:'new',status:'running',carriedOn:false,agentPathVersion:1};state.runs.unshift(run);return run;},broadcast(){},event(){}};
 vm.runInNewContext(source.slice(source.indexOf('async function carryOnGoals('),source.indexOf('setInterval(() => { void carryOnGoals();'))+'\nglobalThis.invoke=carryOnGoals;',Object.assign(context,{preparationRecovery}));
 await context.invoke();assert.equal(calls.length,0,'project pauses still apply');
 state.monitor.pausedProjects=[];await context.invoke();assert.equal(calls.length,0);assert.equal(last.carriedOn,true,'denied admission cannot consume or alter recovery');
 admit=true;await context.invoke();assert.equal(calls.length,1,'a verified engine fix can recover an old executor failure after read/continuation allowances were used');
 assert.deepEqual(Array.from(calls[0].prIds),['p']);assert.equal(calls[0].target,'project');
 for(const [key,value] of Object.entries(permissions))assert.equal(calls[0][key],value);
 assert.match(calls[0].continuationMessage,/physical filesystem paths/);
 assert.equal(state.runs[0].storagePathRecovery,'canonical-storage-paths-v1:old');
 await context.invoke();assert.equal(calls.length,1,'an executing recovery never gets a duplicate');
 state.runs[0].status='completed';await context.invoke();assert.equal(calls.length,1,'even the same diagnostic on the fixed runtime cannot loop');
 state.runs.shift();last.diagnostics='';last.carriedOn=true;
 await context.invoke();assert.equal(calls.length,1,'a claim in agent prose alone does not authorize bypassing a limit');
});

test('a dependency found by Shepherd resumes Repair after verified landing without a second diagnosis',async()=>{
 const head='head',key='head|REVIEW_REQUIRED|MERGEABLE|0|images|blocked|';
 const pr={id:'p',number:7,repo:'o/r',state:'OPEN',headRefOid:head,baseRefName:'main',reviewDecision:'REVIEW_REQUIRED',mergeable:'MERGEABLE',statusCheckRollup:[{name:'images',status:'COMPLETED',conclusion:'FAILURE'}]};
 const entry={state:'waiting',owner:'upstream',key,waitKey:key,diagnosis:{action:'wait',direction:'Watch o/r#8 for merge. The package URL is missing.'}};
 const last={id:'old',kind:'command',action:'goal',status:'completed',prIds:['p'],scope:['o/r'],permissions:{publish:true,merge:false,fullAccess:false},goal:{end:{kind:'blocked',owner:'upstream',head,reason:'The retry budget is exhausted.'}}};
 const state={prs:[pr,{id:'parent',number:8,repo:'o/r',state:'OPEN',headRefOid:'parent-head'}],projects:[{id:'project',repo:'o/r'}],runs:[last],monitor:{prs:{p:entry}}};
 const starts=[];let landed=false,admit=false;
 const context={enabled:()=>true,preparedPrerequisite,prerequisiteSignature,shepherdDependency,store:{state,save(){}},shuttingDown:false,CARRY_DAY:864e5,CARRY_MAX:3,SANDBOX_BLOCK:/sandbox/,
  dependencies,dependencyLanded:async(_pr,numbers)=>{assert.deepEqual(Array.from(numbers),[8]);return landed;},gh(){},hostPublicationBlocked,signerMissing,savedRepairCommit,
  startCommand:async data=>{if(!admit)throw Error('no room');starts.push(data);const run={...last,id:'new',status:'running'};state.runs.unshift(run);return run;},broadcast(){},event(){}};
 vm.runInNewContext(source.slice(source.indexOf('async function carryOnGoals('),source.indexOf('setInterval(() => { void carryOnGoals();'))+'\nglobalThis.invoke=carryOnGoals;',Object.assign(context,{preparationRecovery}));
 await context.invoke();assert.equal(starts.length,0);
 landed=true;await context.invoke();assert.equal(entry.dependencyCarried,undefined,'a denied admission does not consume continuation');
 admit=true;await context.invoke();assert.equal(starts.length,1);
 assert.equal(starts[0].publish,true);assert.equal(starts[0].merge,false);assert.equal(starts[0].fullAccess,false);
 assert.match(starts[0].continuationMessage,/has landed/);assert.equal(entry.dependencyCarried,'head:8');
 state.runs[0].status='completed';await context.invoke();assert.equal(starts.length,1,'the same recorded wait cannot start a loop');
});

test('Shepherd carries a blocked signed repair and an incomplete Advisor once, within their original scope',async()=>{
 const head='a'.repeat(40),commit='b'.repeat(40),repo='o/r';
 const base={repo,state:'OPEN',headRefOid:head,statusCheckRollup:[]};
 const fix={...base,id:'fix',number:7},review={...base,id:'review',number:8,
  evidence:{head,linked:[{status:'completed',conclusion:'failure',missingArtifact:true,name:'Advisor',url:'https://github.com/o/r/actions/runs/42/attempts/3'}]}};
 const permissions={publish:true,merge:false,markReady:false,fullAccess:false};
 const hookReason='The pre-push runner lacks a self-contained isolated prek cache.';
 const finding='The Advisor finding needs a decision on inherited recovery behavior.';
 const done={kind:'command',action:'goal',status:'completed',permissions,scope:[repo],carriedOn:true};
 const hook={...done,id:'old-fix',prIds:[fix.id],goal:{end:{kind:'blocked',head,publication:commit}},
  prNext:{7:{outcome:'local',next:'wait-review',localCommit:commit,reason:hookReason}}};
 const artifact={...done,id:'old-review',prIds:[review.id],goal:{end:{kind:'stuck',head,reason:'Overruled hand-back on aaaaaaa: Advisor'}},
  prNext:{8:{outcome:'upstream',next:'wait-maintainer',owner:'maintainer',reason:finding}}};
 const state={prs:[fix,review],projects:[{id:'project',repo}],runs:[hook,artifact],monitor:{pausedProjects:['project']}};
 const calls=[];
 const context={enabled:()=>true,preparedPrerequisite,prerequisiteSignature,store:{state,save(){}},shuttingDown:false,CARRY_DAY:864e5,CARRY_MAX:0,SANDBOX_BLOCK:/sandbox/,
  hostPublicationBlocked,signerMissing,savedRepairCommit,savedPublicationHold,savedReviewNeedsRepair,legacyPublicationVerification,publicationHookBlocker,incompleteAdvisor,
  startCommand:async(data,batch,opts)=>{calls.push({data,opts});return {...done,status:'running'};},broadcast(){},event(){}};
 vm.runInNewContext(source.slice(source.indexOf('async function carryOnGoals('),source.indexOf('setInterval(() => { void carryOnGoals();'))+'\nglobalThis.invoke=carryOnGoals;',Object.assign(context,{preparationRecovery}));
 assert.equal(classify({pr:fix,runs:[hook]}).reason,hookReason);
 assert.equal(classify({pr:review,runs:[artifact]}).owner,'maintainer');
 await context.invoke();assert.equal(calls.length,0);
 state.monitor.pausedProjects=[];
 await context.invoke();assert.equal(calls.length,2);
 assert.equal(calls[0].opts.savedPublication.key,`hook:${head}:${commit}`);
 assert.equal(calls[0].opts.savedPublication.entry.localCommit,commit);
 assert.equal(calls[1].opts.gateRecovery.entry.reason,finding);
 for(const {data} of calls)for(const [key,value] of Object.entries(permissions))assert.equal(data[key],value);
 hook.savedRepairRecovery=calls[0].opts.savedPublication.key;
 artifact.gateRecovery=calls[1].opts.gateRecovery.key;
 await context.invoke();assert.equal(calls.length,2);
 const validationReason='The isolated pre-push hook rejected publication because Oxlint aborted with exit 134 on both the candidate and canonical main, and CLI typechecking could not resolve dist/lib or the OpenShell SDK.';
 hook.prNext[7].reason=validationReason;
 await context.invoke();assert.equal(calls.length,3);
 assert.equal(calls[2].opts.savedPublication.key,`hook:validation-setup:${head}:${commit}`);
 assert.equal(calls[2].opts.savedPublication.entry.reason,validationReason);
 hook.savedRepairRecovery=calls[2].opts.savedPublication.key;
 await context.invoke();assert.equal(calls.length,3,'the same validator setup problem is not retried again');
 hook.prNext[7].reason='Signed repair awaits publication.';
 hook.goal.end.reason='Saved repair bbbbbbbbbbbb. Warp Speed could not find the reported commit in a worktree for this PR.';
 hook.savedRepairRecovery=`verify-remote:${head}:${commit}`;
 await context.invoke();assert.equal(calls.length,4);
 assert.equal(calls[3].opts.savedPublication.key,`restore-object:${head}:${commit}`);
 hook.savedRepairRecovery=calls[3].opts.savedPublication.key;
 await context.invoke();assert.equal(calls.length,4,'the historical receipt is replayed only once');
 delete hook.savedRepairRecovery;
 hook.goal.end.publicationCode='saved-object';
 await context.invoke();assert.equal(calls.length,4,'a current typed failure is not a historical receipt');
 hook.prNext[7]={...hook.prNext[7],next:'wait-upstream',owner:'upstream',reason:'The isolated pre-push Git process is denied access to /etc/gitconfig.'};
 await context.invoke();assert.equal(calls.length,5,'local environment failure is not treated as an upstream dependency hold');
 assert.equal(calls[4].opts.savedPublication.key,`hook:git-config-probe-v1:${head}:${commit}`);
 hook.savedRepairRecovery=calls[4].opts.savedPublication.key;
 await context.invoke();assert.equal(calls.length,5,'same corrected hook environment does not loop');
 hook.prNext[7]={outcome:'local',next:'none',owner:'you',localCommit:commit,reason:'The gh-only restriction prevents the required SSH base fetch and hook-running push guarded by the exact published SHA.'};
 await context.invoke();assert.equal(calls.length,6,'corrected transport guidance gets one fresh publication recovery');
 assert.equal(calls[5].opts.savedPublication.key,`hook:git-transport-guidance-v1:${head}:${commit}`);
 hook.savedRepairRecovery=calls[5].opts.savedPublication.key;
 await context.invoke();assert.equal(calls.length,6,'an unchanged transport refusal does not loop');
 hook.prNext[7]={outcome:'local',next:'wait-maintainer',owner:'maintainer',localCommit:commit,reason:'The push failed before the hook: zsh expanded :r in the source refspec.'};
 await context.invoke();assert.equal(calls.length,7,'corrected refspec construction recovers an internal publication failure');
 assert.equal(calls[6].opts.savedPublication.key,`hook:git-refspec-v1:${head}:${commit}`);
 hook.savedRepairRecovery=calls[6].opts.savedPublication.key;
 await context.invoke();assert.equal(calls.length,7,'the same refspec recovery is consumed once');
});

test('saved publication recovery corrects API guidance without weakening Git publication gates',()=>{
 const commit='b'.repeat(40),head='a'.repeat(40),reason='The gh-only restriction prevents the required SSH base fetch and hook-running push guarded by the exact published SHA.';
 const run={savedRepairRecovery:`hook:git-transport-guidance-v1:${head}:${commit}`,prNext:{7:{outcome:'local',reason}},goal:{round:1,rounds:[]}};
 const pr={number:7,headRefOid:head,url:'https://github.com/o/r/pull/7'};
 assert.equal(publicationHookBlocker(run.prNext[7]),'git-transport-guidance');
 assert.equal(publicationHookBlocker({reason:'SSH push was rejected: permission denied (publickey).'}),'','real transport access errors are not policy ambiguity');
 const d=savedPublicationDecision(run,pr,{commit,path:'/saved'},{canResume:true,cap:12});
 assert.equal(d.resume,true);assert.match(d.message,/authenticated gh for GitHub API/);
 assert.match(d.message,/authorized Git fetch and guarded git push/);
 assert.match(d.message,/grants no additional publication authority/);
 assert.match(d.message,/installed hooks and credential isolation/);
 run.goal.rounds.push({head,signature:d.signature});
 assert.equal(savedPublicationDecision(run,pr,{commit,path:'/saved'},{canResume:true,cap:12}).stop,'blocked');
});

test('refspec construction recovery uses the deterministic Git helper and preserves failed-write guards',()=>{
 const commit='b'.repeat(40),head='a'.repeat(40),reason='The push failed before the hook: zsh expanded :r in the source refspec.';
 const run={savedRepairRecovery:`hook:git-refspec-v1:${head}:${commit}`,prNext:{7:{outcome:'local',next:'wait-maintainer',owner:'maintainer',reason}},goal:{round:1,rounds:[]}};
 assert.equal(publicationHookBlocker(run.prNext[7]),'git-refspec');
 const d=savedPublicationDecision(run,{number:7,headRefOid:head,url:'https://github.com/o/r/pull/7'},{commit,path:'/saved'},{canResume:true,cap:12});
 assert.equal(d.resume,true);assert.match(d.message,/ws-guarded-git-push\.mjs/);
 assert.match(d.message,/previous process is terminal/);assert.match(d.message,/Do not construct a shell variable followed by a colon/);
 assert.match(d.message,/repeat a failed helper invocation/);assert.match(d.message,/Verify the PR ref and GitHub signatures afterward/);
});

test('dependency lookup succeeds in a resumed Goal with no dependency, a live dependency, and a landed fix',async()=>{
 const start=source.indexOf('async function openDependency(pr)'),end=source.indexOf('async function noteDependency(',start);
 let states=[];const opened=new Function('depStates',source.slice(start,end)+'\nreturn openDependency;')(async()=>states);
 const pr={repo:'o/r',headRefOid:'head'};
 assert.equal(await opened(pr),null);
 pr.dependsOn={head:'head',numbers:[1,2],jobs:['images']};
 states=[{number:1,state:'closed'},{number:2,state:'open'}];
 assert.deepEqual(await opened(pr),{head:'head',numbers:[2],jobs:['images']});
 states[1].state='closed';assert.equal(await opened(pr),null);
});

test('startup restores an interrupted dependency lookup once, and only when no later Goal took over',()=>{
 const start=source.indexOf('function resumeCrashed()'),end=source.indexOf('function retryGitHub(',start);
 const failed={id:'original',action:'goal',status:'failed',goalStage:'rounds',error:'candidate is not defined',startedAt:new Date().toISOString(),prIds:['p'],permissions:{publish:true,merge:false},goal:{rounds:[{}]}};
 const replacement={id:'new',prIds:['p'],startedAt:new Date(Date.now()+1000).toISOString()};
 const state={runs:[failed,replacement],prs:[{id:'p',state:'OPEN'}]};
 const recover=new Function('store','goalTurn','supersededGoal','RESUME_MAX',source.slice(start,end)+'\nreturn resumeCrashed;')(
  {state},r=>r.action==='goal',r=>state.runs.some(x=>x!==r&&x.prIds[0]===r.prIds[0]),3);
 recover();assert.equal(failed.resumeGoal,undefined);
 state.runs.pop();recover();assert.equal(failed.resumeGoal,true);assert.equal(failed.goal.rounds[0].interrupted,true);
 assert.deepEqual(failed.permissions,{publish:true,merge:false});
 recover();assert.equal(failed.restartResumes,1);
});

test('a saved publication rejected by independent review resumes repair once and keeps its original permissions',async()=>{
 const head='a'.repeat(40),commit='b'.repeat(40);
 const pr={id:'p',number:7,repo:'o/r',state:'OPEN',headRefOid:head,baseRefName:'main',dependsOn:{head,numbers:[8]}};
 const last={id:'old',kind:'command',action:'goal',status:'completed',prIds:['p'],scope:['o/r'],savedRepairRecovery:`${head}:${commit}`,
  permissions:{publish:true,merge:false,fullAccess:false},goal:{end:{kind:'blocked',head,publication:commit},rounds:[{head,signature:`publish saved repair ${commit}`}]},
  prNext:{7:{outcome:'local',next:'retry-repair',localCommit:commit,reason:'Independent review blocked publication on a regression.'}}};
 const state={prs:[pr],projects:[{id:'project',repo:'o/r'}],runs:[last]};
 const calls=[];
 const context={enabled:()=>true,preparedPrerequisite,prerequisiteSignature,store:{state,save(){}},shuttingDown:false,CARRY_DAY:864e5,CARRY_MAX:0,SANDBOX_BLOCK:/sandbox/,hostPublicationBlocked,signerMissing,savedRepairCommit,savedReviewNeedsRepair,savedRepairSignature,
  startCommand:async(data,batch,{savedPublication})=>{calls.push({data,savedPublication});const run={...last,id:'new'};state.runs.unshift(run);return run;},broadcast(){},event(){}};
 vm.runInNewContext(source.slice(source.indexOf('async function carryOnGoals('),source.indexOf('setInterval(() => { void carryOnGoals();'))+'\nglobalThis.invoke=carryOnGoals;',Object.assign(context,{preparationRecovery}));
 await context.invoke();assert.equal(calls.length,1);
 assert.equal(calls[0].savedPublication.key,`review:${head}:${commit}`);
 assert.match(calls[0].data.continuationMessage,/Address the independent review findings/);
 assert.equal(calls[0].data.merge,false);assert.equal(calls[0].data.fullAccess,false);
 await context.invoke();assert.equal(calls.length,1);
});

test('a saved repair with an upstream publication hold waits for that dependency to land',async()=>{
 const head='a'.repeat(40),commit='b'.repeat(40);
 const pr={id:'p',number:7,repo:'o/r',state:'OPEN',headRefOid:head,baseRefName:'main'};
 const reason='The trusted hardware route in #42 must land.';
 const last={id:'old',kind:'command',action:'goal',status:'completed',prIds:['p'],scope:['o/r'],
  permissions:{publish:true,merge:false},goal:{end:{kind:'blocked',head,publication:commit}},
  prNext:{7:{outcome:'local',next:'wait-upstream',owner:'upstream',localCommit:commit,reason}}};
 const state={prs:[pr],projects:[{id:'project',repo:'o/r'}],runs:[last]};
 const starts=[];
 let landed=false;
 const context={enabled:()=>true,preparedPrerequisite,prerequisiteSignature,store:{state,save(){}},shuttingDown:false,CARRY_DAY:864e5,CARRY_MAX:3,SANDBOX_BLOCK:/sandbox/,
  dependencies,dependencyLanded:async()=>landed,gh(){},hostPublicationBlocked,signerMissing,savedRepairCommit,savedPublicationHold,savedReviewNeedsRepair,legacyPublicationVerification,publicationHookBlocker,
  startCommand:async(data,batch,opts)=>{starts.push({data,opts});const run={...last,id:'active',status:'running'};state.runs.unshift(run);return run;},broadcast(){},event(){}};
 vm.runInNewContext(source.slice(source.indexOf('async function carryOnGoals('),source.indexOf('setInterval(() => { void carryOnGoals();'))+'\nglobalThis.invoke=carryOnGoals;',Object.assign(context,{preparationRecovery}));
 const classification=classify({pr,runs:[last]});
 assert.equal(classification.state,'waiting');assert.equal(classification.owner,'upstream');assert.equal(askable(classification),false);
 await context.invoke();assert.equal(starts.length,0);
 landed=true;await context.invoke();
 assert.equal(starts.length,1);
 assert.match(starts[0].data.continuationMessage,/#42 has landed/);
 assert.equal(starts[0].opts.savedPublication,null,'the old hold is not reused as fresh publication authority');
 await context.invoke();assert.equal(starts.length,1);
});

test('a legacy blocked Goal carries its exact saved commit once, even after old CI retry limits',async()=>{
 const head='a'.repeat(40),commit='b'.repeat(40);
 const pr={id:'p',number:7,repo:'o/r',state:'OPEN',headRefOid:head,baseRefName:'main'};
 const last={id:'old',kind:'command',action:'goal',status:'completed',prIds:['p'],scope:['o/r'],carriedOn:true,
  permissions:{publish:true,merge:false,fullAccess:false},goal:{end:{kind:'blocked',head,reason:'The retry budget is exhausted'}},
  prNext:{7:{outcome:'nothing-to-fix',reported:'local',reason:`Signed commit ${commit.slice(0,12)} passed preflight.`}},evidence:{[commit]:{}}};
 const state={prs:[pr],projects:[{id:'project',repo:'o/r'}],monitor:{pausedProjects:['project']},runs:[last]};
 const calls=[];let busy=true;
 const context={enabled:()=>true,preparedPrerequisite,prerequisiteSignature,store:{state,save(){}},shuttingDown:false,CARRY_DAY:864e5,CARRY_MAX:0,SANDBOX_BLOCK:/sandbox/,hostPublicationBlocked,signerMissing,savedRepairCommit,
  startCommand:async(data,batch,{savedPublication})=>{calls.push({data,savedPublication});if(busy)throw new Error('busy');const run={...last,id:'new'};state.runs.unshift(run);return run;},broadcast(){},event(){}};
 vm.runInNewContext(source.slice(source.indexOf('async function carryOnGoals('),source.indexOf('setInterval(() => { void carryOnGoals();'))+'\nglobalThis.invoke=carryOnGoals;',Object.assign(context,{preparationRecovery}));
 await context.invoke();assert.equal(calls.length,0);
 state.monitor.pausedProjects=[];
 await context.invoke();assert.equal(calls.length,1);assert.equal(state.runs.length,1);
 busy=false;
 await context.invoke();assert.equal(calls.length,2);
 assert.equal(calls[1].savedPublication.commit,commit);
 assert.equal(calls[1].savedPublication.head,head);
 assert.equal(calls[1].savedPublication.entry.outcome,'local');
 assert.equal(calls[1].data.fullAccess,false);
 assert.equal(calls[1].data.merge,false);
 await context.invoke();assert.equal(calls.length,2);
});

test('a prior host publication failure gets one recovery on that head without resuming a paused project',async()=>{
 const pr={id:'p',number:7,repo:'o/r',state:'OPEN',headRefOid:'head',baseRefName:'main'};
 const makeRun=(id,reason)=>({id,kind:'command',action:'goal',status:'completed',prIds:['p'],scope:['o/r'],
  permissions:{publish:true,merge:false,fullAccess:false},startedAt:new Date().toISOString(),carriedFrom:'older',
  goal:{end:{kind:'blocked',head:'head',reason}}});
 const state={prs:[pr],projects:[{id:'project',repo:'o/r'}],monitor:{pausedProjects:['project']},
  runs:[makeRun('latest','The retry budget is exhausted'),makeRun('old','pre-commit: exec: prek: not found')]};
 const calls=[];
 const context={enabled:()=>true,preparedPrerequisite,prerequisiteSignature,store:{state,save(){}},shuttingDown:false,CARRY_DAY:864e5,CARRY_MAX:1,SANDBOX_BLOCK:/sandbox/,hostPublicationBlocked,signerMissing,savedRepairCommit,
  startCommand:async data=>{calls.push(data);const run=makeRun('new','still blocked');state.runs.unshift(run);return run;},broadcast(){},event(){}};
 vm.runInNewContext(source.slice(source.indexOf('async function carryOnGoals('),source.indexOf('setInterval(() => { void carryOnGoals();'))+'\nglobalThis.invoke=carryOnGoals;',Object.assign(context,{preparationRecovery}));
 await context.invoke();assert.equal(calls.length,0);
 state.monitor.pausedProjects=[];
 state.runs[0].goal.end.reason='A maintainer must approve this workflow run.';
 await context.invoke();assert.equal(calls.length,0);
 state.runs[0].goal.end.reason='The retry budget is exhausted';
 await context.invoke();assert.equal(calls.length,1);
 assert.match(calls[0].continuationMessage,/staged work/);
 assert.equal(calls[0].publish,true);assert.equal(calls[0].merge,false);assert.equal(calls[0].fullAccess,false);
 assert.equal(state.runs[0].hostPublicationRecovery,pr.headRefOid);
 await context.invoke();assert.equal(calls.length,1);
 state.runs=[makeRun('signer','Warp Speed could not publish the saved repair. error: gpg failed to sign the data:')];
 await context.invoke();assert.equal(calls.length,1,'a host that cannot sign is not retried');
});

test('automatic dependency continuation verifies landing and preserves scope and original authorization',async()=>{
 const pr={id:'p',number:7,repo:'o/r',state:'OPEN',headRefOid:'head',baseRefName:'main',dependsOn:{head:'head',numbers:[8],jobs:['audit'],at:'2026-01-01'}};
 const last={id:'old',kind:'command',action:'goal',status:'completed',prIds:['p'],scope:['o/r'],permissions:{publish:false,merge:false,fullAccess:false,markReady:false},standing:'maintainer',direction:'Only the selected PR',goal:{end:{kind:'blocked',dependsOn:[8]}}};
 const calls=[];let merged=false,refused=false;
 const context={enabled:()=>true,preparedPrerequisite,prerequisiteSignature,store:{state:{prs:[pr],projects:[{id:'project',repo:'o/r'}],runs:[last]},save(){}},shuttingDown:false,CARRY_DAY:864e5,CARRY_MAX:3,SANDBOX_BLOCK:/sandbox/,dependencyLanded,hostPublicationBlocked,signerMissing,savedRepairCommit,
  gh:async args=>JSON.stringify(args[0]==='pr'?pr:args[1].includes('/pulls/')?{merged_at:merged?'today':null,merge_commit_sha:'fix'}:{status:'ahead'}),
  startCommand:async data=>{calls.push(data);if(refused)throw new Error('busy');return {id:'new'};},broadcast(){},event(){}};
 vm.runInNewContext(source.slice(source.indexOf('async function carryOnGoals('),source.indexOf('setInterval(() => { void carryOnGoals();'))+'\nglobalThis.invoke=carryOnGoals;',Object.assign(context,{preparationRecovery}));
 await context.invoke();assert.equal(calls.length,0,'closed without a merged repair cannot resume');
 merged=true;refused=true;await context.invoke();assert.equal(last.carriedOn,undefined,'failed startup retains the continuation');assert.equal(pr.dependsOn.carried,undefined);
 refused=false;await context.invoke();assert.equal(calls.length,2);
 const next=calls.at(-1);assert.deepEqual(Array.from(next.prIds),['p']);assert.equal(next.target,'project');
 assert.equal(next.publish,false);assert.equal(next.merge,false);assert.equal(next.fullAccess,false);assert.equal(next.markReady,false);
 assert.equal(next.standing,last.standing);assert.equal(next.direction,last.direction);
 assert.match(next.continuationMessage,/verified on main/);assert.equal(last.carriedOn,true);assert.equal(pr.dependsOn.carried,true);
});

test('a Goal stopped on a missing CodeRabbit review carries on once that review of the same head is on the PR, days later too',async()=>{
 const rabbit=[{name:'CodeRabbit',status:'COMPLETED',conclusion:'SUCCESS',description:'Finished'}];
 const pr={id:'p',number:7,repo:'o/r',state:'OPEN',headRefOid:'head',baseRefName:'main',statusCheckRollup:rabbit,reviews:[],comments:[]};
 const last={id:'old',kind:'command',action:'goal',status:'completed',finishedAt:'2026-01-01',prIds:['p'],scope:['o/r'],permissions:{publish:true},goal:{end:{kind:'blocked',head:'head',reason:'CodeRabbit has no terminal review covering head; obtain its review before RFR.'}}};
 const calls=[];
 const context={enabled:()=>true,preparedPrerequisite,prerequisiteSignature,store:{state:{prs:[pr],projects:[{id:'project',repo:'o/r'}],runs:[last]},save(){}},shuttingDown:false,CARRY_DAY:864e5,CARRY_MAX:3,SANDBOX_BLOCK:/sandbox/,dependencyLanded,codeRabbitReceipt,hostPublicationBlocked,signerMissing,savedRepairCommit,
  gh:async()=>'{}',startCommand:async data=>{calls.push(data);return {id:'new'};},broadcast(){},event(){}};
 vm.runInNewContext(source.slice(source.indexOf('async function carryOnGoals('),source.indexOf('setInterval(() => { void carryOnGoals();'))+'\nglobalThis.invoke=carryOnGoals;',Object.assign(context,{preparationRecovery}));
 pr.comments=[{author:{login:'coderabbitai[bot]'},body:'Reviews paused.'}];
 await context.invoke();assert.equal(calls.length,0,'still no review');
 pr.comments=[{author:{login:'coderabbitai[bot]'},body:'Reviewing files between abc1234 and head.'}];
 await context.invoke();assert.equal(calls.length,1);assert.match(calls[0].continuationMessage,/that review is on the PR now/);assert.equal(last.carriedOn,true);
});

test('same-head testing proof survives refused admission and reload until an accepted child run is recorded',async()=>{
 const pr={id:'p',number:7,repo:'o/r',state:'OPEN',headRefOid:'head'};
 const project={id:'project',repo:'o/r'};
 const last={id:'parent',action:'goal',status:'completed',finishedAt:'2026-01-01',prIds:['p'],permissions:{publish:true},goal:{end:{kind:'blocked',head:'head'}}};
 const tested={id:'test',intent:'testing',status:'completed',head:'head',startedAt:'2026-01-02',prIds:['p']};
 const state={prs:[pr],projects:[project],runs:[tested,last]},calls=[];
 let proof={images:[],comment:'',at:null},mode='busy',saved=0,spare=true;
 const install=target=>{
  const context={enabled:()=>true,shuttingDown:false,devDraining:()=>false,spareForTesting:()=>spare,createHash,prProject:()=>project,projectAutomationHeld:()=>false,proofPublishable,proofNeedsAttempt,backgroundReads:()=>1,
   cleanDiagnostic:String,store:{state:target,save(){},flush(){saved++;return true;}},dataDir:'/d',prDataDir:()=>'/d',testingDir:()=>'/d/testing',
   readTesting:async()=>proof,broadcast(){},startCommand:async (data,_batch,opts)=>{
    assert.ok(saved,'queue saved before admission');calls.push({data,opts});
    if(mode==='busy')throw Error('worker busy');
    const child={id:'child-'+calls.length,intent:'testing-proof',status:'running',prIds:['p'],proofContinuation:opts.proofContinuation};
    if(mode==='accepted')target.runs.unshift(child);
    return child;
   }};
  vm.runInNewContext(source.slice(source.indexOf('const proofStarting='),source.indexOf('async function updateTestingDescription'))+'\nglobalThis.invoke=continueTestingProof;',context);
  return context.invoke;
 };
 const invoke=install(state);
 await invoke('p');assert.equal(calls.length,0,'no proof, no queue');
 proof={images:[{name:'7-after.png'}],comment:'Before: hangs. After: completes.',at:'2026-01-02T01:00:00Z'};
 spare=false;await invoke('p');assert.equal(tested.proofContinuation,undefined);assert.equal(calls.length,0);
 spare=true;await Promise.all([invoke('p'),invoke('p')]);
 assert.equal(calls.length,1);assert.equal(tested.proofContinuation.error,'worker busy');
 assert.equal(tested.proofContinuation.childRunId,undefined);
 const reloaded=JSON.parse(JSON.stringify(state)),resumed=install(reloaded);
 reloaded.runs.unshift({...last,id:'newer',finishedAt:'2026-01-03',permissions:{publish:false}});
 await resumed();assert.equal(calls.length,1,'a later nonpublishing Goal keeps the proof queued');
 reloaded.runs[0].permissions.publish=true;
 mode='unrecorded';await resumed();assert.equal(reloaded.runs[1].proofContinuation.childRunId,undefined);
 mode='accepted';await resumed();assert.equal(reloaded.runs[2].proofContinuation.childRunId,'child-3');
 assert.equal(calls[2].opts.proofContinuation.key,tested.proofContinuation.key);
 assert.deepEqual(JSON.parse(JSON.stringify(calls[2].data)),{command:'repair',target:'project',prIds:['p'],publish:true});
 await resumed();reloaded.runs[0].status='completed';await resumed();assert.equal(calls.length,3);
 reloaded.prs[0].headRefOid='moved';await resumed();assert.equal(calls.length,3);
});

test('the proof child rechecks author permission, body and head before a description-only write',async()=>{
 const pr={id:'p',number:7,repo:'o/r',state:'OPEN',headRefOid:'head'},project={id:'project'},head='head';
 const proof={images:[{name:'after.png'}],comment:'Before it hung. After it completed.',at:'2026-01-02'};
 const key=createHash('sha256').update(JSON.stringify([head,proof.at,proof.comment,proof.images])).digest('hex');
 const receipt={key,head,prId:'p',testRunId:'test',parentRunId:'parent'};
 const run={status:'running',permissions:{publish:true},proofContinuation:receipt},parent={id:'parent',action:'goal',prIds:['p'],goal:{end:{head}},permissions:{publish:true}};
 let body='Existing text',authority=true,move=false,unavailable=false,reads=0,writes=0;
 const context={enabled:()=>true,store:{state:{prs:[pr],runs:[run,parent,{id:'test',proofContinuation:receipt}]},save(){},flush:()=>true},
  shuttingDown:false,cleanDiagnostic:String,prProject:()=>project,projectAutomationHeld:()=>false,proofPublishable,parseProofReply,readFile:async()=>'',manualGitHubMessages:()=>false,heldPolicy:()=>[],
  bodyProblem:()=>'',proofRead:async()=>proof,proofKey:()=>key,localReference:()=>false,prTextProblems:()=>[],you:{},homedir:()=>'/h',
  root:'/workspace',githubMessageGuidance:()=>'',readOnlyTurn:async opts=>{assert.equal(opts.localOnly,true);return '{"evidence":"The scenario completed after the fix."}';},
  gh:async args=>{
   if(args.includes('PATCH')){writes++;assert.equal(args[3],'repos/o/r/pulls/7');body=args.at(-1).slice(5);return '{}';}
   if(unavailable&&writes)throw Error('readback interrupted');
   return JSON.stringify({data:{repository:{pullRequest:{state:'OPEN',headRefOid:move&&++reads>=2?'moved':head,body,viewerCanUpdate:authority,viewerDidAuthor:true}}}});
  },addProgress(){},updatePR(){}};
 vm.runInNewContext(source.slice(source.indexOf('async function updateTestingDescription'),source.indexOf('/* A before and after test saved for'))+'\nglobalThis.invoke=updateTestingDescription;',context);
 authority=false;await assert.rejects(context.invoke(run,{}),/author edit permission/);assert.equal(writes,0);
 authority=true;move=true;await assert.rejects(context.invoke(run,{}),/exact proof head/);assert.equal(writes,0);
 move=false;unavailable=true;await context.invoke(run,{});assert.equal(writes,1);
 assert.match(body,/^Existing text[\s\S]*The scenario completed after the fix/);assert.equal(run.status,'interrupted');
 const reloaded={...run,status:'running',proofDraft:undefined};
 context.store.state.runs=[reloaded,...context.store.state.runs];unavailable=false;
 await context.invoke(reloaded,{});assert.equal(writes,1,'a write already visible on GitHub is only reconciled');
 assert.equal(reloaded.proofResult.state,'verified');
});

test('the closure watcher finalizes a parked Goal and blocks a resume while GitHub is stale',async()=>{
 const pr={id:'p',repo:'o/r',number:7,state:'OPEN',headRefOid:'a'};
 const historical={id:'older',prIds:['p'],goal:{end:{kind:'rfr',head:'a'}},status:'completed'};
 const parked={id:'parked',prIds:['p'],goal:{end:{kind:'blocked',head:'a'}},status:'interrupted',resumeGoal:true};
 let now=Date.parse('2026-01-02'),response=null,starts=0,reads=0,landings=0;
 const Clock=class extends Date{constructor(){super(now);}static now(){return now;}};
 const context={enabled:()=>true,Date:Clock,shuttingDown:false,processes:new Map(),EXECUTION_POLL_MS:60000,backgroundReads:()=>1,
  store:{state:{projects:[],runs:[parked,historical],prs:[pr]},save(){}},quotaRunProjects:()=>[],
  gh:async()=>{reads++;if(!response)throw Error('GitHub unavailable');return JSON.stringify(response);},
  startCommand:async()=>{starts++;},updatePR:(p,next,extra)=>Object.assign(p,next,extra),
  cleanDiagnostic:String,broadcast(){},finalizeGoalReport(){},addProgress(){},canCelebrate:(_old,next)=>next.state==='MERGED',
  recordLanding:(_pr,opts)=>{assert.equal(opts.deferAssignment,true);landings++;}};
 vm.runInNewContext(source.slice(source.indexOf('const closureReads='),source.indexOf('setTimeout(() => { void resumeGoals();'))+
  '\nglobalThis.invoke={watchGoalClosures,resumeGoals};',context);
 await context.invoke.watchGoalClosures();assert.match(pr.error,/status is stale/);
 await context.invoke.resumeGoals();assert.equal(starts,0);assert.equal(reads,1);assert.equal(parked.resumeGoal,true);
 now+=60001;response={state:'MERGED',headRefOid:'b',mergedAt:'2026-01-02',updatedAt:'2026-01-02'};
 await context.invoke.watchGoalClosures();await context.invoke.resumeGoals();
 assert.equal(starts,0);assert.equal(pr.state,'MERGED');assert.equal(pr.error,null);assert.equal(landings,1);
 assert.equal(parked.goal.end.kind,'merged');assert.equal(parked.goal.end.head,'b');
 assert.equal(parked.resumeGoal,undefined);assert.equal(parked.status,'completed');
 assert.equal(historical.goal.end.kind,'rfr');
});

test('a Goal that named the PR it waits on carries on with that reason once it lands',async()=>{
 const pr={id:'p',number:7,repo:'o/r',state:'OPEN',headRefOid:'head',baseRefName:'v1'};
 const last={id:'old',kind:'command',action:'goal',status:'completed',finishedAt:'2026-01-01',prIds:['p'],scope:['o/r'],permissions:{publish:true},goal:{end:{kind:'blocked',owner:'upstream',head:'head',reason:"Copy #8's final reporter here once #8 merges."}}};
 const calls=[];let merged=false;
 const context={enabled:()=>true,preparedPrerequisite,prerequisiteSignature,store:{state:{prs:[pr],projects:[{id:'project',repo:'o/r'}],runs:[last]},save(){}},shuttingDown:false,CARRY_DAY:864e5,CARRY_MAX:3,SANDBOX_BLOCK:/sandbox/,dependencyLanded,hostPublicationBlocked,signerMissing,savedRepairCommit,dependencies:(r,p)=>[...r.matchAll(/#(\d+)/g)].map(m=>+m[1]).filter((n,i,a)=>n!==p.number&&a.indexOf(n)===i),
  gh:async args=>JSON.stringify(args[0]==='pr'?pr:args[1].includes('/pulls/')?{merged_at:merged?'today':null,merge_commit_sha:'fix'}:{status:'ahead'}),startCommand:async data=>{calls.push(data);return {id:'new'};},broadcast(){},event(){}};
 vm.runInNewContext(source.slice(source.indexOf('async function carryOnGoals('),source.indexOf('setInterval(() => { void carryOnGoals();'))+'\nglobalThis.invoke=carryOnGoals;',Object.assign(context,{preparationRecovery}));
 await context.invoke();assert.equal(calls.length,0,'#8 is still open');
 merged=true;await context.invoke();assert.equal(calls.length,1);assert.match(calls[0].continuationMessage,/#8 has landed\. The previous Repair stopped waiting on #8: Copy #8's final reporter/);
});

test('saved polling continuation resumes the same run once with unchanged permissions',async()=>{
 const run={id:'r',resumeGoal:true,status:'interrupted',action:'goal',prIds:['p'],scope:['o/r'],permissions:{publish:false,merge:false,markReady:false,fullAccess:false},direction:'Original scope',standing:'maintainer'};
 const calls=[],context={enabled:()=>true,quotaRunProjects:()=>[{id:'project'}],store:{state:{runs:[run],prs:[{id:'p',state:'OPEN'}],projects:[{id:'project',repo:'o/r'}]},save(){}},shuttingDown:false,verifyGoalClosure:async()=>true,
  startCommand:async data=>{calls.push(data);run.status='running';run.resumeGoal=undefined;},broadcast(){}};
 vm.runInNewContext(source.slice(source.indexOf('async function resumeGoals('),source.indexOf('setTimeout(() => { void resumeGoals();'))+'\nglobalThis.invoke=resumeGoals;',Object.assign(context,{preparationRecovery}));
 await context.invoke();await context.invoke();assert.equal(calls.length,1);
 const next=calls[0];assert.equal(next.continueGoal,'r');assert.deepEqual(Array.from(next.prIds),['p']);assert.equal(next.publish,false);assert.equal(next.merge,false);assert.equal(next.direction,'Original scope');
});

test('a persisted approval wait spends no turns until GitHub reports a tracked run transitioning',async()=>{
 const {workflowApprovalChanged}=await import('../lib/goal.js');
 const {qualificationState}=await import('../lib/qualification-runs.js');
 const head='a'.repeat(40),pr={id:'pr',number:7,repo:'o/r',state:'OPEN',headRefOid:head};
 const permissions={publish:false,merge:false,markReady:false,fullAccess:false};
 const saved={id:'launch',action:'launch',status:'completed',scope:['o/r'],prIds:[pr.id],permissions,direction:'Original scope',
  goal:{approvalWait:{head,runIds:[11,22]}},prNext:{7:{next:'wait-maintainer',outcome:'upstream'}}};
 const run=JSON.parse(JSON.stringify(saved)),calls=[],messages=[];
 let now=1_000_000,rows=null,paused=false,readCount=0,busy=true,qualification=null;
 const clock=class extends Date{static now(){return now;}};
 const seen=(id,status,conclusion,head_sha=head)=>({id,status,conclusion,head_sha});
 const state={runs:[run],prs:[pr],projects:[{id:'project',repo:'o/r',draftExitOptIn:true}]};
 const context={enabled:()=>true,Date:clock,GOAL_POLL_MS:120_000,store:{state,save(){}},supersededGoal:()=>false,devDraining:()=>false,backgroundReads:()=>1,shuttingDown:false,
  quotaRunProjects:()=>[],prProject:()=>state.projects[0],projectAutomationHeld:()=>paused,workflowApprovalChanged,qualificationState,
  readQualificationRuns:async({entry})=>(entry.qualification=qualification),
  verifyGoalClosure:async()=>true,fetchPR:async()=>({...pr}),updatePR:Object.assign,cleanDiagnostic:String,broadcast(){},addProgress:(_r,_s,msg)=>messages.push(msg),
  gh:async()=>{readCount++;if(!rows)throw Error('API unavailable');return JSON.stringify([{workflow_runs:rows}]);},
  startCommand:async data=>{calls.push(data);if(busy)throw Object.assign(Error('busy'),{busy:true});run.status='running';delete run.resumeGoal;}};
 vm.runInNewContext(source.slice(source.indexOf('async function resumeGoals('),source.indexOf('setTimeout(() => { void resumeGoals();'))+'\nglobalThis.invoke=resumeGoals;',context);
 const tick=async()=>{now+=120_000;await context.invoke();};
 await tick();
 assert.equal(calls.length,0,'API failure retains the wait');
 rows=[seen(11,'completed','action_required'),seen(99,'completed','success'),seen(22,'queued',null,'old-head')];
 await tick();
 assert.equal(calls.length,0,'unchanged, untracked, and stale results do not wake the Goal');
 rows=[seen(11,'queued',null),seen(22,'completed','action_required')];
 paused=true;await tick();assert.equal(readCount,2,'the project pause is honored');
 paused=false;state.runs.unshift({intent:'testing',status:'running',prIds:[pr.id]});
 await tick();assert.equal(readCount,2,'independent testing owns its slot until it finishes');
 state.runs.shift();
 await tick();
 assert.equal(calls.length,1);
 assert.equal(run.resumeGoal,true,'busy admission retains the same continuation');
 busy=false;await tick();await tick();
 assert.equal(calls.length,2);
 assert.equal(messages.length,1);
 for(const next of calls){
  assert.equal(next.continueGoal,saved.id);
  assert.equal(next.direction,saved.direction);
  for(const [key,value] of Object.entries(permissions))assert.equal(next[key],value);
 }
 assert.equal(run.prNext[7].next,'wait-review');

 Object.assign(run,JSON.parse(JSON.stringify(saved)));
 run.goal.approvalWait.markReady=true;
 run.permissions.publish=true;
 rows=null;
 qualification={runs:[{repo:'fork/r',id:55,status:'in_progress'}]};
 await tick();assert.equal(calls.length,2,'pending fork proof leaves the Goal parked');
 qualification.runs[0]={...qualification.runs[0],status:'completed',conclusion:'success'};
 await tick();assert.equal(calls.length,3,'verified fork proof resumes the original Goal even if upstream Actions is unreadable');
 assert.equal(run.goal.approvalWait.released,'qualification');
 assert.equal(calls.at(-1).continueGoal,saved.id);
 assert.equal(calls.at(-1).publish,true);
 assert.equal(calls.at(-1).markReady,true,'the Launch draft-exit permission is saved separately');
 run.status='completed';run.resumeGoal=true;state.projects[0].draftExitOptIn=false;
 await tick();
 assert.equal(calls.at(-1).markReady,false,'live project policy can withdraw draft exit');
});


test('a busy agent slot retains the saved polling continuation for the next attempt',async()=>{
 const run={id:'r',resumeGoal:true,status:'interrupted',action:'goal',prIds:['p'],scope:['o/r']};
 const context={enabled:()=>true,quotaRunProjects:()=>[{id:'project'}],store:{state:{runs:[run],prs:[{id:'p',state:'OPEN'}],projects:[{id:'project',repo:'o/r'}]},save(){}},shuttingDown:false,verifyGoalClosure:async()=>true,
  startCommand:async()=>{throw Object.assign(new Error('slots busy'),{busy:true});},broadcast(){}};
 vm.runInNewContext(source.slice(source.indexOf('async function resumeGoals('),source.indexOf('setTimeout(() => { void resumeGoals();'))+'\nglobalThis.invoke=resumeGoals;',Object.assign(context,{preparationRecovery}));
 await context.invoke();assert.equal(run.resumeGoal,true);assert.equal(run.status,'interrupted');
});

test('automatic continuation preserves an explicit project pause after a quota reset',async()=>{
 const run={id:'r',resumeGoal:true,status:'interrupted',action:'goal',scope:['pytorch/pytorch'],quotaHold:{until:'2026-12-01T00:00:00Z'}};
 let calls=0;
 const context={enabled:()=>true,quotaRunProjects:()=>[{id:'pytorch--pytorch'}],store:{state:{runs:[run],projects:[],monitor:{pausedProjects:['pytorch--pytorch']}},save(){}},shuttingDown:false,startCommand:async()=>{calls++;},broadcast(){}};
 vm.runInNewContext(source.slice(source.indexOf('async function resumeGoals('),source.indexOf('setTimeout(() => { void resumeGoals();'))+'\nglobalThis.invoke=resumeGoals;',Object.assign(context,{preparationRecovery}));
 await context.invoke();assert.equal(calls,0);assert.equal(run.resumeGoal,true);
});

test('a tooling stop from a missing signing key waits on the user, while other tooling stops carry on once',async()=>{
 const pr={id:'p',number:7,repo:'o/r',state:'OPEN',headRefOid:'head',mergeable:'CONFLICTING'};
 const permissions={publish:true,merge:false,markReady:false,fullAccess:true};
 const last={id:'old',agent:'perplexity',kind:'command',action:'goal',status:'completed',finishedAt:new Date().toISOString(),prIds:['p'],scope:['o/r'],permissions,
  prNext:{7:{outcome:'tooling',next:'wait-review',owner:'you',reason:'Warp Speed could not publish the saved repair. error: gpg failed to sign the data:'}},
  goal:{end:{kind:'blocked',head:'head',owner:'you',reason:'Warp Speed could not publish the saved repair. error: gpg failed to sign the data:'}}};
 const state={prs:[pr],projects:[{id:'project',repo:'o/r'}],runs:[last],monitor:{}};
 const calls=[];
 const context={enabled:()=>true,preparedPrerequisite,prerequisiteSignature,store:{state,save(){}},shuttingDown:false,CARRY_DAY:864e5,CARRY_MAX:3,SANDBOX_BLOCK:/sandbox/,dependencies,
  hostPublicationBlocked,signerMissing,savedRepairCommit,savedPublicationHold,savedReviewNeedsRepair,legacyPublicationVerification,publicationHookBlocker,incompleteAdvisor,
  startCommand:async data=>{calls.push(data);const run={...last,id:'new',status:'running',carriedOn:false};state.runs.unshift(run);return run;},broadcast(){},event(){}};
 vm.runInNewContext(source.slice(source.indexOf('async function carryOnGoals('),source.indexOf('setInterval(() => { void carryOnGoals();'))+'\nglobalThis.invoke=carryOnGoals;',Object.assign(context,{preparationRecovery}));
 await context.invoke();assert.equal(calls.length,0,'no agent can sign on a host without a key');
 last.goal.end.reason=last.prNext[7].reason='pytest is not installed on this machine.';
 await context.invoke();assert.equal(calls.length,1,'a plain tooling stop still carries on once');
});
