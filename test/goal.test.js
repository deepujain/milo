// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import {readFileSync} from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {goalDecision,sameProblem,promoteNow,dependencies,dependencyComment,dependencyFrom,goalOnly,crashedOnly,caseFile,rerunTargets,exhaustedRetry,proven,gateState,pendingChecks,failedChecks,resumePrompt,e2eSplit,e2eBrief,GOAL_MAX_ROUNDS,GOAL_FIRST,untested,untestedStop} from '../lib/goal.js';
import {agentResumeCommand,NO_SLACK_MESSAGES} from '../lib/agent-runtime.js';
import {dispatchRow} from '../public/readiness.js';
import {prSignals,maintainerApprovalRequired} from '../public/pr-status.js';

const pr=(checks=[],extra={})=>({state:'OPEN',headRefOid:'abc1234def',isDraft:false,statusCheckRollup:checks,...extra});
const run=(name,conclusion,status='COMPLETED')=>({__typename:'CheckRun',name,status,conclusion,detailsUrl:`https://ci/${name}`});
const ctx=(context,state)=>({__typename:'StatusContext',context,state,targetUrl:''});
const ready={next:'wait-review',owner:'reviewer',reason:'CI is running'};

test('a human readiness handoff does not abandon authorized technical review replies',()=>{
 const green=pr([run('unit','SUCCESS')]);
 const entry={outcome:'blocked',next:'none',owner:'you',reason:'Six threads remain unanswered and the human author has not declared readiness.'};
 const openThreads={count:6,url:'https://gh/pr/1/files',items:[{title:'Preserve imported settings',url:'https://gh/thread/1'}]};
 const args={entry,pr:green,round:1,openThreads,publish:true,reviewRepliesAllowed:true};
 const d=goalDecision(args);
 assert.equal(d.resume,true,'finish independent review work before handing back the human declaration');
 assert.match(d.message,/technical review-thread replies/);
 assert.match(d.message,/https:\/\/gh\/thread\/1/);
 assert.match(d.message,/human-only readiness declaration/);
 assert.match(d.message,/Do not request reviewers, change draft state, or attest to human review/);
 const title=goalDecision({...args,pr:pr([run('unit','SUCCESS'),run('Conventional PR title',null,'IN_PROGRESS')])});
 assert.equal(title.resume,true,'a title-check wait cannot hide independent review work');
 assert.match(title.message,/Keep the current head stable/);
 assert.equal(goalDecision({...args,publish:false}).stop,'blocked','local-only scope cannot post');
 assert.equal(goalDecision({...args,reviewRepliesAllowed:false}).stop,'blocked','project communication policy remains binding');
 assert.equal(goalDecision({...args,round:2,settled:true,rounds:[{signature:d.signature,head:green.headRefOid}]}).stop,'blocked','one correction is bounded');
 assert.equal(goalDecision({...args,round:2,rounds:[{signature:d.signature,head:green.headRefOid,interrupted:true}]}).resume,true,'a restart does not consume an unfinished reply turn');
 assert.equal(goalDecision({...args,openThreads:null,settled:true}).stop,'blocked','a genuine human declaration stays with the human');
 assert.equal(goalDecision({...args,round:12,max:12}).stop,'cap');
});

test('checks still running or queued are pending; a pending status context is too',()=>{
 assert.deepEqual(pendingChecks(pr([run('lint','SUCCESS'),run('e2e',null,'IN_PROGRESS'),ctx('CodeRabbit','PENDING'),ctx('DCO','SUCCESS')])),['e2e','CodeRabbit']);
 assert.deepEqual(failedChecks(pr([run('unit','FAILURE'),ctx('DCO','ERROR'),run('lint','SUCCESS')])).map(f=>f.name),['unit','DCO']);
});

test('only CI left: Milo waits instead of resuming the agent',()=>{
 const d=goalDecision({entry:ready,pr:pr([run('e2e',null,'QUEUED')]),round:1});
 assert.equal(d.wait,true);assert.match(d.reason,/e2e on abc1234/);
});

test('a just-pushed head with no checks yet waits for CI to start, later it does not',()=>{
 assert.equal(goalDecision({entry:ready,pr:pr(),round:1,settling:true}).wait,true);
 const later=goalDecision({entry:ready,pr:pr(),round:1,settling:false});
 assert.equal(later.stop,'blocked');assert.match(later.reason,/No tests have run on abc1234/);
 const bare=goalDecision({entry:ready,pr:pr([],{readinessFacts:{head:'abc1234def',workflowFiles:0,required:[]}}),round:1,settling:true});
 assert.equal(bare.stop,'rfr','optional evidence cannot hold a repository without CI');
});

test('all green with no new review activity stops at ready for review',()=>{
 const d=goalDecision({entry:ready,pr:pr([run('unit','SUCCESS'),ctx('DCO','SUCCESS')]),round:2});
 assert.equal(d.stop,'rfr');
});

test('a failed check resumes the same conversation with only the failures',()=>{
 const d=goalDecision({entry:ready,pr:pr([run('unit','FAILURE'),run('lint','SUCCESS')]),round:1});
 assert.equal(d.resume,true);assert.match(d.message,/unit \(https:\/\/ci\/unit\)/);assert.doesNotMatch(d.message,/lint/);
});

test('a new review comment resumes the agent with that comment',()=>{
 const d=goalDecision({entry:ready,pr:pr([run('unit','SUCCESS')]),round:1,activity:[{kind:'comment',author:'reviewer1',body:'Please add a test',path:'src/a.ts',line:12,url:'https://gh/c1'}]});
 assert.equal(d.resume,true);assert.match(d.message,/Comment from @reviewer1 on src\/a.ts:12: Please add a test/);
});

test('a minor-only CodeRabbit review on a green head starts no round; it rides along with a round that is needed',()=>{
 const minor={kind:'review',state:'COMMENTED',author:'coderabbitai[bot]',body:'Outside diff range comments (1) _🟡 Minor_ | _⚡ Quick win_ **Name the env file.**',url:'https://gh/r1'};
 assert.equal(goalDecision({entry:ready,pr:pr([run('unit','SUCCESS')]),round:1,activity:[minor]}).stop,'rfr');
 const major={...minor,body:'_🟠 Major_ **Recovery command drops the key.**'};
 assert.equal(goalDecision({entry:ready,pr:pr([run('unit','SUCCESS')]),round:1,activity:[major]}).resume,true);
 const d=goalDecision({entry:ready,pr:pr([run('unit','FAILURE')]),round:1,activity:[minor]});
 assert.equal(d.resume,true);assert.doesNotMatch(d.signature,/coderabbit/);assert.match(d.message,/Minor only, so it rides along and starts nothing.*Name the env file/);
});

test('CodeRabbit review summary with no severity follows the inline comments posted with it',()=>{
 const green=pr([run('unit','SUCCESS')]),rabbit='coderabbitai[bot]';
 const summary={kind:'review',state:'COMMENTED',author:rabbit,body:'**Actionable comments posted: 1**\n\n- [ ] Fix comments',url:'https://gh/r'};
 const minorInline={kind:'comment',author:rabbit,body:'<img alt=""> Minor** · **Functional Correctness** · **Quick win** Say which file.',path:'docs/a.mdx',url:'https://gh/c1'};
 const majorInline={...minorInline,body:'_🟠 Major_ Recovery drops the key.',url:'https://gh/c2'};
 assert.equal(goalDecision({entry:ready,pr:green,round:1,activity:[minorInline,summary]}).stop,'rfr');
 assert.equal(goalDecision({entry:ready,pr:green,round:1,activity:[{...summary,body:'Actionable comments posted: 0'}]}).stop,'rfr');
 assert.equal(goalDecision({entry:ready,pr:green,round:1,activity:[minorInline,majorInline,summary]}).resume,true);
 assert.equal(goalDecision({entry:ready,pr:green,round:1,activity:[summary]}).resume,true,'a summary alone, with its comments not seen, still counts');
 const reply={kind:'comment',author:rabbit,body:'You are right that the test covers it; the remaining path still drops the key.',url:'https://gh/c3'};
 assert.equal(goalDecision({entry:ready,pr:green,round:1,activity:[minorInline,reply]}).resume,true,'a thread reply is not a summary');
});

test('a contributor-owned fix resumes right away, even while CI runs',()=>{
 const d=goalDecision({entry:{next:'retry-repair',owner:'you',reason:'lint fails on the new file'},pr:pr([run('e2e',null,'IN_PROGRESS')]),round:1});
 assert.equal(d.resume,true);assert.match(d.message,/lint fails on the new file/);
});

test('an E2E job the base never runs, failing the same way after a rerun the agent traced upstream, stops instead of looping',()=>{
 const base={state:'passed',at:'2026-10-21T20:50:00Z',url:'https://x/main',jobs:{all:['Install'],failed:[]}};
 const green=pr([run('unit','SUCCESS')],{baseRefName:'main'}),failed={state:'failed',members:[{name:'E2E PR',state:'failed'}]};
 const up={outcome:'upstream',next:'wait-review',owner:'upstream',reason:'Registry readiness failed before onboarding; #13597 is open.'};
 const sig='E2E fails only on this PR: Portable Hermes';
 const at=(rounds,entry=up)=>goalDecision({entry,pr:green,round:rounds.length+1,rounds,now:Date.parse('2026-10-21T21:00:00Z'),e2e:failed,baseE2E:base,e2eFailedJobs:['Portable Hermes']});
 assert.equal(at([]).resume,true,'the first time, the agent diagnoses it');
 const d=at([{signature:sig}]);
 assert.equal(d.stop,'blocked');assert.equal(d.owner,'upstream');assert.match(d.reason,/Portable Hermes failed the same way on .* after a rerun, and main does not run it to compare\. Registry readiness/);
 assert.deepEqual(d.dependsOn,[13597]);assert.deepEqual(d.jobs,['Portable Hermes']);
 assert.equal(at([{signature:sig}],{...up,reason:'Registry readiness failed.'}).dependsOn,undefined,'no PR named, nothing to wait on');
 assert.equal(at([{signature:sig}],{...up,outcome:'fixed'}).resume,true,'a repair the agent pushed is still checked');
 const passes={...base,jobs:{all:['Install','Portable Hermes'],failed:[]}},both=r=>goalDecision({entry:up,pr:green,round:3,rounds:r,now:Date.parse('2026-10-21T21:00:00Z'),e2e:failed,baseE2E:passes,e2eFailedJobs:['Portable Hermes']});
 assert.equal(both([{signature:sig}]).resume,true,'when the base passes the job, the agent gets a second look');
 assert.equal(both([{signature:sig},{signature:sig}]).stop,'blocked');
});

test('a change request answered by later pushes gets one reply and a re-request, then the Goal ends waiting on that reviewer',()=>{
 const cr={author:{login:'rng1995'},state:'CHANGES_REQUESTED',submittedAt:'2026-11-03T17:00:00Z',commit:{oid:'af91a28'.padEnd(40,'0')},url:'https://gh/r1'};
 const green=pr([run('unit','SUCCESS')],{number:944,repo:'NVIDIA/SkillSpector',reviewDecision:'CHANGES_REQUESTED',reviews:[cr],reviewRequests:[]});
 const d=goalDecision({entry:ready,pr:green,round:1});
 assert.equal(d.resume,true);assert.match(d.signature,/answer the change requests/);
 assert.match(d.message,/rng1995 requested changes on af91a28 \(https:\/\/gh\/r1\) and has not been asked to review again/);
 assert.match(d.message,/push nothing: post one short reply on the PR to @rng1995 in plain conversational sentences/);
 assert.match(d.message,/gh pr edit 944 -R NVIDIA\/SkillSpector --add-reviewer rng1995/);
 assert.equal(goalDecision({entry:ready,pr:green,round:2,rounds:[{signature:d.signature}]}).owner,'you','asked once; still not requested, it is handed back');
 const posted={...green,author:{login:'me'},comments:[{author:{login:'me'},createdAt:'2026-11-07T04:58:36Z',url:'https://gh/c9'}]};
 const denied=goalDecision({entry:{...ready,reason:'GitHub denied permission to request review'},pr:posted,round:2,rounds:[{signature:d.signature}]});
 assert.equal(denied.owner,'you');assert.match(denied.reason,/The reply to rng1995 is on the PR \(https:\/\/gh\/c9\), but their review was not requested again: GitHub does not let this account request reviewers here\. On the PR, click Re-request review next to rng1995/);
 const asked=goalDecision({entry:ready,pr:{...green,reviewRequests:[{login:'rng1995'}]},round:2});
 assert.equal(asked.stop,'rfr');assert.match(asked.reason,/Waiting on rng1995 to re-review/);
 assert.equal(goalDecision({entry:ready,pr:green,round:1,publish:false}).owner,'you','a Goal that may not publish posts nothing');
 assert.equal(goalDecision({entry:ready,pr:{...green,reviews:[{...cr,commit:{oid:green.headRefOid}}]},round:1}).stop,'rfr','a request on this head is not answered by a push');
});

test('E2E whose planner rejected its selectors is dispatched again with accepted inputs, not rerun or compared with the base',()=>{
 const head='abc1234def',bad={id:1,url:'https://x/runs/1',conclusion:'failure',setup:true,phases:['setup'],startedAt:'2026-11-06T10:00:00Z',selection:{jobs:['shared-e2e'],targets:[]},failedSteps:['Generate E2E target matrix']};
 const green=pr([run('unit','SUCCESS')],{baseRefName:'main',evidence:{head,dispatched:[bad]}});
 const failed={state:'failed',members:[{name:'E2E PR',state:'failed'}]},base={state:'passed',jobs:{all:['generate-matrix'],failed:[]}};
 const up={outcome:'upstream',next:'wait-review',owner:'upstream',reason:'main rejects jobs=shared-e2e'};
 const now=Date.parse('2026-11-06T12:00:00Z'),at=(rounds,p=green)=>goalDecision({entry:up,pr:p,round:rounds.length+1,rounds,now,e2e:failed,baseE2E:base,e2eFailedJobs:['generate-matrix']});
 const d=at([]);
 assert.equal(d.resume,true);assert.match(d.signature,/redispatch E2E on .*jobs=shared-e2e rejected/);
 assert.match(d.message,/failed at "Generate E2E target matrix" before it checked out the PR/);
 assert.match(d.message,/do not rerun it: a rerun repeats the rejected inputs/);
 assert.match(d.message,/leave jobs and targets empty/);assert.match(d.message,/not a repeat of the failed run/);
 assert.doesNotMatch(d.message,/Compared with the same E2E/);
 assert.equal(at([{signature:d.signature,ended:'2026-11-06T11:55:00Z'}]).wait,true,'the new dispatch gets time to show');
 const s=at([{signature:d.signature,ended:'2026-11-06T11:00:00Z'}]);
 assert.equal(s.stop,'blocked');assert.equal(s.owner,'you');assert.match(s.reason,/dispatched with jobs=shared-e2e, which its planner rejects/);
 const tested=pr([run('unit','SUCCESS')],{baseRefName:'main',evidence:{head,dispatched:[{...bad,phases:['runtime']}]}});
 assert.match(at([],tested).signature,/E2E fails only on this PR/,'a run that reached its tests is compared with the base as before');
 const empty=pr([run('unit','SUCCESS')],{baseRefName:'main',evidence:{head,dispatched:[{...bad,selection:{jobs:[],targets:[]}}]}});
 assert.doesNotMatch(at([],empty).signature||'',/redispatch/,'a setup failure on the default selection is not an input rejection');
});

test('failed E2E jobs that pass on the base go back to the agent to repair, even after it called them upstream',()=>{
 const base={state:'failed',at:'2026-10-19T20:50:00Z',url:'https://x/main',jobs:{all:['Install','MCP bridge','Perf'],failed:['Install','Perf']}};
 assert.deepEqual(e2eSplit(['Install','MCP bridge','Resume  setup'],base),{both:['Install'],passes:['MCP bridge'],unrun:['Resume  setup']});
 assert.equal(e2eSplit(['Install'],{state:'failed'}),null,'no base jobs, no split');
 const green=pr([run('unit','SUCCESS')],{baseRefName:'main'}),failed={state:'failed',members:[{name:'E2E PR',state:'failed'}]};
 const handed={outcome:'upstream',next:'wait-maintainer',owner:'maintainer',reason:'DNS and 503s.'};
 const d=goalDecision({entry:handed,pr:green,round:2,now:Date.parse('2026-10-19T21:00:00Z'),e2e:failed,baseE2E:base,e2eFailedJobs:['Install','MCP bridge']});
 assert.equal(d.resume,true);assert.match(d.message,/Pass on main .*MCP bridge/);assert.match(d.message,/Also fail on main.*Install/);assert.match(d.message,/Repair every job that does not also fail on main/);
 const all=goalDecision({entry:handed,pr:green,round:2,now:Date.parse('2026-10-19T21:00:00Z'),e2e:failed,baseE2E:base,e2eFailedJobs:['Install','Perf']});
 assert.equal(all.wait,true,'every failed job also fails on the base: wait for it');
 const brief=e2eBrief({split:e2eSplit(['Install','MCP bridge'],base),base,ref:'main',head:'f8d8e8e',failed:2});
 assert.match(brief,/MILO E2E COMPARISON: the E2E dispatched for f8d8e8e failed 2 jobs/);assert.match(brief,/Pass on main .*MCP bridge/);assert.match(brief,/Repair every job that does not also fail on main in this round/);
 assert.equal(e2eBrief({split:e2eSplit(['Install'],base),base,ref:'main',head:'f8d8e8e',failed:1}),'','nothing to repair when every job fails on the base');
});

test('E2E failing outside the PR waits for the base to pass again, reruns, and looks again if only the PR still fails',()=>{
 const now=Date.parse('2026-10-19T21:00:00Z'),green=pr([run('unit','SUCCESS')],{baseRefName:'main'}),failed={state:'failed',members:[{name:'deepagents',state:'failed'}]};
 const handed={outcome:'upstream',next:'wait-maintainer',owner:'maintainer',reason:'DNS pins and route health fail before the parser runs.'};
 const rounds=[{round:2,signature:'dispatched E2E failed: deepagents',at:'2026-10-19T20:13:00Z',ended:'2026-10-19T20:18:00Z'}];
 const red=goalDecision({entry:handed,pr:green,round:3,rounds,now,e2e:failed,baseE2E:{state:'failed',at:'2026-10-19T18:35:00Z'}});
 assert.equal(red.wait,true);assert.equal(red.long,true);assert.match(red.reason,/Waiting for E2E on main to pass again/);
 assert.equal(goalDecision({entry:handed,pr:green,round:3,rounds,now,e2e:failed,baseE2E:{state:'passed',at:'2026-10-19T19:00:00Z'}}).wait,true,'a pass from before the diagnosis is not a recovery');
 const back=goalDecision({entry:handed,pr:green,round:3,rounds,now,e2e:failed,baseE2E:{state:'passed',at:'2026-10-19T20:40:00Z',url:'https://x/main'}});
 assert.equal(back.resume,true);assert.match(back.message,/passed again \(https:\/\/x\/main\).*Rerun the failed jobs/s);
 const reran=[...rounds,{round:3,signature:back.signature,at:'2026-10-19T20:41:00Z',ended:'2026-10-19T20:45:00Z'}];
 const again=goalDecision({entry:{...handed,next:'wait-review'},pr:green,round:4,rounds:reran,now,e2e:failed,baseE2E:{state:'passed',at:'2026-10-19T20:40:00Z'}});
 assert.equal(again.resume,true);assert.match(again.message,/passes on main/);
 assert.equal(goalDecision({entry:handed,pr:green,round:3,rounds,now,e2e:failed}).stop,'blocked','without a base run to watch, the handoff stands');
});

test('a protected deployment awaiting approval stops the Goal at a project member, not a wait or a repair',()=>{
 const checks=[{__typename:'CheckRun',name:'cicd-wait-in-queue',status:'WAITING',conclusion:null},
  {__typename:'CheckRun',name:'codeowners-approval',status:'COMPLETED',conclusion:'FAILURE'},
  {__typename:'CheckRun',name:'multi-approval-bot-summary',status:'COMPLETED',conclusion:'FAILURE'},
  {__typename:'CheckRun',name:'lint',status:'COMPLETED',conclusion:'SUCCESS'}];
 const held=pr(checks,{reviewDecision:'REVIEW_REQUIRED',mergeable:'MERGEABLE'});
 assert.deepEqual(pendingChecks(held),[],'a deployment held for approval is not running');
 assert.deepEqual(failedChecks(held),[],'approval bots report the missing review, not a code failure');
 const d=goalDecision({entry:{outcome:'nothing-to-fix',next:'wait-review'},pr:held,round:1});
 assert.equal(d.stop,'blocked');assert.equal(d.owner,'maintainer');assert.match(d.reason,/cicd-wait-in-queue on abc1234 waits for a project member to approve the protected deployment/);
 assert.deepEqual(failedChecks({...held,reviewDecision:'APPROVED'}).map(c=>c.name),['codeowners-approval','multi-approval-bot-summary'],'after approval a failing approval bot is a real failure');
 const ci=prSignals(held).ci;
 assert.equal(ci.approvalRequired,true);assert.equal(ci.failed,0);assert.equal(ci.pending,0);assert.deepEqual(ci.deploymentApproval,['cicd-wait-in-queue']);
 assert.match(maintainerApprovalRequired(held).detail,/approve the protected deployment for cicd-wait-in-queue/);
});

test('work someone else owns ends the Goal as blocked with the owner',()=>{
 for(const next of ['wait-maintainer','wait-upstream','comment']){
  const d=goalDecision({entry:{next,owner:'maintainer',reason:'needs a maintainer label'},pr:pr(),round:1});
  assert.equal(d.stop,'blocked');assert.equal(d.owner,'maintainer');
 }
 assert.equal(goalDecision({entry:{outcome:'tooling',next:'retry-repair',owner:'you'},pr:pr(),round:1}).stop,'blocked');
 assert.equal(goalDecision({entry:null,pr:pr(),round:1}).stop,'blocked');
});

test('green checks on a head that now conflicts with the base resume the agent, not ready for review',()=>{
 const d=goalDecision({entry:ready,pr:pr([run('unit','SUCCESS')],{mergeable:'CONFLICTING'}),round:1});
 assert.equal(d.resume,true);assert.match(d.message,/conflicts with its base branch/);
 assert.doesNotMatch(d.message,/Review activity/);
 // Review findings that arrive with the conflict are only reported this once, so they ride along in the same round.
 const bot={kind:'comment',author:'coderabbitai[bot]',body:'Major: a stale manifest entry',path:'src/manifest.ts',line:244,url:'https://gh/c9'};
 const both=goalDecision({entry:ready,pr:pr([run('unit','SUCCESS')],{mergeable:'CONFLICTING'}),round:1,activity:[bot]});
 assert.equal(both.resume,true);assert.match(both.message,/conflicts with its base branch/);
 assert.match(both.message,/Comment from @coderabbitai\[bot\] on src\/manifest\.ts:244: Major: a stale manifest entry \(https:\/\/gh\/c9\)/);
 assert.match(both.message,/challenged once on its thread with evidence/);
 assert.equal(both.signature,'merge conflict with the base, coderabbitai[bot]:comment');
 assert.equal(goalDecision({entry:ready,pr:pr([run('unit','SUCCESS')],{mergeable:'UNKNOWN'}),round:1}).wait,true);
 assert.equal(goalDecision({entry:ready,pr:pr([run('unit','SUCCESS')],{mergeable:'MERGEABLE'}),round:1}).stop,'rfr');
});

test('a merged or closed PR ends the Goal',()=>{
 assert.equal(goalDecision({entry:ready,pr:pr([],{state:'MERGED'}),round:1}).stop,'merged');
});

test('the round cap stops the Goal; a failure that repeats goes back to the agent',()=>{
 const entry={next:'retry-repair',owner:'you',reason:'unit fails'};
 assert.equal(goalDecision({entry,pr:pr(),round:GOAL_MAX_ROUNDS}).stop,'cap');
 const busy=goalDecision({entry,pr:pr([run('images',null,'IN_PROGRESS')]),round:GOAL_MAX_ROUNDS});
 assert.equal(busy.wait,true,'the cap stops new rounds, not the wait for the last push');assert.match(busy.reason,/Round limit reached; waiting for images on abc1234/);
 assert.equal(goalDecision({entry:ready,pr:pr([run('images','SUCCESS')]),round:GOAL_MAX_ROUNDS}).stop,'rfr','once those results are green the PR is ready, not capped');
 const rounds=[{signature:'other'},{signature:'unit fails'},{signature:'unit fails'},{signature:'unit fails'}];
 assert.equal(goalDecision({entry,pr:pr(),round:5,rounds}).resume,true);
});

test('a push GitHub has not shown on the PR yet is waited for, not answered with the old head\'s failures',()=>{
 const entry={outcome:'nothing-to-fix',next:'wait-review',owner:'reviewer'},old=pr([run('unit','FAILURE')],{headRefOid:'302a60a1111'});
 const d=goalDecision({entry,pr:old,round:4,pushed:'af352da2222'});
 assert.equal(d.wait,true);assert.match(d.reason,/pushed head af352da on the PR \(it still shows 302a60a\)/);
 assert.equal(goalDecision({entry,pr:old,round:4,pushed:'302a60a1111'}).resume,true,'once they agree, the failure goes back to the agent');
 assert.equal(goalDecision({entry,pr:old,round:4,pushed:''}).resume,true,'an unreadable branch does not block the Goal');
 const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
 assert.match(server,/pushed:await branchHead\(pr,run\.goal\)/);
});

test('only the draft state left stops as ready except draft',()=>{
 assert.equal(goalDecision({entry:{next:'mark-ready',owner:'you'},pr:pr([run('unit','SUCCESS')],{isDraft:true}),round:1}).stop,'draft');
});

test('a review gate the agent re-ran is waited for until a result newer than its round is in',()=>{
 const now=Date.parse('2026-10-20T16:01:00Z'),green=pr([run('unit','SUCCESS')]);
 const entry={outcome:'upstream',next:'wait-review',owner:'reviewer',reason:'Advisor re-evaluation 39453466295 is running for unchanged commit 5193141.'};
 const rounds=[{round:1,head:'abc1234def',signature:'Advisor after CI',at:'2026-10-20T15:58:37Z',ended:'2026-10-20T16:00:21Z'}];
 const gate=at=>[{name:'PR Advisor after CI PR #1 abc1234',status:'completed',conclusion:'failure',url:'https://gh/run/7',updatedAt:at,blockers:{count:1,areas:['security'],e2e:{count:0,areas:[]}}}];
 const old=goalDecision({entry,pr:green,round:2,rounds,now,gates:gate('2026-10-20T15:30:00Z')});
 assert.equal(old.wait,true);assert.match(old.reason,/Waiting for the rerun of PR Advisor after CI on abc1234/);
 const again=goalDecision({entry,pr:green,round:2,rounds,now,gates:gate('2026-10-20T16:20:00Z')});
 assert.equal(again.resume,true,'a gate failing again after the challenge is repaired, not handed back');
 assert.match(again.message,/still fails on abc1234: PR Advisor after CI: 1 blocking finding \(security\).*Do not challenge it again\. Repair each finding/s);
 const twice=[...rounds,{round:2,signature:again.signature},{round:3,signature:again.signature}];
 assert.equal(goalDecision({entry,pr:green,round:4,rounds:twice,now,gates:gate('2026-10-20T16:20:00Z')}).resume,true,'the same gate failing again is repaired again');
 const later=goalDecision({entry,pr:green,round:2,rounds,now:Date.parse('2026-10-20T16:31:00Z'),gates:gate('2026-10-20T15:30:00Z')});
 assert.equal(later.stop,'blocked','a rerun that never starts is not waited on for hours');
 assert.equal(later.owner,'reviewer');assert.match(later.reason,/No rerun of PR Advisor after CI started on abc1234 within 30 minutes of your round\. Advisor re-evaluation/);
});

test('the resume prompt says the round and tells the agent not to poll CI',()=>{
 const p=resumePrompt({round:2,message:'CI and review results since your last round:'});
 assert.match(p,/round 2 of 12/);assert.match(p,/do not poll or sleep/);assert.match(p,/milo-prs/);
});

test('a hand-back given while the head is still evaluated waits for the results, and a gate that then fails resumes the agent',()=>{
 const now=Date.parse('2026-10-20T14:24:00Z');
 const handed={outcome:'blocked',next:'wait-review',owner:'reviewer',reason:'Current CI, images and automated re-review remain running.'};
 const running=goalDecision({entry:handed,pr:pr([run('unit','SUCCESS'),run('images',null,'IN_PROGRESS')]),round:2,now});
 assert.equal(running.wait,true);assert.equal(running.verdict,true);assert.match(running.reason,/Waiting for images on abc1234/);
 const advisor=[{name:'PR Advisor after CI PR #1 abc1234',status:'in_progress',url:'https://gh/run/7'}];
 assert.equal(goalDecision({entry:handed,pr:pr([run('unit','SUCCESS')]),round:2,now,gates:advisor}).verdict,true,'a running review gate is waited for too');
 const failedAdvisor=[{name:'PR Advisor after CI PR #1 abc1234',status:'completed',conclusion:'failure',url:'https://gh/run/7',blockers:{count:1,areas:['security'],e2e:{count:0,areas:[]}}}];
 const after=goalDecision({entry:handed,pr:pr([run('unit','SUCCESS')]),round:2,now,gates:failedAdvisor,settled:true});
 assert.equal(after.resume,true,'the Advisor failure goes back to the agent');assert.match(after.message,/PR Advisor/);
 const over=goalDecision({entry:handed,pr:pr([run('unit','SUCCESS')]),round:2,now,gates:failedAdvisor});
 assert.equal(over.resume,true,'a hand-back over a failed gate whose results are in goes back to the agent');
 assert.match(over.signature,/^Overruled hand-back on abc1234: PR Advisor/);assert.match(over.message,/Read every failed job's log and every blocking finding's report/);
 assert.equal(goalDecision({entry:handed,pr:pr([run('unit','SUCCESS')]),round:3,rounds:[{round:2,signature:over.signature}],now,gates:failedAdvisor}).stop,'blocked','the same hand-back again on that head stands');
 assert.equal(goalDecision({entry:handed,pr:pr([run('unit','SUCCESS')]),round:2,now}).stop,'rfr','a wait-review hand-back with nothing failing goes on to Approval');
 assert.equal(goalDecision({entry:{...handed,next:'wait-maintainer'},pr:pr([run('unit','SUCCESS')]),round:2,now}).stop,'blocked','a hand-back to a maintainer stands');
 const disputed={outcome:'blocked',next:'wait-review',owner:'maintainer',reason:'Unchanged Advisor false positive needs a maintainer disposition.'};
 assert.equal(goalDecision({entry:disputed,pr:pr([run('unit','SUCCESS')]),round:2,now,gates:failedAdvisor}).resume,true,'the first dispute of a finding is sent back once');
 const again=goalDecision({entry:disputed,pr:pr([run('unit','SUCCESS')]),round:2,now,gates:failedAdvisor,past:[{head:'fff9999aaaa',signature:over.signature.replace('abc1234','fff9999')}]});
 assert.equal(again.stop,'blocked','sent back over the same finding on an earlier head or Goal, the dispute goes to the maintainer');
 assert.equal(again.owner,'maintainer');assert.equal(again.reason,disputed.reason);assert.equal(again.reviewGate,failedAdvisor[0].url);
 assert.equal(goalDecision({entry:{...disputed,owner:'reviewer'},pr:pr([run('unit','SUCCESS')]),round:2,now,gates:failedAdvisor,past:[{head:'fff9999aaaa',signature:over.signature}]}).resume,true,'a hand-back that asks no maintainer is still overruled on a new head');
 assert.equal(goalDecision({entry:disputed,pr:pr([run('unit','FAILURE')]),round:2,now,gates:failedAdvisor,past:[{head:'fff9999aaaa',signature:over.signature}]}).resume,true,'a failing CI check is still the agent\'s to fix');
 const runners={outcome:'blocked',next:'wait-maintainer',owner:'maintainer',reason:'HTTP 403 listing repository runners prevents verifying an approved WSL execution environment; repository policy requires stopping until access is corrected.'};
 const wsl=goalDecision({entry:runners,pr:pr([run('commit-lint','CANCELLED')]),round:4,now,gates:failedAdvisor});
 assert.equal(wsl.resume,true,'a 403 on an admin-only read over valid findings is not a reason to stop');
 assert.match(wsl.message,/commit-lint/);assert.match(wsl.message,/runs-on labels.*runner_name/s);assert.match(wsl.message,/Rerun a cancelled or infrastructure-failed job once/);
 assert.notEqual(goalDecision({entry:{...runners,outcome:'tooling'},pr:pr([run('commit-lint','CANCELLED')]),round:4,now,gates:failedAdvisor}).stop,'blocked','what this machine cannot run does not stop the Goal; CI decides');
 assert.equal(goalDecision({entry:{...handed,outcome:'tooling'},pr:pr([run('unit','SUCCESS'),run('images',null,'IN_PROGRESS')]),round:2,now}).wait,true,'with CI still running, the Goal waits for it instead of stopping');
 assert.equal(goalDecision({entry:{...handed,outcome:'tooling',next:'none'},pr:pr([run('unit','SUCCESS')]),round:2,now}).stop,'rfr','with CI green, a local tooling gap goes on to ready');
 assert.equal(GOAL_MAX_ROUNDS,12);
 const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
 assert.match(server,/settled:Boolean\(run\.goal\.settled\),pushed:/);assert.match(server,/if\(d\.verdict\)run\.goal\.settled=true;/);
 assert.match(server,/run\.goal\.round\+\+;run\.goal\.state='working';delete run\.goal\.settled;/,'each agent round gives a new hand-back');
});

test('a rerun queued before a wait-review hand-back is waited for, and a green draft then leaves draft instead of stopping',()=>{
 const now=Date.parse('2026-10-23T10:56:00Z');
 const handed={outcome:'local',next:'wait-review',owner:'reviewer',reason:'Infrastructure image-pull failure retried once; unchanged head awaits the result.'};
 assert.match(goalDecision({entry:handed,pr:pr([run('unit','SUCCESS')],{isDraft:true}),round:5,now,settling:true,markReady:true}).reason,/Waiting for the rerun to show on abc1234/);
 const conflict=goalDecision({entry:handed,pr:pr([run('unit','SUCCESS')],{mergeable:'CONFLICTING'}),round:1,now,settling:true,publish:true});
 assert.equal(conflict.resume,true);
 assert.match(conflict.signature,/merge conflict/);
 assert.equal(goalDecision({entry:{...handed,outcome:'nothing-to-fix'},pr:pr([run('unit','SUCCESS')],{isDraft:true}),round:5,now,markReady:true}).promote,true);
 assert.equal(goalDecision({entry:{...handed,outcome:'blocked'},pr:pr([run('unit','SUCCESS')],{isDraft:true}),round:5,now,markReady:true}).promote,true);
 const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
 assert.match(server,/if\(!publication&&!prerequisite\)await settleLocalClaim\(run,pr\);\n  const waitingOn=publication\?null:await openDependency\(pr\);\n[\s\S]*?\n  let d=publication\?savedPublicationDecision/,'a local claim is checked against the worktrees before each decision');
 assert.match(server,/t\.ahead===0&&!t\.dirty\)\)return;\n  run\.prNext\[pr\.number\]=\{\.\.\.entry,outcome:'nothing-to-fix',reported:'local'\}/);
 assert.match(server,/atReview = !candidate&&!publicationEnd&&last\?\.goal\?\.end\?\.kind === 'blocked' && handed\?\.next === 'wait-review'/m,'a Goal that ended on such a hand-back is carried on');
 const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
 assert.match(app,/if\(worktree&&worktree\.ahead===0&&!worktree\.dirty\)return false;/,'Live does not say fixed locally when the worktree is on the pushed head');
 assert.match(app,/if\(keptLocal\(last,pr,worktree\)\)\{/);
});

test('CI failing the same way on other open PRs is tied to its fix instead of repaired or rerun',()=>{
 const name='PR build and direct managed startup (OpenClaw, amd64)';
 const p=pr([run(name,'FAILURE'),run('unit','SUCCESS')]),entry={outcome:'pushed',next:'wait-review',reason:'Fixed the finding.'};
 const shared={checks:{[name]:[13651,13662]},dep:null};
 const find=goalDecision({entry,pr:p,round:2,shared});
 assert.equal(find.resume,true);assert.match(find.signature,/^Shared failure on abc1234: /);
 assert.match(find.message,/fail the same way right now on other open PRs \(#13651, #13662\)/);assert.match(find.message,/name it as #N/);
 assert.match(find.message,/merge base with the base branch\. If it passes there, this PR causes it[^.]*: fix it here/,'a shared look is checked against the base before the code is left alone');
 const found=goalDecision({entry:{outcome:'upstream',next:'wait-upstream',reason:'Fixed by open #13681.'},pr:p,round:3,rounds:[{signature:find.signature}],shared});
 assert.equal(found.stop,'blocked');assert.deepEqual(found.dependsOn,[13681]);assert.equal(found.ci,true);
 const reused=goalDecision({entry,pr:p,round:2,shared:{...shared,dep:{numbers:[13681],from:13662}}});
 assert.equal(reused.stop,'blocked');assert.deepEqual(reused.dependsOn,[13681]);assert.deepEqual(reused.jobs,[name]);assert.match(reused.reason,/found for #13662/);
 const once=goalDecision({entry,pr:p,round:2,shared:{checks:{[name]:[13651]},dep:null}});
 assert.notEqual(once.signature,find.signature,'one other PR failing the same check is not enough');
 const mixed=goalDecision({entry,pr:pr([run(name,'FAILURE'),run('lint','FAILURE')]),round:2,shared:{checks:{[name]:[13651,13662],lint:[]},dep:null}});
 assert.match(mixed.message,/Also failing right now on other open PRs, so outside this PR; do not repair or rerun them: PR build/);
 const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
 assert.match(server,/first&&!spec\.direction&&!continuationMessage\?goalDirect\(first\)\|\|await goalShared\(first\):null;/);
 assert.match(server,/dependencyComment\(\{ jobs: d\.jobs, head: pr\.headRefOid, open, ci: d\.ci \}\)/,'a shared outage names its fix once on the PR');
});

test('a review gate repair sweeps the whole change against the gate before its one push',()=>{
 const gates=[{name:'PR Review Advisor',conclusion:'failure',status:'completed',blockers:{count:2},updatedAt:new Date().toISOString()}];
 const d=goalDecision({entry:{outcome:'pushed',next:'wait-review'},pr:pr([run('unit','SUCCESS')]),round:2,gates});
 assert.match(d.message,/fix every instance of each finding's kind across the whole change/);
});

test('an inherited failure whose cause digest changes every attempt is rerun at most twice on one head',()=>{
 // The audit's key is stable; the aggregate job that depends on it gets a new key on every attempt.
 const failing=(n,head='abc1234def')=>({headRefOid:head,goalFailures:{head,items:[{id:'42',name:'reviewed-npm-audit',key:'audit'},{id:'42',name:'checks',key:`checks-${n}`}]}});
 const target={id:'42',name:'reviewed-npm-audit'};
 const tried=n=>({signature:'rerun failed jobs on abc1234: reviewed-npm-audit',head:'abc1234def',retryKeys:['audit',`checks-${n}`],by:'milo'});
 assert.equal(exhaustedRetry(failing(1),target,[]),false);
 assert.equal(exhaustedRetry(failing(2),target,[tried(1)]),false,'a changed key earns one more attempt');
 assert.equal(exhaustedRetry(failing(3),target,[tried(1),tried(2)]),true,'the third attempt on the head is not started');
 assert.equal(exhaustedRetry(failing(3,'fff0000aaa'),target,[tried(1),tried(2)]),false,'a new head starts a new budget');
});

test('E2E failing only in jobs tied to an open fix elsewhere stops the Goal without a rerun or an agent round',()=>{
 const job='Portable Hermes finalization (Podman 5.7, NVIDIA GPU)',e2e={state:'failed',members:[{name:job,state:'failed'}]};
 const entry={outcome:'upstream',next:'wait-review',owner:'upstream',reason:'Same crun failure.'};
 const waitingOn={head:'abc1234def',numbers:[13643],jobs:[job]};
 const d=goalDecision({entry,pr:pr([run('unit','SUCCESS')]),round:2,e2e,waitingOn});
 assert.equal(d.stop,'blocked');assert.deepEqual(d.dependsOn,[13643]);assert.match(d.reason,/waits on #13643, which is still open/);
 assert.notEqual(goalDecision({entry,pr:pr([run('unit','SUCCESS')]),round:2,e2e:{state:'failed',members:[{name:job,state:'failed'},{name:'other',state:'failed'}]},waitingOn}).reason,d.reason,'a job the fix does not cover is still worked on');
 assert.notEqual(goalDecision({entry,pr:pr([run('unit','SUCCESS')]),round:2,e2e,waitingOn:{...waitingOn,head:'fff0000'}}).reason,d.reason,'a new head is evaluated again');
 const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
 assert.match(server,/const waitingOn=publication\?null:await openDependency\(pr\);\n[\s\S]*?\n  let d=publication\?savedPublicationDecision[^\n]+:metadata\|\|goalDecision\(\{[^\n]*rabbitChallenge:Boolean\(prProject\(pr\)\?\.rabbitChallenge\),waitingOn,shared,/);
 assert.match(server,/atReview = [^\n]*!\['tooling', 'upstream'\]\.includes\(handed\.outcome\) && !dep && !last\.goal\.end\.dependsOn\?\.length/,'a Goal waiting on a fix elsewhere is not carried on before it closes');
});

test('a Goal stopped only because nothing tested its head is not carried on into another repair Goal',()=>{
 const bare={headRefOid:'e27fd6a1aa15',statusCheckRollup:[],labels:[]};
 const stop=untested(bare);
 assert.ok(stop,'a head with unknown CI requirements is not ready');
 assert.equal(untestedStop({kind:stop.stop,reason:stop.reason}),true);
 assert.equal(untestedStop({kind:'blocked',reason:untested({...bare,labels:[{name:'needs-ok-to-test'}]}).reason}),true,'waiting for /ok-to-test is the same stop');
 assert.equal(untestedStop({kind:'blocked',reason:'Review findings remain on e27fd6a.'}),false);
 assert.equal(untestedStop({kind:'rfr',reason:'No tests have run on e27fd6a.'}),false);
 const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
 assert.match(server,/atReview = [^\n]*last\.permissions\?\.publish && !untestedStop\(last\.goal\.end\) &&/,'the review carry-on skips a stop only a test run can clear');
});

test('Codex resumes the same session with the sandbox as config, not -s, -C or --add-dir',()=>{
 const c=agentResumeCommand({agent:'codex',threadId:'t-1',cwd:'/w',dirs:['/w/repo'],gitDirs:['/w/repo/.git'],prompt:'go'});
 assert.deepEqual(c.args.slice(0,4),['exec','resume','--ignore-user-config','--json']);
 assert.ok(c.args.includes('sandbox_mode="workspace-write"'));
 assert.ok(c.args.includes('sandbox_workspace_write.writable_roots=["/w/repo","/w/repo/.git"]'));
 assert.ok(!c.args.some(a=>['-s','-C','--add-dir'].includes(a)));
 assert.deepEqual(c.args.slice(-2),['t-1','-']);assert.equal(c.input,'go');assert.equal(c.cwd,'/w');
 const full=agentResumeCommand({agent:'codex',threadId:'t-1',fullAccess:true,cwd:'/w',dirs:['/w/repo'],prompt:'go'});
 assert.ok(full.args.includes('sandbox_mode="danger-full-access"'));assert.ok(!full.args.some(a=>a.startsWith('sandbox_workspace_write.writable_roots')));
});

test('Cursor resumes the same chat',()=>{
 const c=agentResumeCommand({agent:'cursor',threadId:'chat-9',cwd:'/w',prompt:'go'});
 assert.deepEqual(c.args.slice(-3),['--resume','chat-9',`${NO_SLACK_MESSAGES}\n\ngo`]);assert.ok(c.args.includes('--force'));
});

test('a Goal run exits at ready for review or names why not, and says when it waits on GitHub',async()=>{
 const {journeySteps,goalBand}=await import('../public/run-progress.js');
 const base={action:'goal',progress:[{stage:'checks',text:'Waiting'}]};
 const waiting={...base,status:'running',goal:{round:2,max:5,state:'waiting',waitingFor:'Waiting for e2e on abc1234'}};
 assert.equal(journeySteps(waiting).at(-1).label,'Ready for review');
 assert.equal(journeySteps(waiting).find(s=>s.id==='checks').note,'Waiting on GitHub');
 assert.deepEqual(goalBand(waiting),{round:2,max:5,text:'Round 2 of 5',waiting:'Waiting for e2e on abc1234'});
 const blocked=journeySteps({...base,status:'completed',goal:{round:3,state:'done',end:{kind:'blocked'}}}).at(-1);
 assert.equal(blocked.label,'Blocked');assert.equal(blocked.state,'blocked');
 assert.equal(journeySteps({...base,status:'completed',goal:{end:{kind:'rfr'}}}).at(-1).state,'finished');
 assert.equal(goalBand({action:'repair'}),null);
});

test('a repair reports its proof per PR, and unknown steps or states are dropped',async()=>{
 const {parsePrNext}=await import('../public/live-journey.js');
 const out='```milo-prs\n[{"number":7,"next":"wait-review","owner":"reviewer","reason":"ok","proof":[{"step":"reproduce","state":"passed","detail":"double-wrapped capsule gives two blocks on base"},{"step":"fixed","state":"passed","detail":"one block on head"},{"step":"guess","state":"passed"},{"step":"fixed","state":"probably"}]}]\n```';
 assert.deepEqual(parsePrNext(out,[7])[7].proof,[{step:'reproduce',state:'passed',detail:'double-wrapped capsule gives two blocks on base'},{step:'fixed',state:'passed',detail:'one block on head'}]);
});

test('a changelog rule comes only from a project that asks for one',async()=>{
 const {policyLabels}=await import('../lib/policy.js');
 assert.ok(policyLabels('Add a concise `CHANGELOG.md` entry under Unreleased.').some(p=>p.id==='changelog'));
 assert.ok(!policyLabels('Do not add broad docs/changelog churn for internal-only fixes.').some(p=>p.id==='changelog'));
});

test('a review gate after CI is waited for, and its blocking findings resume the agent instead of stopping at ready',()=>{
 const green=pr([{...run('unit','SUCCESS'),completedAt:'2026-10-18T10:00:00Z'}]),now=Date.parse('2026-10-18T10:03:00Z');
 const advisor=(status,conclusion,extra={})=>({name:'PR Advisor after CI PR #1 abc1234',status,conclusion,url:'https://gh/run/9',...extra});
 assert.match(goalDecision({entry:ready,pr:green,round:1,gates:[advisor('in_progress',null)],now}).reason,/Waiting for PR Advisor after CI on abc1234/);
 // Not started yet, but other PRs on this base run it: wait a short while after the last check, then stop waiting.
 assert.match(goalDecision({entry:ready,pr:green,round:1,expected:['PR Advisor after CI'],now}).reason,/PR Advisor after CI to start/);
 assert.equal(goalDecision({entry:ready,pr:green,round:1,expected:['PR Advisor after CI'],now:now+3600000}).stop,'rfr');
 const d=goalDecision({entry:ready,pr:green,round:1,now,gates:[advisor('completed','failure',{blockers:{count:2,areas:['operability-recovery','verification-mistake-proofing']}})]});
 assert.equal(d.resume,true);
 assert.match(d.message,/PR Advisor after CI: 2 blocking findings \(operability-recovery, verification-mistake-proofing\).*\(https:\/\/gh\/run\/9\)/);
 assert.match(gateState({pr:green,gates:[advisor('completed','failure',{incomplete:true,jobs:{failedNames:['Specialist / Security']}})]}).failed[0].detail,/did not finish \(Specialist \/ Security failed\).*not a code finding/);
 assert.equal(goalDecision({entry:ready,pr:green,round:1,now,gates:[advisor('completed','success')]}).stop,'rfr');
});

test('a review gate that crashed is rerun by Repair once without an agent round, then handed back if it crashes again',()=>{
 const green=pr([{...run('unit','SUCCESS'),completedAt:'2026-10-18T10:00:00Z'}]),now=Date.parse('2026-10-18T10:30:00Z');
 const crashed={name:'PR Advisor after CI PR #1 abc1234',status:'completed',conclusion:'failure',url:'https://github.com/o/r/actions/runs/42',incomplete:true,jobs:{failedNames:['Specialist / Operability and recovery']}};
 assert.equal(crashedOnly({pr:green,gates:[crashed]}),true);
 assert.equal(crashedOnly({pr:green,gates:[{...crashed,incomplete:false,blockers:{count:1}}]}),false,'a finding is the agent\'s');
 assert.equal(crashedOnly({pr:pr([run('unit','FAILURE')]),gates:[crashed]}),false,'a failing check is the agent\'s');
 const d=goalDecision({entry:ready,pr:green,round:1,now,gates:[crashed]});
 assert.deepEqual(d.rerun,[{id:'42',name:'PR Advisor after CI'}]);assert.match(d.reason,/crashed on abc1234 before judging it/);
 const again=goalDecision({entry:ready,pr:green,round:2,now,gates:[crashed],rounds:[{signature:d.signature,head:green.headRefOid}]});
 assert.equal(again.stop,'blocked');assert.match(again.reason,/crashed on abc1234 every time Milo reran it/);
});

test('a crashed review gate is rerun again at most every 2 hours, up to 3 reruns on a head, before it is handed back',()=>{
 const green=pr([{...run('unit','SUCCESS'),completedAt:'2026-10-18T10:00:00Z'}]),t0=Date.parse('2026-10-18T10:30:00Z'),h=3600000;
 const crashed={name:'PR Advisor after CI PR #1 abc1234',status:'completed',conclusion:'failure',url:'https://github.com/o/r/actions/runs/42',incomplete:true,jobs:{failedNames:['Specialist / Customer value and behavior']}};
 const first=goalDecision({entry:ready,pr:green,round:1,now:t0,gates:[crashed]});
 const tried=at=>({signature:first.signature,head:green.headRefOid,retryKeys:first.retryKeys,at:new Date(at).toISOString()});
 const soon=goalDecision({entry:ready,pr:green,round:2,now:t0+h,gates:[crashed],rounds:[tried(t0)]});
 assert.equal(soon.wait,true);assert.match(soon.reason,/rerun at most every 2 hours, next at 12:30 UTC/);
 assert.deepEqual(goalDecision({entry:ready,pr:green,round:2,now:t0+2*h,gates:[crashed],rounds:[tried(t0)]}).rerun,first.rerun,'a later Goal reruns it once the gap has passed');
 const done=goalDecision({entry:ready,pr:green,round:4,now:t0+9*h,gates:[crashed],rounds:[tried(t0),tried(t0+2*h),tried(t0+4*h)]});
 assert.equal(done.stop,'blocked');assert.match(done.reason,/3 reruns over 4 hours.*ask its maintainers/);
});

test('the dispatched E2E runs beside CodeRabbit: a pending review does not hold the dispatch, but it is waited for before ready',()=>{
 const now=Date.parse('2026-10-18T11:00:00Z'),rabbit={__typename:'StatusContext',context:'CodeRabbit',state:'PENDING'};
 const reviewing=pr([{...run('unit','SUCCESS'),completedAt:'2026-10-18T10:00:00Z'},rabbit]);
 assert.equal(goalDecision({entry:ready,pr:reviewing,round:1,now,e2e:{state:'pending',members:[]},canDispatch:true}).signature,'dispatch E2E on abc1234');
 const passed={state:'passed',members:[{name:'E2E',state:'passed'}]};
 assert.match(goalDecision({entry:ready,pr:reviewing,round:1,now,e2e:passed,canDispatch:true}).reason,/^Waiting for CodeRabbit on abc1234/);
 const unit=pr([{...run('unit','PENDING'),status:'IN_PROGRESS'},rabbit]);
 assert.notEqual(goalDecision({entry:ready,pr:unit,round:1,now,e2e:{state:'pending',members:[]},canDispatch:true}).signature,'dispatch E2E on abc1234','other checks still hold it');
});

test('an Advisor red only on E2E it recommends: E2E runs first, then the Advisor is rerun whole, then repaired, and it never ends at ready',()=>{
 const green=pr([{...run('unit','SUCCESS'),completedAt:'2026-10-18T10:00:00Z'}]),now=Date.parse('2026-10-18T11:00:00Z');
 const asks=[{name:'PR Advisor after CI PR #1 abc1234',status:'completed',conclusion:'failure',url:'https://github.com/o/r/actions/runs/9',updatedAt:'2026-10-18T10:20:00Z',blockers:{count:0,areas:[],e2e:{count:2,areas:['operability-recovery','verification-mistake-proofing']}}}];
 const dispatch=goalDecision({entry:ready,pr:green,round:1,now,gates:asks,e2e:{state:'pending',members:[]},canDispatch:true});
 assert.equal(dispatch.resume,true);assert.equal(dispatch.signature,'dispatch E2E on abc1234');
 assert.match(dispatch.message,/recommends E2E for operability-recovery, verification-mistake-proofing.*Dispatch it now for this exact head/s);
 assert.doesNotMatch(dispatch.message,/Checks that failed/,'the Advisor is not handed to the agent as a failure');
 assert.equal(goalDecision({entry:ready,pr:green,round:1,now,gates:asks,e2e:null,canDispatch:true}).signature,'dispatch E2E on abc1234','no dispatch history yet still dispatches');
 const held={...green,parkedRuns:{head:green.headRefOid,approval:['Tests'],approvalIds:[42]}};
 const wait=goalDecision({entry:ready,pr:held,round:1,now,gates:asks,e2e:{state:'pending'},canDispatch:true});
 assert.deepEqual(wait.approvalWait,{head:green.headRefOid,runIds:[42]});
 assert.equal(wait.rerun,undefined,'an approval wait cannot rerun the Advisor before E2E passes');
 assert.match(goalDecision({entry:ready,pr:green,round:1,now,gates:asks,e2e:{state:'running',members:[]},canDispatch:true}).reason,/Waiting for the dispatched E2E/);
 const passed={state:'passed',at:'2026-10-18T10:50:00Z',members:[{name:'Selected E2E',state:'passed'}]},nothing={outcome:'nothing-to-fix',next:'wait-review',owner:'reviewer',reason:'The E2E covers every recommendation.'};
 const rerun=goalDecision({entry:nothing,pr:green,round:2,now,gates:asks,e2e:passed,canDispatch:true});
 assert.equal(rerun.stop,undefined,'a red Advisor never ends the Goal at ready for review');
 assert.deepEqual(rerun.rerun,[{id:'9',name:'PR Advisor after CI',full:true}],'the whole Advisor is rerun: its blocker job alone rereads the same receipts');
 assert.match(rerun.reason,/judged before the E2E dispatched for this head passed/);
 const at='2026-10-18T10:55:00Z',rounds=[{signature:rerun.signature,at,ended:at,by:'milo'}];
 assert.match(goalDecision({entry:nothing,pr:green,round:2,rounds,now,gates:asks,e2e:passed,canDispatch:true}).reason,/Waiting for the rerun of PR Advisor after CI on abc1234/,'the old result is not the rerun');
 const again=asks.map(f=>({...f,updatedAt:'2026-10-18T10:58:00Z'}));
 const repair=goalDecision({entry:nothing,pr:green,round:2,rounds,now,gates:again,e2e:passed,canDispatch:true});
 assert.equal(repair.resume,true,'still red after its rerun: a repair round');
 assert.match(repair.message,/still fails on abc1234 after Milo reran it.*unresolved for operability-recovery, verification-mistake-proofing.*unresolvedRecommendations/s);
 const done=goalDecision({entry:nothing,pr:green,round:3,rounds:[...rounds,{signature:repair.signature,at}],now,gates:again,e2e:passed,canDispatch:true});
 assert.equal(done.stop,'blocked','still red after the repair round: blocked on the gate, not ready');
 assert.match(done.reason,/stays red on abc1234.*not ready for review until that gate clears/);
 assert.equal(goalDecision({entry:nothing,pr:green,round:2,now,gates:again,e2e:passed,canDispatch:true}).resume,true,'an Advisor that already judged after the E2E is repaired without a rerun');
 assert.equal(goalDecision({entry:nothing,pr:green,round:2,rounds,now,gates:[{...asks[0],conclusion:'success',blockers:null,updatedAt:'2026-10-18T10:58:00Z'}],e2e:passed,canDispatch:true}).stop,'rfr','green after its rerun: ready for review');
 assert.equal(goalDecision({entry:ready,pr:green,round:2,now,gates:asks,e2e:{state:'failed',members:[{name:'Selected E2E',state:'failed'}]},canDispatch:true}).resume,true,'a failed E2E is repaired');
});

test('an agent that hands back over Advisor E2E recommendations does not end the Goal: E2E is dispatched',()=>{
 const green=pr([{...run('unit','SUCCESS'),completedAt:'2026-10-18T10:00:00Z'}]),now=Date.parse('2026-10-18T11:00:00Z');
 const asks=[{name:'PR Advisor after CI PR #1 abc1234',status:'completed',conclusion:'failure',url:'https://gh/run/9',blockers:{count:0,areas:[],e2e:{count:2,areas:['operability-recovery','verification-mistake-proofing']}}}];
 const handed={outcome:'upstream',next:'wait-maintainer',owner:'maintainer',reason:'E2E dispatch is excluded from this round.'};
 assert.equal(goalDecision({entry:handed,pr:green,round:1,now,gates:asks,e2e:{state:'pending',members:[]},canDispatch:true}).signature,'dispatch E2E on abc1234');
 assert.equal(goalDecision({entry:handed,pr:pr([run('unit','SUCCESS')],{isDraft:true}),round:1,now,gates:asks,e2e:{state:'pending',members:[]},canDispatch:true,markReady:true}).promote,true);
 // A failing check is the agent's to repair: the hand-back is overruled once on that head, then stands.
 const failing=goalDecision({entry:handed,pr:pr([run('unit','FAILURE')]),round:1,now,gates:asks,e2e:{state:'pending',members:[]},canDispatch:true});
 assert.match(failing.signature,/^Overruled hand-back on abc1234: unit$/);
 assert.equal(goalDecision({entry:handed,pr:pr([run('unit','FAILURE')]),round:2,rounds:[{signature:failing.signature}],now,gates:asks,e2e:{state:'pending',members:[]},canDispatch:true}).stop,'blocked');
 // A no-progress closing proposal does not end it either while only the Goal's own E2E is left.
 assert.equal(goalDecision({entry:{...handed,next:'close'},pr:green,round:1,now,gates:asks,e2e:{state:'pending',members:[]},canDispatch:true}).signature,'dispatch E2E on abc1234');
 assert.equal(goalOnly({pr:green,gates:asks,now,e2e:{state:'pending',members:[]}}),true);
 assert.equal(goalOnly({pr:pr([run('unit','FAILURE')]),gates:asks,now,e2e:{state:'pending',members:[]}}),false);
 assert.doesNotMatch(GOAL_FIRST,/Do not dispatch E2E in this round:/);assert.match(GOAL_FIRST,/E2E recommendations are not a blocker to hand back/);
});

test('after an E2E repair push the agent leaves the next dispatch to Milo',()=>{
 const src=readFileSync(new URL('../lib/goal.js',import.meta.url),'utf8');
 assert.doesNotMatch(src,/dispatch it again if the head changed/);
 assert.match(src,/After a push, do not dispatch E2E yourself/);
});

test('resumes reuse lifecycle guidance instead of repeating the initial instructions',()=>{
 const p=resumePrompt({round:2,message:'The unit job failed on abc1234'});
 assert.match(p,/saved stage guidance and any policy refresh/);
 assert.match(p,/The unit job failed on abc1234/);
 assert.doesNotMatch(p,/THE GOAL:|Before reporting blocked|Read .*SKILL/);
 assert.ok(p.length<1000);
});

test('a cancelled check that passed on its rerun is not a failure for the Goal',()=>{
 const lint=(conclusion,startedAt)=>({...run('commit-lint',conclusion),workflowName:'Governance',startedAt});
 assert.deepEqual(failedChecks(pr([lint('CANCELLED','2026-10-19T04:46:45Z'),lint('SUCCESS','2026-10-19T04:47:23Z')])),[]);
 assert.deepEqual(failedChecks(pr([lint('CANCELLED','2026-10-19T04:46:45Z')])).map(f=>f.name),['commit-lint']);
});

test('a green draft leaves draft only with permission, then waits for CodeRabbit',()=>{
 const green=pr([run('unit','SUCCESS')],{isDraft:true}),now=Date.parse('2026-10-19T06:00:00Z');
 assert.equal(goalDecision({entry:ready,pr:green,round:1,now}).stop,'draft');
 assert.match(goalDecision({entry:ready,pr:green,round:1,now}).reason,/Every station is green.*still a draft/);
 assert.equal(goalDecision({entry:ready,pr:green,round:1,now,markReady:true}).promote,true);
 const promoted=pr([run('unit','SUCCESS')],{readinessFacts:{head:green.headRefOid,coderabbitConfig:false}});
 const settling={entry:ready,pr:promoted,round:1,now,promotedAt:now-60000};
 assert.match(goalDecision(settling).reason,/Waiting for checks after draft exit/);
 const unknown={...promoted,readinessFacts:{head:green.headRefOid,coderabbitConfig:null}};
 assert.doesNotMatch(goalDecision({...settling,pr:unknown}).reason,/CodeRabbit/);
 const configured={...promoted,readinessFacts:{head:green.headRefOid,coderabbitConfig:true}};
 assert.match(goalDecision({...settling,pr:configured}).reason,/Waiting for CodeRabbit on/);
 assert.equal(goalDecision({entry:ready,pr:promoted,round:1,now,promotedAt:now-3600000}).stop,'rfr');
 // A failing check on a draft is repaired first; promotion waits for green.
 assert.equal(goalDecision({entry:ready,pr:pr([run('unit','FAILURE')],{isDraft:true}),round:1,now,markReady:true}).resume,true);
});

test('after draft exit a tracked workflow approval parks the Goal without waiting for another check',()=>{
 const p=pr([run('unit','SUCCESS')]),head=p.headRefOid,now=Date.now();
 const held={id:42,status:'completed',conclusion:'action_required'};
 p.evidence={head,workflows:[held]};
 const args={entry:ready,pr:p,round:1,now,promotedAt:now-60000,settling:true};
 const d=goalDecision(args);
 assert.equal(d.stop,'blocked');
 assert.equal(d.owner,'maintainer');
 assert.deepEqual(d.approvalWait,{head,runIds:[42]});
 assert.equal(goalDecision({...args,pr:{...p,evidence:{head:'old',workflows:[held]}}}).wait,true);
 assert.equal(goalDecision({...args,pr:{...p,statusCheckRollup:[run('unit',null,'IN_PROGRESS')]}}).wait,true);
 p.evidence.workflows.push({id:43,status:'queued'});
 assert.equal(goalDecision(args).wait,true,'a workflow may not yet have a check in the rollup');
 p.evidence.workflows=[{...held,conclusion:'success'}];
 const stale={...p,parkedRuns:{head,approvalIds:[42],approval:['CI'],at:'2026-01-01'},evidence:{...p.evidence,observedAt:'2026-01-02'}};
 assert.equal(goalDecision({...args,pr:stale}).wait,true,'a superseded approval cannot end the wait early');
 assert.equal(goalDecision(args).wait,true,'checks can still appear after promotion');
 assert.equal(goalDecision({...args,now:now+600000,settling:false}).stop,'rfr');
});

test('dispatched E2E is the last station: asked for once on a green ready PR, waited for, repaired on failure',()=>{
 const now=Date.parse('2026-10-19T08:00:00Z'),green=pr([run('unit','SUCCESS')]),unrun={state:'pending',members:[]};
 const ask=goalDecision({entry:ready,pr:green,round:1,now,e2e:unrun,canDispatch:true});
 assert.equal(ask.resume,true);assert.match(ask.signature,/^dispatch E2E on /);
 assert.match(ask.message,/manual PR E2E procedure[\s\S]*exact head|exact head[\s\S]*manual PR E2E procedure/);assert.match(ask.message,/Do not change code/);
 // Draft is not a station: a draft the Goal may promote leaves draft, and one it may not still gets its E2E.
 assert.equal(goalDecision({entry:ready,pr:pr([run('unit','SUCCESS')],{isDraft:true}),round:1,now,e2e:unrun,canDispatch:true,markReady:true}).promote,true);
 assert.match(goalDecision({entry:ready,pr:pr([run('unit','SUCCESS')],{isDraft:true}),round:1,now,e2e:unrun,canDispatch:true}).signature,/^dispatch E2E on /);
 assert.equal(goalDecision({entry:ready,pr:pr([run('unit','SUCCESS')],{isDraft:true}),round:1,now,e2e:{state:'running',members:[]},canDispatch:true}).wait,true);
 // Right after the dispatch round the run may not be listed yet.
 const asked=[{round:2,signature:ask.signature,at:'2026-10-19T07:40:00Z',ended:'2026-10-19T07:55:00Z'}];
 assert.match(goalDecision({entry:ready,pr:green,round:2,rounds:asked,now,e2e:unrun,canDispatch:true}).reason,/Waiting for the dispatched E2E to start/);
 assert.match(goalDecision({entry:ready,pr:green,round:2,rounds:asked,now,e2e:{state:'running',members:[]},canDispatch:true}).reason,/Waiting for the dispatched E2E on/);
 const failed=goalDecision({entry:ready,pr:green,round:2,rounds:asked,now,e2e:{state:'failed',members:[{name:'E2E PR #1',state:'failed',url:'https://x/1'}]},canDispatch:true});
 assert.equal(failed.resume,true);assert.match(failed.message,/E2E PR #1 \(https:\/\/x\/1\)/);
 assert.equal(goalDecision({entry:ready,pr:green,round:2,now,e2e:{state:'passed',members:[]},canDispatch:true}).stop,'rfr');
 const cannot=goalDecision({entry:ready,pr:green,round:1,now,e2e:unrun});
 assert.equal(cannot.stop,'blocked');assert.equal(cannot.owner,'maintainer');
 assert.equal(goalDecision({entry:ready,pr:green,round:1,now}).stop,'rfr');
 assert.match(GOAL_FIRST,/Do not dispatch E2E yourself in this round: Milo asks you to/);
});

test('an E2E failure the agent called upstream and reran is waited on, and stops only if the rerun fails the same way',()=>{
 const now=Date.parse('2026-10-19T17:00:00Z'),green=pr([run('unit','SUCCESS')]),job=url=>({name:'deepagents',state:'failed',url});
 const upstream={outcome:'upstream',next:'wait-review',owner:'upstream',reason:'Hosted inference returned 503.'};
 const before=goalDecision({entry:ready,pr:green,round:2,now,e2e:{state:'failed',members:[job('https://x/attempts/1')]}});
 const rounds=[{round:2,signature:before.signature,at:'2026-10-19T16:44:00Z',ended:'2026-10-19T16:51:00Z'}];
 assert.match(goalDecision({entry:upstream,pr:green,round:3,rounds,now,e2e:{state:'running',members:[]}}).reason,/Waiting for the dispatched E2E/);
 const same=goalDecision({entry:upstream,pr:green,round:3,rounds,now,e2e:{state:'failed',members:[job('https://x/attempts/2')]}});
 assert.equal(same.stop,'blocked');assert.equal(same.owner,'upstream');assert.match(same.reason,/rerun failed the same way/);
 const local={outcome:'local',next:'wait-maintainer',owner:'maintainer',reason:'Validated repair is saved locally.'};
 const kept=goalDecision({entry:local,pr:pr([run('unit','FAILURE')]),round:2,now,publish:false});
 assert.equal(kept.stop,'local','a Goal that may not publish is not told to push its saved repair');assert.equal(kept.owner,'you');
 assert.notEqual(goalDecision({entry:local,pr:pr([run('unit','FAILURE')]),round:2,now}).stop,'local','with publishing allowed the saved repair is pushed');
 const early=goalDecision({entry:upstream,pr:green,round:3,rounds,now,settling:true,e2e:{state:'failed',members:[job('https://x/attempts/1')]}});
 assert.equal(early.wait,true,'right after the round, the PR still lists the attempt that failed before the agent queued its rerun');
 assert.match(early.reason,/Waiting for the rerun on/);
 assert.equal(goalDecision({entry:upstream,pr:green,round:3,rounds,now,e2e:{state:'failed',members:[job(''),{name:'other',state:'failed'}]}}).resume,true,'a new failure is diagnosed');
 assert.equal(goalDecision({entry:upstream,pr:green,round:3,rounds,now,e2e:{state:'passed',members:[]}}).stop,'rfr');
 assert.equal(goalDecision({entry:{...upstream,next:'wait-upstream'},pr:green,round:3,rounds,now}).stop,'blocked','an upstream owner with nothing queued still ends the Goal');
});

test('a live exact-head dispatch takes precedence over a blocked or upstream report and a red E2E lane',()=>{
 const head='abc1234def',green=pr([run('unit','SUCCESS')]);
 const dispatch=(id,status,conclusion='')=>({id,status,conclusion,attempt:2,name:`suite ${id}`,startedAt:`2026-10-20T10:0${id}:00Z`,
  selection:{targets:[`target-${id}`],jobs:[]},list:[{name:`suite ${id}`,test:true,state:conclusion==='failure'?'failed':conclusion==='success'?'passed':'pending'}]});
 const withRuns=(...dispatched)=>({...green,evidence:{head,dispatched}});
 const old=dispatch(1,'completed','failure'),before=withRuns(old);
 for(const outcome of ['blocked','upstream']){
  const entry={outcome,next:'none',owner:'upstream',reason:'The previous E2E was blocked.'};
  const args={entry,round:2,pr:before,e2e:dispatchRow(before)};
  assert.equal(goalDecision(args).stop,'blocked','without a live dispatch the hand-back still applies');
  let awaited;
  for(const status of ['queued','in_progress']){
   const current=withRuns(old,dispatch(2,status)),e2e=dispatchRow(current);
   assert.equal(e2e.state,'failed','the row stays red while another lane is live');
   const decision=goalDecision({...args,pr:current,e2e});
   assert.equal(decision.wait,true);
   assert.equal(decision.reason,'Waiting for the dispatched E2E on abc1234');
   awaited=decision.dispatchedE2E;
   assert.deepEqual(awaited.runs,[[2,2]]);
  }
  const failed=withRuns(dispatch(2,'completed','failure')),passed=withRuns(dispatch(2,'completed','success'));
  const unknown={...before,evidence:{head,dispatchError:'GitHub could not list dispatches'}};
  const priorAttempt=withRuns({...dispatch(2,'completed','success'),attempt:1});
  for(const current of [before,unknown,priorAttempt])
   assert.equal(goalDecision({...args,pr:current,e2e:dispatchRow(current),awaitingDispatchedE2E:awaited}).wait,true,'wait until the tracked attempt is observed');
  assert.match(goalDecision({...args,pr:failed,e2e:dispatchRow(failed),awaitingDispatchedE2E:awaited}).signature,/dispatched E2E failed: suite 2/);
  assert.equal(goalDecision({...args,pr:passed,e2e:dispatchRow(passed),awaitingDispatchedE2E:awaited}).stop,'rfr');
  const waitingOn={head,numbers:[8],jobs:['separate capability']},dependency={...entry,next:'wait-upstream',reason:'The prerequisite #8 remains open.'};
  assert.equal(goalDecision({...args,entry:dependency,pr:passed,e2e:dispatchRow(passed),awaitingDispatchedE2E:awaited,waitingOn}).stop,'blocked');
  const stale=withRuns(old,{...dispatch(2,'queued'),earlier:true});
  assert.equal(goalDecision({...args,pr:stale,e2e:dispatchRow(stale)}).stop,'blocked','an earlier-head dispatch does not defer the decision');
  const moved={...before,headRefOid:'moved'};
  assert.equal(goalDecision({...args,pr:moved,e2e:dispatchRow(moved),awaitingDispatchedE2E:awaited}).stop,'blocked','the prior head does not hold the new head');
  const overlap=withRuns(dispatch(2,'queued'),dispatch(3,'in_progress'));
  const both=goalDecision({...args,pr:overlap,e2e:dispatchRow(overlap)}).dispatchedE2E;
  const partial=withRuns(dispatch(2,'completed','success'),dispatch(3,'in_progress'));
  const remaining=goalDecision({...args,pr:partial,e2e:dispatchRow(partial),awaitingDispatchedE2E:both}).dispatchedE2E;
  assert.deepEqual(remaining.runs,[[3,2]]);
  const final=withRuns(dispatch(3,'completed','success'));
  assert.equal(goalDecision({...args,pr:final,e2e:dispatchRow(final),awaitingDispatchedE2E:remaining}).stop,'rfr','a verified result can roll out of the listing');
 }
});

test('an unchanged Advisor strategy decision ends the Goal without another ordinary repair',()=>{
 const entry={outcome:'blocked',next:'wait-maintainer',owner:'maintainer',reason:'Decision: defer. Reason: test requires unavailable hardware. Placement: existing hardware lane. Validation: run the supported scenario.'};
 const gate={name:'PR Advisor',status:'completed',conclusion:'failure',url:'https://github.com/o/r/actions/runs/7/attempts/2'};
 const args={entry,pr:pr([run('unit','SUCCESS')]),round:1,gates:[gate],advisorStrategyGate:gate.url};
 assert.deepEqual(goalDecision(args),{stop:'blocked',owner:'maintainer',reviewGate:gate.url,reason:entry.reason});
 assert.equal(goalDecision({...args,gates:[{...gate,url:'https://github.com/o/r/actions/runs/7/attempts/3'}]}).resume,true);
 assert.equal(goalDecision({...args,e2e:{state:'running'}}).wait,true);
});

test('the Goal reads and writes the PR object the store holds now, so evidence read while waiting reaches the page', async () => {
 const src=(await import('node:fs')).readFileSync(new URL('../server.js',import.meta.url),'utf8');
 const body=src.slice(src.indexOf('async function goalRounds('),src.indexOf('let stateCache=null;'));
 assert.match(body,/for\(;;\)\{\s*if\(stopped\(\)\)return;[\s\S]{0,300}pr=store\.state\.prs\.find\(p=>p\.url===spec\.prs\[0\]\.url\)\|\|pr;/);
});

test('a Goal started while checks run and nothing failed waits for them before starting the agent', async () => {
 const {goalPrewait}=await import('../lib/goal.js');
 const run={__typename:'CheckRun',name:'activation',status:'IN_PROGRESS'},ok={__typename:'CheckRun',name:'lint',status:'COMPLETED',conclusion:'SUCCESS'},bad={__typename:'CheckRun',name:'unit',status:'COMPLETED',conclusion:'FAILURE'};
 const pr=x=>({state:'OPEN',headRefOid:'1fb8f397abc',mergeable:'MERGEABLE',statusCheckRollup:x});
 assert.equal(goalPrewait(pr([ok,run])),'Waiting for activation on 1fb8f39');
 assert.equal(goalPrewait(pr([ok])),'','nothing running: the agent starts');
 assert.equal(goalPrewait(pr([bad,run])),'','a failure is the agent\'s to fix now');
 assert.equal(goalPrewait({...pr([run]),mergeable:'CONFLICTING'}),'','a conflict is the agent\'s to fix now');
 assert.equal(goalPrewait({...pr([run]),reviewDecision:'CHANGES_REQUESTED'}),'','requested changes are the agent\'s now');
 assert.equal(goalPrewait(pr([run]),{e2eFailed:true}),'','a failed E2E is the agent\'s now');
 assert.equal(goalPrewait(pr([ok]),{e2eRunning:true}),'Waiting for the dispatched E2E on 1fb8f39','a running E2E is waited for, not handed to an agent');
 assert.equal(goalPrewait(pr([bad]),{e2eRunning:true}),'','a failure is still the agent\'s');
 const server=(await import('node:fs')).readFileSync(new URL('../server.js',import.meta.url),'utf8');
 const wait=server.indexOf('await goalWaitFirst(run,spec);');
 const direct=server.indexOf('const direct=first&&savedPublication',wait);
 const startAgent=server.indexOf('await once(continued,',direct);
 assert.ok(wait>=0&&direct>wait&&startAgent>direct,'the wait comes before the agent starts');
 assert.match(server,/const command=run\.threadId&&!newPublication\?agentResumeCommand\([^\n]*:fresh\(prompt,\w+,\{publication:Boolean\(publication\|\|d\.prerequisite\)\}\)/,'a Goal that skipped its agent round starts the agent fresh for its first step');
 assert.match(server,/if\(direct&&\(!direct\.head\|\|scoped\.some\(pr=>pr\.number===direct\.number&&pr\.headRefOid===direct\.head\)\)\)run\.prNext=\{\.\.\.run\.prNext,\[direct\.number\]:direct\.entry\};/);
 // The readiness sweep skips PRs with a running run, so each wait poll stores readiness for the stations itself.
 assert.match(server,/async function goalPoll\(pr,run\)\{\n const sig=pollSignature\(pr\),g=run\?\.goal\|\|\{\},full=g\.pollSig!==sig\|\|Date\.now\(\)-\(g\.pollFullAt\|\|0\)>=POLL_FULL_MS;\n try\{await liveReadiness\(pr,false,\{only:\{evidence:full,facts:full\}\}\);/,'a poll spends REST reads only when the checks moved or ten minutes passed');
 // A failing read and a changed wait reason are told on the run, so a long wait is never silent.
 assert.match(server,/run\.goal\.pollError=\{msg,at:Date\.now\(\)\};addProgress\(run,'checks',`Could not read this PR's checks from GitHub/);
 assert.match(server,/else if\(run\.goal\.waitingFor&&run\.goal\.waitingFor!==d\.reason\)addProgress\(run,'checks',`Now: \$\{d\.reason\}\.`\);/);
 assert.equal((server.match(/await goalPoll\(pr,run\);/g)||[]).length,3,'every Goal wait refreshes the stations: before round 1, between rounds and after a Milo rerun');
 assert.doesNotMatch(server,/nap\(GOAL_POLL_MS\);if\(stopped\(\)\)return;try\{Object\.assign\(pr,await fetchPR\(pr\)\)/);
});

test('a Goal waiting on GitHub when Milo restarts carries on in the same run',()=>{
 const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
 assert.match(server,/function goalWaiting\(run, child\) \{ return Boolean\(run && !child && \['goal', 'launch'\]\.includes\(run\.action\) && run\.prIds\?\.length === 1 && run\.goal\?\.state === 'waiting'\); \}/,'a Launch waiting on the PR it opened resumes too');
 assert.match(server,/if \(goalWaiting\(run, child\)\) \{ run\.resumeGoal = true;/,'shutdown keeps a waiting Goal resumable');
 assert.match(server,/else if \(goalTurn\(run\)\) \{ const turn = run\.goal\?\.rounds\?\.at\(-1\); if \(turn && !turn\.ended\) turn\.interrupted = true; run\.resumeGoal = true;/,'shutdown keeps a Goal stopped mid-turn resumable too');
 assert.match(server,/const runs = \[\.\.\.processes\]\.filter\(\(\[id, child\]\) => \{ const run = store\.state\.runs\.find\(r => r\.id === id\); return !resumesAfterRestart\(run, child\)/,'a waiting or mid-turn Goal does not hold a dev restart');
 assert.match(server,/continueGoal: run\.id/,'the boot resume reuses the run');
 assert.match(server,/if \(shuttingDown\) return;\n    if\(run.prIds\?\.length===1\)/,'a server stopping again leaves the Goal to the next one');
 assert.match(server,/catch \(e\) \{ if \(shuttingDown\) return; if\(e.busy\)continue;/);
 assert.match(server,/const run=made\|\|Object\.assign\(waited,\{status:'running'/);
 assert.match(server,/run\.goal=run\.goalStage==='rounds'&&run\.goal\?\{\.\.\.run\.goal,state:'working'\}/,'rounds and promotion survive');
});

test('a new Goal gets a case file of what earlier runs on the PR found',()=>{
 const p={id:'p1',number:7},runs=[
  {kind:'command',action:'goal',agentStartedAt:'x',status:'completed',startedAt:'2026-10-19T04:00:00Z',prIds:['p1'],goal:{rounds:[{signature:'E2E fails only on this PR: base-image-publication'}],end:{kind:'cap',reason:'Reached 5 rounds.'}}},
  {kind:'command',action:'goal',status:'interrupted',startedAt:'2026-10-19T05:00:00Z',prIds:['p1']},
  {kind:'command',action:'repair',agentStartedAt:'x',status:'completed',startedAt:'2026-10-19T03:00:00Z',prIds:['p1'],prNext:{7:{outcome:'upstream',next:'wait-maintainer',reason:'DNS failures on the runner.'}}}];
 const f=caseFile(runs,p);
 assert.match(f,/MILO CASE FILE for #7/);
 assert.ok(f.indexOf('repair')<f.indexOf('goal (2 rounds)'),'oldest first');
 assert.match(f,/ended cap: Reached 5 rounds\. Worked on: E2E fails only on this PR: base-image-publication/);
 assert.match(f,/upstream, next wait-maintainer: DNS failures on the runner\./);
 assert.doesNotMatch(f,/interrupted/,'a run where no agent started is left out');
 assert.equal(caseFile([],p),'');
 const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
 assert.match(server,/prompt\+=caseFile\(store\.state\.runs\.filter\(r=>r\.id!==run\.id\),p\)/);
});

test('failures the agent judged outside the PR get one Milo rerun before anyone is asked',()=>{
 const now=Date.parse('2026-10-18T11:00:00Z');
 const bad=pr([{...run('unit','FAILURE'),detailsUrl:'https://github.com/o/r/actions/runs/42/job/1'}]);
 const handed={outcome:'upstream',next:'wait-maintainer',owner:'maintainer',reason:'Runner lost network.'};
 assert.deepEqual(rerunTargets(bad),[{id:'42',name:'unit'}]);
 const d=goalDecision({entry:handed,pr:bad,round:1,now});
 assert.deepEqual(d.rerun,[{id:'42',name:'unit'}]);assert.match(d.signature,/^rerun failed jobs on abc1234: unit$/);
 const rounds=[{signature:d.signature,at:'2026-10-18T10:59:00Z',by:'milo'}];
 assert.equal(goalDecision({entry:handed,pr:bad,round:1,now,rounds}).wait,true,'waits for the rerun to start');
 const later=[{...rounds[0],at:'2026-10-18T10:00:00Z'}];
 const look=goalDecision({entry:handed,pr:bad,round:1,now,rounds:later});
 assert.match(look.signature,/^Overruled hand-back on abc1234: unit$/,'failing again after the rerun goes back to the agent with its log');
 assert.equal(goalDecision({entry:handed,pr:bad,round:2,now,rounds:[...later,{signature:look.signature}]}).stop,'blocked','and after that look, to a person');
 const green=pr([{...run('unit','SUCCESS'),completedAt:'2026-10-18T10:30:00Z'}]);
 assert.equal(goalDecision({entry:handed,pr:green,round:1,now,rounds:later}).stop,'rfr','a green rerun clears the hand-back');
 const amd='PR build and direct managed startup (OpenClaw, amd64)',both=[{signature:`rerun failed jobs on abc1234: ${amd}, unit`,at:'2026-10-18T10:00:00Z',by:'milo'}];
 const again=pr([{...run(amd,'FAILURE'),detailsUrl:'https://github.com/o/r/actions/runs/43/job/2'}]);
 assert.equal(goalDecision({entry:handed,pr:again,round:1,now,rounds:both}).rerun,undefined,'a job already rerun on this head is not rerun when the failed set shrinks');
 const fresh=pr([{...run(amd,'FAILURE'),detailsUrl:'https://github.com/o/r/actions/runs/43/job/2'},{...run('lint','FAILURE'),detailsUrl:'https://github.com/o/r/actions/runs/44/job/3'}]);
 assert.deepEqual(goalDecision({entry:handed,pr:fresh,round:1,now,rounds:both}).rerun,[{id:'44',name:'lint'}],'only jobs not yet rerun get their one rerun');
 assert.match(readFileSync(new URL('../public/app.js',import.meta.url),'utf8'),/The agent is paused\|so the agent starts once they finish\|Waiting for the rerun\\\.\|so Milo took the PR out of draft/,'the Repair bar ends when Milo takes over after the turn');
});

test('a push without a passing local check is flagged and the Goal continues',()=>{
 assert.equal(proven({proof:[{step:'fixed',state:'passed'}]}),true);
 assert.equal(proven({proof:[{step:'reproduce',state:'failed'}]}),false);
 const now=Date.parse('2026-10-18T11:00:00Z'),bad=pr([run('unit','FAILURE')]),entry={outcome:'nothing-to-fix',next:'wait-review'};
 const one=goalDecision({entry,pr:bad,round:2,now,rounds:[{signature:'x',unproven:true}]});
 assert.equal(one.resume,true);assert.match(one.message,/^Your last push came without a passing local check/);
 const two=goalDecision({entry,pr:bad,round:3,now,rounds:[{signature:'x',unproven:true},{signature:'y',unproven:true}]});
 assert.equal(two.resume,true);assert.match(two.message,/^Your last push came without a passing local check/);
 const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
 assert.match(server,/now\.headRefOid!==r\.head&&!proven\(run\.prNext\?\.\[now\.number\]\)\)r\.unproven=true;/);
});

test('a Goal never closes a PR: a closing proposal waits for what runs, then stops at Approval',()=>{
 const now=Date.parse('2026-10-18T11:00:00Z'),closing={outcome:'upstream',next:'close',owner:'maintainer',reason:'No human review yet.'};
 const green=pr([{...run('unit','SUCCESS'),completedAt:'2026-10-18T10:00:00Z'}]);
 assert.equal(goalDecision({entry:closing,pr:green,round:1,now,e2e:{state:'running',members:[]}}).wait,true,'a running E2E is waited for');
 assert.equal(goalDecision({entry:closing,pr:green,round:1,now,e2e:{state:'passed',members:[]}}).stop,'rfr','all green stops for human review');
 assert.match(GOAL_FIRST,/A Goal never proposes closing the PR/);
 const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
 assert.match(server,/if\(\['status','repair'\]\.includes\(spec\.command\)&&!spec\.explain/,'the no-progress closing instruction is for repair sweeps, not Goals');
 assert.match(server,/run\.prNext=goalNext\(spec,parsePrNext\(/);
});

test('a wrong review-bot finding is challenged once with evidence, never argued twice',()=>{
 const book=readFileSync(new URL('../library/playbooks/pr-maintenance.md',import.meta.url),'utf8');
 assert.match(book,/\*\*Challenge a wrong bot finding once\.\*\*/);
 assert.match(book,/Validate each finding from a review\s+bot such as CodeRabbit against the current commit and the existing evidence\s+before changing code/);
 assert.match(book,/reply once on that exact thread with the\s+precise code path, the tests that cover it and authenticated runtime\s+evidence, ask the bot to distinguish a demonstrated defect from an optional\s+improvement, and acknowledge any coverage gap that remains/);
 assert.match(book,/do not\s+resolve the thread yourself/);
 assert.match(book,/do not argue a second\s+time/);
 assert.match(book,/Human reviewers are\s+never challenged this way/);
 assert.doesNotMatch(book,/\u2014/,'no em dashes');
 const d=goalDecision({entry:{outcome:'nothing-to-fix',next:'wait-review'},pr:pr([run('unit','FAILURE')]),round:1,now:Date.parse('2026-10-18T11:00:00Z')});
 assert.match(d.message,/challenged once on its thread with evidence/);
 assert.match(d.message,/PR Review Advisor reads no PR comments, so never answer it on the PR/);
 const first=goalDecision({rabbitChallenge:true,entry:{outcome:'nothing-to-fix',next:'wait-review'},pr:pr([run('unit','FAILURE')]),round:1,now:Date.parse('2026-10-18T11:00:00Z')});
 assert.match(first.message,/This project challenges CodeRabbit first\. Do not change code or push for a CodeRabbit finding that has no reply from you yet/);
 assert.match(first.message,/Every other failure here is repaired in code as usual, in one push\./);
 assert.match(first.message,/PR Review Advisor reads no PR comments/);
 const adapter=readFileSync(new URL('../library/projects/nemoclaw/SKILL.md',import.meta.url),'utf8');
 assert.match(adapter,/^CodeRabbit: challenge first\./m,'NemoClaw challenges CodeRabbit before changing code for it');
 assert.match(readFileSync(new URL('../lib/projects.js',import.meta.url),'utf8'),/rabbitChallenge:\/\^\[-\*\]\?\\s\*CodeRabbit: challenge first\\b\/mi\.test\(text\)/);
});
test('the initial Goal carries the lifecycle contract and later rounds retain it by reference',()=>{
 assert.match(GOAL_FIRST,/THE GOAL: fix the issue this PR exists for/);
 assert.match(GOAL_FIRST,/CI, images, PR Advisor, CodeRabbit, E2E/);
 assert.match(GOAL_FIRST,/batch every fix into one repair, one commit and one push/);
 assert.match(resumePrompt({round:3,message:'x'}),/Same PR, same permissions and direction as before\./);
});

test('runs, PRs and queued work saved under loop load as Goal',async()=>{
 const {renameLoop}=await import('../lib/store.js');
 const state={runs:[{action:'loop',loop:{round:3},loopStage:'rounds',resumeLoop:true},{action:'repair'}],prs:[{mode:'loop',repairPush:{action:'loop'}}],prQueue:{items:[{command:'loop'}]},batches:[{command:'loop'}]};
 renameLoop(state);
 assert.deepEqual(state.runs[0],{action:'goal',goal:{round:3},goalStage:'rounds',resumeGoal:true});
 assert.equal(state.runs[1].action,'repair');
 assert.equal(state.prs[0].mode,'goal');assert.equal(state.prs[0].repairPush.action,'goal');
 assert.equal(state.prQueue.items[0].command,'goal');assert.equal(state.batches[0].command,'goal');
});
test('a Goal blocked on another open PR names it once on the PR and carries on when it closes',()=>{
 assert.deepEqual(dependencies('covered by open #13597; see #13597 and owner/repo#12, not #13515',{number:13515}),[13597]);
 const one=dependencyComment({jobs:['Portable Hermes finalization (Podman 5.7, NVIDIA GPU)'],head:'c79eb30aa',open:[{number:13597}]});
 assert.equal(one,'Blocked on #13597, which is still open: E2E `Portable Hermes finalization (Podman 5.7, NVIDIA GPU)` fails on c79eb30 outside this change. I\'ll pick this back up once it lands.');
 assert.doesNotMatch(one,/[\u2014\u2013]|milo/);
 assert.equal(dependencyComment({jobs:['A','B'],head:'abc',open:[{number:1},{number:2}]}),'Blocked on #1 and #2, which are still open: E2E `A`, `B` fail on abc outside this change. I\'ll pick this back up once they land.');
 assert.equal(dependencyComment({jobs:['npm audit'],head:'abc',open:[{number:3}],ci:true}),'Blocked on #3, which is still open: `npm audit` fails on abc outside this change. I\'ll pick this back up once it lands.');
 const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
 assert.match(server,/const said = dependencyFrom\(pr\.comments \|\| \[\], pr\.headRefOid\), already = said && open\.every/,'a fix already named on the head is not commented again');
 assert.match(server,/if\(d\.dependsOn\?\.length\)await noteDependency\(run,pr,d\)/);
 assert.match(server,/policy\.some\(l => l\.id === 'ai-no-replies'\) \|\| record\.dependencyNote === key/);
 assert.match(server,/atDependency = Boolean\(last\) && deps\.length > 0 && await dependencyLanded\(pr,deps,gh\)\.catch\(\(\)=>false\)/);
});

test('a PR keeps the dependency its comment names for that head, and its next step waits on it',async()=>{
 const body="E2E `Portable Hermes finalization (Podman 5.7, NVIDIA GPU)` fails on c79eb30 the same way after a rerun, outside this change. It depends on #13597, which is still open. I'll rerun E2E here once it lands.";
 const comments=[{body:'unrelated'},{body,createdAt:'2026-10-22T02:40:00Z'}];
 assert.deepEqual(dependencyFrom(comments,'c79eb30c566549df'),{head:'c79eb30c566549df',numbers:[13597],jobs:['Portable Hermes finalization (Podman 5.7, NVIDIA GPU)'],at:'2026-10-22T02:40:00Z'});
 assert.equal(dependencyFrom(comments,'aaaaaaa1'),null,'a new head drops it');
 assert.deepEqual(dependencyFrom([{body:dependencyComment({jobs:['A','B'],head:'abcdef12',open:[{number:1},{number:2}]})}],'abcdef12').numbers,[1,2]);
 const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8'),status=readFileSync(new URL('../public/pr-status.js',import.meta.url),'utf8');
 assert.match(status,/if\(dep&&\(gate==='dispatch'\|\|gate\.startsWith\('checks:'\)\)\)\{[^]*?label:`Waiting on \$\{list\}`/);
 assert.match(app,/if\(pr\.dependsOn\?\.head===pr\.headRefOid&&!pr\.dependsOn\.carried&&pr\.dependsOn\.numbers\?\.length\)return null;/);
 const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
 assert.match(server,/dependsOn:\s*keptDependency\(latest,\s*result\)/);
 assert.match(server,/if \(!atSaved && !atHost && !atPaths && !atPreparation && !atGate && !atDependency && !atLaunch && \(!last \|\|/);
});

test('a Goal takes a draft out of draft once its draft-exit gates pass, whatever fails after',()=>{
 const H='a'.repeat(40),pr={state:'OPEN',isDraft:true,headRefOid:H,statusCheckRollup:[{name:'images',status:'COMPLETED',conclusion:'FAILURE'}]};
 const ready={state:'eligible',head:H};
 assert.equal(promoteNow({pr,markReady:true,ready,decision:{stop:'blocked',dependsOn:[13681]}}),true,'blocked upstream still leaves draft');
 assert.equal(promoteNow({pr,markReady:true,ready,decision:{resume:true}}),true);
 assert.equal(promoteNow({pr,markReady:false,ready,decision:{stop:'blocked'}}),false,'only with permission to mark ready');
 assert.equal(promoteNow({pr,markReady:true,ready:{...ready,head:'b'.repeat(40)},decision:{stop:'blocked'}}),false,'readiness must be for this head');
 assert.equal(promoteNow({pr,markReady:true,ready:{state:'blocked',head:H},decision:{stop:'blocked'}}),false,'a failed draft-exit gate holds it');
 assert.equal(promoteNow({pr,markReady:true,ready,decision:{wait:true}}),false);
 assert.equal(promoteNow({pr:{...pr,statusCheckRollup:[{name:'unit',status:'IN_PROGRESS'}]},markReady:true,ready,decision:{stop:'blocked'}}),false,'not while checks run');
 assert.equal(promoteNow({pr:{...pr,isDraft:false},markReady:true,ready,decision:{stop:'blocked'}}),false);
});

test('a round that leaves the head unchanged and gets the same problem back is warned once, then the Goal stops stuck',()=>{
 const failing=pr([run('unit','FAILURE')]),first=goalDecision({entry:ready,pr:failing,round:1});
 assert.equal(first.resume,true);assert.doesNotMatch(first.message,/pushed nothing/);
 const same={round:1,head:'abc1234def',signature:first.signature,at:'2026-10-28T10:00:00Z',ended:'2026-10-28T10:20:00Z'};
 const warned=goalDecision({entry:ready,pr:failing,round:2,rounds:[same]});
 assert.equal(warned.resume,true);assert.match(warned.message,/^Your last round ended on this same head with this same problem and pushed nothing\./);
 const stuck=goalDecision({entry:ready,pr:failing,round:3,rounds:[same,{...same,round:2}]});
 assert.equal(stuck.stop,'stuck');assert.match(stuck.reason,/came back on abc1234 after 2 rounds that left the head unchanged/);
 // A push in between is progress: the same check failing on a new head is a fresh round.
 const moved=goalDecision({entry:ready,pr:failing,round:3,rounds:[{...same,head:'0ld0ld0ld'},{...same,head:'0ld0ld0ld',round:2}]});
 assert.equal(moved.resume,true);assert.doesNotMatch(moved.message,/pushed nothing/);
 // The same check still failing on the same head is the same problem, even when the checks around it change.
 const sig=a=>({round:1,head:'abc1234def',signature:a,at:'2026-10-28T10:00:00Z',ended:'2026-10-28T10:20:00Z'});
 assert.equal(sameProblem('checks, cli-test-shards (9), cli-tests, select-gpu','cli-test-shards (9), cli-tests'),true);
 assert.equal(sameProblem('rerun failed jobs on 66f6924: cli-test-shards (9)','cli-test-shards (9), cli-tests'),true);
 assert.equal(sameProblem('checks, unit','checks, lint'),false,'the aggregate checks alone is no shared failure');
 assert.equal(sameProblem('local review of 3899fdb','cli-tests'),false);
 const drifting=goalDecision({entry:ready,pr:failing,round:3,rounds:[sig(`checks, ${first.signature}, cli-tests`),{...sig(`${first.signature}, select-gpu`),round:2}]});
 assert.equal(drifting.stop,'stuck','two rounds on one head with a shared failure stop the Goal');
 // Milo's own reruns are not agent rounds.
 assert.equal(goalDecision({entry:ready,pr:failing,round:2,rounds:[{...same,by:'milo'},{...same,retryKeys:['k']}]}).message,first.message);
 // Turns a Milo restart cut off did not finish: they neither warn, stop the Goal nor spend the budget.
 const cut={...same,ended:undefined,interrupted:true};
 const resumed=goalDecision({entry:ready,pr:failing,round:3,rounds:[cut,{...cut,round:2}]});
 assert.equal(resumed.resume,true);assert.equal(resumed.message,first.message);
 assert.equal(goalDecision({entry:ready,pr:failing,round:3,earlier:24,rounds:[cut,{...cut,round:2}]}).resume,true);
 const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
 assert.match(server,/else if \(goalTurn\(run\)\) \{ const turn = run\.goal\?\.rounds\?\.at\(-1\); if \(turn && !turn\.ended\) turn\.interrupted = true;/);
 assert.match(server,/function earlierRounds[\s\S]{0,200}!r\.interrupted&&/);
});

test('a PR has a daily round budget across its Goals; past it the Goal stops and carries on the next day',()=>{
 const failing=pr([run('unit','FAILURE')]),day=Date.parse('2026-10-28T07:00:00Z');
 assert.equal(goalDecision({entry:ready,pr:failing,round:1,earlier:24}).resume,true);
 const d=goalDecision({entry:ready,pr:failing,round:2,earlier:24,dayStart:day,rounds:[{round:1,head:'f00f00',signature:'x',at:'2026-10-28T09:00:00Z'}]});
 assert.equal(d.stop,'budget');assert.match(d.reason,/25 repair rounds today without reaching ready for review; Milo carries it on tomorrow/);
 assert.equal(goalDecision({entry:ready,pr:failing,round:2,earlier:24,dayStart:day,rounds:[{round:1,head:'f00f00',signature:'x',at:'2026-10-27T23:00:00Z'}]}).resume,true,'a round from yesterday does not count today');
 assert.equal(goalDecision({entry:ready,pr:failing,round:2,earlier:4,dayStart:day,perDay:5,rounds:[{round:1,head:'f00f00',signature:'x',at:'2026-10-28T09:00:00Z'}]}).stop,'budget','the factory file can set a smaller daily budget');
 assert.equal(goalDecision({entry:ready,pr:failing,round:3,max:2,rounds:[{round:1,head:'a',signature:'x',at:'2026-10-28T09:00:00Z'},{round:2,head:'b',signature:'y',at:'2026-10-28T10:00:00Z'}]}).stop,'cap','the factory file sets the round cap');
 assert.equal(goalDecision({entry:ready,pr:pr([run('unit','SUCCESS')]),round:2,earlier:40}).stop,'rfr','the budget never blocks a PR that is ready');
 const green=goalDecision({entry:ready,pr:pr([run('unit','SUCCESS')]),round:2,earlier:40,dayStart:day,canDispatch:true,e2e:{state:'pending',members:[]},markReady:false});
 if(green.resume)assert.match(green.signature,/^dispatch E2E on /,'dispatching E2E is not held back by the day\'s budget');
 assert.match(readFileSync(new URL('../lib/goal.js',import.meta.url),'utf8'),/perDay=PR_ROUND_BUDGET\}=args/);
 assert.match(readFileSync(new URL('../lib/goal.js',import.meta.url),'utf8'),/if\(used>=perDay&&!dispatch\(d\.signature\)\)return/);
 const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
 assert.match(server,/earlier:earlierRounds\(run,pr\),dayStart:dayStart\(\)/);
 assert.match(server,/const from=runs\.findLastIndex\(r=>r\.goal\.end\?\.kind==='rfr'\);/,'counted from the last time it was ready for review');
 assert.match(server,/&&\(Date\.parse\(r\.at\)\|\|0\)>=from\)\.length;/,'and only today');
 assert.match(server,/budget:'Stopped at the PR round budget'/);
 assert.match(server,/const atBudget = last\?\.goal\?\.end\?\.kind === 'budget' && \(Date\.parse\(last\.finishedAt \|\| 0\) < dayStart\(new Date\(now\)\) \|\| earlierRounds\(\{ id: null \}, pr\) < PR_ROUND_BUDGET\);/,'a budget stop carries on once a new day starts, or as soon as a raised budget leaves rounds today');
 assert.match(server,/\|\| !atBudget && !atRabbit && now - Date\.parse\(last\.finishedAt \|\| 0\) > CARRY_DAY\)\) continue;/,'however long ago it stopped');
});

test('a saved repair the agent did not push is pushed by Milo, even when the agent said nothing is left, and retried once',()=>{
 const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
 assert.match(server,/\['local','tooling','blocked','nothing-to-fix'\]\.includes\(entry\.outcome\)/);
 assert.match(server,/\(run\.goal\.published\?\.\[head\]\|\|0\)>=2\)\{reject\('push-limit',[^;]+;continue;\}/);
 assert.equal(JSON.parse(readFileSync(new URL('../factory/default.json',import.meta.url),'utf8')).compute.maxAgents,2);
 assert.match(server,/const newPublication=[^\n]+;[\s\S]*?if\(d\.publication\)command\.publicationRound=round;\n  const code=await once\(command,/);
 assert.match(server,/\}finally\{release\(\);\}/);
 assert.match(resumePrompt({round:2,message:'m'}),/One push meets every gate \(PR maintenance playbook\)/);
 const book=readFileSync(new URL('../library/playbooks/pr-maintenance.md',import.meta.url),'utf8');
 assert.match(book,/\*\*One push meets every gate\.\*\*/);assert.match(book,/report outcome `local`, so Milo\n   pushes it with the hooks/);
});

test('a base that requires resolved conversations keeps a green PR out of ready for review while a thread is open, a minor one too',()=>{
 const green=pr([run('unit','SUCCESS')]),open={count:1,url:'https://gh/pr/1/files',items:[{title:'Retain the report when publication fails',path:'.github/workflows/r.yml',line:80,url:'https://gh/t1'}]};
 const minor={kind:'comment',author:'coderabbitai[bot]',body:'_🟡 Minor_ **Retain the report when publication fails.**',url:'https://gh/t1'};
 const d=goalDecision({entry:ready,pr:green,round:1,activity:[minor],openThreads:open});
 assert.equal(d.resume,true);assert.equal(d.signature,'resolve review threads on abc1234');
 assert.match(d.message,/requires every review conversation resolved before merge and 1 is open: Retain the report when publication fails \(\.github\/workflows\/r\.yml:80\) https:\/\/gh\/t1/);
 assert.match(d.message,/when it is not, reply on the thread with the reason\. Then resolve the thread/);
 const again=goalDecision({entry:ready,pr:green,round:2,rounds:[{signature:'resolve review threads on abc1234',head:'abc1234def'}],openThreads:open});
 assert.equal(again.stop,'blocked');assert.equal(again.owner,'you');assert.match(again.reason,/1 review thread is still open on abc1234/);
 assert.equal(goalDecision({entry:ready,pr:green,round:1,activity:[minor]}).stop,'rfr','without the rule, a minor thread still starts nothing');
 assert.equal(goalDecision({entry:ready,pr:green,round:1,openThreads:null}).stop,'rfr');
 const server=readFileSync(new URL('../server.js',import.meta.url),'utf8'),facts=readFileSync(new URL('../lib/readiness-facts.js',import.meta.url),'utf8');
 assert.match(server,/const openThreads=\(pr\.readinessFacts\?\.threadsRequired\|\|pr\.readinessFacts\?\.threads\?\.unresolved\)\?await reviewThreads\(gh,pr\.repo,pr\.number\)/,'open threads are read fresh on every decision');
 assert.match(facts,/threadsRequired:list\.some\(r=>r\.type==='pull_request'&&r\.parameters\?\.required_review_thread_resolution\)\|\|Boolean\(p\.required_conversation_resolution\?\.enabled\)/);
});

test('a project that settles every CodeRabbit finding gives a minor one a round: challenged first, fixed when not accepted',()=>{
 const green=pr([run('unit','SUCCESS')]),minor={kind:'comment',author:'coderabbitai[bot]',body:'_🟡 Minor_ | _⚡ Quick win_ **Name the env file.**',path:'a.md',line:3,url:'https://gh/c1'};
 assert.equal(goalDecision({entry:ready,pr:green,round:1,activity:[minor],rabbitChallenge:true}).stop,'rfr','without the rule a minor finding starts nothing');
 const d=goalDecision({entry:ready,pr:green,round:1,activity:[minor],rabbitChallenge:true,rabbitSettle:true});
 assert.equal(d.resume,true);assert.match(d.message,/Name the env file/);
 assert.match(d.message,/Do not change code or push for a CodeRabbit finding that has no reply from you yet/);
 assert.match(d.message,/when CodeRabbit's answer accepts the challenge .* resolve the thread; when it does not accept it, or has not answered, fix it in this batch, reply with the commit that fixes it, and resolve the thread/);
 assert.doesNotMatch(d.message,/otherwise leave it open/);
 const open={count:1,url:'https://gh/files',items:[]},sig='resolve review threads on abc1234';
 const once=goalDecision({entry:ready,pr:green,round:2,rounds:[{signature:sig}],openThreads:open,rabbitChallenge:true,rabbitSettle:true});
 assert.equal(once.resume,true,'a second round fixes what the challenge did not settle');assert.match(once.message,/when it did not accept it or has not answered, fix it/);
 assert.equal(goalDecision({entry:ready,pr:green,round:3,rounds:[{signature:sig},{signature:sig}],openThreads:open,rabbitChallenge:true,rabbitSettle:true}).stop,'blocked');
});

test('only a verified absence of CI removes the check requirement', async ()=>{
  const {untested}=await import('../lib/goal.js');
  const ok=c=>({__typename:'StatusContext',context:c,state:'SUCCESS'});
  assert.match(untested({headRefOid:'5644412b',labels:[{name:'needs-ok-to-test'}],statusCheckRollup:[ok('EasyCLA')]}).reason,/No tests have run on 5644412: Prow runs them only after/);
  assert.match(untested({headRefOid:'5644412b',labels:[],statusCheckRollup:[ok('EasyCLA'),{__typename:'StatusContext',context:'tide',state:'PENDING'}]}).reason,/only EasyCLA, tide reported/);
  assert.equal(untested({headRefOid:'a87dcb40',labels:[{name:'ok-to-test'}],statusCheckRollup:[ok('EasyCLA'),ok('pull-kubernetes-unit')]}),null);
  const head='d0e335b05b89bf87ab4a7db0ec4c8a3e98e9ad19',bare={headRefOid:head,labels:[],statusCheckRollup:[],readinessFacts:{head,workflowFiles:0,required:[]}};
  assert.equal(untested(bare),null,'no evidence comment required');
  assert.ok(untested({...bare,checksIncomplete:true}));
  assert.ok(untested({...bare,readinessFacts:{...bare.readinessFacts,head:'old'}}));
  assert.ok(untested({...bare,labels:['needs-ok-to-test']}));
  assert.match(untested({...bare,testingPosted:{head},readinessFacts:{head,workflowFiles:2,required:[]}}).reason,/so it is not ready for review/,'a repository with workflows waits for them');
  assert.ok(untested({...bare,testingPosted:{head},readinessFacts:{head,workflowFiles:0,required:['ci/jenkins']}}),'required external checks still have to run');
  assert.ok(untested({...bare,testingPosted:{head},readinessFacts:{head,workflowFiles:null,required:[]}}),'an unknown workflow count proves nothing');
});

test('an unverified commit keeps a PR from being handed over as ready, even where signing is advisory', async ()=>{
  const {unsignedHead}=await import('../lib/goal.js');
  const head='c5d6d97b83aea3ea685714c4338b282cfdb6dd45',row=state=>({head,rows:[{id:'signatures',state,reason:'1 of 1 commits are not verified.'}]});
  const d=unsignedHead({headRefOid:head,readiness:row('failed')});
  assert.equal(d.resume,true,'the Goal repairs the signatures itself');assert.equal(d.stop,undefined);
  assert.match(d.message,/1 of 1 commits are not verified\. Replace the unverified commits on c5d6d97b83aea3ea685714c4338b282cfdb6dd45 with git commit -S commits/);
  assert.match(d.message,/--force-with-lease=<branch>:c5d6d97b83aea3ea685714c4338b282cfdb6dd45[\s\S]*never to the upstream repository/);
  assert.equal(unsignedHead({headRefOid:head,readiness:row('passed')}),null);
  assert.equal(unsignedHead({headRefOid:'b'.repeat(40),readiness:row('failed')}),null,'readiness for another head says nothing');
});

test('a Goal that stopped on an untested head is taken up again once tests run on it', async ()=>{
  const {classify}=await import('../lib/monitor.js');
  const head='d0e335b05b89bf87ab4a7db0ec4c8a3e98e9ad19',at='2026-12-02T19:27:33.237Z';
  const last={id:'g',action:'goal',status:'completed',finishedAt:at,prIds:['p'],goal:{end:{kind:'blocked',owner:'maintainer',head,reason:'No tests have run on d0e335b, so it is not ready for review.'}}};
  const pr={id:'p',state:'OPEN',number:38,headRefOid:head,baseRefName:'master',mergeable:'MERGEABLE',labels:[],statusCheckRollup:[],reviews:[],comments:[],readinessFacts:{head,workflowFiles:0,required:[]}};
  const cleared=classify({pr,runs:[last],now:Date.parse(at)+60000});
  assert.equal(cleared.state,'stalled');assert.match(cleared.reason,/No CI is configured/);
  const {agentStateKey}=await import('../public/pr-status.js');
  const handed={...pr,readiness:{head,state:'handoff',key:agentStateKey(pr)}};
  assert.equal(classify({pr:handed,runs:[last]}).owner,'reviewers');
  assert.equal(classify({pr:{...handed,mergeable:'CONFLICTING'},runs:[last]}).state,'stalled');
  delete pr.readinessFacts;
  assert.equal(classify({pr,runs:[last],now:Date.parse(at)+60000}).state,'waiting');
  const tested=classify({pr:{...pr,statusCheckRollup:[run('unit','SUCCESS')]},runs:[last],now:Date.parse(at)+60000});
  assert.equal(tested.state,'stalled');assert.match(tested.reason,/Tests have now run on d0e335b/);
});

test('a hand-back waiting for review does not wait on checks of a head that conflicts with its base', ()=>{
  const src=readFileSync(new URL('../lib/goal.js',import.meta.url),'utf8');
  assert.match(src,/const busy=hasConflict\(pr\)\?'':busyOn\(\);/);
});

test('a status a finished workflow left pending is parked: the Goal reads past it to the conflict', async()=>{
 const {parkStatuses,pendingChecks}=await import('../lib/goal.js');
 const status=id=>({__typename:'StatusContext',context:`gate ${id}`,state:'PENDING',targetUrl:`https://github.com/o/r/actions/runs/${id}`});
 const pr={repo:'o/r',headRefOid:'h',statusCheckRollup:[status(1),status(2)]};
 const gh=async args=>JSON.stringify(args[1].includes('?head_sha=')?{workflow_runs:[]}:{status:args[1].endsWith('/1')?'completed':'in_progress'});
 assert.deepEqual(pendingChecks(pr),['gate 1','gate 2']);
 await parkStatuses(pr,gh);
 const {at,...parked}=pr.parkedRuns;
 assert.deepEqual(parked,{head:'h',ids:['1'],names:['gate 1'],approval:[],approvalIds:[]});
 assert.ok(!Number.isNaN(Date.parse(at)),'the parked list records when it was read');
 assert.equal(pendingChecks({...pr,statusCheckRollup:[status(1)]}).length,0,'the finished run is a verdict');
 assert.equal(pendingChecks({...pr,statusCheckRollup:[status(2)]}).length,1,'a run still going is still pending');
 assert.equal(pendingChecks({...pr,headRefOid:'new',statusCheckRollup:[status(1)]}).length,1,'a new head is read again');
 pr.parkedRuns.approval=['CI'];pr.parkedRuns.approvalIds=[45];
 pr.statusCheckRollup=[status(3)];
 await parkStatuses(pr,async args=>{
  if(args[1].includes('?head_sha='))throw Error('Actions list unavailable');
  return JSON.stringify({status:'completed'});
 });
 assert.deepEqual(pr.parkedRuns,{head:'h',ids:['3'],names:['gate 3'],approval:['CI'],approvalIds:[45],at,approvalError:true},'a failed read keeps the time of the list it kept');
});

test('a held workflow whose status links its workflow file is not a running check', async()=>{
 const {pendingChecks}=await import('../lib/goal.js');
 const status={__typename:'StatusContext',context:'OpenShell / Branch Checks',state:'PENDING',targetUrl:'https://github.com/o/r/actions/workflows/branch-checks.yml'};
 const pr={repo:'o/r',headRefOid:'h',statusCheckRollup:[status]};
 assert.deepEqual(pendingChecks(pr),['OpenShell / Branch Checks']);
 const held={id:7,name:'Branch Checks',workflow:'branch-checks.yml',status:'completed',conclusion:'action_required'};
 assert.deepEqual(pendingChecks({...pr,evidence:{head:'h',workflows:[held]}}),[]);
 assert.deepEqual(pendingChecks({...pr,evidence:{head:'old',workflows:[held]}}),['OpenShell / Branch Checks'],'evidence of another head does not count');
 const {latestWorkflows}=await import('../lib/ci-evidence.js');
 const run={id:8,workflow_id:3,event:'pull_request',name:'Branch Checks',path:'.github/workflows/branch-checks.yml',head_sha:'h',status:'completed',conclusion:'action_required',html_url:'https://github.com/o/r/actions/runs/8'};
 assert.deepEqual(pendingChecks({...pr,evidence:{head:'h',workflows:latestWorkflows([run],'h')}}),[],'evidence read from GitHub names the workflow file');
});

test('a fork approval hand-back becomes a wait for the exact run IDs while independent work still proceeds',async()=>{
 const {parkStatuses,approvalRepairPending,approvalWaitOwner}=await import('../lib/goal.js');
 const p=pr([],{id:'pr',repo:'o/r',number:5,mergeable:'MERGEABLE'});
 const held=(id,head_sha=p.headRefOid,number=p.number)=>({id,name:'Tests',head_sha,conclusion:'action_required',pull_requests:[{number}]});
 await parkStatuses(p,async()=>JSON.stringify({workflow_runs:[held(22),held(11),held(33,'older'),held(44,p.headRefOid,9)]}));
 p.statusCheckRollup=[{...run('Tests','ACTION_REQUIRED'),detailsUrl:'https://github.com/o/r/actions/runs/22/job/1'}];
 const entry={outcome:'upstream',next:'wait-maintainer',owner:'maintainer',reason:'Tests require workflow approval on this fork.'};
 const args={entry,pr:p,round:1,e2e:{state:'pending'},canDispatch:true};
 const d=goalDecision(args),wait={head:p.headRefOid,runIds:[11,22]};
 assert.deepEqual(d.approvalWait,wait);
 assert.equal(d.stop,'blocked');
 const parked={status:'completed',action:'goal',prIds:[p.id],goal:{approvalWait:wait}};
 assert.equal(approvalWaitOwner(p,[parked]),parked);
 assert.equal(approvalWaitOwner({...p,headRefOid:'new'},[parked]),null);
 assert.equal(approvalRepairPending(p,args.e2e),false);
 const draft={...p,isDraft:true,statusCheckRollup:[]};
 assert.equal(goalDecision({...args,pr:draft,markReady:true,settling:true}).promote,undefined);
 assert.equal(promoteNow({pr:draft,markReady:true,ready:{state:'eligible',head:p.headRefOid},decision:d}),false);
 const unlisted={...p,parkedRuns:{head:p.headRefOid,approval:[],approvalIds:[]},statusCheckRollup:[run('lint','SUCCESS')],
  evidence:{head:p.headRefOid,workflows:[{id:55,conclusion:'action_required'}]}};
 assert.deepEqual(goalDecision({...args,pr:unlisted}).approvalWait,{head:p.headRefOid,runIds:[55]});
 unlisted.evidence.workflows[0].id=undefined;
 const unkeyed=goalDecision({...args,pr:unlisted,entry:ready,e2e:null});
 assert.equal(unkeyed.stop,'blocked','a positive approval signal with no run IDs still prevents readiness');
 assert.equal(unkeyed.approvalWait,undefined);
 const conflict={...p,mergeable:'CONFLICTING'};
 assert.equal(approvalRepairPending(conflict),true);
 assert.match(goalDecision({...args,pr:conflict}).signature,/merge conflict/);
 const failed={...p,statusCheckRollup:[...p.statusCheckRollup,run('compiler','FAILURE')]};
 assert.equal(approvalRepairPending(failed),true);
 assert.match(goalDecision({...args,pr:failed}).signature,/compiler/);
 const linked={...p,evidence:{head:p.headRefOid,linked:[{name:'Review gate',status:'completed',conclusion:'failure'}]}};
 assert.equal(approvalRepairPending(linked),true);
 const proof=goalDecision({...args,qualification:{runs:[{repo:'fork/r',id:55,status:'completed',conclusion:'success'}]}});
 assert.equal(proof.resume,true,'separate proof continues without discharging upstream approval');
});

test('a draft held only by a parked status ends with its owner; a conflict still gets its round first',()=>{
 const readiness={__typename:'StatusContext',context:'PR readiness',state:'PENDING',targetUrl:'https://github.com/o/r/actions/runs/9'};
 const parkedRuns={head:'abc1234def',ids:['9'],names:['PR readiness'],approval:['CI']};
 const d=goalDecision({entry:{next:'wait-review',owner:'you'},pr:pr([run('unit','SUCCESS'),readiness],{isDraft:true,mergeable:'MERGEABLE',parkedRuns}),round:1});
 assert.equal(d.stop,'draft');assert.equal(d.owner,'you');
 assert.match(d.reason,/PR readiness stays pending while it is a draft: complete the PR's human declarations and mark it ready/);
 assert.match(d.reason,/CI then wait for a maintainer to approve running workflows/);
 assert.ok(goalDecision({entry:{next:'wait-review',owner:'you'},pr:pr([readiness],{isDraft:true,mergeable:'CONFLICTING',parkedRuns}),round:1}).resume,'the conflict round is not blocked by the parked status');
 const ready=goalDecision({entry:{next:'wait-review',owner:'you'},pr:pr([run('unit','SUCCESS')],{mergeable:'MERGEABLE',parkedRuns:{...parkedRuns,ids:[],names:[]}}),round:1});
 assert.equal(ready.stop,'blocked');assert.equal(ready.owner,'maintainer');
 assert.equal(goalDecision({entry:{next:'wait-review',owner:'you'},pr:pr([readiness],{isDraft:true}),round:1}).wait,true,'unchecked statuses still wait');
 const marked=goalDecision({entry:{next:'wait-review',owner:'you'},pr:pr([run('unit','SUCCESS'),readiness],{mergeable:'MERGEABLE',parkedRuns}),round:1});
 assert.equal(marked.owner,'you');assert.match(marked.reason,/until its human owner completes the PR's declarations.*CI then wait for a maintainer/);
});

test('repeated rounds on an unchanged head stop stuck even when restarts interrupted earlier rounds or 4+ hours elapsed',()=>{
 const p=pr([run('unit','FAILURE')]),head=p.headRefOid,now=Date.parse('2026-12-14T02:00:00Z');
 const interrupted=Array.from({length:4},(_,i)=>({round:i+1,head,signature:'publish saved repair 3051683',interrupted:true,at:new Date(now-(4-i)*15*60000).toISOString()}));
 const byCount=goalDecision({entry:{next:'repair'},pr:p,round:5,rounds:interrupted,now});
 assert.equal(byCount.stop,'stuck');
 assert.match(byCount.reason,/repeated 4 times on unchanged head/);

 const stale=[{round:1,head,signature:'publish saved repair 2a6baee',interrupted:true,at:new Date(now-5*3600000).toISOString()}];
 const byWall=goalDecision({entry:{next:'repair'},pr:p,round:2,rounds:stale,now});
 assert.equal(byWall.stop,'stuck');
 assert.match(byWall.reason,/spent over 4 hours on unchanged head/);

 // Moving the head resets both unchanged-head caps.
 const moved=goalDecision({entry:{next:'repair'},pr:{...p,headRefOid:'newhead9999'},round:5,rounds:interrupted,now});
 assert.equal(moved.resume,true);
});
