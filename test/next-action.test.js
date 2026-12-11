// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import {test} from 'node:test';import assert from 'node:assert/strict';import {nextAction,maintainerAsk,ASK_QUIET,agentStateKey,prSignals,journeyTrouble,reviewDisposition,currentPRStatus} from '../public/pr-status.js';
import {summarizePR} from '../lib/domain.js';
test('an agent step applies only while the head and GitHub state it was judged on are unchanged',()=>{
 const pr={state:'OPEN',headRefOid:'h1',isDraft:true,reviewDecision:'REVIEW_REQUIRED',statusCheckRollup:[{name:'audit',conclusion:'FAILURE'}]};
 pr.agentNext={next:'retry-repair',owner:'you',reason:'tunnel stop exits 0 after refusing to stop.',head:'h1',key:agentStateKey(pr),runId:'r'};
 assert.equal(nextAction(pr).label,'Retry Repair');assert.equal(nextAction(pr).action,'repair');assert.equal(nextAction(pr).fromRun,'r');
 assert.equal(nextAction({...pr,headRefOid:'h2'}).label,'Investigate CI failures','new head');
 assert.equal(nextAction({...pr,statusCheckRollup:[{name:'audit',conclusion:'SUCCESS'}]}).label,'Mark ready for review','CI changed');
 pr.agentNext={...pr.agentNext,next:'wait-upstream',owner:'upstream',reason:'Audit fails repo-wide; fix in #12507.'};
 assert.equal(nextAction(pr).owner,'Upstream');assert.equal(maintainerAsk(pr),null);
 pr.agentNext={...pr.agentNext,next:'comment',owner:'maintainer',comment:'Could a maintainer approve CI?'};
 assert.equal(maintainerAsk(pr).text,'Could a maintainer approve CI?');assert.equal(maintainerAsk(pr).key,'agent:h1');
 assert.equal(nextAction(pr).label,'Ask on the PR');
 const promoted={...pr,isDraft:false,statusCheckRollup:[{name:'audit',conclusion:'SUCCESS'}],agentNext:{...pr.agentNext,next:'mark-ready',at:'2026-10-01T10:00:00Z'}};
 promoted.readiness={state:'review-running',detail:'Waiting on CodeRabbit.',head:'h1',key:agentStateKey(promoted),at:'2026-10-01T11:00:00Z'};
 assert.equal(nextAction(promoted).label,'Wait for post-promotion checks','a newer live readiness check outranks the agent verdict');
 assert.notEqual(nextAction({...promoted,isDraft:true}).label,'Wait for post-promotion checks','readiness for another draft state does not apply');
 const own=nextAction({...pr,maintainer:'maintain'});
 assert.equal(own.owner,'You');assert.equal(own.label,'Decide as maintainer');assert.equal(own.action,'repair');
});
test('a conflict the last Repair resolved locally shows that Repair step, not a generic conflict repair',()=>{
 const pr={state:'OPEN',headRefOid:'h',mergeable:'CONFLICTING',reviewDecision:'CHANGES_REQUESTED'};
 assert.equal(nextAction(pr).label,'Repair conflicts');
 pr.agentNext={outcome:'local',next:'retry-repair',owner:'you',reason:'Saved locally; sandbox blocked full validation.',head:'h',key:agentStateKey(pr),runId:'r'};
 assert.equal(nextAction(pr).label,'Retry Repair');assert.match(nextAction(pr).detail,/Saved locally/);
 assert.equal(nextAction({...pr,mergeable:'MERGEABLE'}).fromRun,undefined,'a different conflict state invalidates the step');
});
test('a PR superseded by a landed duplicate is offered for closing, even though it now conflicts',()=>{
 const pr={state:'OPEN',headRefOid:'h',mergeable:'CONFLICTING',reviewDecision:'APPROVED'};
 pr.agentNext={next:'close',owner:'you',by:637,reason:'Main contains the equivalent fix from merged #637.',comment:'Closing as a duplicate of #637.',head:'h',key:agentStateKey(pr),runId:'r'};
 const step=nextAction(pr);
 assert.equal(step.label,'Close as duplicate of #637');assert.equal(step.owner,'You');assert.equal(step.action,null);
 const ask=maintainerAsk(pr);
 assert.equal(ask.close,true);assert.equal(ask.key,'close:h');assert.equal(ask.text,'Closing as a duplicate of #637.');
 assert.equal(maintainerAsk({...pr,asks:{'close:h':{at:'x'}}}),null,'not offered again once posted');
 pr.agentNext={...pr.agentNext,next:'wait-upstream'};
 assert.equal(nextAction(pr).label,'Repair conflicts','a wait verdict still yields to a conflict');
});
test('review required belongs to reviewer; unverified requested changes retain uncertainty',()=>{
 assert.equal(nextAction({state:'OPEN',reviewDecision:'REVIEW_REQUIRED'}).owner,'Reviewer / maintainer');
 const unverified=nextAction({state:'OPEN',reviewDecision:'CHANGES_REQUESTED'});
 assert.equal(unverified.action,'repair','Reload cannot verify fixes, so it is not offered as the way forward');assert.equal(unverified.label,'Check fixes against the review');
});
test('a current-head wait-review verdict answers an earlier change request in status and next step alike',()=>{
 const pr={state:'OPEN',headRefOid:'h2',reviewDecision:'CHANGES_REQUESTED'};
 assert.equal(reviewDisposition(pr),'unknown');assert.equal(currentPRStatus(pr).label,'Queued');
 pr.agentNext={next:'wait-review',owner:'reviewer',reason:'Head h2 addresses the reviewed blockers.',head:'h2',key:agentStateKey(pr),runId:'r'};
 assert.equal(reviewDisposition(pr),'addressed');assert.equal(currentPRStatus(pr).label,'Queued');assert.equal(nextAction(pr).label,'Await required review');
 pr.headRefOid='h3';
 assert.equal(reviewDisposition(pr),'unknown','a verdict on an older head no longer counts');
});
test('a Repair or Goal that pushed the current head answers an earlier change request, unless it asked to retry',()=>{
 const pr={state:'OPEN',headRefOid:'h2',reviewDecision:'CHANGES_REQUESTED',repairPush:{head:'h2',runId:'r',action:'goal',next:null}};
 assert.equal(reviewDisposition(pr),'addressed');assert.equal(currentPRStatus(pr).label,'Queued');
 assert.match(nextAction(pr).detail,/Goal pushed this head h2/);
 assert.equal(reviewDisposition({...pr,repairPush:{...pr.repairPush,next:'retry-repair'}}),'unknown');
 assert.equal(reviewDisposition({...pr,headRefOid:'h3'}),'unknown','a later push outside Warp Speed is not covered');
 assert.equal(reviewDisposition({...pr,reviews:[{state:'CHANGES_REQUESTED',author:{login:'rng'},commit:{oid:'h2'},submittedAt:'2026-10-04T00:00:00Z'}]}),'actionable','a new request on the pushed head still needs work');
});
test('a waiting or ready checklist never outranks failed checks, a CI approval or a recorded approval',()=>{
 const base={state:'OPEN',headRefOid:'h',statusCheckRollup:[{name:'tests',status:'COMPLETED',conclusion:'FAILURE'}]};
 const at=pr=>({...pr,readiness:{state:'review-running',detail:'Waiting on Runs on ready for review.',head:'h',key:agentStateKey(pr),at:'2026-10-03T00:00:00Z'}});
 const failing=at(base);
 assert.equal(nextAction(failing).label,'Investigate CI failures');assert.equal(currentPRStatus(failing).label,'Queued');
 const approved={state:'OPEN',headRefOid:'h',reviewDecision:'APPROVED'};
 const handoff={...approved,readiness:{state:'handoff',detail:'Every applicable gate passed on this head. Human review is next.',head:'h',key:agentStateKey(approved),at:'2026-10-03T00:00:00Z'}};
 assert.equal(nextAction(handoff).label,'Approved, awaits merge');
 const drafted={state:'OPEN',isDraft:true,headRefOid:'h',reviewDecision:'REVIEW_REQUIRED',mergeable:'MERGEABLE',statusCheckRollup:[{name:'cli-tests',status:'COMPLETED',conclusion:'FAILURE'}]};
 const staleWait={...drafted,agentNext:{next:'wait-review',owner:'reviewer',reason:'CI pending.',head:'h',key:agentStateKey(drafted),at:'2026-10-04T00:00:00Z'}};
 assert.equal(nextAction(staleWait).label,'Investigate CI failures','a waiting verdict does not survive a draft with failing checks');
 const unasked={state:'OPEN',headRefOid:'h',reviewDecision:'REVIEW_REQUIRED'},ready=r=>({...r,readiness:{state:'handoff',detail:'Every applicable gate passed on this head. Human review is next.',head:'h',key:agentStateKey(r),at:'2026-10-03T00:00:00Z'}});
 assert.deepEqual([nextAction(ready({...unasked,maintainer:'write'})).owner,nextAction(ready({...unasked,maintainer:'write'})).action],['You','request-review'],'a maintainer picks the reviewers');
 assert.deepEqual([nextAction(ready(unasked)).owner,nextAction(ready(unasked)).label,nextAction(ready(unasked)).action],['Reviewer / maintainer','Await a reviewer','request-review'],'a contributor cannot request reviewers, only post a handoff comment');
 assert.equal(nextAction(ready({...unasked,reviewRequests:[{login:'rsliter'}]})).label,'Await required review');
 assert.deepEqual(nextAction(ready({...unasked,reviewRequests:[{login:'ericksoa'},{login:'cv'}]})).asked,['ericksoa','cv'],'the list row can say who has it');
 const quiet={state:'OPEN',headRefOid:'h'};
 const running={...quiet,readiness:{state:'review-running',detail:'Waiting on Runs on ready for review.',head:'h',key:agentStateKey(quiet),at:'2026-10-03T00:00:00Z'}};
 assert.equal(currentPRStatus(running).label,'Checks running');assert.equal(nextAction(running).label,'Wait for post-promotion checks');
 const waiting={...quiet,agentNext:{next:'wait-maintainer',owner:'maintainer',reason:'Only a maintainer can merge.',head:'h',key:agentStateKey(quiet),runId:'r'}};
 assert.equal(currentPRStatus(waiting).label,'Queued');
});
test('a verdict judged while CI ran survives CI finishing green, not a new failure',()=>{
 const pr={state:'OPEN',headRefOid:'h',reviewDecision:'CHANGES_REQUESTED',statusCheckRollup:[{name:'lint',status:'COMPLETED',conclusion:'SUCCESS'},{name:'test-unit',status:'IN_PROGRESS'}]};
 pr.agentNext={next:'wait-review',owner:'reviewer',reason:'Answers rng1995 review; unit CI running.',head:'h',key:agentStateKey(pr),runId:'r'};
 pr.statusCheckRollup=[pr.statusCheckRollup[0],{name:'test-unit',status:'COMPLETED',conclusion:'SUCCESS'}];
 assert.equal(nextAction(pr).label,'Await required review');assert.equal(currentPRStatus(pr).label,'Queued');
 pr.statusCheckRollup=[pr.statusCheckRollup[0],{name:'test-unit',status:'COMPLETED',conclusion:'FAILURE'}];
 assert.equal(nextAction(pr).label,'Investigate CI failures');
});
test('failed CI still needs investigation while waiting for review',()=>{const advice=nextAction({state:'OPEN',reviewDecision:'REVIEW_REQUIRED',statusCheckRollup:[{name:'tests',status:'COMPLETED',conclusion:'FAILURE'}]});assert.equal(advice.owner,'You');assert.equal(advice.label,'Investigate CI failures');});
test('a label-only check failure belongs to a maintainer, not a repair',()=>{
 const advice=nextAction({state:'OPEN',reviewDecision:'REVIEW_REQUIRED',statusCheckRollup:[{context:'Label Checker',state:'FAILURE'},{name:'DCO',conclusion:'SUCCESS'}]});
 assert.equal(advice.owner,'Maintainer');assert.equal(advice.label,'Add required labels');assert.equal(advice.action,null);
 assert.equal(nextAction({state:'OPEN',statusCheckRollup:[{context:'Label Checker',state:'FAILURE'},{name:'tests',conclusion:'FAILURE'}]}).label,'Investigate CI failures');
});
test('maintainer-owned steps suggest a comment once per head',()=>{
 const pr={state:'OPEN',headRefOid:'abc',reviewDecision:'REVIEW_REQUIRED',statusCheckRollup:[{context:'Label Checker',state:'FAILURE'}]};
 const ask=maintainerAsk(pr);
 assert.equal(ask.key,'labels:abc');assert.match(ask.text,/Label Checker is the only failing check/);
 pr.asks={'labels:abc':{at:'2026-09-30T00:00:00Z'}};assert.equal(maintainerAsk(pr),null);
 pr.headRefOid='def';assert.equal(maintainerAsk(pr).key,'labels:def');
 assert.equal(maintainerAsk({state:'OPEN',statusCheckRollup:[{name:'tests',conclusion:'FAILURE'}]}),null);
});
test('a review nudge waits until the PR has been quiet',()=>{
 const now=Date.parse('2026-09-30T00:00:00Z'),pr={state:'OPEN',headRefOid:'abc',reviewDecision:'REVIEW_REQUIRED',reviewRequests:[{login:'alice'},{name:'nat-developers'}],statusCheckRollup:[{name:'tests',conclusion:'SUCCESS'}],updatedAt:new Date(now-ASK_QUIET+1).toISOString()};
 assert.equal(maintainerAsk(pr,now),null);
 pr.updatedAt=new Date(now-ASK_QUIET).toISOString();
 assert.match(maintainerAsk(pr,now).text,/^@alice Checks are green/);
 assert.equal(maintainerAsk({...pr,statusCheckRollup:[]},now).text,'@alice Could you review this when you have a chance?');
 assert.equal(maintainerAsk({...pr,isDraft:true},now),null);
});
test('earlier CodeRabbit findings and missing evidence do not assert current repair needs',()=>{const advice=nextAction({state:'OPEN',reviewDecision:'REVIEW_REQUIRED',headRefOid:'new',reviews:[{author:{login:'coderabbitai'},state:'CHANGES_REQUESTED',commit:{oid:'old'}}]});assert.equal(advice.owner,'Reviewer / maintainer');assert.equal(nextAction({state:'OPEN',error:'offline'}).owner,'Unknown');});
test('failure counts come from the live check list, not the last run snapshot',()=>{
 const pr={state:'OPEN',headRefOid:'h',statusCheckRollup:[{name:'PR npm audit',conclusion:'FAILURE'},{name:'reviewed-npm-audit',conclusion:'FAILURE'},{name:'checks',conclusion:'FAILURE'},{name:'build',conclusion:'SUCCESS'}],evidence:{head:'h',workflows:[{status:'completed',conclusion:'failure'},{status:'completed',conclusion:'success'}]}};
 assert.equal(prSignals(pr).ci.failed,3);assert.equal(prSignals(pr).ci.passed,1);
 assert.equal(prSignals({...pr,statusCheckRollup:[]}).ci.failed,1,'the snapshot is used only when GitHub lists no checks');
});
test('duplicate runs on one head count each check once and a skipped copy cannot hide a failure',()=>{
 const wf='CI / Pull Request',c=(name,conclusion,startedAt)=>({workflowName:wf,name,conclusion,status:'COMPLETED',startedAt});
 const rollup=[c('reviewed-npm-audit','FAILURE','2026-09-30T04:25:16Z'),c('reviewed-npm-audit','SKIPPED','2026-09-30T04:25:38Z'),c('checks','FAILURE','2026-09-30T04:40:45Z'),c('checks','SUCCESS','2026-09-30T04:25:42Z'),c('build','SKIPPED','2026-09-30T04:25:01Z'),c('build','SUCCESS','2026-09-30T04:25:40Z'),{workflowName:'Other',name:'checks',conclusion:'SUCCESS',status:'COMPLETED'}];
 const ci=prSignals({state:'OPEN',statusCheckRollup:rollup}).ci,list=summarizePR({state:'OPEN',statusCheckRollup:rollup}).checks;
 assert.deepEqual([ci.total,ci.failed,ci.passed],[4,2,2]);
 assert.deepEqual([list.total,list.failed,list.passed],[ci.total,ci.failed,ci.passed],'the PR list and Live count the same checks');
});
test('approval-gated exact-head workflows override passing summary checks',()=>{
 const pr={state:'OPEN',headRefOid:'current',statusCheckRollup:[{name:'CLA',conclusion:'SUCCESS'}],evidence:{head:'current',workflows:[{status:'completed',conclusion:'action_required'}]}};
 assert.equal(nextAction(pr).owner,'Maintainer');assert.equal(nextAction(pr).label,'Approve CI workflows');
 pr.evidence.head='old';assert.notEqual(nextAction(pr).label,'Approve CI workflows');
});
test('clean draft asks the user to mark it ready instead of rerunning an agent',()=>{
 const advice=nextAction({state:'OPEN',isDraft:true,mergeable:'MERGEABLE',reviewDecision:'REVIEW_REQUIRED',statusCheckRollup:[{name:'check-approval',conclusion:'SKIPPED'},{name:'DCO',conclusion:'SUCCESS'}]});
 assert.equal(advice.owner,'You');assert.equal(advice.label,'Mark ready for review');assert.equal(advice.action,null);assert.match(advice.detail,/leaves drafts as drafts/);
});
test('a clean draft in a project that lets Warp Speed leave draft is Warp Speed\'s step, never the user\'s',()=>{
 const pr={state:'OPEN',isDraft:true,draftExitAuto:true,headRefOid:'h1',mergeable:'MERGEABLE',reviewDecision:'REVIEW_REQUIRED',statusCheckRollup:[{name:'DCO',conclusion:'SUCCESS'}]};
 const plain=nextAction(pr);assert.equal(plain.owner,'Warp Speed');assert.equal(plain.label,'Warp Speed takes it out of draft');assert.equal(plain.action,null);
 const key=agentStateKey(pr);
 assert.equal(nextAction({...pr,readiness:{state:'eligible',head:'h1',key,detail:'Every draft-exit gate passed.',at:'2026-10-26T00:00:00Z'}}).owner,'Warp Speed');
 assert.equal(nextAction({...pr,agentNext:{next:'mark-ready',head:'h1',key,reason:'Only the draft state remains.',at:'2026-10-26T00:00:00Z'}}).owner,'Warp Speed');
 assert.equal(nextAction({...pr,draftExitAuto:false,agentNext:{next:'mark-ready',head:'h1',key,at:'2026-10-26T00:00:00Z'}}).owner,'You');
});
test('a failed follow-up gate linked to this head by run name blocks draft exit',async()=>{
 const {linkedWorkflows}=await import('../lib/ci-evidence.js');
 const head='f3b1c4742db4d73dc916fde7f9a71b63dc8bed5f',run=(name,extra={})=>({id:1,workflow_id:9,event:'workflow_run',head_sha:'main1',name,status:'completed',conclusion:'failure',created_at:'2026-10-01T16:40:00Z',html_url:'u',...extra});
 const linked=linkedWorkflows([run(`Advisor after CI PR #12490 head ${head} base b gate true`),run(`Advisor after CI PR #12491 head ${head} base b`,{workflow_id:8}),run('Advisor after CI PR #12490 head 0000000 base b',{workflow_id:7})],{number:12490,headRefOid:head});
 assert.equal(linked.length,1,'only runs naming this PR and its full head count');
 const pr={state:'OPEN',isDraft:true,headRefOid:head,mergeable:'MERGEABLE',statusCheckRollup:[{name:'DCO',conclusion:'SUCCESS'}],evidence:{head,workflows:[],linked}};
 const advice=nextAction(pr);
 assert.equal(advice.label,'Repair review gate findings');assert.match(advice.detail,/^Advisor after CI failed/);assert.equal(advice.action,'repair');
 assert.equal(nextAction({...pr,evidence:{...pr.evidence,linked:[{...linked[0],conclusion:'success'}]}}).label,'Mark ready for review');
});
test('a draft with checks still running waits for CI before draft exit',()=>{
 const advice=nextAction({state:'OPEN',isDraft:true,mergeable:'MERGEABLE',reviewDecision:'REVIEW_REQUIRED',statusCheckRollup:[{name:'DCO',conclusion:'SUCCESS'},{name:'cli-test-shards (1)',status:'IN_PROGRESS'}]});
 assert.equal(advice.owner,'CI');assert.equal(advice.label,'Wait for checks');assert.match(advice.detail,/draft exit/);
});
test('requested reviewers are recognized even when reviewDecision is empty',()=>{assert.equal(nextAction({state:'OPEN',reviewDecision:'',reviewRequests:[{login:'owner'}]}).owner,'Reviewer / maintainer');});

test('the journey places an open problem where it sits',()=>{
 const red={state:'COMPLETED',conclusion:'FAILURE',name:'test',workflowName:'ci'};
 assert.equal(journeyTrouble({mergeable:'CONFLICTING',statusCheckRollup:[red]}),'push','a conflict outranks red CI');
 assert.equal(journeyTrouble({mergeable:'MERGEABLE',statusCheckRollup:[red]}),'ci');
 assert.equal(journeyTrouble({mergeable:'MERGEABLE',statusCheckRollup:[],reviewDecision:'CHANGES_REQUESTED'}),'queue');
});

test('open PRs group by who acts next and sort inside each group',async()=>{
 const {groupPRs,prGroup}=await import('../public/pr-status.js');
 assert.equal(prGroup({owner:'You'}),'you');assert.equal(prGroup({owner:'warpspeed',running:true}),'motion');assert.equal(prGroup({owner:'CI'}),'motion');
 assert.equal(prGroup({owner:'Reviewer / maintainer'}),'waiting');for(const owner of ['Reviewer / maintainer','Maintainer'])assert.equal(prGroup({owner},{ask:{title:'Ask a maintainer'}}),'waiting','a comment you could post leaves the step with them');
 assert.equal(prGroup({owner:'CI',label:'Wait for post-promotion checks'}),'motion');
 const at=d=>`2026-10-0${d}T00:00:00Z`,fail=[{name:'t',status:'COMPLETED',conclusion:'FAILURE'}];
 const prs=[
  {id:'draft',isDraft:true,updatedAt:at(1),n:{owner:'You',label:'Fix 1 Advisor finding'}},
  {id:'ci-red',updatedAt:at(5),statusCheckRollup:fail,n:{owner:'You',label:'Investigate CI failures'}},
  {id:'conflict',isDraft:true,updatedAt:at(6),n:{owner:'You',label:'Repair conflicts'}},
  {id:'old-wait',updatedAt:at(1),n:{owner:'Reviewer / maintainer',label:'Await required review'}},
  {id:'new-wait',updatedAt:at(4),n:{owner:'Maintainer',label:'x'}},
  {id:'ci',updatedAt:at(3),n:{owner:'CI',label:'Wait for checks'}},
  {id:'run',updatedAt:at(2),n:{owner:'warpspeed',running:true,label:'Repairing'}},
 ];
 const g=Object.fromEntries(groupPRs(prs,{next:p=>p.n}).map(x=>[x.id,x.rows.map(r=>r.pr.id)]));
 assert.deepEqual(g.you,['ci-red','conflict','draft'],'blocking first, then the rest by longest idle');
 assert.deepEqual(g.motion,['run','ci']);assert.deepEqual(g.waiting,['old-wait','new-wait'],'longest wait first');
});
test('a head CodeRabbit has not reviewed is Repair\'s: its Goal asks CodeRabbit, waits, and settles what it finds',()=>{
 const pr={state:'OPEN',headRefOid:'d7ff27bceeb5',isDraft:false,reviewDecision:'REVIEW_REQUIRED',statusCheckRollup:[{name:'test',conclusion:'SUCCESS'}]};
 const rows=state=>[{id:'coderabbit',kind:'review-tool',state,applicability:'required',reason:'Last review was on 785e6a1, not this head.'}];
 const at=s=>({...pr,readiness:{state:'blocked',gate:'coderabbit',detail:'CodeRabbit: Last review was on 785e6a1, not this head.',rows:rows(s),head:pr.headRefOid,key:agentStateKey(pr),at:'2026-11-06T05:00:00Z'}});
 const n=nextAction(at('stale'));
 assert.equal(n.label,'Ask CodeRabbit to review');assert.equal(n.action,'repair');assert.equal(n.rabbitAsk,true);assert.match(n.detail,/Repair asks it, waits for its review, then settles each finding/);
 assert.equal(maintainerAsk(at('stale')),null,'no one-off comment: the Repair Goal posts the ask');
 assert.equal(nextAction(at('failed')).action,'repair','findings that stand are still repaired');
});
test('a newer readiness pass that finds a station Repair can fix outranks the last round handing the PR to a maintainer',()=>{
 const pr={state:'OPEN',headRefOid:'c1417f9ace16',isDraft:false,statusCheckRollup:[{name:'test',conclusion:'SUCCESS'}],
  agentNext:{head:'c1417f9ace16',next:'wait-maintainer',outcome:'blocked',reason:'Automatic approval review blocked the fix reply.',at:'2026-11-06T08:23:57Z'},
  readiness:{state:'blocked',gate:'findings',detail:'Open inline threads: 1 open inline thread (1 from bots).',rows:[{id:'findings',state:'failed',tally:{rabbit:1,others:0}}],head:'c1417f9ace16',at:'2026-11-06T15:30:00Z'}};
 pr.readiness.key=agentStateKey(pr);
 const n=nextAction(pr);
 assert.equal(n.action,'repair');assert.equal(n.label,'Resolve CodeRabbit findings');
});
test('E2E coverage a Repair on this head found it cannot give is a question for reviewers, not another Repair',()=>{
 const pr={state:'OPEN',headRefOid:'h1',isDraft:false,reviewDecision:'REVIEW_REQUIRED',mergeable:'MERGEABLE',statusCheckRollup:[{name:'Tests',conclusion:'SUCCESS'}]};
 const detail='Advisor after CI: No code findings. E2E coverage unresolved in 1 area (delivery-flow).';
 pr.readiness={state:'blocked',gate:'gate:Advisor after CI',gateName:'Advisor after CI',coverage:true,detail,head:'h1',at:'2026-01-02',rows:[{id:'dispatch',state:'passed'},{id:'gate:Advisor after CI',state:'failed'}]};
 pr.readiness.key=agentStateKey(pr);
 assert.equal(nextAction(pr).action,'repair','before any Repair tried, Repair clears it');
 pr.agentNext={next:'wait-maintainer',owner:'maintainer',reason:'It needs a live DGX Spark turn this run cannot execute.',head:'h1',key:agentStateKey(pr),runId:'r',at:'2026-01-01'};
 const n=nextAction(pr);
 assert.equal(n.action,'request-review');assert.equal(n.label,'Ask reviewers about the uncovered E2E');assert.match(n.detail,/live DGX Spark turn[\s\S]*Reviewers decide it/);
 pr.reviewRequests=[{login:'rsliter'},{login:'prekshivyas'}];
 const asked=nextAction(pr);
 assert.equal(asked.action,null,'reviewers already asked: nothing for you to press');
 assert.equal(asked.owner,'Reviewers');assert.match(asked.detail,/rsliter, prekshivyas are asked to review/);
});

test('CI that never started says so, and counts the runs GitHub holds for approval',()=>{
 const pr={state:'OPEN',headRefOid:'h',isDraft:false,statusCheckRollup:[]};
 pr.readiness={state:'blocked',gate:'checks:ci',detail:'Tests: CI required not reported',rows:[{id:'checks:ci',kind:'checks',state:'missing'}],head:'h',key:agentStateKey(pr),at:'2026-11-17T00:00:00Z'};
 assert.equal(nextAction(pr).label,'CI not started');
 const held=nextAction({...pr,parkedRuns:{head:'h',ids:[],names:[],approval:['CI','Nix']}});
 assert.deepEqual([held.owner,held.label],['Maintainer','CI awaits approval']);
 assert.equal(held.detail,'2 workflows wait for a maintainer to approve running them on this fork.');
 assert.deepEqual(held.held,['CI','Nix']);
 assert.match(nextAction({...pr,parkedRuns:{head:'h',ids:[],names:[],approval:['CI']}}).detail,/^CI waits for a maintainer/);
});
