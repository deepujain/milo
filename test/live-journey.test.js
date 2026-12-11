// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {readFileSync} from 'node:fs';
import {upstreamWait,localInMotion,orderLive,idleSince,idleSpan,hostedRunning,nameList,requestedReviewers,failingChecks,runOutcome,pushedOnHead,parsePrOutcomes,parsePrNext,toolingBlocked,runNext,runBlock,reviewGateHandoff,LIVE_QUIET} from '../public/live-journey.js';
import {savedWorktrees} from '../lib/checkouts.js';
import {rejectedDispatch,advisorUncovered,repairItems} from '../public/readiness.js';
import {prWorkflowStatus} from '../public/pr-status.js';

const now=Date.parse('2026-09-29T22:00:00Z'),ago=ms=>new Date(now-ms).toISOString(),h=3600e3;
const pr=(id,updated)=>({id,number:id,updatedAt:ago(updated)});

test('a maintainer handoff shows the current Advisor finding and required E2E before the old agent diagnosis',()=>{
 const head='a'.repeat(40),url='https://github.com/o/r/actions/runs/42/attempts/3';
 const reason='The runner inventory could not be read.';
 const title='The new physical qualification case has no workflow selector.';
 const gate={status:'completed',conclusion:'failure',url,blockers:{count:1,areas:['delivery'],e2e:{count:2,areas:['delivery','verification']}},
  specialists:{outputs:{
   delivery:{findings:[{severity:'P1',title}],unresolved:[{job:'physical-qualification'}]},
   verification:{unresolved:[{job:'physical-qualification'}]},
   previous:{findings:[{severity:'P0',title:'Prior attempt only'}],unresolved:[{job:'previous-qualification'}]}
  }}};
 const pull={number:7,headRefOid:head,statusCheckRollup:[],evidence:{head,linked:[gate]}};
 const run={goal:{end:{kind:'blocked',head,reviewGate:url,owner:'maintainer',reason}}};
 const handoff=reviewGateHandoff(pull,run);
 assert.equal(handoff.summary,`Needs a supported E2E workflow for physical-qualification. ${title}`);
 assert.equal(handoff.reason,reason);assert.equal(handoff.owner,'maintainer');assert.equal(handoff.url,url);
 gate.missingArtifact=true;
 assert.equal(reviewGateHandoff(pull,run).summary,reason,'incomplete attempts do not make their artifacts authoritative');
 gate.url=url.replace(/3$/,'4');
 assert.equal(reviewGateHandoff(pull,run),null,'a later attempt invalidates the old handoff');
});

test('the first implementation builds a PR and follow-up agents repair it',()=>{
 const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
 const label=(run,p)=>prWorkflowStatus(p,{run}).label;
 assert.match(app,/const status=workflow.label/);
 const launch={kind:'command',action:'launch',status:'running',issueTask:'implement',startedAt:ago(2*h)};
 const opened={...pr(7,h),createdAt:ago(h)};
 const repair={kind:'command',action:'goal',status:'running',monitorNudge:'shepherd',carriedFrom:'first-run',startedAt:ago(0)};
 assert.equal(label(launch,opened),'Building');
 assert.equal(label({...launch,startedAt:ago(0)},opened),'Repairing');
 assert.equal(label({...launch,issueShortlist:{issues:[{pr:{number:7,action:'continued'}}]}},pr(7,h)),'Repairing');
 assert.equal(label(repair,opened),'Repairing');
 assert.equal(label({kind:'nudge',action:'nudge',status:'running'},opened),'Queued');
 assert.equal(label({...repair,goal:{state:'waiting'}},opened),'Checks running');
});

test('a local handoff can identify its exact commit independently of its reason',async()=>{
 const {savedRepairCommit}=await import('../public/live-journey.js');
 const commit='b'.repeat(40),head='a'.repeat(40),target={number:7,headRefOid:head};
 const report=(outcome,localCommit)=>parsePrNext(`\`\`\`warpspeed-prs\n${JSON.stringify([{number:7,outcome,localCommit,reason:'Needs independent review.'}])}\n\`\`\``,[7]);
 assert.equal(savedRepairCommit({prNext:report('local',commit)},target),commit);
 assert.equal(savedRepairCommit({prNext:report('local',commit)},{...target,headRefOid:commit}),'');
 assert.equal(report('tooling',commit)[7].localCommit,undefined);
 assert.equal(report('local','invalid')[7].localCommit,undefined);
 assert.equal(savedRepairCommit({prNext:{7:{outcome:'nothing-to-fix',reported:'local',reason:`The hook needs receipt source commit ${commit}.`}}},target),'');
 const legacy={prNext:{7:{outcome:'nothing-to-fix',reported:'local',reason:'Signed merge bbbbbbbbbbbb awaits review.'}},evidence:{[commit]:{}}};
 assert.equal(savedRepairCommit(legacy,target),commit);
 const review=parsePrNext(`\`\`\`warpspeed-prs\n${JSON.stringify([{number:7,outcome:'local',next:'retry-repair',localCommit:commit,localReview:'changes-requested'}])}\n\`\`\``,[7]);
 assert.equal(review[7].localReview,'changes-requested');
});

test('a worktree is in motion for 2 h after activity; older unpushed work is saved, not moving', ()=>{
  assert.equal(localInMotion(null,now),false);
  assert.equal(localInMotion({lastActivityAt:ago(LIVE_QUIET-1)},now),true);
  assert.equal(localInMotion({lastActivityAt:ago(LIVE_QUIET+1)},now),false);
  assert.equal(localInMotion({lastActivityAt:ago(5*h),ahead:3},now),false);
  assert.equal(localInMotion({lastActivityAt:ago(5*h),dirty:2},now),false);
});

test('a finished run is blocked when every PR came back blocked or tooling and nothing was pushed', ()=>{
  const sso={outcome:'tooling',next:'retry-repair',reason:'GitHub rejected the head refresh with an NVIDIA SAML SSO authorization error.'};
  const run={status:'completed',action:'repair',prNext:{12490:sso,12491:sso},prResults:[{prId:'a',status:'refreshed',pushed:0}]};
  assert.deepEqual(runBlock(run),{access:true,reason:sso.reason});
  assert.equal(runBlock({...run,prNext:{12490:{outcome:'blocked',reason:'Waiting on a design decision.'}}}).access,false);
  assert.equal(runBlock({...run,prNext:{12490:sso,12491:{outcome:'local'}}}),null);
  assert.equal(runBlock({...run,prResults:[{prId:'a',status:'refreshed',pushed:1}]}),null);
  assert.equal(runBlock({...run,status:'failed'}),null);
});

test('running, then in-motion, then idle PRs, each group in a stable PR-number order', ()=>{
  const entries=[
    {pr:pr(12490,7*h),motion:false},
    {pr:pr(3,30*h),motion:true,running:false,at:ago(40*60e3)},
    {pr:pr(1,1*h),motion:false},
    {pr:pr(12491,40*60e3),motion:true,running:false,at:ago(10*60e3)},
    {pr:pr(4,50*h),motion:true,running:true,at:ago(3*h)},
  ];
  assert.deepEqual(orderLive(entries).map(e=>e.pr.id),[4,3,12491,1,12490]);
  const later=entries.map(e=>e.pr.id===3?{...e,at:ago(1e3)}:e.pr.id===12491?{...e,at:ago(9*h)}:e);
  assert.deepEqual(orderLive(later).map(e=>e.pr.id),[4,3,12491,1,12490],'new activity does not swap places');
  assert.equal(entries[0].pr.id,12490,'the input is not reordered in place');
  const ended=[{pr:pr(13158,h),landing:true,at:ago(9*h)},{pr:pr(13355,h),landing:true,at:ago(h)},{pr:pr(13200,h),closed:true,at:ago(2*h)},{pr:pr(13600,h),motion:false},{pr:pr(13465,h),landing:true,at:ago(3*h)}];
  assert.deepEqual(orderLive(ended).map(e=>e.pr.id),[13600,13355,13465,13158,13200],'open first, then landed newest first, then closed');
});

test('idle time is the latest of the GitHub update, the last local change and the last agent ending', ()=>{
  assert.equal(idleSince(pr(1,7*h),null),ago(7*h));
  assert.equal(idleSince(pr(1,7*h),{lastActivityAt:ago(3*h)}),ago(3*h));
  assert.equal(idleSince(pr(1,9*h),null,{finishedAt:ago(8*h)}),ago(8*h),'an agent working after the last GitHub update is not idle time');
  assert.equal(idleSince(pr(1,2*h),null,{finishedAt:ago(8*h)}),ago(2*h));
  // GitHub still running something on the head is activity.
  const head={headRefOid:'h',statusCheckRollup:[{name:'unit',status:'COMPLETED',conclusion:'SUCCESS'}]};
  assert.equal(hostedRunning(head),false);
  assert.equal(hostedRunning({...head,evidence:{head:'h',linked:[],dispatched:[{status:'in_progress'}]}}),true,'dispatched E2E running');
  assert.equal(hostedRunning({...head,evidence:{head:'old',dispatched:[{status:'in_progress'}]}}),false,'a run read for an earlier head');
  assert.equal(hostedRunning({...head,statusCheckRollup:[{context:'CodeRabbit',state:'PENDING'}]}),true);
  assert.equal(idleSince({},null),null);
  assert.equal(idleSpan(ago(7*h+20*60e3),now),'7h');
  assert.equal(idleSpan(ago(45*60e3),now),'45m');
  assert.equal(idleSpan(ago(10e3),now),'1m');
  assert.equal(idleSpan(ago(3*24*h),now),'3d');
  assert.equal(idleSpan(null,now),'');
});

test('waiting-on names come from GitHub: requested reviewers and failing checks', ()=>{
  assert.equal(nameList(['A']),'A');
  assert.equal(nameList(['A','B']),'A and B');
  assert.equal(nameList(['A','B','C']),'A and 2 more');
  assert.deepEqual(requestedReviewers({reviewRequests:[{__typename:'Team',name:'NAT-developers',slug:'NVIDIA/nat-developers'},{__typename:'User',login:'octo'}]}),['NAT-developers','octo']);
  assert.deepEqual(requestedReviewers({}),[]);
  const pr={url:'https://github.com/o/r/pull/7',statusCheckRollup:[
    {__typename:'StatusContext',context:'Label Checker',state:'FAILURE',targetUrl:'https://ci.example/label'},
    {__typename:'StatusContext',context:'Branch Checker',state:'SUCCESS'},
    {__typename:'CheckRun',name:'build',status:'COMPLETED',conclusion:'TIMED_OUT',detailsUrl:''}]};
  assert.deepEqual(failingChecks(pr),[{name:'Label Checker',url:'https://ci.example/label'},{name:'build',url:'https://github.com/o/r/pull/7/checks'}]);
});

test('the last run outcome per PR comes only from the run record and GitHub', ()=>{
  const start='2026-09-30T22:18:29Z',pr={id:'p1',number:2246,updatedAt:'2026-09-21T23:30:54Z'};
  const run=(extra={})=>({action:'repair',status:'completed',startedAt:start,permissions:{publish:true},prResults:[{prId:'p1',status:'refreshed'}],...extra});
  assert.equal(runOutcome(run(),pr),'nothing pushed','no GitHub update since before the run, read after it');
  assert.equal(runOutcome(run({prOutcomes:{2246:'nothing-to-fix'}}),pr),'nothing to fix');
  assert.equal(runOutcome(run({prOutcomes:{2246:'local'}}),pr),'fixed locally, not pushed');
  assert.equal(runOutcome(run(),{...pr,updatedAt:'2026-09-30T22:20:00Z'}),'','updated during the run: unknown without heads');
  assert.equal(runOutcome(run({prOutcomes:{2246:'nothing-to-fix'},prResults:[{prId:'p1',status:'refreshed',headBefore:'a',headAfter:'b'}]}),pr),'','a moved head overrides the agent');
  assert.equal(runOutcome(run({prResults:[{prId:'p1',status:'refreshed',headBefore:'a',headAfter:'b',pushed:2}]}),pr),'pushed 2 commits');
  assert.equal(runOutcome(run({permissions:{publish:false},prResults:[{prId:'p1',status:'refreshed',headBefore:'a',headAfter:'b',pushed:2}]}),pr),'','no push permission, not attributed');
  assert.equal(runOutcome(run({prResults:[{prId:'p1',status:'refreshed',headBefore:'a',headAfter:'a'}]}),{...pr,updatedAt:'2026-09-30T22:20:00Z'}),'nothing pushed');
  assert.equal(runOutcome(run({status:'failed'}),pr),'failed');
  assert.equal(runOutcome(run({prResults:[]}),pr),'','no post-run refresh for this PR');
  assert.equal(runOutcome(run({action:'status'}),pr),'','read-only runs have no per-PR outcome');
  assert.equal(runOutcome(run({status:'running'}),pr),'');
  assert.deepEqual(parsePrOutcomes('x\n```warpspeed-prs\n[{"number":2246,"outcome":"nothing-to-fix"},{"number":9,"outcome":"local"},{"number":2266,"outcome":"shipped"}]\n```',[2246,2266]),{2246:'nothing-to-fix'});
  assert.equal(parsePrOutcomes('no block',[1]),null);
});

test('a run leaves each PR a next step; sandbox blocks in older reports become a Repair retry',()=>{
  const block='```warpspeed-prs\n[{"number":7,"outcome":"upstream","next":"wait-upstream","owner":"upstream","reason":"Audit fails on main \u2014 fix in #9."},{"number":8,"next":"comment","owner":"maintainer","reason":"r","comment":"Could a maintainer add labels?"},{"number":5,"next":"launch"}]\n```';
  const next=parsePrNext(block,[7,8,5]);
  assert.deepEqual(next[7],{outcome:'upstream',next:'wait-upstream',owner:'upstream',reason:'Audit fails on main , fix in #9.'});
  assert.equal(next[8].comment,'Could a maintainer add labels?');assert.equal(next[5],undefined,'unknown steps are dropped');
  const box=parsePrNext('```warpspeed-prs\n[{"number":7,"outcome":"blocked","next":"approve-gpu","owner":"you","reason":"Needs an NVIDIA GPU.","gpu":{"type":"g2-standard-4:nvidia-l4:1","gpu":"1x L4","price":0.854,"why":"vLLM needs a GPU"}}]\n```',[7]);
  assert.deepEqual(box[7].gpu,{type:'g2-standard-4:nvidia-l4:1',price:0.85,gpu:'1x L4',why:'vLLM needs a GPU'});
  assert.equal(parsePrNext('```warpspeed-prs\n[{"number":7,"outcome":"blocked","next":"approve-gpu","owner":"you","reason":"x","gpu":{"type":"a b","price":1}}]\n```',[7])[7].next,undefined,'an unsafe type is not offered');
  assert.equal(parsePrNext('```warpspeed-prs\n[{"number":7,"outcome":"blocked","next":"approve-gpu","owner":"you","reason":"x","gpu":{"type":"g6.xlarge"}}]\n```',[7])[7].next,undefined,'no price, no offer');
  const dup=parsePrNext('```warpspeed-prs\n[{"number":631,"outcome":"upstream","next":"close","owner":"you","by":"637","reason":"Main has the fix from #637.","comment":"Closing as a duplicate of #637."}]\n```',[631])[631];
  assert.equal(dup.by,637);assert.equal(dup.comment,'Closing as a duplicate of #637.');
  assert.deepEqual(parsePrNext('```warpspeed-prs\n[{"url":"https://github.com/NVIDIA/NemoClaw/pull/13873","head":"a707612","next":"wait-review"}]\n```',[13873]),{13873:{next:'wait-review'}},'a PR named by its URL');
  assert.deepEqual(parsePrNext('```warpspeed-prs\n[{"pr":"#42","outcome":"blocked"}]\n```',[42]),{42:{outcome:'blocked'}},'a PR named as pr');
  const report='Found a defect in #12491.\n\nNo changes were pushed: filesystem policy blocked the remaining #12491 repair.\n\n- Heads remain a (#12491) and b (#12490).';
  assert.equal(toolingBlocked(report,12491),true);assert.equal(toolingBlocked(report,12490),false,'only the PR named beside the block');
  const run={action:'repair',output:report,prIds:['a','b']};
  assert.equal(runNext(run,{number:12491}).next,'retry-repair');assert.equal(runNext(run,{number:12490}),null);
  const matrix='| Category | Checks | [#12491](u) | [#12490](u) |\n| --- | --- | --- | --- |\n| **Next Action Item** | Owner | ⏳ User: provide writable Git metadata and an isolated worktree | ⏳ Dependency owner: resolve inherited audit failure |';
  assert.equal(runNext({action:'repair',output:matrix,prIds:['a','b']},{number:12491}).next,'retry-repair');
  assert.deepEqual(runNext({action:'repair',output:matrix,prIds:['a','b']},{number:12490}),{outcome:'upstream',next:'wait-upstream',owner:'upstream',reason:'Dependency owner: resolve inherited audit failure'});
  const solo='The E2E fixture cannot create its directory in this read-only saved worktree.\n\n| Category | Checks | Result |\n| --- | --- | --- |\n| **Next Action Item** | one action | ⏳ Repository maintainer: rerun failed job 1; then complete human review |';
  assert.equal(runNext({action:'repair',output:solo,prIds:['a']},{number:857}).next,'wait-maintainer','the report row wins over incidental sandbox wording');
  assert.equal(runNext({...run,action:'status'},{number:12491}),null,'read-only runs are never retried as repairs');
  assert.equal(runOutcome({action:'repair',status:'completed',startedAt:'2026-09-30T00:00:00Z',permissions:{publish:true},output:report,prIds:['a','b'],prResults:[{prId:'a',status:'refreshed',headBefore:'h',headAfter:'h'}]},{id:'a',number:12491}),'blocked by Warp Speed, nothing pushed');
  assert.deepEqual(savedWorktrees('worktree /r\nHEAD 1\nbranch refs/heads/main\n\nworktree /r-1\nHEAD 2\nbranch refs/heads/fix/1\n\nworktree /r-2\nHEAD 3\ndetached\n',new Set(['fix/1'])),['/r-1']);
});

test('the Live tab lists every open PR and the server polls them in one batched query', async()=>{
  const app=await readFile(new URL('../public/app.js',import.meta.url),'utf8');
  const server=await readFile(new URL('../server.js',import.meta.url),'utf8');
  assert.match(app,/liveEntries\(project,\{all:true\}\)/,'the compact Live journey includes idle open PRs');
  assert.match(app,/Idle for \$\{span\}\. /,'idle captions say how long the PR has been idle');
  assert.match(app,/class="jl-compact-head"[^\n]*<strong>Journey<\/strong>/,'the Journey header leaves counts to the PR chips');
  assert.match(app,/tabs\.push\(\['live','activity','Journey',shown\.length\|\|''\]\)/,'the PR Journey tab counts the PRs on the journey, like Pull requests');
  assert.match(app,/\$\{live\} in motion`/,'its title says how many are in motion, not agents');
  assert.match(app,/Waiting for \$\{reviewers\.length\?`review from \$\{nameList\(reviewers\)\}`:'maintainer review'\}/);
  assert.match(app,/caption:failLine\(where,`\$\{what\}\$\{still\}`\)/,'a failing check reads as its station failing');
  assert.match(app,/if\(t\.closest\('\.jl-ask'\)\)\{[^}]*ui\.selectedPRs=\[pr\.id\];\}\n  else actions\.workOnPR\(t\);/,'Goal and Repair from a journey open their dialog without leaving the tab');
  assert.match(app,/if\(ui\.tab!=='live'\)window\.scrollTo/,'starting a run from Live keeps the journey in view');
  assert.match(app,/const focus=p&&ui\.page==='workspace'&&focusParam\(p\);if\(focus\)url\.searchParams\.set/,'the URL names the open PR or issue');
  assert.match(app,/jl\.livePr=t\.dataset\.id;ui\.focus=null;writeRoute\(true\);/);  assert.match(app,/const pr=Number\(q\.get\('pr'\)\),issue=Number\(q\.get\('issue'\)\);ui\.focus=/,'a shared link opens that journey');
  assert.match(app,/short=siblingLabels\(failing\.map\(c=>c\.name\)\)/,'the headline names failing checks as short as their lanes do');
  assert.match(app,/root\.querySelector\('\.jl-caption p'\)\?\.toggleAttribute\('hidden',Boolean\(halt\)\)/,'the caption drops its last-run line when the bar already says how the agent ended');
  assert.match(app,/\['search','Issue','origin'\],\['wrench','Repair','local \+ checks'\],\['gauge','Lean','efficient \+ performant'\],\['commit','Commit','local \+ hooks'\],\['up','Push','pre-push hooks'\],\['github','CI','hosted'\],\['layers','Images','build \+ activation'\],\['eye','PR Advisor','after CI'\],\['pr','Exit draft','once per PR'\],\['scan','CodeRabbit','after ready'\],\['rocket','E2E','selected per PR'\],\['user','Approval','people and merge rules'\]/,'the journey starts locally, is ranked Lean, Fit or Bloated after Repair, runs CI and Images on each push, then the Advisor, leaves draft, then CodeRabbit and the E2E selected for the PR, approval last, and problems loop back to Repair');
  assert.doesNotMatch(app,/JL_DROP|jlRowY|islandBase|jl-inner forked/,'the track stays one straight line');
  assert.match(app,/PARALLEL=\[JS\.ci,JS\.images\]/,'a push starts CI and Images together; CodeRabbit waits for ready for review');
  assert.match(app,/PARALLEL\.includes\(i\)&&\(f\.islands\?\.\[i\]\|\|\[\]\)\.some\(c=>c\.state==='run'\);/,'each of them still running glows, not only the one the orb is on');
  assert.match(app,/g\.setAttribute\('width',i<node&&busy\(i\)\?\(jlFrac\(i\+\.5\)-jlFrac\(i-\.5\)\)\*1000:0\)/,'the lit line does not run through one still running behind the orb');
  assert.match(app,/class="jl-wave jl-wave-run"/,'that stretch of line shows it running instead');
  assert.match(app,/const busy=i=>i===JS\.change\?Boolean\(f\.localWork\)/,'unpushed local repair glows at Repair while remote checks run');
  assert.doesNotMatch(app,/<span>Replay<\/span>/,'the Live card has no Replay button');
  assert.match(app,/if\(liveFailing\(entry\)&&!f\.round\)return \{kind:'explain'/,'during a local repair round the bar offers no Explain');
  assert.doesNotMatch(app,/class="button small ghost jl-explain"/,'nor does the status line under the journey, which holds no buttons');
  assert.doesNotMatch(app,/`Why \$\{[af]\.round\.slice\(0,7\)\} failed`/,'no "Why <commit> failed" button');
  assert.match(app,/const EXPLAIN_STATIONS=\[JS\.ci,JS\.images,JS\.rabbit,JS\.review,JS\.e2e\]/,'Explain walks the journey stations from CI to E2E');
  assert.match(app,/subs\[i\]\|\|'did not run'/,'a station with nothing on this head says it did not run');
  assert.match(app,/l\.members\?\.includes\(checkKey\(c\)\)/,'each failing check is listed under the lane that holds it');
  assert.match(app,/members:\[checkKey\(x\.c\)\]/,'job lanes record their check');
  assert.match(app,/const tests=runs\.length===1&&runs\[0\]\.jobs\?\.tests\?\.total>1\?runs\[0\]\.jobs\.tests:null;\n\s*if\(frame\.status==='E2E running'&&runs\.length\)frame\.ticketStatus=tests\?`\$\{tests\.passed\|\|0\}\/\$\{tests\.total\} E2E tests passed`/,'the ticket counts the server\'s tests for one run');
  assert.match(app,/jl-status'\)\.textContent=f\.ticketStatus\|\|chipStatus\(f\);/,'the ticket shows the same station and state as its chip');
  assert.match(app,/const tag=s\.url\?'a':'i',link=s\.url\?` href="\$\{esc\(s\.url\)\}" target="_blank" rel="noopener noreferrer"`/,'a timeline bar with a run opens it on GitHub');
  assert.match(app,/\/\^https:\\\/\\\/github\\\.com\\\/\/\.test\(s\.url\|\|''\)/,'only GitHub links become bar links');
  assert.match(app,/const keep=done\?TL_LANDED:TL_SHOWN,newest=\[\.\.\.rows\]\.reverse\(\),foldable=newest\.length>keep\+\(done\?0:1\),unfolded=!foldable\|\|tlAllRounds\.has\(pr\.id\),shown=unfolded\?newest:newest\.slice\(0,keep\);/,'the timeline lists the newest round first and folds the older ones');
  assert.match(app,/<div class="jl-tl-labels">\$\{shown\.map\(/);assert.match(app,/\$\{shown\.map\(r=>\{const \{items,count\}=lanes\(r\)/,'labels and lanes list the same rounds in the same order');
  assert.match(app,/Show \$\{plural\(newest\.length-keep,"earlier round"\)\}/);assert.match(app,/tlRounds:t=>\{const id=t\.dataset\.id;if\(tlAllRounds\.has\(id\)\)/,'one button shows every round and folds them again');
  // A watched PR belongs to another agent: Live offers only the read-only Explain and says so.
  assert.match(app,/pr\.state&&pr\.state!=='OPEN'\|\|pr\.watch\)return null;/,'a watched PR never asks to start a Goal');
  assert.match(app,/if\(pr\.watch\)return liveFailing\(entry\)&&!f\.round\?\{kind:'explain'/,'the dock offers a watched PR only Explain');
  assert.match(app,/const s=watched\|\|f\.step\?\.kind==='review'\?null:f\.step/,'the journey hides Repair, Goal and comment actions on a watched PR');
  assert.match(app,/Watch only · another agent owns this PR/);assert.match(app,/class="jl-watch"[^`]*watching/,'its chip says it is watched');
  assert.match(app,/caption:failLine\(JOURNEY_STATIONS\[JS\.review\]\[1\],subs\[JS\.review\]\|\|'blocking findings'\),detail:since,/,'a failed Advisor reads in one short line');
  assert.match(app,/note\.textContent='';note\.title=halt\.why\|\|'';/,'the hand-back keeps its reason on hover, not as a paragraph');
  assert.match(app,/flatMap\(\(\[k,c\]\)=>merge\(k,c\.filter\(s=>s\.tone!=='wait'\)\)\)/,'the timeline draws no paused stretches');
  assert.match(app,/a\.kind==='repair'\?`<button class="dock-action primary" data-do="retryRepair" data-id="\$\{id\}" \$\{dis\}>\$\{icon\('wrench'\)\}<span>Repair<\/span><\/button>`\n/,'one Repair button, which repairs until ready for review');
  assert.doesNotMatch(app,/<span>Goal<\/span>|\$\{icon\('cycle'\)\}Goal</,'there is no separate Goal button');
  assert.match(app,/loop=form\.dataset\.action==='repair'&&ui\.selectedPRs\.length>0,action=loop\?'goal':form\.dataset\.action/,'Repair on PRs runs the per-PR loop');
  assert.match(app,/actionDialog\('repair',/,'every repair button opens Repair');
  assert.match(app,/const busy=cats\.every\(c=>String\(c\.id\)\.startsWith\('dispatch-'\)\)\?'running':'checking';/,'dispatched E2E read as running, not checking');
  assert.match(app,/replace\(\/\\b\\d\+ failed\\b\/,m=>`<em class="jl-failn">\$\{m\}<\/em>`\)/,'a lane\'s failed count is red');
  assert.match(app,/if\(c\.state==="run"\)return `\$\{c\.passed\}\/\$\{c\.ran\}\$\{u\} · \$\{c\.failed\?`\$\{c\.failed\} failed`/,'a running lane keeps its failures once the animation settles');
  assert.match(app,/const failed=c\.failed\|\|\(c\.state==="fail"\?Math\.max\(1,c\.ran-c\.passed\):0\);\n if\(!failed&&c\.timedOut\)return `\$\{c\.passed\}\/\$\{c\.ran\}\$\{u\} · \$\{c\.timedOut\} timed out`;\n return !failed\?`\$\{c\.passed\}\/\$\{c\.ran\}\$\{u\} passed`:c\.passed\?`\$\{c\.passed\}\/\$\{c\.ran\}\$\{u\} · \$\{failed\} failed`:`\$\{failed\}\$\{u\} failed`;/,'a finished lane that failed says how many failed, never "0\/1 passed"');
  assert.match(app,/const replay=isLive&&from!=null&&!reducedMotion\(\),clicked=from!=null;/);
  assert.match(app,/const visit=\(r,i,o=\{\}\)=>clicked&&/,'a station\'s lanes open only when it is clicked, never on load');
  assert.match(app,/jlShow\(root,f,\{[^}]*replay,clicked\}\)/,'the click reaches jlShow, where the lanes open');
  assert.match(app,/function jlShow\(root,f,\{[^}]*commits=null,clicked=false\}\)/);
  assert.match(app,/if\(m\.state==='stale'\)return \{\.\.\.plainLane\(`dispatch-\$\{m\.id\}`,m\.name,'rocket','skip','not dispatched'/,'E2E from an earlier head is grey and not dispatched, not orange with its old jobs');
  assert.match(app,/if\(cats\.length&&cats\.every\(c=>c\.stale\)\)return '';/,'a station whose lanes all ran on an earlier head has no tone');
  assert.match(app,/data-do="jlRefresh"/,'the Live card refreshes instead');
  assert.match(app,/stationsRefresh\(e\.pr\.id,jlActiveStations\(e\)\);/,'a refresh names only the stations still running');
  assert.match(app,/readiness\?stations=\$\{stations\.join\(','\)\}/);
  assert.match(server,/evidence:moved\|\|only\.evidence\?await fetchEvidence\(fresh,gh\):pr\.evidence/,'finished CI stations keep their saved evidence unless the head moved');
  assert.match(server,/part\.moved\|\|only\.facts\?await loadFacts\(\)/,'finished review stations keep their facts unless the head moved');
  assert.match(app,/if\(e\.frame\.localWork\)\{const at=l\.dirty>0\?JS\.change:JS\.commit,keep=o=>Object\.fromEntries\(Object\.entries\(o\|\|\{\}\)\.filter\(\(\[k\]\)=>Number\(k\)<at\)\)/,'fresh local work on a watched PR starts a new round: the stations after Repair drop the old head’s verdicts');
  assert.match(server,/run\.prTrouble=Object\.fromEntries\(started\.map\(p=>\[p\.id,journeyTrouble\(p\)\]\)\)/,'a write run remembers where each PR problem was');
  assert.match(server,/return orderLive\(entries\)\.map\(e=>e\.pr\)/,'the batched status query covers all open PRs, in-motion first');
  assert.match(server,/'\/live-journey\.js':'live-journey\.js'/,'the shared module is served to the browser');
  for(const [,m] of app.matchAll(/^import [^\n]* from '\.\/([\w.-]+\.js)';/gm))assert.ok(server.includes(`'/${m}':'${m}'`),`${m} is imported by the page, so the server must serve it`);
});

test('the pushed tag shows only while the run push is still the PR head on GitHub',()=>{
  const pr={id:'p',headRefOid:'h2'};
  const run=(o={})=>({status:'completed',action:'repair',permissions:{publish:true},prResults:[{prId:'p',status:'refreshed',headBefore:'h1',headAfter:'h2',pushed:2}],...o});
  assert.equal(pushedOnHead(run(),pr),2);
  assert.equal(pushedOnHead(run(),{...pr,headRefOid:'h3'}),0,'a later push replaced it');
  assert.equal(pushedOnHead(run({permissions:{publish:false}}),pr),0,'local-only runs never push');
  assert.equal(pushedOnHead(run({action:'status'}),pr),0);
  assert.equal(pushedOnHead(run({status:'failed'}),pr),0);
  assert.equal(pushedOnHead(null,pr),0);
});

test('a journey rebuilt mid-animation restores its open lanes instead of replaying them',async()=>{
 const [app,css]=await Promise.all(['../public/app.js','../public/styles.css'].map(p=>readFile(new URL(p,import.meta.url),'utf8')));
 assert.match(app,/classList\.add\("island-restore"\)/,'a rebuilt island is marked for restoring');
 assert.match(css,/\.jl-track\.island-restore,\.jl-track\.island-restore \*\{transition:none!important\}/,'the mark turns off the entrance transitions');
});

test('the live journey draws the commit timeline between the status and the controls, with the station rows', async ()=>{
  const app=await readFile(new URL('../public/app.js',import.meta.url),'utf8');
  assert.match(app,/const tl=isLive&&entry\?jlTimeline\(entry\.pr,entry\.run\):''/);
  assert.match(app,/<div class="jl-ask"[\s\S]*?\$\{tl\}\n\s*<div class="jl-controls/);
  const rows=app.match(/const TL_ROWS=\[([\s\S]*?)\];/)[1];
  for(const k of ['agent','ci','images','advisor','ready','rabbit','e2e'])assert.match(rows,new RegExp(`'${k}'\]`),`${k} has a row`);
});

test('the ticket shows the size before a repair only up to where the replay looped back, and names it so', async ()=>{
  const app=await readFile(new URL('../public/app.js',import.meta.url),'utf8');
  assert.match(app,/i>=JS\.push\?\(sz&&i<=f\.loop\?sz\.before:f\.diff\):null;/,'a station past the loop shows the PR total now');
  assert.match(app,/before:\{\.\.\.sized,label:'before repair'\}/);
});

test('a newer size count stops the roll still running, so skipping ahead never leaves an earlier number on the ticket', async ()=>{
  const app=await readFile(new URL('../public/app.js',import.meta.url),'utf8');
  assert.match(app,/const run=node\.jlRoll=\(node\.jlRoll\|\|0\)\+1;\n\s*if\(!motion\|\|from===to\)/);
  assert.match(app,/tick=now=>\{if\(!node\.isConnected\|\|node\.jlRoll!==run\)return;/);
});

test('Exit draft is passed by when the PR left draft before the current head, and flown over on that head', async ()=>{
  const app=await readFile(new URL('../public/app.js',import.meta.url),'utf8');
  const src=app.slice(app.indexOf('function draftExit(pr){'),app.indexOf('function lapsFor(pr){'));
  const run=(pr,data)=>new Function('lapsCache',src+';return draftExit;')(new Map([[pr.id,{data}]]))(pr);
  const ready={at:'2026-10-19T10:30:00Z',draft:false},laps=oid=>[{oid:'old',at:'2026-10-19T06:00:00Z'},{oid:'new',at:'2026-10-19T12:00:00Z'}];
  assert.equal(run({id:1,isDraft:true},null).state,'draft');
  assert.deepEqual(run({id:1,headRefOid:'old'},{draft:{events:[ready]},laps:laps()}),{state:'exited',at:ready.at},'left draft on this head');
  assert.deepEqual(run({id:1,headRefOid:'new'},{draft:{events:[ready]},laps:laps()}),{state:'earlier',at:ready.at},'a repair pushed after it left draft');
  assert.equal(run({id:1,headRefOid:'new'},{draft:{events:[]},laps:laps()}).state,'never','opened ready for review');
  assert.equal(run({id:1,headRefOid:'new'},null).state,'unknown');
  assert.match(app,/base\.skips=\[JS\.ready\];base\.draftEvent=exit\.state==='never'\?'opened ready':exit\.state==='draft'\?'still a draft'/,'leaving draft is an event the orb flies past');
  assert.match(app,/for\(const i of f\.skips\|\|\[\]\)for\(let k=legs\.length-1;k>0;k--\)/,'the orb flies over a passed-by station');
});

test('the orb flies from PR Advisor straight to CodeRabbit on a repair lap that passes Exit draft by, and stops there on the first pass', async ()=>{
  const app=await readFile(new URL('../public/app.js',import.meta.url),'utf8');
  const loop=app.match(/ for\(const i of f\.skips\|\|\[\]\)for\(let k=legs\.length-1;k>0;k--\)\{[^\n]*\n[^\n]*\n/)[0];
  const fly=(f,legs,commits=null)=>{new Function('f','legs','commits',loop)(f,legs,commits);return legs.map(([a,b,orbit,lap])=>`${a}>${b}${orbit?'o':''}${lap?'L':''}`).join(' ');};
  const first=[[5,6,false,false],[6,7,false,false],[7,8,false,false]],lap=[[5,6,false,true],[6,7,false,true],[7,8,false,true],[8,9,false,true]];
  assert.equal(fly({skips:[7],loop:9},[...first,[8,1,true,true],...lap]),'5>6 6>7 7>8 8>1oL 5>6L 6>8L 8>9L');
  assert.equal(fly({skips:[7],loop:null},[[5,6,false,false],[6,7,false,false],[7,8,false,false]]),'5>6 6>8','a head with no repair has only its own journey');
  assert.equal(fly({loop:9},[[6,7,false,true],[7,8,false,true]]),'6>7L 7>8L','nothing passed by, nothing skipped');
});

test('a launched issue\'s timeline starts with the agent\'s local stages before any push', async ()=>{
  const app=await readFile(new URL('../public/app.js',import.meta.url),'utf8');
  const stage=app.match(/const ISSUE_STAGE=\{[^\n]*\};/)[0],src=app.slice(app.indexOf('function tlStages(run,now){'),app.indexOf('function jlTimeline('));
  const JS={issue:0,change:1,local:1,push:3};
  const run={status:'running',startedAt:'2026-10-19T15:40:00Z',progress:[{at:'2026-10-19T15:40:30Z',stage:'review'},{at:'2026-10-19T15:41:00Z',stage:'repair'},{at:'2026-10-19T15:42:00Z',stage:'repair'},{at:'2026-10-19T15:43:57Z',stage:'checks'}]};
  const out=new Function('JS',`${stage}${src};return tlStages;`)(JS)(run,Date.parse('2026-10-19T15:45:00Z'));
  assert.deepEqual(out.map(s=>[s.label,new Date(s.a).toISOString().slice(11,19),s.b&&new Date(s.b).toISOString().slice(11,19)]),
    [['preparing','15:40:00','15:40:30'],['reading the issue','15:40:30','15:41:00'],['implementing','15:41:00','15:43:57'],['testing locally','15:43:57',null]],'one segment per stage, the current one open');
  assert.match(app,/const d=pr\.issue\?\(run\?\.startedAt\?\{laps:\[\{oid:'',title:pr\.title,at:run\.startedAt\}\],since:run\.startedAt\}:null\):headLap\(pr,lapsFor\(pr\)\);/,'no push history is asked for an issue with no PR');
  assert.match(app,/jlTimeline\(entry\.pr,entry\.run\)/);
});

test('every station failure reads "<Station> failed - <what>. Next: <step>.", with Next only when there is one', () => {
  const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
  const src=/const failLine=\(station,what,next=''\)=>`[^\n]*`;/.exec(app)?.[0];assert.ok(src,'one helper writes them');
  const failLine=new Function(`${src} return failLine;`)();
  assert.equal(failLine('E2E','2 failed jobs','Await required review'),'E2E failed - 2 failed jobs. Next: Await required review.');
  assert.equal(failLine('CI','1 failed check, 3 still running'),'CI failed - 1 failed check, 3 still running.');
  assert.equal(failLine('E2E','Its setup failed before its tests started; rerun it or fix the setup.'),'E2E failed - its setup failed before its tests started; rerun it or fix the setup.');
  for(const c of ["caption:failLine('E2E',jobs,next.label)","caption:failLine(JOURNEY_STATIONS[JS.review][1],subs[JS.review]||'blocking findings')"])assert.ok(app.includes(c),c);
});

test('commit and push hooks end the repair bar and run on to the push, or stop where they failed', async ()=>{
  const app=await readFile(new URL('../public/app.js',import.meta.url),'utf8');
  const src=app.slice(app.indexOf('const HOOKS_RUN='),app.indexOf('function prStarts('));
  const tlHooks=new Function(`${src};return tlHooks;`)(),t=s=>Date.parse(`2026-10-24T${s}Z`),hhmm=x=>new Date(x).toISOString().slice(11,19);
  const msg=(at,text,kind='message')=>({at:`2026-10-24T${at}Z`,text,kind});
  const failed={progress:[msg('15:18:26','91 of 96 tests passed.'),msg('15:21:56','The signed commit is running the installed repository hooks inside the credential-isolated container.'),
    msg('15:29:45','The guarded push is still running the required publication hooks.'),msg('15:37:25','Publication validation failed before transport. The source-shape scanner reached a cached Python symlink. Per your instruction, I will not retry.')]};
  const f=tlHooks(failed,t('14:25:16'),t('15:39:12'),[]);
  assert.deepEqual([hhmm(f.a),hhmm(f.b)],['15:21:56','15:37:25'],'hooks run from the first running-hooks message to the failure');
  assert.equal(f.why,'Publication validation failed before transport. The source-shape scanner reached a cached Python symlink.');
  const host={progress:[msg('15:42:39','The prior push stopped in publication hooks.'),{at:'2026-10-24T15:44:10Z',stage:'delivery',text:"The agent's signed commit b50bd32 was not pushed from its sandbox, so Warp Speed is pushing it with the repository's hooks."}]};
  const p=tlHooks(host,t('15:41:05'),t('15:46:36'),[t('15:46:27')]);
  assert.deepEqual([hhmm(p.a),hhmm(p.b),p.why],['15:44:10','15:46:27',undefined],'a recalled hook failure is not a hook run; the run ends at the push');
  assert.equal(tlHooks({progress:[msg('15:00:00','Running the focused tests.')]},t('14:00:00'),t('16:00:00'),[]),null);
  const pre={progress:[msg('16:17:06','Commit hooks are running.'),{at:'2026-10-24T16:40:52Z',stage:'review',text:"Warp Speed is reviewing the agent's commit 02ef359 on this machine against NVIDIA/NemoClaw's review-gate rules before pushing it (local review 2 of 2)."}]};
  const l=tlHooks(pre,t('16:00:00'),t('16:50:00'),[]);
  assert.deepEqual([hhmm(l.a),hhmm(l.b),hhmm(l.review.a),hhmm(l.review.b)],['16:17:06','16:40:52','16:40:52','16:50:00'],"the hooks stop where Warp Speed's own check before the push starts, which runs on to the push");
  assert.equal(hhmm(tlHooks(pre,t('16:00:00'),t('16:50:00'),[t('16:45:00')]).review.b),'16:45:00');
  assert.match(app,/station:JS\.commit,loop:null,round:pr\.headRefOid,status:'checking before push'/,"the running orb sits at Commit while Warp Speed checks the commit, as the timeline draws it");
  assert.match(app,/run\.status==='failed'\?r\.hookFail\?\{kind:'fail',text:'Push failed',why:r\.hookFail\.why\}/,'a round whose hooks failed fails at the push');
  assert.match(app,/\(k!=='agent'\|\|p\.label===s\.label\)/,'the hooks stay a bar of their own beside the repair');
});

test('a head pushed outside Warp Speed is drawn from its own checks on the stations and the timeline alike', async ()=>{
  const app=await readFile(new URL('../public/app.js',import.meta.url),'utf8');
  assert.match(app,/const named=\(onHead\(last\)&&last\?\.prTrouble\?\.\[pr\.id\]\)\|\|journeyTrouble\(pr\)/,'an old run\'s trouble does not place the orb on a head it never saw');
  assert.match(app,/const locals=onHead\(localRecord\(pr\)\?\.run\)\?localLanes\(last,pr\)/,'Repair, Commit and Push leave out local checks from a run on another head');
  assert.match(app,/const TIMED_OUT_EXIT='124'/);
  assert.match(app,/bad=mine\.filter\(\(\[,e\]\)=>e!=null&&e!=='0'&&e!==TIMED_OUT_EXIT\)/,'a command its time limit stopped is not a failed check');
  assert.match(app,/state=bad\.length\?'fail':busy\.length\?'run':timed\.length\|\|bypassed\?'warn':'pass'/,'it leaves the lane amber, not red');
  const islandText=Function(`return ${/const islandText=(c=>\{[\s\S]*?\n return !failed[^\n]*\};)/.exec(app)[1].slice(0,-1)}`)();
  assert.equal(islandText({state:'warn',passed:0,ran:1,failed:0,timedOut:1}),'0/1 · 1 timed out');
  assert.equal(islandText({state:'fail',passed:1,ran:2,failed:1,timedOut:0}),'1/2 · 1 failed');
  assert.match(app,/run&&run\.status!=='running'&&Date\.parse\(run\.finishedAt\)<t\)\{rows\.splice\(i\+1,0,\{from:t,to:r\.to,round:null,outside:true\}\)/,'a push after the round\'s run ended opens an Outside Warp Speed row');
  assert.match(app,/s\.open&&l\.oid===pr\.headRefOid&&failing\.has\(k\)\?\{\.\.\.s,tone:'fail'\}/,'a running timeline bar turns red once a check in it failed, as its station does');
  assert.match(app,/if\(!run&&r\.outside\)\{const p=r\.pushes\.filter\(p=>p\.l\.oid\)\.at\(-1\),t=p\?ciTone\(p\.l\)/,'an Outside Warp Speed row takes its status from its push\'s checks');
  assert.match(app,/end\?\.kind==='run'\?\['run','Running'\]/,'an Outside Warp Speed round header reads Running while its checks run');
  assert.match(app,/r\.outside\?\(p=>p\?`<small class="jl-rg-work"/,'an Outside Warp Speed round header has a work line');
  assert.match(app,/">Pushed: \$\{esc\(`\$\{p\.l\.oid\.slice\(0,7\)\} \$\{p\.l\.title/,'an Outside Warp Speed round header names the commit it pushed');
});

test('a PR chip reads an Outside Warp Speed push that followed the latest round, as its timeline header does', async ()=>{
  const app=await readFile(new URL('../public/app.js',import.meta.url),'utf8');
  const boxLabel=new Function(/const boxLabel=.*\n/.exec(app)[0]+';return boxLabel;')();
  const tlHeads=new Map(),starts=Array.from({length:104},()=>({run:{status:'failed'}})),pr={id:'p'};
  const roundCount=new Function(/const roundCount=[^\n]*\n/.exec(app)[0]+';return roundCount;')();
  let endBox=['pass','Passed'],now=null;const lapsCache=new Map();
  const roundBox=new Function('prStarts','tlHeads','goalEndBox','roundCount','lapsKey','lapsCache','lapsFor','headNow',/function roundBox[\s\S]*?\n}\n/.exec(app)[0]+';return roundBox;')(()=>starts,tlHeads,()=>endBox,roundCount,()=>'k',lapsCache,()=>{},()=>now&&{verdict:now});
  assert.equal(boxLabel(roundBox(pr)),'R104 Failed','without a drawn timeline the chip reads the last round');
  tlHeads.set('p',{key:'k',no:104,outside:true,kind:'run',text:'Running'});
  assert.equal(boxLabel(roundBox(pr)),'Outside Running','the outside push holds the head, so R104 Failed is not claimed');
  tlHeads.set('p',{key:'k',no:104,outside:true,kind:'fail',text:'Failed'});
  assert.equal(boxLabel(roundBox(pr)),'Outside Failed');
  starts.push({run:{status:'running'}});
  assert.equal(boxLabel(roundBox(pr)),'R105 Running','a Warp Speed round newer than the push takes the chip back');
  tlHeads.set('p',{key:'k',no:105,kind:'fail',text:'CI failed'});
  assert.equal(boxLabel(roundBox(pr)),'R105 CI failed');
  tlHeads.set('p',{key:'older',no:105,kind:'fail',text:'CodeRabbit failed'});
  assert.equal(boxLabel(roundBox(pr)),'R105 Running','a box drawn from older checks or review threads gives way to the run itself');
  assert.match(app,/else if\(!pr\.issue&&rows\.at\(-1\)\?\.outside\)tlHeads\.set\(pr\.id,\{key:lapsCache\.get\(pr\.id\)\?\.head,no:roundCount\(starts\)\|\|1,outside:true,\.\.\.\(e=>\(\{kind:e\?\.kind\|\|'wait',text:e\?\.text\|\|'Pushed'\}\)\)\(endOf\(rows\.at\(-1\)\)\)\}\);/,'the timeline records the outside row\'s own end as the latest box');
  assert.match(app,/box=head\(r\)&&tlHeads\.get\(pr\.id\);if\(st&&box\?\.outside\)Object\.assign\(box,\{kind:st\[0\],text:st\[1\]\}\);/,'the chip takes the Rounds header\'s status, so the two cannot disagree');
  assert.match(app,/tone=e\.frame\.roundBox\?\.outside&&BOX_TONE\[e\.frame\.roundBox\.kind\]\|\|e\.frame\.tone/,'an Outside Running chip is not drawn red');
  const open={id:'q',state:'OPEN',headRefOid:'h'},ended=[{a:1,run:{status:'completed',goal:{end:{kind:'rfr'}},finishedAt:'1970-01-01T00:00:01Z'}}];
  starts.length=0;starts.push(...ended);
  assert.equal(boxLabel(roundBox(open)),'R1 Passed','with no reading of the head the goal\'s end stands');
  endBox=['fail','Blocked'];
  assert.equal(boxLabel(roundBox(open)),'R1 Blocked');
  // With a reading of the head, the chip says what the head's stations say, whatever the goal last saw.
  now={kind:'pass',text:'Passed'};
  assert.equal(boxLabel(roundBox(open)),'R1 Passed','a goal that stopped waiting on CodeRabbit reads passed once every station is green');
  now={kind:'fail',text:'Failed'};endBox=['pass','Passed'];
  assert.equal(boxLabel(roundBox(open)),'R1 Failed','a round that ended ready reads failed while a station on the head fails');
  now={kind:'wait',text:'Waiting on CodeRabbit'};
  assert.equal(boxLabel(roundBox(open)),'R1 Waiting on CodeRabbit');
  lapsCache.set('q',{data:{laps:[{oid:'h',at:'1970-01-01T00:00:05Z'}]}});
  assert.equal(boxLabel(roundBox(open)),'Outside Waiting on CodeRabbit','a push after the run ended is outside Warp Speed, as the timeline draws it');
  starts.push({a:10,run:{status:'stopped'}});lapsCache.clear();
  assert.equal(boxLabel(roundBox(open)),'R2 Waiting on CodeRabbit','a stopped round on an open head reads the head too');
  assert.match(app,/stale=hs&&\(hs\.verdict\.kind==='pass'\|\|[^\n]*\n const end=live\|\|stale\?null:run\.goal\?\.end/,'the row stops quoting a goal end once the head is green');
});

test('the replay flies straight past stations the project does not have', async ()=>{
  const app=await readFile(new URL('../public/app.js',import.meta.url),'utf8');
  assert.match(app,/if\(jlHidden\.has\(b\)&&next\[0\]===b&&!orbit&&!next\[2\]\)legs\.splice\(k-1,2,\[a,next\[1\],false,next\[3\],next\[4\]\?\?x\]\)/,'no stop at a hidden Images, PR Advisor, CodeRabbit or E2E between CI and Approval');
});

test('a failed timeline bar fills red by its failed share of the checks that ran, with no stop mark after it', async ()=>{
  const app=await readFile(new URL('../public/app.js',import.meta.url),'utf8'),css=await readFile(new URL('../public/styles.css',import.meta.url),'utf8');
  const {lapTotals}=await import('../lib/laps.js');
  assert.ok('ci' in lapTotals([]),'each push records how many checks ran per station');
  assert.match(app,/return n>0&&t>0\?Math\.min\(100,n\/t\*100\):1;/,'the red share is failed over what ran, a sliver when no count is on record');
  assert.match(app,/filter\(c=>!\/:verdict\$\/\.test\(c\.id\|\|''\)\),t=cats\.reduce\(\(n,c\)=>n\+laneSize\(c\),0\),n=laneCount\(cats,'fail','failed'\)/,'the head counts as its station does: PR Advisor 1 of 9 reviewers, not the whole bar');
  assert.match(app,/\$\{tlFill\(s\)\}<b class="jl-rg-bar">/);
  assert.doesNotMatch(app,/class="jl-rg-stop|class="jl-tl-stop/,'the bar\'s own fill shows the failure');
  assert.doesNotMatch(css,/\.k-(rabbit|e2e)\{--tl-c:#(ea580c|c026d3)/,'station colors stay clear of the failure red');
});

test('CodeRabbit reads the same on its station and the timeline: shown once it reviewed, a minor thread is advice on both', async ()=>{
  const app=await readFile(new URL('../public/app.js',import.meta.url),'utf8');
  assert.match(app,/\[JS\.e2e,JS\.rabbit\]\.includes\(i\)/,'the station shows what CodeRabbit finished on this head before the orb gets there');
  assert.match(app,/function rabbitNow\(pr\)\{[\s\S]{0,120}const cr=readyRows\(pr\)\.find\(r=>r\.id==='coderabbit'\)/,'the timeline and the chart read CodeRabbit from the station row itself');
  assert.match(app,/minor=!settleAll&&n&&items\.length/,'when every thread must be resolved, a minor CodeRabbit thread fails the station');
  assert.match(app,/laps=d\.laps\.map\(l=>l\.late\?\{\.\.\.l,stations:\{\},spans:\{\}\}:tlHeadLap\(pr,l\)\)/,'the head takes CodeRabbit\'s result from its station lanes');
  assert.match(app,/k==='rabbit'\?\(l\?\.stations\?\.rabbit==='partial'\?0:l\?\.findings\)/,'a round does not count advice as a CodeRabbit failure');
});

test('the failing PR action bar stays put instead of popping up on every refresh', () => {
  const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
  assert.match(app,/const same=liveDockKey===key;cur\?\.remove\(\);liveDockKey=key;[\s\S]{0,140}if\(same\)document\.querySelector\('\.live-dock'\)\?\.classList\.add\('settled'\);/,'a re-render of the same bar skips the slide-in');
  assert.doesNotMatch(app,/if\(flight\)document\.querySelector\('\.live-dock'\)\?\.remove\(\)/,'a station animation does not pull the bar down');
  assert.match(app,/const agentOnPR=pr=>state\.runs\.some\(r=>r\.status==='running'&&!sideRun\(r\)&&r\.prIds\?\.includes\(pr\.id\)\);[\s\S]*if\(agentOnPR\(pr\)\)return null;/,'no bar while an agent is still on the PR');
});

test('Approval opens with a check that every station is green before a person is asked to review', () => {
  const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
  assert.match(app,/const HANDOFF_STATIONS=\[JS\.ci,JS\.images,JS\.review,JS\.rabbit,JS\.e2e\];/,'it reads CI, Images, PR Advisor, CodeRabbit and E2E');
  assert.match(app,/const handoff=handoffLane\(pr,base\.islands,own\);if\(handoff\)base\.islands\[JS\.queue\]=\[handoff,\.\.\.base\.islands\[JS\.queue\]\];/,'first in the Approval station');
  assert.match(app,/else if\(!lanes\.length&&all\.length\)add\('fail',`\$\{name\}: its last result is from an earlier head; nothing ran on this one\.`\)/,'a result from an earlier head is not green');
  assert.match(app,/const busy=state\.runs\.find\(r=>r\.status==='running'&&!sideRun\(r\)&&r\.prIds\?\.includes\(pr\.id\)\);/,'nor is a PR Warp Speed is still working on');
  assert.match(app,/if\(end\?\.kind==='fail'&&!end\.outside\)add\('fail',`The latest round, R\$\{end\.no\}, ended failed/,'nor one whose latest round ended failed');
  assert.match(app,/threads=\(ready\?\.rows\|\|\[\]\)\.find\(x=>x\.id==='findings'\)/,'open threads are read from the readiness pass, CodeRabbit\'s and people\'s alike');
  assert.match(app,/pass:'safe to ask'\}\[st\]/);
});

test('a PR ready for human review on its latest commit, or with a run on it now, is not stalled', async ()=>{
  const app=await readFile(new URL('../public/app.js',import.meta.url),'utf8');
  const src=/const PUSHING=[^\n]*\nfunction prStall[\s\S]*?\n}\n/.exec(app)[0];
  const runs=Array.from({length:5},(_,i)=>({id:`r${i}`,prIds:['p'],action:'goal',status:'completed'}));
  let busy=false;
  const prStall=new Function('state','noProgressRuns','isBusy',src+'return prStall;')({runs},()=>4,()=>busy);
  const pr={id:'p',state:'OPEN',headRefOid:'a4e9e83',updatedAt:new Date().toISOString()};
  assert.match(prStall(pr),/No progress across the last 4/,'runs that change nothing still stall a PR that is not ready');
  assert.equal(prStall({...pr,readiness:{state:'handoff',head:'a4e9e83'}}),null);
  assert.match(prStall({...pr,readiness:{state:'handoff',head:'0ld0ld0'}}),/No progress/,'readiness judged on an older commit does not count');
  busy=true;
  assert.equal(prStall(pr),null,'a PR an agent is working on now is in motion, not stalled');
});

test('both PR tables have a Screenshot button that pictures the table without itself', async ()=>{
  const app=await readFile(new URL('../public/app.js',import.meta.url),'utf8');
  assert.match(app,/const SHOT_BUTTON=`<button[^`]*data-do="tableShot" data-shot-hide[^`]*Screenshot<\/button>`/);
  assert.equal(app.match(/\$\{SHOT_BUTTON\}|\?SHOT_BUTTON:/g)?.length,2,'the project PR table and the all-projects PR table');
  assert.match(app,/tableShot:t=>\{const table=t\.closest\('\.list-toolbar'\)\?\.parentElement;if\(table\)shoot\(/);
  assert.match(app,/^import \{capturePage\} from '\.\/share-shot\.js';$/m,'the renderer is available before Screenshot is clicked');
});

test('a PR in motion links its readiness table instead of repeating the verdict from before the run', async ()=>{
  const app=await readFile(new URL('../public/app.js',import.meta.url),'utf8');
  assert.match(app,/cols\?readinessLink\(pr\):readinessChip\(pr\)/);
});

test('Warp Speed never names the next owner, or asks GitHub readers, as "a maintainer"', async ()=>{
  const app=await readFile(new URL('../public/app.js',import.meta.url),'utf8'),status=await readFile(new URL('../public/pr-status.js',import.meta.url),'utf8');
  assert.match(app,/const STOP_OWNER=\{you:'Next: you',maintainer:'Next: someone else',reviewer:'Next: a reviewer'\};/);
  const asks=/export function maintainerAsk[\s\S]*?\n}\n/.exec(status)[0];
  assert.doesNotMatch(asks,/a maintainer/i,'the comments it offers to post say who can act by access, not by role');
  assert.match(asks,/Could someone with triage access add the required labels/);
  assert.match(asks,/Could someone with write access approve the CI workflows/);
});

test('Repair opens with a direction to make every applicable station green in as few rounds as possible, naming the failing ones', async ()=>{
  const app=await readFile(new URL('../public/app.js',import.meta.url),'utf8');
  const src=['REPAIR_STATIONS','REPAIR_EVIDENCE','REPAIR_RULES'].map(n=>new RegExp(`const ${n}=[^\\n]*\\n`).exec(app)[0]).join('')+/function repairStation[\s\S]*?\n}\n/.exec(app)[0]+/function repairDirection[\s\S]*?\n}\n/.exec(app)[0]+/function repairDirectionFit[\s\S]*?\n}\n/.exec(app)[0];
  let rows=[];const state={runs:[]};const repairDirection=new Function('readyRows','state','runCoversPR','rejectedDispatch','advisorUncovered','repairItems',src+';return repairDirection;')(()=>rows,state,(r,pr)=>r.prId===pr.id,rejectedDispatch,advisorUncovered,repairItems);
  rows=[{id:'checks:static',state:'passed'},{id:'checks:images',state:'passed'},{id:'checks:e2e',state:'passed'},{id:'checks:security',state:'skipped'},{id:'coderabbit',state:'failed'},{id:'signatures',state:'passed'},{id:'human',state:'pending'}];
  const items=[{title:'Guard the null path',path:'src/a.ts',line:12,url:'https://gh/t1'},{title:'Close the handle',path:'src/b.ts',url:'https://gh/t2'},{title:'Old',outdated:true}];
  const d=repairDirection([{headRefOid:'abc1234def',readinessFacts:{threadsRequired:true,threads:{rabbitItems:items}}}]);
  assert.match(d,/^Goal: every station green and the PR ready for human review, in as few repair rounds as possible\.\n\nLatest head abc1234 fails at 1 station: CodeRabbit \(2 failures\)\. Green: CI, Images, E2E, Review threads and Signed commits\./,'the direction opens with what failed on the latest head');
  assert.match(d,/Repair every failure below in one batch\. Read the evidence of all of them first[^\n]*one commit and one push/);
  assert.match(d,/## CodeRabbit: 2 failures\nEvidence: read every open CodeRabbit thread\.\n- Guard the null path \(src\/a\.ts:12\) https:\/\/gh\/t1\n- Close the handle \(src\/b\.ts\) https:\/\/gh\/t2\nRule: fix each finding/,'each CodeRabbit thread is its own line under its station');
  assert.doesNotMatch(d,/## CI|PR Advisor|#\d|Old/,'only failing stations get a section, no PR is named, and outdated threads are left out');
  assert.match(d,/Challenge a finding only when you have evidence it is wrong/);
  assert.doesNotMatch(d,/Review threads: fix|PR Advisor:/,'rules only for the stations failing now');
  rows=[{id:'checks:images',state:'failed'},{id:'checks:ci',state:'failed'},{id:'gate:advisor',state:'failed'},{id:'coderabbit',state:'passed'}];
  const run='https://github.com/o/r/actions/runs/9/job/';
  const ck=(name,id,workflowName='CI')=>({__typename:'CheckRun',name,workflowName,status:'COMPLETED',conclusion:'FAILURE',detailsUrl:`${run}${id}`});
  const g=repairDirection([{headRefOid:'h',statusCheckRollup:[ck('Build CI images / Build CI linux/amd64 image 3.11',1),ck('CI passed',2),ck('unit',3)]}]);
  assert.match(g,/fails at 3 stations: CI \(2 failures\), Images and PR Advisor\./);
  assert.match(g,/## CI: 2 failures\nEvidence: read the logs of each failed job\.\n- "CI passed" failed \(https:\/\/github\.com\/o\/r\/actions\/runs\/9\/job\/2\)\. It ran in the same workflow run as an image build failure below, so it may only fail because of that build\.\n- "unit" failed/);
  assert.match(g,/## Images\n[^\n]*\n- "Build CI images \/ Build CI linux\/amd64 image 3\.11" failed/);
  assert.match(g,/Rule: it reads no PR comments/);
  assert.ok(g.indexOf('## CI')<g.indexOf('## Images')&&g.indexOf('## Images')<g.indexOf('## PR Advisor')&&g.indexOf('## PR Advisor')<g.indexOf('## Before you push'),'stations in their order, then the push rules');
  assert.doesNotMatch(g,/CodeRabbit:|Challenge|Review threads:/,'nothing about CodeRabbit when it is not failing');
  rows=[{id:'checks:static',state:'passed'},{id:'coderabbit',state:'stale'}];
  assert.match(repairDirection([{}]),/## CodeRabbit\nIt has not reviewed the latest head, so post one comment that says only @coderabbitai review/);
  rows=[{id:'merge',state:'failed',reason:'Conflicts with the base branch.'},{id:'checks:ci',state:'failed',reason:'unit failed'}];
  assert.match(repairDirection([{}]),/Resolve the merge conflicts first, so you reproduce and fix the other failures on the merged code\./);
  state.runs=[{prId:'g',finishedAt:'2026-11-07T10:00:00Z',goal:{end:{kind:'rfr',head:'h',reason:'Every check is green on h.'}}}];
  assert.doesNotMatch(repairDirection([{id:'g',headRefOid:'h'}]),/last round/,'a green verdict the failures since contradict is not carried');
  state.runs=[];
  assert.ok(d.length<4000);
  assert.match(app,/prefs\.direction\|\|\(action==='repair'\?repairDirection\(selected\):''\)/);
});

test('Repair names requested changes, says why each station fails now, and carries the last verdict on this head', ()=>{
  return readFile(new URL('../public/app.js',import.meta.url),'utf8').then(app=>{
  const src=['REPAIR_STATIONS','REPAIR_EVIDENCE','REPAIR_RULES'].map(n=>new RegExp(`const ${n}=[^\\n]*\\n`).exec(app)[0]).join('')+/function repairStation[\s\S]*?\n}\n/.exec(app)[0]+/function repairDirection[\s\S]*?\n}\n/.exec(app)[0]+/function repairDirectionFit[\s\S]*?\n}\n/.exec(app)[0];
  let rows=[];const state={runs:[]};const repairDirection=new Function('readyRows','state','runCoversPR','rejectedDispatch','advisorUncovered','repairItems',src+';return repairDirection;')(()=>rows,state,(r,pr)=>r.prId===pr.id,rejectedDispatch,advisorUncovered,repairItems);
  rows=[{id:'checks:ci',state:'passed'},{id:'findings',state:'failed'},{id:'human',state:'failed',reason:'Changes requested by cv.'}];
  const h=repairDirection([{id:'a',headRefOid:'h1',readinessFacts:{threadsRequired:true}}]);
  assert.match(h,/Latest head h1 fails at 2 stations: Human review and Review threads\. Green: CI\./);
  assert.match(h,/## Human review\nEvidence: read the latest review from each person who requested changes, and every thread in it\.\n- Changes requested by cv\./);
  assert.match(h,/leave resolving the thread to the reviewer/);
  assert.match(h,/resolve a bot's thread yourself, and leave a person's thread for them to resolve/);
  rows[2]={id:'human',state:'pending',reason:'No reviewer requested yet.'};
  assert.doesNotMatch(repairDirection([{id:'a'}]),/Human review/,'a review nobody has given yet is not a station to repair');
  rows=[{id:'dispatch',state:'failed',reason:'One selected E2E: 1 failed.'},{id:'gate:Advisor after CI',state:'failed',reason:'No code findings. E2E coverage unresolved in 4 areas.'}];
  state.runs=[{prId:'b',finishedAt:'2026-11-06T16:00:00Z',goal:{end:{head:'h2',reason:'The planner rejected jobs=x before PR checkout.'}}},{prId:'b',finishedAt:'2026-11-06T17:00:00Z',goal:{end:{head:'old',reason:'stale verdict'}}}];
  const e=repairDirection([{id:'b',headRefOid:'h2'}]);
  assert.match(e,/The last round on this head concluded: The planner rejected jobs=x before PR checkout\. Check that against the evidence/);
  assert.doesNotMatch(e,/stale verdict/,'a verdict on an older head is not carried');
  assert.match(e,/## E2E\nEvidence: read the logs[^\n]*tested no PR code\.\n- One selected E2E: 1 failed\./);
  assert.match(e,/## PR Advisor\nEvidence: [^\n]*\n- No code findings\. E2E coverage unresolved in 4 areas\./);
  assert.match(e,/Rule: before changing code for a failed job, compare it with the latest E2E run on the base branch\. A job that fails there too[^\n]*report it and change nothing for it\. When a run failed on its own inputs[^\n]*dispatch it again with valid inputs and change no code for it\./);
  const later={startedAt:'2026-11-09T01:55:00Z',conclusion:'failure',phases:['runtime'],selection:{jobs:[],targets:['vllm']}};
  assert.doesNotMatch(repairDirection([{id:'b',headRefOid:'h2',evidence:{head:'h2',dispatched:[later]}}]),/The last round on this head concluded/,'an E2E dispatched after that round is newer evidence than its verdict');
  const finished={startedAt:'2026-11-06T15:00:00Z',updatedAt:'2026-11-06T18:00:00Z',status:'completed',conclusion:'failure',phases:['runtime']};
  assert.doesNotMatch(repairDirection([{id:'b',headRefOid:'h2',evidence:{head:'h2',dispatched:[finished]}}]),/The last round on this head concluded/,'a run that was still going when the round ended and has finished since is newer too');
  assert.match(repairDirection([{id:'b',headRefOid:'h2',evidence:{head:'h2',dispatched:[{...finished,status:'in_progress'}]}}]),/The last round on this head concluded/,'a run still going is not');
  assert.match(e,/When it reports no code findings and waits only on E2E coverage, change nothing for it/);
  const bad={url:'https://x/runs/1',conclusion:'failure',setup:true,phases:['setup'],selection:{jobs:['shared-e2e'],targets:[]},failedSteps:['Generate E2E target matrix']};
  const r=repairDirection([{id:'b',headRefOid:'h2',evidence:{head:'h2',dispatched:[bad]}}]);
  assert.match(r,/## E2E\n[^\n]*\n- The latest E2E failed at "Generate E2E target matrix" before checking out the PR, because its planner rejected jobs=shared-e2e\./);
  assert.match(r,/Dispatch a new E2E for this head with empty selectors[^\n]*not a repeat of the failed run\./);
  assert.doesNotMatch(r,/One selected E2E: 1 failed/,'the rejection replaces the generic E2E reason');
  assert.doesNotMatch(r,/The last round on this head concluded/,'the rejection explains the last verdict, so it is not carried');
  const specialists={outputs:{'delivery-flow':{findings:[],recommended:[],unresolved:[{job:'',text:'No supplied E2E selector covers this GitHub Actions boundary.'}]},'migration-completion':{findings:[],recommended:[],unresolved:[]}}};
  const a=repairDirection([{id:'b',headRefOid:'h2',evidence:{head:'h2',dispatched:[bad],linked:[{specialists}]}}]);
  assert.match(a,/## PR Advisor\n[^\n]*\n- No code findings\. Its specialists ask for E2E coverage that no E2E selector provides, in 1 area: delivery-flow: "No supplied E2E selector covers this GitHub Actions boundary\." A passing E2E does not clear these\./);
  assert.match(a,/report each one, quoted, as needing a reviewer's decision/);
  assert.match(a,/## PR Advisor\n[\s\S]*?\nRule: it reads no PR comments, so do not answer it on the PR\.\n/,'coverage no selector gives has one rule, not the fix-or-wait one');
  assert.doesNotMatch(a.split('## PR Advisor')[1],/Fix what each finding needs/);
  const long=Array.from({length:12},(_,i)=>({job:'',text:`Verify hosted area ${i} through the merged pull_request_target event, token permissions, trusted parent checkout, comment publication and artifact retention. No supplied E2E selector covers this boundary.`}));
  const big=repairDirection([{id:'b',headRefOid:'h2',evidence:{head:'h2',linked:[{specialists:{outputs:Object.fromEntries(long.map((u,i)=>[`area-${i}`,{findings:[],unresolved:[u]}]))}}]}}]);
  assert.ok(big.length<=3900,`a long direction fits the 4000-character limit, got ${big.length}`);
  assert.match(big,/Stop when every station is green on the latest head\.$/,'it is shortened, not cut off');
  const found={outputs:{...specialists.outputs,'migration-completion':{findings:[{title:'x'}],unresolved:[]}}};
  assert.match(repairDirection([{id:'b',headRefOid:'h2',evidence:{head:'h2',linked:[{specialists:found}]}}]),/- No code findings\. E2E coverage unresolved in 4 areas\./,'with code findings the gate reason stands');
  });
});

test('Warp Speed creates the Brev box, waits until its shell is ready, and deletes only that box', async ()=>{
  const {brevName,brevReady}=await import('../lib/testing.js');
  assert.equal(brevName(14358,36**3),'ws-14358-test-1000');
  const ls=n=>` NAME STATUS BUILD SHELL ID MACHINE\n other RUNNING COMPLETED READY a n2d\n ${n} RUNNING COMPLETED NOT READY b n2d`;
  assert.deepEqual(brevReady(ls('box'),'box'),{running:true,ready:false,status:'RUNNING'});
  assert.equal(brevReady(ls('box').replace('NOT READY','READY'),'box').ready,true);
  assert.equal(brevReady(ls('box'),'missing'),null);
  const {brevCatalog}=await import('../lib/testing.js');
  const row=(type,price,o={})=>({type,gpu_name:'RTXPro6000',gpu_count:1,vram_per_gpu_gb:96,capability:12,arch:'x86_64',price_per_hour:price,...o});
  assert.deepEqual(brevCatalog(JSON.stringify([row('g7e.2xlarge',4.04),row('massedcompute_RTXPro6000',2.628),row('big',40,{gpu_count:8}),row('bad type',1,{gpu_name:'L4'})]),10),
   ['massedcompute_RTXPro6000: 1x RTXPro6000, 96 GB each, compute 12.0, x86_64, $2.63/hr'],'cheapest per GPU shape, under the cap, safe type names only');
  assert.deepEqual(brevCatalog('not signed in',10),[]);
  const {brevFallbacks}=await import('../lib/testing.js');
  const cat=JSON.stringify([row('massedcompute_RTXPro6000',2.628),row('g7e.2xlarge',4.04,{capability:0}),row('g7e.4xlarge',4.8,{capability:0}),row('g7e.8xlarge',6.3,{capability:0}),row('old',1,{capability:9}),row('two',3,{gpu_count:2}),row('pricey',11)]);
  assert.deepEqual(brevFallbacks(cat,'massedcompute_RTXPro6000',10),['massedcompute_RTXPro6000','g7e.2xlarge','g7e.4xlarge'],'same GPU shape, no lower compute, under the cap, cheapest two');
  assert.deepEqual(brevFallbacks('',  'g6.xlarge',10),['g6.xlarge']);
  const gone=JSON.stringify(JSON.parse(cat).filter(r=>r.type!=='massedcompute_RTXPro6000'));
  assert.deepEqual(brevFallbacks(gone,'massedcompute_RTXPro6000',10,2,[row('massedcompute_RTXPro6000',2.628)]),['massedcompute_RTXPro6000','g7e.2xlarge','g7e.4xlarge'],'a type with no capacity left the catalog; its remembered shape finds the same GPU');
  const a4000=(type,price,o={})=>row(type,price,{gpu_name:'A4000',vram_per_gpu_gb:16,capability:8.6,...o});
  const busy=JSON.stringify([a4000('hyperstack_A4000',0.18),a4000('paperspace_A4000',0.3),a4000('t4',0.49,{gpu_name:'T4',capability:7.5}),a4000('a6000',0.64,{gpu_name:'A6000',vram_per_gpu_gb:48}),a4000('small',0.1,{vram_per_gpu_gb:8})]);
  assert.deepEqual(brevFallbacks(busy,'hyperstack_A4000',10,3),['hyperstack_A4000','paperspace_A4000','a6000'],'when both A4000 providers are full, a GPU with more memory and no lower compute is the next cheapest box');
  const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
  const src=['brevUp','brevDelete','brevDown'].map(f=>new RegExp(`async function ${f}[\\s\\S]*?\\n}\\n`).exec(server)[0]).join('');
  const calls=[];let polls=0;
  const exec=async(c,a)=>{calls.push(a.join(' '));if(a[0]==='ls'){polls++;return {stdout:polls>1?ls('ws-14358-test-x').replace('NOT READY','READY'):ls('ws-14358-test-x')};}return {stdout:''};};
  const {brevCreateReason}=await import('../lib/testing.js');
  const refusal="Trying g2-standard-4:nvidia-l4:1 for 1 instance(s)...\n[Worker 1] g2-standard-4:nvidia-l4:1 Failed: [error] \ngithub.com/brevdev/brev-cli/pkg/cmd/gpucreate.(*createContext).createWorkspace\n/go/src/gpucreate.go:1252\n: Credits are exhausted.\n\n\nType g2-standard-4:nvidia-l4:1 had failures, trying next type...\n[Worker 1] a6000 Failed: [error] \nx.go:1\n: Credits are exhausted.\n\nWarning: Only created 0/1 instances\ncould only create 0/1 instances\n";
  assert.equal(brevCreateReason(refusal),'Credits are exhausted.','the reason each type failed, not the closing count');
  assert.equal(brevCreateReason('Warning: Only created 0/1 instances'),'');
  const mk=exec=>new Function('exec','brevSearch','brevName','brevReady','brevFallbacks','brevCreateReason','cleanDiagnostic','addProgress','store','broadcast','shuttingDown','setTimeout','BREV_WAIT_MS','BREV_AUTO_MAX',src+';return [brevUp,brevDown];')(exec,async()=>({json:'',seen:[]}),n=>`ws-${n}-test-x`,brevReady,brevFallbacks,brevCreateReason,String,(r,k,t)=>(r.notes||=[]).push(t),{save(){}},()=>{},false,f=>f(),60000,10);
  const [refusedUp,goneDown]=mk(async(c,a)=>{if(a[0]==='create')throw Object.assign(new Error('exit 1'),{stdout:refusal});if(a[0]==='delete')throw Object.assign(new Error('exit 1'),{stdout:'instance with id/name ws-1-test-x not found'});return {stdout:''};});
  const refusedRun={status:'running'};
  await assert.rejects(refusedUp(refusedRun,{gpu:'g2-standard-4:nvidia-l4:1',prs:[{number:1}]}),/could not create a g2-standard-4:nvidia-l4:1: Credits are exhausted\.$/);
  await goneDown(refusedRun);assert.ok(refusedRun.brev.deletedAt,'a box Brev never created counts as deleted, so nothing retries it every 10 minutes');
  const [up,down]=mk(exec);
  const run={status:'running'};
  assert.equal(await up(run,{gpu:'n2d-standard-8',prs:[{number:14358}]}),'ws-14358-test-x');
  assert.deepEqual(calls,['create ws-14358-test-x --type n2d-standard-8','ls','ls','refresh']);
  await down(run);await down(run);
  assert.deepEqual(calls.slice(4),['delete ws-14358-test-x'],'deleted once, by its own name');
  assert.ok(run.brev.deletedAt);
});
test('a testing run that needs a Brev box goes on to test there without asking, and the page uses no browser popups', async ()=>{
  const app=await readFile(new URL('../public/app.js',import.meta.url),'utf8'),server=await readFile(new URL('../server.js',import.meta.url),'utf8');
  assert.doesNotMatch(app,/window\.(confirm|alert|prompt)\(/);
  const fn=/function brevFollowUp[\s\S]*?\n}\n/.exec(server)[0];
  const started=[],notes=[];
  const refused=new Set(['cursor']);
  const runProjectId=r=>r.projectIds?.[0]||(r.scope?.[0]==='eBay/nvidiagpubeat'?'ebay--nvidiagpubeat':'');
  const follow=new Function('addProgress','store','broadcast','startCommand','setTimeout','BREV_AUTO_MAX','agentLabels','sshRefused','runProjectId',fn+';return brevFollowUp;')((r,k,t)=>notes.push(t),{save(){}},()=>{},d=>{started.push(d);return Promise.resolve();},f=>f(),10,{codex:'Codex',cursor:'Cursor'},a=>refused.has(a),runProjectId);
  const run={intent:'testing',status:'completed',prIds:['p'],projectIds:['nvidia--nemoclaw'],permissions:{fullAccess:true},prNext:{14252:{next:'approve-gpu',gpu:{type:'n2d-standard-4',price:0.13,gpu:'None'}}}};
  follow(run,{gpu:null});
  assert.equal(started.length,1);assert.equal(started[0].gpu,'n2d-standard-4');assert.equal(started[0].intent,'testing');assert.deepEqual(started[0].prIds,['p']);
  const {projectIds,...bare}=run;follow({...bare,scope:['eBay/nvidiagpubeat']},{gpu:null});
  assert.equal(started.at(-1).target,'ebay--nvidiagpubeat','a testing run that records only its repository still names its project for the Brev test');started.pop();
  assert.match(server,/const runProjectId=run=>run\.projectIds\?\.\[0\]\|\|store\.state\.projects\.find\(/,'the project comes from the run repository when the run records no project ids');
  assert.match(notes[0],/one Brev n2d-standard-4 \(None\) at \$0\.13\/hr and deletes it when the test ends/);
  follow(run,{gpu:'n2d-standard-4'});assert.equal(started.length,1,'a run on Brev never starts another');
  follow({...run,prNext:{14252:{next:'approve-gpu',gpu:{type:'a100',price:40}}}},{gpu:null});assert.equal(started.length,1,'an expensive box is left for the user to start');
  follow({...run,agent:'cursor'},{gpu:null});assert.equal(started.length,1,'Cursor may not use ssh');
  refused.add('codex');follow({...run,agent:'codex'},{gpu:null});assert.equal(started.length,1,'an agent whose approval refused ssh gets no box');
  assert.match(notes.at(-1),/Codex may not use ssh on this machine/);
  assert.match(server,/run\.finishedAt=new Date\(\)\.toISOString\(\);[^\n]*void brevDown\(run\)\.then\(\(\)=>brevFollowUp\(run,spec\)\);\}\}\)\(\);/,'the Brev follow-up runs once the testing run has finished and its box is deleted, not when it starts');
  assert.match(server,/if\(spec\.testing&&spec\.gpu\)spec\.brevHost=await brevUp\(run,spec\);/,'Warp Speed creates the box before the agent starts');
});

test('the agent can name an E2E lane that fails outside the PR, only with the GitHub run that shows it', async ()=>{
  const {parsePrNext}=await import('../public/live-journey.js');
  const out='```warpspeed-prs\n[{"number":7,"outcome":"upstream","next":"wait-review","exceptions":[{"job":"jetson-nvmap-gpu","url":"https://github.com/o/r/actions/runs/42/job/1","reason":"same failure on main"},{"job":"no-proof","url":"https://example.com/x"}]}]\n```';
  assert.deepEqual(parsePrNext(out,[7])[7].exceptions,[{job:'jetson-nvmap-gpu',url:'https://github.com/o/r/actions/runs/42/job/1',reason:'same failure on main'}]);
});

test('open PRs are one sortable table with one status per PR, not sections', async ()=>{
  const app=await readFile(new URL('../public/app.js',import.meta.url),'utf8');
  const cols=/function prColumns[\s\S]*?\n}\n/.exec(app)[0];
  assert.match(cols,/^function prColumns\(pr,gid,order\)\{\n const f=livePRFrame\(pr\)/,'the station and its status come from the PR journey frame');
  assert.match(app,/return target&&liveEntry\(target\)\.frame;/,'the table uses the same frame builder as Journey');
  assert.equal((cols.match(/data-k="Status"/g)||[]).length,1,'one status column');
  for(const k of ['Round','Station','Duration','Testing'])assert.match(cols,new RegExp(`data-k="${k}"`));
  assert.doesNotMatch(cols,/data-k="Next"/,'the status line already says who acts next');
  assert.match(cols,/keys:\{pr:pr\.number,round:[^}]*next:order\}/,'every column can sort');
  assert.doesNotMatch(app,/class="pr-group/,'no group sections');
  assert.match(app,/prSort:t=>\{ui\.prSort=nextSort\(ui\.prSort,t\.dataset\.k,\{clearable:true\}\)\|\|\{\}/,'a third click goes back to the default order');
  {const {nextSort}=await import('../public/pr-status.js');const one=nextSort({},'cost',{clearable:true}),two=nextSort(one,'cost',{clearable:true});
   assert.equal(nextSort(two,'cost',{clearable:true}),null,'the third click on the same column clears the sort');}
});

test('a picture of part of the page keeps the page width, so its layout matches what is on screen', async ()=>{
  const shot=await readFile(new URL('../public/share-shot.js',import.meta.url),'utf8');
  assert.match(shot,/const box=clip\?\.getBoundingClientRect\(\)[^\n]*\n  await document\.fonts/,'measured before any wait, while the element is still on the page');
  assert.match(shot,/<foreignObject x="0" y="0" width="\$\{width\}"/);
  assert.match(shot,/drawImage\(img,crop\.x,crop\.y,crop\.width,crop\.height,0,0,crop\.width,crop\.height\)/);
});

test('an excepted E2E lane and a gate only waiting to start do not read as failed or running', async ()=>{
  const app=await readFile(new URL('../public/app.js',import.meta.url),'utf8');
  assert.match(app,/const GATE_STATE=\{[^}]*excepted:'warn'\}/,'an excepted lane is not a running one, so its old failed jobs cannot turn it red');
  assert.match(app,/running=hosted\.filter\(i=>!failed\.includes\(i\)&&f\.islands\?\.\[i\]\?\.some\(c=>!c\.stale&&!c\.waiting&&c\.state==='run'\)\)/);
});

test('a station opens the Journey on that PR and replays it from the first station', async ()=>{
  const app=await readFile(new URL('../public/app.js',import.meta.url),'utf8');
  assert.match(app,/class="link-button station-link" data-do="followJourney" data-id="\$\{esc\(pr\.id\)\}"/);
  assert.match(app,/followJourney:t=>\{actions\.followLive\(t\);[^\n]*journeyApply\(true,\{from:0\}\)/);
});

test('the round count does not change when the push history loads: an ended run owns no later push', async ()=>{
  const app=await readFile(new URL('../public/app.js',import.meta.url),'utf8');
  assert.match(app,/const runEnd=r=>r\.status==='running'\?Infinity:Date\.parse\(r\.finishedAt\|\|r\.lastActivityAt\|\|r\.updatedAt\)\|\|Infinity;/);
  assert.match(app,/noCodeTurn\(r,a,at\[i\+1\]\?\?until,laps\)/);
  assert.match(app,/\?\.a\?\?runEnd\(s\.run\),laps\)\)s\.cont=true/);
});

test('a resumed round that has not edited yet is reading the failure, not testing locally', async ()=>{
  const app=await readFile(new URL('../public/app.js',import.meta.url),'utf8');
  assert.match(app,/turn=ps\.findLastIndex\(p=>\/\^Round \\d\+ of \\d\+: \/\.test\(String\(p\.text\|\|''\)\)\),edited=ps\.slice\(turn\+1\)\.some\(p=>p\.stage==='repair'\)/);
  assert.match(app,/stage=now==='checks'&&!edited\?'review':/);
});

test('the station column names the station the status is about: the first that failed', async ()=>{
  const app=await readFile(new URL('../public/app.js',import.meta.url),'utf8');
  assert.match(app,/const st=f\?failedStations\(f\)\[0\]\?\?\(f\.unused\?\.includes\(f\.station\)\?JS\.ci:f\.station\):-1,at=f&&JOURNEY_STATIONS\[st\]/);
  assert.match(app,/station:st,status:STATUS_RANK\[workflow\.key\]\?\?-1/,'status sorts by how far the PR has come');
});

test('historical spending limits and failures remain detail while current PRs use shared workflow tones', async ()=>{
  const app=await readFile(new URL('../public/app.js',import.meta.url),'utf8');
  assert.match(app,/if\(end\.kind==='spend'\)return \['wait','Spend limit'\];/);
  assert.match(app,/badge\(status\[0\]\.toUpperCase\(\)\+status\.slice\(1\),workflow\.tone\)/);
  assert.match(app,/run\.status==='failed'\?run\.error/);
  assert.match(app,/workflow.owner==='GitHub'\?'GitHub':workflow.owner/);
});

test('a PR report fenced as plain json still counts, and a facts block after it does not replace it', async ()=>{
  const {parsePrNext}=await import('../public/live-journey.js');
  const out='Done.\n```json\n[{"number":14467,"outcome":"local","next":"wait-review","owner":"you","reason":"staged"}]\n```\n\n```json\n[{"fact":"x","evidence":"y"}]\n```\n';
  assert.deepEqual(parsePrNext(out,[14467])[14467],{outcome:'local',next:'wait-review',owner:'you',reason:'staged'});
  assert.equal(parsePrNext('```json\n[{"fact":"x"}]\n```',[1]),null);
  assert.equal(parsePrNext('```warpspeed-prs\n[{"number":1,"outcome":"local"}]\n```\n```json\n[{"number":1,"outcome":"blocked"}]\n```',[1])[1].outcome,'local','the warpspeed-prs fence wins');
});

test('upstream wait labels apply only to the same diagnosed failures and head',()=>{
 const p={repo:'owner/project',state:'OPEN',headRefOid:'h',reviewDecision:'REVIEW_REQUIRED',mergeable:'MERGEABLE',statusCheckRollup:[{name:'images',status:'COMPLETED',conclusion:'FAILURE'}]};
 const key='h|REVIEW_REQUIRED|MERGEABLE|0|images|blocked|',entry={state:'waiting',owner:'upstream',key,waitKey:key,diagnosis:{direction:'Wait for upstream PR #123.'}};
 assert.deepEqual(upstreamWait(p,entry),{label:'Waiting on upstream fix',reason:'Wait for upstream PR #123.',refs:[{repo:'owner/project',number:123}]});
 for(const patch of [{headRefOid:'new'},{reviewDecision:'CHANGES_REQUESTED'},{mergeable:'CONFLICTING'},{statusCheckRollup:[{name:'images',conclusion:'SUCCESS',status:'COMPLETED'}]},{statusCheckRollup:[...p.statusCheckRollup,{name:'tests',conclusion:'FAILURE',status:'COMPLETED'}]}])assert.equal(upstreamWait({...p,...patch},entry),null);
 assert.equal(upstreamWait(p,{...entry,state:'working'}),null);assert.equal(upstreamWait(p,{...entry,owner:'reviewers'}),null);assert.equal(upstreamWait(p,{...entry,waitKey:'old'}),null);
 assert.equal(p.statusCheckRollup[0].conclusion,'FAILURE');
 assert.deepEqual(upstreamWait(p,{...entry,diagnosis:{direction:'Watch #14752 for its Dockerfile pin fixes to land on main. Earlier #12603 reproduces it.'}}).refs,[{repo:'owner/project',number:14752}]);
 for(const direction of ['Wait for NVIDIA/NemoClaw#14752 to land on main. Other PR #12603 has the same failure.','Watch NVIDIA/NemoClaw#14752 and resume Repair when its fix reaches main.','Wait for https://github.com/NVIDIA/NemoClaw/pull/14752 to land.'])assert.deepEqual(upstreamWait(p,{...entry,diagnosis:{direction}}).refs,[{repo:'NVIDIA/NemoClaw',number:14752}]);
});
