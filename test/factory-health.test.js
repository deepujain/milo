// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {factoryHealth,observeHealth} from '../lib/factory-health.js';
import {trimActivity} from '../lib/run-retention.js';
import {executionFacts,EXECUTION_VERSION} from '../public/pr-status.js';
import {renderHealth} from '../public/factory-health.js';

const now=Date.parse('2026-12-15T13:00:00'),hour=3600000,ago=n=>new Date(now-n*hour).toISOString();
const pr=(id='a')=>({id,repo:'example/repo',number:id.charCodeAt(0),state:'OPEN',headRefOid:'head'});
const run=(id='a',other={})=>({id,kind:'command',action:'goal',prIds:[id],startedAt:ago(4),agentStartedAt:ago(4),
 finishedAt:ago(3),status:'completed',origin:'auto',goal:{end:{head:'head',kind:'rfr'}},...other});
const scheduled=(p,extra={})=>({version:EXECUTION_VERSION,facts:executionFacts(p),base:'',head:'head',owner:'warpspeed',
 state:'scheduled',action:'diagnose',updatedAt:ago(2),retryAt:ago(2),...extra});
const health=(prs,runs)=>factoryHealth({prs,runs},now);
const windowOf=(prs,runs)=>health(prs,runs).windows[7];

test('a target requires evidence, first pass excludes hosted retries, proof and preparation',()=>{
 const runs=[run('a',{origin:'page',action:'launch',goal:{end:{kind:'rfr'},rounds:[
  {by:'warpspeed'},{local:true},{interrupted:true},{retryKeys:['job']},{signature:'dispatch E2E on abc'}]}}),
  run('a',{intent:'testing'}),run('a',{intent:'testing-proof'}),run('a',{agentStartedAt:null}),
  run('b',{goal:{end:{kind:'blocked',owner:'maintainer'}}}),run('c',{goal:null}),run('d',{kind:'nudge'})];
 const w=windowOf(['a','b','c','d'].map(pr),runs);
 assert.deepEqual(w.build,{first:1,total:1,median:hour});
 assert.equal(w.total,1);assert.equal(w.interventions,0);
 assert.equal(w.repair.median,null);
});

test('multi-round and cross-run recoveries, manual restarts and user notes are distinct',()=>{
 const runs=[run('a',{goal:{rounds:[{signature:'fix tests'}],end:{kind:'rfr'}}}),
  run('b',{startedAt:ago(2),finishedAt:ago(1),goal:{approvalWait:{head:'head'},end:{kind:'blocked',head:'head'}}}),
  run('b',{goal:null,status:'failed'}),run('c',{goal:null,status:'failed'}),run('c',{startedAt:ago(2),finishedAt:ago(1),origin:'page'}),
  run('d',{notes:[{by:'page',state:'sent'},{by:'page',state:'sent'}]})];
 const w=windowOf(['a','b','c','d'].map(pr),runs);
 assert.equal(w.total,4);assert.equal(w.first,0);assert.equal(w.recovered,2);
 assert.equal(w.interventions,2);assert.equal(w.assisted,2);assert.equal(w.median,2*hour);
 assert.equal(w.daily.at(-1).approval,1);assert.equal(w.daily.at(-1).ready,3);
});

test('only overdue actionable work appears, with the oldest first',()=>{
 const prs=['a','b','c','d','e','f','g','h','i','j','k'].map(pr);
 const cases=[{action:'publish'},{action:'recover',updatedAt:ago(3),retryAt:ago(3)},
  {state:'paused'},{state:'waiting'},{state:'running'},{retryAt:ago(-1)},{blocker:'disk'},
  {action:'refresh'},{facts:'stale'},{updatedAt:ago(.5)},{state:'external'}];
 prs.forEach((p,i)=>p.execution=scheduled(p,cases[i]));
 const result=health(prs,prs.map(p=>run(p.id,{status:'failed',goal:null})));
 assert.deepEqual(result.stalled.map(p=>p.id),['b','a']);
 assert.equal(result.windows[7].daily.at(-1).stalled,2);
 assert.equal(result.windows[7].median,null);
 const fresh=scheduled(prs[0],{action:'publish',updatedAt:ago(0)});
 observeHealth(prs[0],fresh,[]);
 assert.equal(fresh.actionableSince,ago(2));
});

test('a confirmed gate survives repolling, a later cycle and activity expiry',()=>{
 const p=pr(),r=run('a',{goal:null,startedAt:ago(220),finishedAt:ago(218),agentStartedAt:ago(220)});
 p.execution={state:'waiting',runId:r.id,head:'head'};
 const gate={state:'external',owner:'maintainer',blocker:'ci-approval',head:'head',updatedAt:ago(216)};
 observeHealth(p,gate,[r]);observeHealth(p,{...gate,updatedAt:ago(2)},[r]);
 assert.equal(r.healthTargets.a.at,ago(216));
 p.state='MERGED';
 const s={prs:[p],runs:[r]};
 Object.defineProperty(r,'report',{get(){throw Error('cold body');}});
 assert.equal(trimActivity(s,{now}),1);
 assert.equal(s.runs[0].historyExpired,true);
 const windows=factoryHealth(s,now).windows;
 assert.equal(windows[7].total,0);assert.equal(windows[14].total,1);
 assert.equal(windows[14].median,4*hour);assert.equal(windows[30].incomplete,false);
 s.runs.unshift(run('a',{goal:{end:{kind:'rfr',head:'changed'}}}));
 const updated=factoryHealth(s,now).windows[14];
 assert.equal(updated.total,1);assert.equal(updated.first,1);assert.equal(updated.median,hour);
});

test('legacy receipts leave a visible coverage gap, empty gauges never report 0%',()=>{
 const data=health([pr()],[run('a',{historyExpired:true,goal:undefined})]);
 assert.equal(data.windows[7].incomplete,true);
 const output=renderHealth({...data,uptimeSeconds:10,workers:{executing:1,limit:4,commands:1}},7,{icon:()=>'',esc:x=>x});
 assert.match(output,/Partial history/);assert.match(output,/No outcomes yet/);
 assert.match(output,/25%/);assert.doesNotMatch(output,/NaN|Infinity|undefined/);
});

test('a retry spanning the longest reporting window still includes the first attempt',()=>{
 const failed=run('a',{status:'failed',goal:null,agentStartedAt:ago(800),startedAt:ago(800),finishedAt:ago(799)});
 const w=windowOf([pr()],[run(),failed]);
 assert.equal(w.first,0);assert.equal(w.recovered,1);assert.equal(w.median,797*hour);
});

test('a recheck on a different head cannot credit stale work or a generic wait',()=>{
 const p=pr(),r=run('a',{goal:{end:{kind:'blocked',head:'old'}}});
 const gate={state:'external',owner:'maintainer',head:'head',updatedAt:ago(2)};
 observeHealth(p,gate,[r]);observeHealth(p,{...gate,blocker:'ci-approval'},[r]);
 assert.equal(r.healthTargets,undefined);
 assert.equal(windowOf([p],[r]).total,0);
});

test('a cold startup or a repeated approval observation is not a new handoff',()=>{
 const p=pr(),r=run('a',{goal:null,prHeads:{a:'head'}});
 const gate={state:'external',owner:'maintainer',blocker:'ci-approval',head:'head',updatedAt:ago(2)};
 observeHealth(p,gate,[r]);assert.equal(r.healthTargets,undefined);
 p.execution=gate;observeHealth(p,{...gate,updatedAt:ago(1)},[r]);assert.equal(r.healthTargets,undefined);
 r.healthTargets={a:{outcome:'approval',at:ago(2)}};
 const old=windowOf([p],[r]);assert.equal(old.total,0);assert.equal(old.incomplete,true);
 p.execution={state:'running',runId:r.id,head:'head'};
 const refresh={action:'refresh',state:'scheduled',head:'head',updatedAt:ago(3)};
 observeHealth(p,refresh,[r]);p.execution=refresh;observeHealth(p,gate,[r]);
 assert.equal(windowOf([p],[r]).daily.at(-1).approval,1);
});
test('fresh handoffs per 100 executing hours include failed work and exclude waits, evidence and repeats',()=>{
 const timed=(id,extra)=>run(id,{agentIntervals:[[now-4*hour,now-3.5*hour],[now-3.25*hour,now-3*hour]],...extra});
 const runs=[timed('a'),timed('a',{startedAt:ago(2),finishedAt:ago(1),agentIntervals:[[now-2*hour,now-1*hour]]}),
  timed('b',{goal:{end:{kind:'blocked',publicationCode:'publication-authority',head:'head'}}}),
  timed('c',{status:'failed',goal:null}),timed('d',{intent:'testing'}),run('e')];
 const w=windowOf(['a','b','c','d','e'].map(pr),runs);
 assert.equal(w.agentHours,3.25);
 assert.equal(w.handoffs,2);assert.equal(w.per100Hours,200/3.25);
 assert.equal(w.total,3);assert.equal(w.daily.at(-1).approval,1);
 assert.equal(windowOf([pr()],[run()]).per100Hours,null);
});
