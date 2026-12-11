// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {scoreRuns,judgeSampled,parseJudge,JUDGE_BRIEF} from '../lib/scorers.js';

const r=(round,signature,at,extra={})=>({round,signature,at,...extra});
const rules=s=>s.findings.map(f=>f.rule);

test('each scorer names the round that was not worth taking',()=>{
 const runs=[
  {id:'a',startedAt:'2026-11-01T00:00:00Z',goal:{end:{kind:'cap',reason:'Reached 12 rounds.'},rounds:[
   r(1,'coderabbitai[bot]:comment, coderabbitai[bot]:review','2026-11-01T00:00:00Z',{ended:'2026-11-01T00:10:00Z'}),
   r(2,'rerun failed jobs on abc1234: cli-tests','2026-11-01T00:20:00Z'),
   r(3,'rerun failed jobs on abc1234: cli-tests','2026-11-01T00:30:00Z',{ended:'2026-11-01T00:31:00Z'}),
   r(4,'codeowners-approval, multi-approval-bot-summary','2026-11-01T03:00:00Z'),
   r(5,'Advisor after CI, coderabbitai[bot]:review','2026-11-01T03:10:00Z')]}},
  {id:'b',startedAt:'2026-11-02T00:00:00Z',goal:{end:{kind:'blocked',owner:'upstream',reason:'Hermes finalization (Podman 5.7, NVIDIA GPU) fails on main too.'},rounds:[
   r(1,'E2E fails only on this PR: Hermes finalization (Podman 5.7, NVIDIA GPU), Other lane','2026-11-02T00:00:00Z'),
   r(2,'E2E fails only on this PR: Hermes finalization (Podman 5.7, NVIDIA GPU)','2026-11-02T00:30:00Z')]}},
  {id:'c',startedAt:'2026-11-02T00:00:00Z',goal:{end:{kind:'blocked',owner:'upstream',reason:'guardrails fetch timed out.'},rounds:[r(1,'E2E fails only on this PR: Hermes','2026-11-02T00:00:00Z')]}},
  {id:'d',startedAt:'2026-11-03T00:00:00Z',goal:{end:{kind:'rfr'},rounds:[r(1,'checks','2026-11-03T00:00:00Z'),r(2,'ask CodeRabbit to review abc1234','2026-11-03T00:20:00Z')]}},
  {id:'e',startedAt:'2026-11-03T00:00:00Z',status:'failed'}
 ];
 const usd=run=>({a:100,b:4,c:5,d:6}[run.id]??null);
 const s=scoreRuns(runs,{usd});
 assert.equal(s.scored,4,'a run without a Goal is not scored');
 const a=s.runs.find(x=>x.run==='a');
 assert.deepEqual(rules(a).sort(),['ceremony','cost-heavy','minor-bot-round','rerun-repeat','round-cap','silent-wait']);
 assert.equal(a.findings.find(f=>f.rule==='silent-wait').round,4);
 const b=s.runs.find(x=>x.run==='b');
 assert.deepEqual(rules(b),['outside-claim'],'one finding per job, the job name kept whole');
 assert.match(b.findings[0].why,/Hermes finalization \(Podman 5\.7, NVIDIA GPU\)/);
 assert.equal(s.runs.some(x=>x.run==='c'),false,'blaming a different job outside the PR is not a contradiction');
 assert.equal(s.clean,2);
 assert.equal(s.runs[0].run,'a','the most waste comes first');
 assert.equal(s.heavyAt,16.5);
 assert.deepEqual(scoreRuns(runs,{rules:['round-cap']}).byRule.map(x=>x.rule),['round-cap'],'the factory file picks the scorers');
});

test('the model judge is off by default, sampled per PR, and capped',()=>{
 assert.equal(judgeSampled({enabled:false,sample:1},'p'),false);
 assert.equal(judgeSampled({enabled:true,sample:1,maxRuns:2},'p',0),true);
 assert.equal(judgeSampled({enabled:true,sample:1,maxRuns:2},'p',2),false);
 assert.equal(judgeSampled({enabled:true,sample:0},'p'),false);
 const ids=Array.from({length:400},(_,i)=>`pr-${i}`),hit=ids.filter(id=>judgeSampled({enabled:true,sample:0.1,maxRuns:1e9},id)).length;
 assert.ok(hit>15&&hit<70,`about a tenth sampled, got ${hit}`);
 assert.equal(judgeSampled({enabled:true,sample:0.5},'same'),judgeSampled({enabled:true,sample:0.5},'same'));
});

test('judge verdicts are read only from a well-formed warpspeed-judge block',()=>{
 assert.match(JUDGE_BRIEF,/warpspeed-judge/);
 const out='report\n```warpspeed-judge\n{"rounds":[{"run":"a","round":2,"verdict":"waste","why":"same rerun"},{"run":"a","round":3,"verdict":"maybe"},{"run":5,"round":1,"verdict":"worth"}],"summary":"one wasted"}\n```';
 assert.deepEqual(parseJudge(out),{rounds:[{run:'a',round:2,verdict:'waste',why:'same rerun'}],summary:'one wasted'});
 assert.equal(parseJudge('```warpspeed-judge\nnot json\n```'),null);
 assert.equal(parseJudge('nothing'),null);
});
