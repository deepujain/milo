// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {archivedRuns,headResult,lifeFacts,writeTimeline} from '../lib/self-timeline.js';

const ck=(name,conclusion,startedAt,completedAt,status='COMPLETED')=>({name,conclusion,status,startedAt,completedAt});
const run=(folder,from,to,end,extra={})=>({folder,action:'goal',status:'completed',startedAt:from,finishedAt:to,goal:end?{end,rounds:[]}:undefined,...extra});
const B=reason=>({kind:'blocked',reason});

test('a head reports what failed, what still runs, and when its checks ran',()=>{
 const h=headResult('abcdef1234','2026-10-19T10:00:00Z',[ck('lint','SUCCESS','2026-10-19T10:01:00Z','2026-10-19T10:05:00Z'),ck('build','FAILURE','2026-10-19T10:01:00Z','2026-10-19T10:20:00Z'),ck('e2e',null,'2026-10-19T10:02:00Z',null,'IN_PROGRESS')]);
 assert.equal(h.head,'abcdef1');assert.deepEqual(h.failed,['build']);assert.equal(h.running,1);assert.equal(h.lastDoneAt,'2026-10-19T10:20:00Z');
 assert.deepEqual(headResult('abcdef1234','x',null),{head:'abcdef1',at:'x',unread:true});
});

test('repeated hand-backs on one head with no push between are a stalemate, and a push breaks it',()=>{
 const heads=[{head:'aaaaaaa',at:'2026-10-19T09:00:00Z',failed:[],ran:[]},{head:'bbbbbbb',at:'2026-10-19T14:30:00Z',failed:[],ran:[]}];
 const runs=[run('d/goal-1','2026-10-19T10:00:00Z','2026-10-19T10:10:00Z',B('Advisor wants coverage')),run('d/goal-2','2026-10-19T12:00:00Z','2026-10-19T12:03:00Z',B('Advisor wants coverage')),
  run('d/goal-3','2026-10-19T13:00:00Z','2026-10-19T13:02:00Z',B('Advisor wants coverage')),run('d/goal-4','2026-10-19T14:00:00Z','2026-10-19T14:40:00Z',B('new head')),run('d/goal-5','2026-10-19T15:00:00Z','2026-10-19T15:30:00Z',{kind:'rfr',reason:'green'})];
 const f=lifeFacts({runs,heads,life:{createdAt:'2026-10-19T09:00:00Z',approvedAt:'2026-10-19T17:30:00Z',mergedAt:'2026-10-19T17:40:00Z'}});
 assert.deepEqual(f.stalemates.map(s=>[s.head,s.runs]),[['aaaaaaa',['d/goal-1','d/goal-2','d/goal-3']]],'goal-4 pushed bbbbbbb, so it starts no stalemate with the runs before');
 assert.deepEqual(f.gaps.map(g=>[g.cause,g.mins]),[['hand-back',110],['hand-back',57],['hand-back',58],['hand-back',20]]);
 assert.equal(f.ledger.idleAfterHandbackMins,245);assert.equal(f.ledger.agentMins,85);assert.equal(f.ledger.handbacks,4);assert.equal(f.ledger.stalemateRuns,3);
 assert.equal(f.ledger.warpspeedClearAt,'2026-10-19T15:30:00Z');assert.equal(f.ledger.humanWaitMins,120,'the reviewer wait starts when Warp Speed was clear');
 assert.equal(f.ledger.totalMins,520);
});

test('a hand-back while the head still ran checks, or that says so, is flagged with the idle time after it',()=>{
 const heads=[{head:'aaaaaaa',at:'2026-10-19T09:00:00Z',failed:['arm64'],ran:[['2026-10-19T09:01:00Z','2026-10-19T09:30:00Z'],['2026-10-19T09:01:00Z','2026-10-19T11:00:00Z']]}];
 const runs=[run('d/goal-1','2026-10-19T09:20:00Z','2026-10-19T09:40:00Z',B('arm64 failed')),run('d/goal-2','2026-10-19T16:40:00Z','2026-10-19T16:45:00Z',B('Image run is still evaluating, so collection must precede repair')),run('d/goal-3','2026-10-19T17:00:00Z','2026-10-19T17:10:00Z',B('needs a maintainer'))];
 const f=lifeFacts({runs,heads});
 assert.deepEqual(f.busyHandbacks.map(b=>[b.folder,b.why,b.gapAfterMins]),[['d/goal-1','1 check was still running on the head',420],['d/goal-2','its reason says results were still coming in',15]]);
});

test('each push says which failures it fixed, carried and introduced, and whether it went out before results were in',()=>{
 const heads=[{head:'aaaaaaa',at:'2026-10-19T09:00:00Z',failed:['lint','arm64'],running:0,lastDoneAt:'2026-10-19T09:50:00Z'},{head:'bbbbbbb',at:'2026-10-19T09:40:00Z',failed:['arm64','docs'],running:0,lastDoneAt:'2026-10-19T10:30:00Z'}];
 const [p]=lifeFacts({runs:[],heads}).pushes;
 assert.deepEqual([p.fixed,p.carried,p.new,p.pushedWhileReporting],[['lint'],['arm64'],['docs'],true]);
});

test('the timeline is built from the archive alone when GitHub cannot be read, and skips Self-improve runs',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'warpspeed-tl-'));
 for(const [slot,r] of [['2026-10-19/goal-1',run('','2026-10-19T10:00:00Z','2026-10-19T10:10:00Z',B('x'))],['2026-10-19/self-improve-1',{intent:'self-improve',startedAt:'2026-10-19T11:00:00Z'}]]){await mkdir(join(dir,slot),{recursive:true});await writeFile(join(dir,slot,'run.json'),JSON.stringify(r));}
 assert.deepEqual((await archivedRuns(dir)).map(r=>r.folder),['2026-10-19/goal-1']);
 const t=await writeTimeline(dir,{repo:'o/r',number:1,url:'https://github.com/o/r/pull/1'},async()=>{throw new Error('offline');});
 assert.match(t.note,/offline/);assert.equal(t.ledger.runs,1);
 assert.equal(JSON.parse(await readFile(t.file,'utf8')).runs[0].end.kind,'blocked');
});

test('each pushed head records per-station queue, run time and failures, and the PR totals them',async()=>{
  const {headStations,lifeFacts}=await import('../lib/self-timeline.js');
  const ctx=(name,wf,a,b,conclusion='SUCCESS')=>({__typename:'CheckRun',name,status:'COMPLETED',conclusion,startedAt:a,completedAt:b,checkSuite:{workflowRun:{workflow:{name:wf}}}});
  const s=headStations([ctx('lint','CI / Pull Request','2026-10-21T10:01:00Z','2026-10-21T10:11:00Z'),ctx('unit','CI / Pull Request','2026-10-21T10:05:00Z','2026-10-21T10:21:00Z','FAILURE'),
   ctx('onboard','E2E / Self-Hosted PR Qualification','2026-10-21T10:30:00Z','2026-10-21T10:40:00Z')],'2026-10-21T10:00:00Z');
  assert.deepEqual(s.ci,{checks:2,queueMins:1,runMins:20,failed:['unit']});
  assert.equal(s.e2e.queueMins,30);assert.equal(s.e2e.runMins,10);
  const f=lifeFacts({runs:[],heads:[{head:'a',at:'2026-10-21T10:00:00Z',stations:s,failed:['unit']},{head:'b',at:'2026-10-21T11:00:00Z',stations:{ci:{checks:2,queueMins:0,runMins:15,failed:[]}},failed:[]}]});
  assert.deepEqual(f.stations.ci,{heads:2,runMins:35,queueMins:1,failedHeads:1,failures:{unit:1}});
});

test('each run carries what filled its context, and the PR totals guidance read again across runs',async()=>{
  const {contextFacts,lifeFacts}=await import('../lib/self-timeline.js');
  const c=contextFacts({window:400000,peak:200000,compactions:1,requests:50,totals:{prompt:10000,warpspeed:30000,adapter:20000,project:40000,github:5000,checks:3000,code:15000,agent:9000},cuts:[{cmd:'cat a',original:9000,kept:4000}],repeats:[{cmd:'gh pr view',count:3,tokens:1200}]});
  assert.deepEqual([c.peakPct,c.guidance,c.evidence,c.code,c.cuts,c.cutTokens,c.compactions],[50,100000,8000,15000,1,5000,1]);
  const f=lifeFacts({runs:[{folder:'d/goal-1',startedAt:'2026-10-21T10:00:00Z',finishedAt:'2026-10-21T11:00:00Z',context:{window:400000,peak:200000,totals:{warpspeed:30000}}},{folder:'d/goal-2',startedAt:'2026-10-21T12:00:00Z',finishedAt:'2026-10-21T13:00:00Z',context:{window:400000,peak:300000,totals:{warpspeed:30000}}}]});
  assert.deepEqual(f.context,{runs:2,guidanceTokens:60000,maxPeakPct:75,compactions:0,cutTokens:0});
});
