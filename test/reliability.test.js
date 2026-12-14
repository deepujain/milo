// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createStore} from '../lib/store.js';
import {readFileSync} from 'node:fs';

const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
const block=server.slice(server.indexOf('const RESUME_MAX='),server.indexOf('resumeCrashed();store.save();'));
const load=(runs)=>{const store={state:{runs},save(){}},resumed=[];
 const fns=new Function('store','goalTurn','resumeGoals',block+'return {resumeCrashed,retryGitHub,RESUME_MAX};')(store,r=>['goal','launch'].includes(r.action)&&r.prIds?.length===1,async()=>{resumed.push(1);});
 return {...fns,resumed};};
const ago=ms=>new Date(Date.now()-ms).toISOString();

test('a store reload marks runs a crash cut off with when it happened',()=>{
 const dir=mkdtempSync(join(tmpdir(),'ws-rel-'));
 writeFileSync(join(dir,'state.json'),JSON.stringify({runs:[{id:'a',status:'running'},{id:'b',status:'completed'}]}));
 const s=createStore(dir);
 assert.equal(s.state.runs[0].status,'interrupted');assert.ok(Date.parse(s.state.runs[0].restartedAt));
 assert.equal(s.state.runs[1].restartedAt,undefined);
});

test('a Goal a crash cut off carries on in the same run, at most three times, unless a later run took its PR',()=>{
 const run={id:'a',action:'goal',prIds:['p'],permissions:{publish:true},startedAt:ago(36e5),restartedAt:ago(1000),status:'interrupted',goal:{rounds:[{round:1}]}};
 const later={id:'b',action:'goal',prIds:['q'],permissions:{},startedAt:ago(2e6),restartedAt:ago(1000)};
 const other={id:'c',action:'goal',prIds:['q'],startedAt:ago(1e5)};
 const review={id:'d',kind:'review',prIds:['p'],permissions:{},startedAt:ago(1e5),restartedAt:ago(1000)};
 const {resumeCrashed,RESUME_MAX}=load([run,later,other,review]);
 resumeCrashed();
 assert.equal(run.resumeGoal,true);assert.equal(run.restartResumes,1);assert.equal(run.goal.rounds[0].interrupted,true);assert.match(run.resumeNote,/carries on where it was/);
 assert.equal(later.resumeGoal,undefined,'a later Goal on the PR took it over');
 assert.equal(review.resumeGoal,undefined,'only Goal turns resume');
 resumeCrashed();assert.equal(run.restartResumes,1,'one crash, one resume');
 for(let i=1;i<RESUME_MAX;i++){run.resumeGoal=undefined;run.restartedAt=ago(-i);resumeCrashed();}
 assert.equal(run.restartResumes,RESUME_MAX);
 run.resumeGoal=undefined;run.restartedAt=ago(-99);resumeCrashed();assert.equal(run.resumeGoal,undefined,'a run that keeps crashing stops resuming');
});

test('a Goal that could not reach GitHub is retried a few minutes later, up to three times in six hours',()=>{
 const err='GitHub connection failed after 3 tries (network). Warp Speed retries the run on its own.';
 const run={id:'a',action:'goal',prIds:['p'],permissions:{publish:true},startedAt:ago(6e5),finishedAt:ago(6e5),status:'failed',error:err};
 const old={...run,id:'b',prIds:['q'],startedAt:ago(7*36e5),finishedAt:ago(7*36e5)};
 const signedOut={...run,id:'c',prIds:['r'],error:'GitHub connection failed: gh is not signed in. Sign in to GitHub in Settings, then retry.'};
 const {retryGitHub,resumed}=load([run,old,signedOut]);
 retryGitHub();
 assert.equal(run.resumeGoal,true);assert.equal(run.ghRetries,1);assert.match(run.resumeNote,/trying this Repair again \(1 of 3\)/);
 assert.equal(old.resumeGoal,undefined);assert.equal(signedOut.resumeGoal,undefined,'waiting does not fix a sign-in');
 assert.equal(resumed.length,1);
 retryGitHub();assert.equal(run.ghRetries,1,'not queued twice');
 run.resumeGoal=undefined;run.ghRetries=3;retryGitHub();assert.equal(run.resumeGoal,undefined);
 retryGitHub(true);assert.equal(signedOut.resumeGoal,true,'verified access reactivates a prior sign-in failure');
});

test('the resume note replaces the restart line once, and a crashed launch carries on like a stopped one',()=>{
 assert.match(server,/waited\?waited\.resumeNote\|\|'Warp Speed restarted\. Repair carries on where it was waiting\.'/);
 assert.match(server,/if\(waited\)delete run\.resumeNote;/);
 assert.match(server,/Local service stopped\|Warp Speed restarted\\\. Start a new run/);
 assert.match(server,/setInterval\(retryGitHub,3\*60000\)/);
});

test('a crash resume waits for the original process, not a recycled PID',async t=>{
 const {openManifest,survivingAgent}=await import('../lib/run-manifest.js');
 const {rm}=await import('node:fs/promises');
 const dataDir=mkdtempSync(join(tmpdir(),'ws-crash-'));
 t.after(()=>rm(dataDir,{recursive:true,force:true}));
 const run={id:'crashed-run'};
 await openManifest({dataDir,run,scratchRoot:join(dataDir,'scratch'),pgid:42,started:'yesterday'});
 const check=stdout=>survivingAgent(dataDir,run.id,async(command,args)=>{
  assert.equal(command,'ps');assert.equal(args.at(-1),'42');return {stdout};
 });
 assert.equal(await check('yesterday'),true);
 assert.equal(await check('today'),false);
 assert.equal(await check(''),false);
});
