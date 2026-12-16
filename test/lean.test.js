// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
import {LEAN_SLIMS,leanHolds,leanStep,localLeanMessage,localLeanPrompt,parseLean,recordLean} from '../lib/lean.js';
import {commandSpec,commandPrompt} from '../lib/commands.js';
import {missingFinal} from '../lib/final-resume.js';

const H='a'.repeat(40),G='b'.repeat(40);
const bloated={rank:'bloated',head:H,prod:{actual:120,minimal:30},tests:{actual:200,minimal:40},flags:[{kind:'duplicate',serious:true,where:'src/a.rs:10',detail:'re-implements parse_port'}],trims:[{where:'src/a.rs:10-40',change:'call parse_port instead of the copy',saves:30}],minimal:'Call parse_port in run and add one regression test.',reason:'Four times the minimal fix.'};
const block=o=>'report\n```warpspeed-lean\n'+JSON.stringify(o)+'\n```';

test('a lean rank is read from the last valid warpspeed-lean block, keeping only known ranks and bounded fields',()=>{
 const r=parseLean(block({rank:'heavy'})+block(bloated)+block({rank:'nope'}));
 assert.equal(r.rank,'bloated');assert.equal(r.head,H);assert.deepEqual(r.prod,{actual:120,minimal:30});
 assert.equal(r.flags[0].serious,true);assert.equal(r.trims[0].saves,30);
 assert.equal(parseLean(block({rank:'heavy'})),null,'Heavy was renamed Bloated');
 assert.equal(parseLean('no block'),null);
 const loose=parseLean(block({rank:'bloated',flags:[{kind:'duplicate',severity:'serious',location:'a.rs:3',description:'copies b'}],trims:['drop the copy',{file:'c.rs:9',action:'reuse d',lines:12}]}));
 assert.deepEqual(loose.flags[0],{kind:'duplicate',serious:true,where:'a.rs:3',detail:'copies b'},'a finding keeps its words under the names agents use');
 assert.deepEqual(loose.trims,[{where:'',change:'drop the copy',saves:null},{where:'c.rs:9',change:'reuse d',saves:12}]);
});

test('the Lean station reviews while a PR waits on people, and in a core project once checks pass before ready for review',()=>{
 const pr={headRefOid:H,isDraft:false,readiness:{head:H,state:'review-running'}};
 assert.equal(leanStep(pr,{idle:false}),null,'not waiting on people yet');
 assert.equal(leanStep(pr,{idle:true}),'review','a maintainer approval wait is the time to rank');
 assert.equal(leanStep(pr,{core:true,idle:true}),null,'a core project does not wait on people; it ranks before ready for review');
 assert.equal(leanStep({...pr,readiness:{head:H,state:'handoff'}},{core:true}),'review');
 assert.equal(leanStep({...pr,isDraft:true,readiness:{head:H,state:'eligible',tone:'amethyst'}},{core:true}),'review','a green core draft is ranked before it leaves draft');
 assert.equal(leanStep({...pr,isDraft:true,readiness:{head:H,state:'eligible',tone:'ruby'}},{core:true}),null);
 assert.equal(leanStep({...pr,readiness:{head:G,state:'handoff'}},{core:true}),null,'readiness of another head says nothing');
});

test('a Bloated head is slimmed with its review, twice at most, then the user decides',()=>{
 const pr={headRefOid:H,lean:{...bloated,head:H}};
 assert.equal(leanStep(pr,{idle:true}),'slim');
 assert.equal(leanStep({...pr,lean:{...pr.lean,slimRunId:'r'}}),null,'one slim-down round per ranked head');
 assert.equal(leanStep({...pr,leanSlims:LEAN_SLIMS}),'ask');
 assert.equal(leanStep({...pr,leanSlims:LEAN_SLIMS,lean:{...pr.lean,asked:true}}),null,'the user is asked once');
 assert.equal(leanStep({headRefOid:H,lean:{rank:'fit',head:H}},{idle:true}),null,'a ranked head is not ranked again');
 assert.equal(leanStep({headRefOid:G,lean:{rank:'fit',head:H},readiness:{head:G,state:'handoff'}},{core:true}),'review','a new head is ranked again');
 const fixed={headRefOid:G,leanSlims:2};recordLean(fixed,{head:G,result:{...bloated,rank:'fit'},runId:'r2'});
 assert.equal(fixed.leanSlims,undefined,'a head that is no longer Bloated resets the slim-down count');
 const failed={headRefOid:G};recordLean(failed,{head:G,runId:'r3'});
 assert.equal(failed.lean.failed,true);assert.equal(leanStep(failed,{idle:true}),'review','a failed review retries once on the same head');
 recordLean(failed,{head:G,runId:'r4'});
 assert.equal(leanStep(failed,{idle:true}),null,'after two failed reviews it waits for a new head');
});

test('a core draft leaves draft only once its head is Lean or Fit, or its review could not run',()=>{
 assert.equal(leanHolds({headRefOid:H},false),false,'other projects rank while waiting and never hold draft exit');
 assert.equal(leanHolds({headRefOid:H},true),true);
 assert.equal(leanHolds({headRefOid:H,lean:{head:H,rank:'bloated'}},true),true);
 assert.equal(leanHolds({headRefOid:H,lean:{head:H,rank:'fit'}},true),false);
 assert.equal(leanHolds({headRefOid:H,lean:{head:H,failed:true}},true),false);
 assert.equal(leanHolds({headRefOid:G,lean:{head:H,rank:'lean'}},true),true,'a new head needs its own rank');
});

test('the lean review is read-only, needs its block, and a slim-down Goal carries the review as input without leaving draft',()=>{
 const projects=[{id:'a',name:'A',repo:'owner/a',draftExitOptIn:true}],known=[{id:'p1',repo:'owner/a',state:'OPEN',url:'https://github.com/owner/a/pull/7'},{id:'p2',repo:'owner/a',state:'OPEN',url:'https://github.com/owner/a/pull/8'}];
 assert.throws(()=>commandSpec({command:'repair',intent:'lean',target:'a',prIds:['p1','p2']},projects,'',known),/one open PR/);
 const spec=commandSpec({command:'repair',intent:'lean',target:'a',prIds:['p1'],publish:true,fullAccess:true},projects,'',known);
 assert.equal(spec.readOnly,true);assert.equal(spec.publish,false);assert.equal(spec.fullAccess,false);assert.match(spec.display,/^Warp Speed lean /);
 const p=commandPrompt(spec,'/lib');
 assert.match(p,/library\/references\/lean-review\.md/);assert.match(p,/Read-only/);assert.match(p,/warpspeed-lean/);
 assert.deepEqual(missingFinal(spec,'report'),{block:'warpspeed-lean',name:'its lean rank'});
 assert.equal(missingFinal(spec,block(bloated)),null);
 assert.throws(()=>commandSpec({command:'goal',target:'a',prIds:['p1'],leanTrim:{...bloated,rank:'fit'}},projects,'',known),/Bloated/);
 const slim=commandSpec({command:'goal',target:'a',prIds:['p1'],leanTrim:bloated},projects,'',known);
 assert.equal(slim.publish,true);assert.equal(slim.markReady,false,'the slimmed head is ranked again before it leaves draft');
 const g=commandPrompt(slim,'/lib');
 assert.match(g,/LEAN REVIEW INPUT/);assert.match(g,/Production: 120 lines against a minimal 30/);assert.match(g,/serious duplicate at src\/a\.rs:10: re-implements parse_port/);
 assert.match(g,/src\/a\.rs:10-40: call parse_port instead of the copy \(saves about 30 lines\)/);assert.match(g,/The minimal fix: Call parse_port/);
 assert.doesNotMatch(g,/USER DIRECTION/,'the review is Warp Speed\'s input, not the user\'s words');
});

test('the server schedules the Lean station, records its rank and holds core draft exit on it',()=>{
 const s=readFileSync(new URL('../server.js',import.meta.url),'utf8');
 assert.match(s,/intent:'lean',target:project\.id/);assert.match(s,/command:'goal',target:project\.id,prIds:\[pr\.id\],prUrls:'',publish:true,fullAccess:true,workspace:'',leanTrim:pr\.lean/);
 assert.match(s,/failedChecks\(pr\)\.length \|\| leanHolds\(pr, leanCore\(pr\)\)/,'automatic draft exit waits for the rank');
 assert.match(s,/d=leanHolds\(pr,leanCore\(pr\)\)\?\{stop:'draft'/,'a draft awaiting Lean is not a verified handoff');
 assert.match(s,/recordLean\(pr,\{head:run\.leanHead\|\|result\.head\|\|pr\.headRefOid,result,runId:run\.id\}\)/);
 assert.match(s,/if\(pr\.lean\?\.slimRunId&&pr\.lean\.head===pr\.headRefOid\)\{delete pr\.lean\.slimRunId;pr\.lean\.slimAttempts=\(pr\.lean\.slimAttempts\|\|0\)\+1;\}/,'a slim-down round that pushed nothing retries without burning leanSlims');
 assert.match(s,/if\(lp&&lp\.headRefOid&&typeof run\.leanTrim==='string'&&lp\.headRefOid!==run\.leanTrim\)\{lp\.leanSlims=\(lp\.leanSlims\|\|0\)\+1;/,'leanSlims counts only rounds that pushed a new head');
 assert.match(s,/await recoverIndexLock\(git,d\)/);
 assert.match(s,/await stageRepair\(git,d,pr.headRefOid,msgFile\)/);
 assert.doesNotMatch(s,/await git\(d,\['add','-A'\]\)/);
});

test('a slim-down round blocked by the sandbox index lock hands its change to Warp Speed instead of stopping',()=>{
 const projects=[{id:'a',name:'A',repo:'owner/a'}],known=[{id:'p1',repo:'owner/a',state:'OPEN',url:'https://github.com/owner/a/pull/7'}];
 const p=commandPrompt(commandSpec({command:'goal',target:'a',prIds:['p1'],leanTrim:bloated},projects,'',known),'/lib');
 assert.match(p,/When git cannot write the index here \(an index\.lock you may not remove, or deleting files under \.git is refused\), do not stop and do not report tooling/);
 assert.match(p,/Warp Speed checks for stale locks, stages the listed files on that head and runs every hook before publication/);
});

test('retried Repairs on a Bloated head carry the Lean trims',()=>{
 const s=readFileSync(new URL('../server.js',import.meta.url),'utf8');
 assert.match(s,/if\(pr\?\.lean&&!leanHandedOff\(pr\)&&pr\.lean\.head===pr\.headRefOid&&pr\.lean\.rank==='bloated'&&!pr\.lean\.asked&&\(pr\.leanSlims\|\|0\)<=LEAN_SLIMS\)data=\{\.\.\.data,leanTrim:pr\.lean\};/);
 assert.match(s,/if\(spec\.leanTrim\)\{run\.leanTrim=selected\?\.headRefOid\|\|true;if\(selected\?\.lean\)selected\.lean\.slimRunId=run\.id;\}/);
});

test('pre-push Lean check runs locally before push and rejects Bloated commits back to the agent',()=>{
 const p=localLeanPrompt({repo:'owner/a',number:7,base:'main',baseRef:'abc1234',commit:H,root:'/lib'});
 assert.match(p,/Pre-push Lean fitness check for owner\/a #7/);assert.match(p,/abc1234\.\.\.a{40}/);assert.match(p,/warpspeed-lean/);
 const m=localLeanMessage({commit:H,lean:bloated,pass:1,root:'/lib'});
 assert.match(m,/pre-push Lean check ranked commit aaaaaaa Bloated, so it was not pushed \(local lean check 1 of 2\)/);
 assert.match(m,/Slim this commit locally in the worktree/);
 const s=readFileSync(new URL('../server.js',import.meta.url),'utf8');
 assert.match(s,/Warp Speed is running the Lean fitness check on \$\{head\.slice\(0,7\)\} before pushing it/);
 assert.match(s,/return \{lean:leanFound,commit:head,pass:leanPasses\+1\};/);
 assert.match(s,/if\(local\?\.findings\|\|local\?\.tests\|\|local\?\.pushFailed\|\|local\?\.preflight\|\|local\?\.lean\)/);
 assert.match(s,/&&!gateRecovery&&!\(data\.origin==='page'&&spec\.direction\)\)/,'slimming respects a current workflow approval wait');
 assert.match(s,/if \(pr\.lean\?\.head === pr\.headRefOid && pr\.lean\.rank === 'bloated' && !pr\.lean\.asked && !leanHandedOff\(pr\)\) continue;/,'autoTest defers to slim-down on a Bloated head');
 assert.match(s,/logError\('lean',`#\$\{pr\.number\}: \$\{error\.message\}`\)/,'leanTick logs start errors instead of silently swallowing them');
});

test('Lean leaves current handoffs alone, including an earlier Bloated rank',()=>{
 const ready={state:'OPEN',headRefOid:H,readiness:{head:H,state:'handoff'}};
 const ranked={...ready,lean:{head:H,rank:'bloated'}};
 assert.equal(leanStep(ready,{core:true}),null);
 assert.equal(leanStep(ready,{idle:true}),null);
 assert.equal(leanStep(ranked),null);
 const refreshed={...ranked,lastRfrHead:H,readiness:null,checksIncomplete:true};
 assert.equal(leanStep(refreshed,{idle:true}),null,'evidence refresh cannot reopen a handed-off head for trimming');
 assert.equal(leanStep({...refreshed,lean:null},{idle:true}),null,'no new ranking for the same head');
 assert.equal(leanStep({...refreshed,headRefOid:G,checksIncomplete:false},{idle:true}),'review','a different revision has its own review');
 assert.equal(leanStep({...ranked,leanSlims:LEAN_SLIMS}),null);
 assert.equal(leanStep({...ranked,isDraft:true,draftExitTried:{head:H,permissionDenied:true}}),null);
 assert.equal(leanStep({...ranked,reviewDecision:'CHANGES_REQUESTED'}),'slim');
 assert.equal(leanStep({...ranked,readiness:{head:G,state:'handoff'}}),'slim');
 assert.equal(leanStep({...ready,isDraft:true,readiness:{head:H,state:'eligible'}},{core:true}),'review');
});
