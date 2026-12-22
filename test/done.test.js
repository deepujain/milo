// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {checkDone,doneRubric,gradeEvidence,gradePrompt,parseGrade,gradeDecision,DONE_STOPS,DONE_TRIES} from '../lib/done.js';
import {verificationPlan,gradeKey} from '../lib/quality.js';
import {checkFactory} from '../lib/factory.js';

const rubric=['Every required check passes on the head','Every review thread is answered','No test is skipped or deleted'];
const block=o=>`Checked it.\n\n\`\`\`milo-grade\n${JSON.stringify(o)}\n\`\`\``;
const head='c0ffee1234567890';

test('a factory definition of done is checked like every other factory key',()=>{
 assert.deepEqual(checkFactory({version:1,done:{rubric,tries:2}}),[]);
 assert.match(checkFactory({version:1,done:{rubric:[]}}).join(),/done\.rubric/);
 assert.match(checkFactory({version:1,done:{rubric,tries:9}}).join(),/done\.tries/);
 assert.match(checkFactory({version:1,done:{rubric,max:2}}).join(),/done\.max: unknown key/);
 const errs=[];checkDone('yes',(p,w)=>errs.push(p));assert.deepEqual(errs,['done']);
 assert.deepEqual(doneRubric({done:{rubric:[' a ','',' b']}}),['a','b']);assert.deepEqual(doneRubric({}),[]);
});

test('the grader prompt lists every criterion at the exact head and forbids writes',()=>{
 const p=gradePrompt({url:'https://github.com/o/r/pull/7',repo:'o/r',number:7,head,base:'main',rubric});
 for(const [i,c] of rubric.entries())assert.ok(p.includes(`${i+1}. ${c}`));
 assert.ok(p.includes(head));assert.match(p,/Read-only: do not edit, commit, push, comment or run anything/);
 assert.match(p,/the evidence cannot show is not met/);assert.match(p,/```milo-grade/);
});

test('Milo fetches the evidence so a read-only grader needs no shell',async()=>{
 const calls=[];
 const gh=async args=>{calls.push(args.slice(0,2).join(' '));if(args[1]==='view')return JSON.stringify({title:'Fix x',body:'Why: y',headRefOid:head,isDraft:false,reviewDecision:'APPROVED',
  statusCheckRollup:[{name:'unit',status:'COMPLETED',conclusion:'SUCCESS'},{context:'lint',state:'FAILURE'}],files:[{path:'a.js',additions:3,deletions:1}]});return 'diff --git a/a.js b/a.js';};
 const e=await gradeEvidence({gh,repo:'o/r',number:7,threads:async()=>({unresolved:2,humans:1,bots:1,url:'u'})});
 assert.deepEqual(calls,['pr view','pr diff']);
 assert.deepEqual(e.checks,[{name:'unit',status:'completed',conclusion:'success'},{name:'lint',status:'failure',conclusion:'failure'}]);
 const p=gradePrompt({url:'https://github.com/o/r/pull/7',repo:'o/r',number:7,head,base:'main',rubric,evidence:e});
 assert.match(p,/- unit: completed \/ success/);assert.match(p,/- lint: failure \/ failure/);
 assert.match(p,/Unresolved review threads: 2 \(1 from people, 1 from bots\)/);assert.match(p,/- a\.js \(\+3 -1\)/);
 assert.match(p,/Why: y/);assert.match(p,/diff --git a\/a\.js/);assert.match(p,/do not edit, commit, push, comment or run anything/);
 assert.match(gradePrompt({url:'u',repo:'o/r',number:7,head:'aaa',base:'main',rubric,evidence:{...e,head:'bbb'}}),/GitHub reports head bbb, not aaa/);
 const none=await gradeEvidence({gh,repo:'o/r',number:7,threads:async()=>{throw new Error('x');}});assert.equal(none.threads,null);
});

test('a grade is met only when every criterion is listed and met',()=>{
 const all=parseGrade(block({criteria:rubric.map((_,i)=>({criterion:i+1,met:true,evidence:'ok'})),fix:''}),rubric);
 assert.equal(all.met,true);assert.equal(all.criteria.length,3);
 const missing=parseGrade(block({criteria:[{criterion:1,met:true},{criterion:2,met:true}]}),rubric);
 assert.equal(missing.met,false,'a criterion the grader skipped is not met');assert.match(missing.criteria[2].evidence,/did not assess/);
 const one=parseGrade(block({criteria:[{criterion:1,met:true},{criterion:2,met:false,evidence:'thread r1 open'},{criterion:3,met:'yes'}],fix:'Answer r1.'}),rubric);
 assert.deepEqual(one.criteria.map(c=>c.met),[true,false,false],'only a literal true counts');
 assert.equal(parseGrade('no block here',rubric),null);assert.equal(parseGrade('```milo-grade\n{oops\n```',rubric),null);
 const last=parseGrade(block({criteria:[]})+'\n'+block({criteria:rubric.map((_,i)=>({criterion:i+1,met:true}))}),rubric);
 assert.equal(last.met,true,'the last block is the verdict');
});

test('a failed grade goes another round with the evidence, then stops as not done when the tries run out',()=>{
 const fail=parseGrade(block({criteria:[{criterion:1,met:true},{criterion:2,met:false,evidence:'thread r1 open'},{criterion:3,met:true}],fix:'Answer r1.'}),rubric);
 const again=gradeDecision({grade:fail,head,used:0,tries:3});
 assert.equal(again.stop,undefined);assert.match(again.signature,/^definition of done: Every review thread/);
 assert.match(again.message,/1 of 3 criteria fail/);assert.match(again.message,/thread r1 open/);assert.match(again.message,/Answer r1\./);
 const out=gradeDecision({grade:fail,head,used:2,tries:3});
 assert.equal(out.stop,'unmet');assert.match(out.reason,/After 3 tries .* c0ffee1: Every review thread is answered/);
 assert.equal(gradeDecision({grade:null,head,used:0}).stop,'unmet','no verdict is never called done');
 const pass=gradeDecision({grade:{met:true,criteria:rubric.map(c=>({criterion:c,met:true}))},head,used:1});
 assert.equal(pass.pass,true);assert.match(pass.note,/3 of 3 criteria hold/);
 assert.deepEqual(DONE_STOPS,['rfr','draft']);assert.equal(DONE_TRIES,3);
});

// The server's gradeDone, run with its collaborators stubbed: the real wiring, without a model.
const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
function loadGradeDone(stubs){
 const src=/async function gradeDone\(\{[^)]*\}\)\{[\s\S]*?\n\}\n/.exec(server)?.[0];
 assert.ok(src,'the server grades before a Goal stops');
 const names=Object.keys(stubs);
 return new Function(...names,src+'return gradeDone;')(...names.map(n=>stubs[n]));
}
function harness(replies,over={}){
 const progress=[],prompts=[];let slots=0;
 const stubs={recordReadyHead:()=>false,verificationPlan,gradeKey,doneRubric,evidenceCurrent:async()=>true,gradeEvidence:async({number})=>({head:over.currentHead?.()||head,title:'t',body:'',draft:false,reviewDecision:'',checks:[],threads:{unresolved:0},files:[],diff:'diff --git a/file b/file'}),gh:async()=>'',reviewThreads:async()=>null,gradePrompt,parseGrade,gradeDecision,DONE_TRIES,
  agentSlot:async()=>{slots++;return ()=>{slots--;};},
  readOnlyTurn:async({prompt})=>{prompts.push(prompt);return replies.shift();},
  addProgress:(run,stage,text)=>progress.push(text),store:{state:{runs:[],prs:[]},save(){}},broadcast(){},...over};
 return {gradeDone:loadGradeDone(stubs),progress,prompts,slots:()=>slots};
}
const pr={url:'https://github.com/o/r/pull/7',repo:'o/r',number:7,headRefOid:head,baseRefName:'main'};
const worker={agent:'codex',label:'Codex'};

test('the Goal loop grades a ready PR, sends a miss back as a round, and skips a head that already passed',async()=>{
 const failing=block({criteria:[{criterion:1,met:true,evidence:'CI green'},{criterion:2,met:false,evidence:'r1 open'},{criterion:3,met:true,evidence:'No skips'}]});
 const passing=block({criteria:rubric.map((_,i)=>({criterion:i+1,met:true,evidence:'unit checks pass'}))});
 let current=head;
 const h=harness([failing,passing],{currentHead:()=>current}),run={goal:{},permissions:{publish:true}},factory={done:{rubric,tries:2}},stopped=()=>false;
 const first=await h.gradeDone({run,pr,factory,worker,dir:'/w',stopped});
 assert.match(first.message,/r1 open/);assert.equal(run.goal.grades.length,1);assert.equal(run.goal.grades[0].met,false);
 assert.equal(h.slots(),0,'the agent slot is released');
 current='beef'.repeat(10);
 const fixed={...pr,headRefOid:current};
 assert.equal(await h.gradeDone({run,pr:fixed,factory,worker,dir:'/w',stopped}),null,'a pass lets the Goal stop as it meant to');
 assert.equal(await h.gradeDone({run,pr:fixed,factory,worker,dir:'/w',stopped}),null);
 assert.equal(h.prompts.length,2,'a head that passed is not graded again');
 assert.match(h.progress.at(-1),/Definition of done met on beefbee/);
 assert.equal(await harness([]).gradeDone({run:{goal:{}},pr,factory:{},worker,dir:'/w',stopped}),null,'no rubric, no grader');
});

test('a second miss with two tries stops the Goal as not done',async()=>{
 const failing=block({criteria:rubric.map((_,i)=>({criterion:i+1,met:false,evidence:'lint red'}))});
 let current=head;
 const h=harness([failing,failing],{currentHead:()=>current}),run={goal:{},permissions:{publish:true}},factory={done:{rubric,tries:2}},stopped=()=>false;
 assert.ok((await h.gradeDone({run,pr,factory,worker,dir:'/w',stopped})).message);
 current='d'.repeat(40);
 const d=await h.gradeDone({run,pr:{...pr,headRefOid:current},factory,worker,dir:'/w',stopped});
 assert.equal(d.stop,'unmet');assert.match(d.reason,/After 2 tries/);
 assert.match(server,/!maintainerApprovalRequired\(pr\)&&DONE_STOPS\.includes\(d\.stop\)\)\{const g=await gradeDone\(/,'the grade runs before the stop is recorded');
 assert.ok(server.indexOf('DONE_STOPS.includes(d.stop)')<server.indexOf("run.goal.state='done';run.goal.end={kind:d.stop"));
});

test('the Definition of done meter shows every criterion from the start and marks each by the latest grade',()=>{
 const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8'),fn=n=>{const i=app.indexOf(`\nfunction ${n}(`)+1;return app.slice(i,app.indexOf('\n}\n',i)+3);};
 const esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/"/g,'&quot;'),plural=(n,w,many=w+'s')=>`${n} ${n===1?w:many}`;
 const {doneCard}=new Function('esc','plural','relative',fn('doneRing')+fn('doneCard')+'return {doneCard};')(esc,plural,()=>'2 min ago');
 const seg=h=>[...h.matchAll(/<circle class="is-(\w+)"/g)].map(m=>m[1]);
 assert.equal(doneCard({goal:{rounds:[]}}),'','no rubric, no meter');
 const fresh=doneCard({goal:{done:{rubric,tries:2}}});
 assert.deepEqual(seg(fresh),['wait','wait','wait'],'one ring segment per criterion, before the first grade');
 assert.match(fresh,/<span>not checked yet<\/span><small>Checked when the agent says the PR is ready<\/small>/);assert.match(fresh,/<small>2 tries<\/small>/);
 assert.equal((fresh.match(/<li class="is-wait"/g)||[]).length,3);
 const miss={head,at:'x',met:false,fix:'Answer the open thread on server.js.',criteria:[{criterion:rubric[0],met:true,evidence:'All 14 checks pass.'},{criterion:rubric[1],met:false,evidence:'One thread is open.'},{criterion:rubric[2],met:true,evidence:'No skips.'}]};
 const graded=doneCard({goal:{done:{rubric,tries:2},grades:[miss]}});
 assert.deepEqual(seg(graded),['met','miss','met']);assert.match(graded,/<text x="22" y="22">2\/3<\/text>/);
 assert.match(graded,/<span>2 of 3 met<\/span><small>Checked c0ffee1 2 min ago<\/small>/);assert.match(graded,/<i class="is-used"><\/i><i class=""><\/i><small>1 of 2 tries used<\/small>/);
 assert.match(graded,/<li class="is-miss" title="Not met: One thread is open\.">✗<span>Every review thread is answered<\/span>/,'the evidence is on the chip');
 assert.match(graded,/<p class="dod-next"><b>Next<\/b>Answer the open thread on server\.js\.<\/p>/);
 const checking=doneCard({goal:{done:{rubric,tries:2,grading:true},grades:[miss]}});
 assert.deepEqual(seg(checking),['checking','checking','checking']);assert.match(checking,/class="dod is-checking"/);assert.match(checking,/>…<\/text>/);
 assert.doesNotMatch(checking,/dod-next|One thread is open/,'old marks are not shown as current while it checks');
 const passed=doneCard({goal:{grades:[miss,{...miss,met:true,criteria:miss.criteria.map(c=>({...c,met:true}))}]}});
 assert.match(passed,/class="dod is-done"/);assert.match(passed,/<span>met<\/span>/);assert.match(passed,/1 of 3 tries used/,'an older run without the rubric saved still shows its grades');
 assert.match(doneCard({goal:{done:{rubric,tries:2},grades:[miss]}},{compact:true}),/^<span class="dod-mini" title="Definition of done: 2 of 3 met"><svg[\s\S]*<small>2\/3 done<\/small><\/span>$/);
 assert.match(doneCard({goal:{done:{rubric:['one'],tries:2}}}),/stroke-dasharray="[\d.]+ 0\.00"/,'a single criterion is a whole ring');
 assert.match(app,/\$\{statusPin\(run\)\}\$\{doneCard\(run\)\}/);assert.match(app,/\$\{statusPin\(run,\{compact:true\}\)\}\$\{doneCard\(run,\{compact:true\}\)\}/);
 const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
 assert.match(server,/if\(rubric\.length\)run\.goal\.done=\{rubric,tries:factory\.done\.tries\|\|DONE_TRIES\};else delete run\.goal\.done;/,'the rubric is on the Goal from its first round');
 assert.match(server,/run\.goal\.done=\{\.\.\.plan,grading:true\}/);
 assert.match(server,/finally\{release\(\);\}[\s\S]*delete run\.goal\.done\.grading/);
});

test('stale evidence, missing sources and malformed verdicts never approve or authorize another repair',async()=>{
 const pass=block({criteria:rubric.map((_,i)=>({criterion:i+1,met:true,evidence:'tests passed'}))});
 const factory={done:{selective:true,tries:2}};
 for(const over of [{evidenceCurrent:async()=>false},{gradeEvidence:async()=>null},{gradeEvidence:async()=>({head,base:'new',diff:'code',threads:{}})},{readOnlyTurn:async()=>block({criteria:[]})}]){
  const h=harness([pass],over),run={goal:{},permissions:{publish:true}},p={...pr};
  const result=await h.gradeDone({run,pr:p,worker,factory,stopped:()=>false});
  assert.equal(result.stop,'unmet');assert.equal(p.qualityGate.head,head);
  assert.ok(!run.goal.grades.some(g=>g.valid));assert.equal(h.slots(),0);
 }
 assert.ok(server.indexOf('const grade=await gradeDone(')<server.indexOf("try{await gh(['pr','ready'",server.indexOf('async function goalRounds')));
});

test('read-only diagnosis cannot approve or reopen a stuck repair, and a stop releases the worker',async()=>{
 const failure=block({criteria:rubric.map((_,i)=>({criterion:i+1,met:false,evidence:'test missing'}))});
 const factory={done:{selective:true,tries:2}},p={...pr},run={goal:{},permissions:{publish:true}};
 const h=harness([failure]);
 const result=await h.gradeDone({run,pr:p,worker,factory,stopped:()=>false,diagnostic:'same failure twice'});
 assert.ok(result.summary);assert.ok(run.goal.grades[0].diagnostic);
 assert.match(h.prompts[0],/same failure twice/);assert.equal(result.message,undefined);
 const denied=await harness([failure]).gradeDone({run:{goal:{}},pr:p,worker,factory,stopped:()=>false});
 assert.equal(denied.stop,'unmet');assert.match(denied.reason,/authorized/);
 let stopped=false;
 const interrupted=harness([],{readOnlyTurn:async opts=>{assert.equal(opts.localOnly,true);stopped=true;return failure;}});
 const other={goal:{}};
 await interrupted.gradeDone({run:other,pr:p,worker,factory,stopped:()=>stopped});
 assert.equal(interrupted.slots(),0);assert.equal(other.goal.grades.length,0);assert.ok(!other.goal.done.grading);
});
