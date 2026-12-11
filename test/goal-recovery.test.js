// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {refreshFailures,failureCause,matchingFailures,goalDecision,preserveGoalWait,dependencyLanded,codeRabbitReceipt} from '../lib/goal.js';

const head='a'.repeat(40),ready={outcome:'upstream',next:'wait-maintainer',reason:'The prerequisite failed.'};
const check=(name='selector',id=42)=>({name,status:'COMPLETED',conclusion:'FAILURE',detailsUrl:`https://github.com/o/r/actions/runs/${id}/job/100`});
const pr=(extra={})=>({id:'p',number:7,repo:'o/r',state:'OPEN',baseRefName:'main',headRefOid:head,statusCheckRollup:[check()],...extra});
function fixture({attempt=2,conclusion='failure',log='##[error] npm audit failed GHSA-aaaa-bbbb-cccc',blobs=[['package-lock.json','lock'],['src/app.js','code']],prerequisite=false}={}){
 const calls=[];
 const gh=async args=>{
  const path=args.at(-1);calls.push(path);
  if(path.endsWith('/actions/runs/42'))return JSON.stringify({id:42,head_sha:head,run_attempt:attempt,status:'completed',conclusion,path:'.github/workflows/test.yml'});
  if(path.includes('/attempts/'))return JSON.stringify({jobs:[{id:100,name:'selector',status:'completed',conclusion}]});
  if(path.endsWith('/logs'))return log;
  if(path.includes('/git/trees/'))return JSON.stringify({tree:blobs.map(([path,sha])=>({path,sha,type:'blob'}))});
  if(path.includes('/actions/runs?'))return JSON.stringify({workflow_runs:prerequisite?[{id:41,head_sha:head,run_attempt:2,status:'completed',conclusion:'success',name:'Managed images'}]:[]});
  throw new Error(path);
 };
 return {gh,calls};
}

test('pending image retries precede every terminal hand-back and survive worker exit',()=>{
 const p=pr({statusCheckRollup:[{...check('image'),status:'IN_PROGRESS',conclusion:null}]});
 for(const outcome of ['local','upstream','blocked']){
  const d=goalDecision({pr:p,entry:{...ready,outcome},round:12,waitingOn:{head,numbers:[8]},e2e:{state:'failed',members:[{name:'GPU',state:'failed'}]}});
  assert.equal(d.wait,true,outcome);assert.equal(d.stop,undefined);
 }
 assert.equal(goalDecision({pr:p,entry:null,round:1}).wait,true);
 const saved={action:'goal',prIds:['p'],agentStartedAt:'today',permissions:{publish:false},threadId:'thread',goal:{round:2,rounds:[]}};
 assert.equal(preserveGoalWait(saved,p),true);
 assert.equal(saved.resumeGoal,true);assert.equal(saved.goal.state,'waiting');assert.equal(saved.prNext[7].next,'retry-repair');
 assert.deepEqual(saved.permissions,{publish:false});assert.equal(saved.threadId,'thread');
 assert.equal(preserveGoalWait({...saved,action:'status'},p),false);
 assert.equal(preserveGoalWait({...saved,prIds:['p','q']},p),false);
 assert.equal(preserveGoalWait(saved,pr({statusCheckRollup:[]})),false);
});

test('latest attempt and prerequisite results replace stale selector failures before classification',async()=>{
 const p=pr(),passed=fixture({conclusion:'success'});await refreshFailures(p,passed.gh);
 assert.equal(p.statusCheckRollup[0].conclusion,'SUCCESS');assert.deepEqual(p.goalFailures.items,[]);
 assert.ok(passed.calls.some(p=>p.includes('/attempts/2/jobs')));
 const dependent=pr(),f=fixture({log:'##[error] prerequisite Managed images has not published its managed image',prerequisite:true});
 await refreshFailures(dependent,f.gh);
 const d=goalDecision({pr:dependent,entry:ready,round:1});
 assert.equal(d.rerun[0].id,'42');assert.match(d.reason,/prerequisite passed/);
 const waiting=pr();await refreshFailures(waiting,fixture({log:'##[error] prerequisite Managed images has not published its managed image'}).gh);
 assert.notEqual(waiting.goalFailures.items[0].key,dependent.goalFailures.items[0].key,'a recovered prerequisite opens one new retry budget');
 const different=pr({number:8});await refreshFailures(different,fixture({log:'##[error] permission denied'}).gh);
 const same=pr({number:9});await refreshFailures(same,f.gh);
 assert.deepEqual(matchingFailures(dependent,[different,same]),{selector:[9]});
 assert.notEqual(failureCause('##[error] network timeout'),failureCause('##[error] permission denied'));
});

test('ref names a checkout fetches never make different failures look the same',()=>{
 const fetch=['2026-11-03T08:13:30.9824964Z  * [new branch]            fix/11162-inference-probe-error-detail -> origin/fix/11162-inference-probe-error-detail',
  '2026-11-03T08:13:30.9825711Z  * [new branch]            auto/fix-4792-docs-clarify-uv-prerequisite-install-order -> origin/auto/fix-4792-docs-clarify-uv-prerequisite-install-order',
  '2026-11-03T08:13:30.9826334Z  * [new tag]               v0.0.1-failed -> v0.0.1-failed',
  '2026-11-03T08:13:30.9826913Z    1d20fe8..9768c5a  main       -> origin/main',
  '2026-11-03T08:13:30.9827538Z  * branch            main       -> FETCH_HEAD',
  '2026-11-03T08:13:33.0235804Z   digest-mismatch: error',
  '2026-11-03T08:13:33.0235804Z   lint-error: failed',
  '2026-11-03T08:13:33.0235804Z   on-failure: fatal',
  '2026-11-03T08:14:21.7222163Z \x1b[36;1m[ "$SHA" = "$ACTUAL" ] || { echo "::error::checksum mismatch"; exit 1; }\x1b[0m'].join('\n');
 const stale=`${fetch}\n2026-11-03T08:14:37.0550656Z Error: reviewed runtime bundle is stale: managed-startup-direct-image-runtime.bundle\n##[error]Process completed with exit code 1.`;
 const receipts=`${fetch}\n2026-11-03T00:51:10.1Z Error: Pi image inputs changed without refreshing both qualification receipts.\n##[error]Process completed with exit code 1.`;
 assert.notEqual(failureCause(stale),failureCause(receipts),'two different errors behind the same fetch output');
 assert.equal(failureCause(fetch.split('\n').slice(0,5).join('\n')),'','fetch output alone names no failure');
 assert.equal(failureCause(stale),failureCause(stale.replace('fix/11162','fix/11163')),'the same error behind other refs is the same cause');
});

test('cause and input identity retain exhausted audit retries across unrelated heads',async()=>{
 const p=pr();await refreshFailures(p,fixture().gh);
 const d=goalDecision({pr:p,entry:ready,round:1});assert.equal(d.rerun.length,1);
 const rounds=[{signature:d.signature,retryKeys:d.retryKeys,head,at:'2020-01-01'}];
 const next=pr();await refreshFailures(next,fixture({blobs:[['package-lock.json','lock'],['src/app.js','new-code']]}).gh);
 next.headRefOid='b'.repeat(40);next.goalFailures.head=next.headRefOid;
 const exhausted=goalDecision({pr:next,entry:{outcome:'pushed',next:'wait-review'},round:2,rounds});
 assert.equal(exhausted.stop,'blocked');assert.match(exhausted.reason,/inputs are unchanged/);assert.equal(exhausted.rerun,undefined);
 const tooling={outcome:'tooling',next:'retry-repair',reason:'The host needs a missing receipt commit before signing.'};
 const held=goalDecision({pr:next,entry:tooling,round:2,rounds,shared:{checks:{selector:[8,9]}}});
 assert.equal(held.stop,'blocked');assert.match(held.reason,/inputs are unchanged/,'a tooling hand-back defers to CI, whose exhausted retry is the real stop');assert.equal(held.rerun,undefined);
 const changed=pr();await refreshFailures(changed,fixture({blobs:[['package-lock.json','new-lock'],['src/app.js','code']]}).gh);
 assert.equal(goalDecision({pr:changed,entry:ready,round:2,rounds}).rerun.length,1);
 const different=pr();await refreshFailures(different,fixture({log:'##[error] npm audit failed GHSA-dddd-eeee-ffff'}).gh);
 assert.equal(goalDecision({pr:different,entry:ready,round:2,rounds}).rerun.length,1);
});

test('missing evidence cannot classify a shared cause or reuse a retry key',async()=>{
 const p=pr();await refreshFailures(p,fixture().gh);
 await assert.rejects(refreshFailures(p,async()=>{throw new Error('unavailable');}),/unavailable/);
 assert.deepEqual(matchingFailures(p,[p]),{});assert.deepEqual(p.goalFailures.items,[]);
 const truncated=fixture();await refreshFailures(p,async args=>args[1].includes('/git/trees/')?JSON.stringify({truncated:true,tree:[]}):truncated.gh(args));
 assert.equal(p.goalFailures.items[0].key,undefined);
});

test('dependency continuation requires merged repair ancestry on the selected base',async()=>{
 const paths=[];let merged=true,status='ahead';
 const gh=async args=>{paths.push(args[1]);if(args[0]==='pr')return JSON.stringify(pr());return JSON.stringify(args[1].includes('/pulls/')?{merged_at:merged?'today':null,merge_commit_sha:'repair'}:{status});};
 assert.equal(await dependencyLanded(pr(),[8],gh),true);
 assert.ok(paths.includes('repos/o/r/compare/repair...main'));
 status='diverged';assert.equal(await dependencyLanded(pr(),[8],gh),false);
 status='identical';assert.equal(await dependencyLanded(pr(),[8],gh),true);
 merged=false;assert.equal(await dependencyLanded(pr(),[8],gh),false,'closed without merge is not recovery');
 // GitHub's baseRefOid is the base at the PR's last push, so a fix merged after it is checked against the live branch.
 merged=true;status='ahead';paths.length=0;
 const stale=async args=>args[0]==='pr'?JSON.stringify(pr({baseRefOid:'old-base'})):gh(args);
 assert.equal(await dependencyLanded(pr({baseRefOid:'old-base'}),[8],stale),true);
 assert.ok(paths.includes('repos/o/r/compare/repair...main')&&!paths.some(p=>/old-base/.test(p)),'the stale base commit is never the yardstick');
 await assert.rejects(dependencyLanded(pr(),[8],async()=>{throw new Error('cannot verify');}),/cannot verify/);
});

test('RFR requires a terminal CodeRabbit receipt on the final head, including paused green checks',()=>{
 const rabbit={name:'CodeRabbit',status:'COMPLETED',conclusion:'SUCCESS'};
 const old={author:{login:'coderabbitai'},state:'COMMENTED',body:'Reviewed',commit:{oid:'old'}};
 const p=pr({statusCheckRollup:[rabbit],reviews:[old],comments:[{author:{login:'coderabbitai'},body:'Reviews paused. Latest commit unreviewed.',createdAt:'2026-10-24'}]});
 assert.equal(codeRabbitReceipt(p).ok,false);
 const ask=goalDecision({pr:p,entry:{next:'wait-review'},round:1,max:12,rounds:[]});
 assert.equal(ask.resume,true,'a paused CodeRabbit is asked for its review before the Goal stops on it');
 assert.match(ask.message,/post one comment on the PR that says only `@coderabbitai review`/);
 const asked=[{signature:ask.signature,ended:'2026-10-24T10:00:00Z'}];
 assert.equal(goalDecision({pr:p,entry:{next:'wait-review'},round:2,max:12,rounds:asked,now:Date.parse('2026-10-24T10:10:00Z')}).wait,true);
 const late=goalDecision({pr:p,entry:{next:'wait-review'},round:2,max:12,rounds:asked,now:Date.parse('2026-10-24T10:31:00Z')});
 assert.equal(late.stop,'blocked');assert.match(late.reason,/asked to review and has not after 30 minutes/);
 const earlierHead=[{signature:'ask CodeRabbit to review 0ld0ld0',ended:'2026-10-24T10:00:00Z'}];
 const spaced=goalDecision({pr:p,entry:{next:'wait-review'},round:3,max:12,rounds:earlierHead,now:Date.parse('2026-10-24T11:00:00Z')});
 assert.equal(spaced.wait,true,'a new head waits two hours from the last CodeRabbit ask before asking again');
 assert.match(spaced.reason,/last asked for a review 60 minutes ago/);
 assert.equal(goalDecision({pr:p,entry:{next:'wait-review'},round:3,max:12,past:earlierHead,now:Date.parse('2026-10-24T12:01:00Z')}).resume,true);
 const current={...old,commit:{oid:head}};
 assert.equal(goalDecision({pr:{...p,reviews:[current],statusCheckRollup:[rabbit,{name:'unit',status:'COMPLETED',conclusion:'SUCCESS'}]},entry:{next:'wait-review'},round:1}).stop,'rfr');
 assert.equal(codeRabbitReceipt({...p,comments:[],statusCheckRollup:[{...rabbit,description:'Reviews paused'}]}).ok,false);
 assert.equal(codeRabbitReceipt(pr({statusCheckRollup:[],reviews:[],readinessFacts:{head,coderabbitConfig:false}})),null);
 assert.equal(codeRabbitReceipt(pr({statusCheckRollup:[],readinessFacts:{head,coderabbitConfig:true}})).ok,false);
});

test('an incremental CodeRabbit summary of the head counts, and its command reply is no pause notice',()=>{
 const rabbit={name:'CodeRabbit',status:'COMPLETED',conclusion:'SUCCESS',description:'Finished'},bot={login:'coderabbitai[bot]'};
 const reply={author:bot,updatedAt:'2026-11-06T23:00:28Z',body:'<!-- This is an auto-generated reply by CodeRabbit -->\nReview finished.\n> Note: This command is applicable only when automatic reviews are paused.'};
 const summary={author:bot,updatedAt:'2026-11-06T23:00:24Z',body:`Reviewing files that changed from the base of the PR and between c1417f9ace167018b3d79b4aa8e3e868bd6be65b and ${head}.`};
 const old={author:{login:'coderabbitai'},state:'COMMENTED',body:'Reviewed',commit:{oid:'old'}};
 assert.equal(codeRabbitReceipt(pr({statusCheckRollup:[rabbit],reviews:[old],comments:[summary,reply]})).ok,true);
 assert.equal(codeRabbitReceipt(pr({statusCheckRollup:[rabbit],reviews:[old],comments:[reply]})).ok,true,'a green status with only a command reply is not paused');
 assert.equal(codeRabbitReceipt(pr({statusCheckRollup:[rabbit],reviews:[old],comments:[reply,{author:bot,updatedAt:'2026-11-07',body:'Reviews paused.'}]})).ok,false);
});

test('a superseded successful prerequisite cannot hide its newer failed attempt',async()=>{
 const p=pr(),f=fixture({log:'##[error] prerequisite Managed images is missing'});
 await refreshFailures(p,async args=>args[1].includes('/actions/runs?')?JSON.stringify({workflow_runs:[
  {id:50,workflow_id:1,name:'Managed images',head_sha:head,status:'completed',conclusion:'failure'},
  {id:41,workflow_id:1,name:'Managed images',head_sha:head,status:'completed',conclusion:'success'},
 ]}):f.gh(args));
 assert.equal(p.goalFailures.items[0].recovered,false);
});

test('a new CodeRabbit receipt supersedes requested changes and policy exceptions are base-bound',()=>{
 const review={author:{login:'coderabbitai'},commit:{oid:head},body:'Reviewed'};
 const p=pr({statusCheckRollup:[],reviews:[{...review,state:'CHANGES_REQUESTED',submittedAt:'2026-10-23'},{...review,state:'APPROVED',submittedAt:'2026-10-24'}]});
 assert.equal(codeRabbitReceipt(p).ok,true);
 const off=pr({baseRefName:'release',statusCheckRollup:[],readinessFacts:{head,base:'release',baseHead:'base',defaultBranch:'main',coderabbitConfig:true,rabbit:{state:'success',description:'Skipped non-default branch'}} ,baseRefOid:'base'});
 assert.equal(codeRabbitReceipt(off).ok,true);
 assert.equal(codeRabbitReceipt({...off,baseRefOid:'changed',statusCheckRollup:[{name:'CodeRabbit',status:'COMPLETED',conclusion:'SUCCESS',description:'Skipped'}]}).ok,false,'stale base evidence cannot waive a skipped review');
});

test('a crashed specialist workflow retries the whole artifact set once per run and head',()=>{
 const p=pr({statusCheckRollup:[]}),entry={next:'wait-review'},gate={name:'PR Advisor after CI',status:'completed',conclusion:'failure',incomplete:true,
  url:'https://github.com/o/r/actions/runs/42/attempts/2',specialists:{total:2,failed:1,outputs:{security:{findings:[],unresolved:[]}}}};
 const first=goalDecision({pr:p,entry,round:1,gates:[gate]});
 assert.deepEqual(first.rerun,[{id:'42',name:'PR Advisor after CI',full:true}]);
 assert.equal(first.retryKeys.length,1);
 const rounds=[{head,signature:first.signature,retryKeys:first.retryKeys,by:'warpspeed'}];
 const renamed={...gate,name:`PR Advisor after CI PR #7 head ${head} base new gate true`,url:'https://github.com/o/r/actions/runs/42/attempts/3'};
 const again=goalDecision({pr:p,entry,round:1,rounds,gates:[renamed]});
 assert.equal(again.rerun,undefined,'display name and attempt changes do not buy another retry');
 assert.equal(again.wait,true,'the next rerun waits for its spacing');
 assert.equal(goalDecision({pr:p,entry,round:1,rounds,gates:[{...gate,url:'https://github.com/o/r/actions/runs/43'}]}).rerun.length,1,'a new workflow run has its own budget');
 assert.equal(goalDecision({pr:{...p,headRefOid:'b'.repeat(40)},entry,round:1,rounds,gates:[gate]}).rerun.length,1,'a changed head can be evaluated');
 const ordinary=goalDecision({pr:p,entry,round:1,gates:[{...gate,specialists:undefined}]});
 assert.equal(ordinary.rerun[0].full,undefined,'ordinary crashed gates still retry failed jobs only');
});

test('retained specialist findings are repaired before retrying an incomplete gate',()=>{
 const gate={name:'PR Advisor after CI',status:'completed',conclusion:'failure',incomplete:true,url:'https://github.com/o/r/actions/runs/42',
  specialists:{total:2,failed:1,outputs:{documentation:{findings:[{title:'Recovery instructions diverge from the new behavior',path:'docs/recovery.md',line:8}],unresolved:[]}}}};
 const d=goalDecision({pr:pr({statusCheckRollup:[]}),entry:{next:'wait-review'},round:1,gates:[gate]});
 assert.equal(d.rerun,undefined);assert.equal(d.resume,true);
 assert.match(d.message,/retained.*finding/i);
 assert.match(d.message,/Recovery instructions diverge/);
});

test('mixed CI and crashed Advisor retries keep full-workflow selection and its run budget',()=>{
 const p=pr(),entry={outcome:'upstream',next:'wait-maintainer',reason:'Runner failure.'},gate={name:'PR Advisor',status:'completed',conclusion:'failure',incomplete:true,url:'https://github.com/o/r/actions/runs/43',specialists:{total:2,failed:1}};
 const d=goalDecision({pr:p,entry,round:1,gates:[gate]});
 assert.equal(d.rerun.find(t=>t.id==='43').full,true);
 const later={...gate,name:'PR Advisor head renamed',url:gate.url+'/attempts/3'};
 const again=goalDecision({pr:p,entry,round:1,gates:[later],rounds:[{signature:d.signature,retryKeys:d.retryKeys,at:'2020-01-01',by:'warpspeed'}]});
 assert.equal(again.rerun?.some(t=>t.id==='43')||false,false);
});

test('an incomplete partial Advisor attempt gets one full rerun, then a current finding can go to a maintainer',()=>{
 const p=pr({statusCheckRollup:[{name:'unit',status:'COMPLETED',conclusion:'SUCCESS'}]});
 const reason='Base and PR both refuse recovery and preserve the session.';
 const entry={outcome:'upstream',next:'wait-maintainer',owner:'maintainer',reason};
 const url='https://github.com/o/r/actions/runs/42/attempts/3';
 const gate={name:'Advisor after CI PR #7',status:'completed',conclusion:'failure',url,
  blockers:{count:null,message:"ENOENT: no such file or directory, lstat '/home/runner/_temp/pr-review-specialists/pr-review-specialist-architecture-standard-work-3'"},
  specialists:{total:9,outputs:{recovery:{findings:[{title:'Previously reported P1'}]}}}};
 const rounds=[{head,signature:'Advisor after CI'},{head,signature:'Advisor after CI'}];
 const args={pr:p,entry,round:3,rounds,gates:[gate],now:Date.parse('2026-11-25T19:00:00Z')};
 const d=goalDecision(args);
 assert.deepEqual(d.rerun,[{id:'42',name:'Advisor after CI',full:true}]);
 const retried={head,signature:d.signature,retryKeys:d.retryKeys,by:'warpspeed',at:'2026-11-25T18:50:00Z'};
 const again=goalDecision({...args,rounds:[...rounds,retried]});
 assert.equal(again.reviewGate,url);assert.equal(again.owner,'upstream');assert.match(again.reason,/still lacks same-attempt specialist artifacts/);
 const complete={...gate,url:url.replace(/3$/,'4'),blockers:{count:1,areas:['operability-recovery']}};
 const handoff=goalDecision({...args,rounds:[...rounds,retried],gates:[complete]});
 assert.deepEqual(handoff,{stop:'blocked',owner:'maintainer',reviewGate:complete.url,reason});
 assert.equal(goalDecision({...args,gates:[{...complete,conclusion:'success'}]}).rerun,undefined);
});
