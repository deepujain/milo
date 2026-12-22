// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fanoutReport,fanoutText,itemOutcome} from '../lib/fanout-report.js';

const prices={'*':{input:1.25,cachedInput:0.125,output:10}};
const goal=(id,kind,reason,rounds=2,extra={})=>({id,status:'completed',finishedAt:`2026-11-10T1${rounds}:00:00Z`,goal:{end:{kind,reason},rounds:[...Array.from({length:rounds},(_,i)=>({round:i+1})),{by:'milo'}]},spend:{tokens:{input:400000,cached:0,output:10000},model:''},...extra});
const item=(n,extra)=>({prId:`p${n}`,number:n,repo:'NVIDIA/NemoClaw',command:'goal',status:'started',runId:`r${n}`,...extra});

test('each PR in a batch ends as one outcome, with the reason it gives',()=>{
 assert.deepEqual(itemOutcome({status:'queued'}),{group:'waiting',reason:''});
 assert.deepEqual(itemOutcome({status:'skipped',reason:'Watched: an agent outside Milo owns it.'}),{group:'skipped',reason:'Watched: an agent outside Milo owns it.'});
 assert.deepEqual(itemOutcome({status:'done',command:'close'}),{group:'closed',reason:'Closed with the comment.'});
 assert.deepEqual(itemOutcome({status:'done',command:'ask'}),{group:'asked',reason:'Posted the review request.'});
 assert.deepEqual(itemOutcome(item(1),undefined),{group:'failed',reason:'Its run is no longer recorded.'});
 assert.deepEqual(itemOutcome(item(1),{status:'running',agentStatus:{next:'Wait for CI'}}),{group:'running',reason:'Wait for CI'});
 assert.deepEqual(itemOutcome(item(1),{status:'interrupted',resumeGoal:true,goal:{waitingFor:'CI is still running'}}),{group:'running',reason:'CI is still running'},'a Goal waiting on GitHub carries on');
 assert.deepEqual(itemOutcome(item(1),goal('r1','draft','Every gate passed')),{group:'ready',reason:'Every gate passed (still a draft)'});
 for(const [kind,group] of [['rfr','ready'],['merged','merged'],['blocked','blocked'],['cap','limit'],['budget','limit'],['spend','spend'],['stuck','stuck'],['unmet','unmet']])
  assert.equal(itemOutcome(item(1),goal('r1',kind,'x')).group,group,kind);
 assert.deepEqual(itemOutcome({...item(1),command:'repair'},{status:'completed'}),{group:'repaired',reason:''});
 assert.deepEqual(itemOutcome(item(1),{status:'failed',error:'Codex could not start.\n\nDetails'}),{group:'failed',reason:'Codex could not start. Details'});
 assert.deepEqual(itemOutcome(item(1),{status:'stopped'}),{group:'stopped',reason:''});
});

test('the batch report says it all in one line, then each outcome with why, rounds and spend',()=>{
 const queue={id:'q1',startedAt:'2026-11-10T09:00:00Z',items:[item(1),item(2),item(3),item(4),item(5),{prId:'p6',number:6,repo:'NVIDIA/NemoClaw',command:'goal',status:'skipped',reason:'An agent is already working on it.'},{prId:'p7',number:7,repo:'o/r',command:'ask',status:'done'}]};
 const runs=[goal('r1','rfr','All gates green on 1a2b3c4',3),goal('r2','rfr','All gates green',1),goal('r3','blocked','Needs a maintainer to approve the E2E workflow',2),goal('r4','spend','This run used $5.10, its limit is $5.00.',4),
  {id:'r5',status:'running',agentStatus:{next:'Wait for CodeRabbit'},goal:{rounds:[{round:1}]}}];
 const live=fanoutReport(queue,runs,{prices});
 assert.equal(live.done,false);assert.equal(live.endedAt,null);
 assert.equal(live.summary,'7 PRs: 2 ready for review, 1 asked for review, 1 blocked, 1 at the spending limit, 1 skipped, 1 still working.');
 runs[4]=goal('r5','cap','Reached 12 rounds',5);
 const r=fanoutReport(queue,runs,{prices});
 assert.equal(r.done,true);assert.equal(r.endedAt,'2026-11-10T15:00:00Z');
 assert.equal(r.summary,'7 PRs: 2 ready for review, 1 asked for review, 1 blocked, 1 at a round limit, 1 at the spending limit, 1 skipped.');
 assert.equal(r.rounds,15,'Milo reruns are not repair rounds');assert.equal(r.usd,3,'five priced runs at $0.60');
 assert.deepEqual(r.groups.map(g=>[g.key,g.tone,g.items.map(i=>i.number)]),[['ready','green',[1,2]],['asked','muted',[7]],['blocked','amber',[3]],['limit','red',[5]],['spend','red',[4]],['skipped','muted',[6]]]);
 const text=fanoutText(r);
 assert.match(text,/^7 PRs: 2 ready for review.*\n15 repair rounds · about \$3\.00\n/);
 assert.match(text,/\nBlocked \(1\)\n- NVIDIA\/NemoClaw#3: Needs a maintainer to approve the E2E workflow · 2 rounds · \$0\.60\n/);
 assert.match(text,/\nAsked for review \(1\)\n- o\/r#7: Posted the review request\.\n/);
 assert.match(fanoutText(live),/\n11 repair rounds · about \$2\.40 · still working\n/);
 assert.equal(fanoutReport({items:[]},[]),null);
});

const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
test('the report is kept current as PRs move on and announced once when the batch is done',async()=>{
 const i=server.indexOf('\nasync function noteQueueReport(')+1,src=server.slice(i,server.indexOf('\n}\n',i)+3);
 const events=[],store={state:{prQueue:{id:'q',items:[item(1)]},runs:[{id:'r1',status:'running'}]},save(){}};
 const {noteQueueReport}=new Function('store','loadFactory','root','fanoutReport','event','broadcast',src+'return {noteQueueReport};')(store,async()=>({config:{prices}}),'/r',fanoutReport,(t,m)=>events.push(m),()=>{});
 await noteQueueReport();assert.equal(store.state.prQueue.report.done,false);assert.deepEqual(events,[]);
 store.state.runs[0]=goal('r1','rfr','green');
 await noteQueueReport();await noteQueueReport();
 assert.deepEqual(events,['PR batch finished. 1 PR: 1 ready for review.'],'once');
 assert.match(server,/save:\(\)=>\{store\.save\(\);broadcast\(\);void noteQueueReport\(\)\.catch\(\(\)=>\{\}\);\}/,'after each queue step');
 assert.match(server,/function archive\(run\)\{\n if\(run\.historyExpired\)return Promise\.resolve\(\[\]\);\n if\(store\.state\.prQueue\?\.items\?\.some\(i=>i\.runId===run\.id\)\)void noteQueueReport\(\)/,'and when a queued run ends');
 assert.match(server,/'\/api\/pr-queue\/report\.txt'&&req\.method==='GET'/);
});

test('the queue strip turns into the batch report once every PR has ended',()=>{
 const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
 const i=app.indexOf('\nfunction batchReport(')+1,src=app.slice(i,app.indexOf('\n}\n',i)+3);
 const esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/"/g,'&quot;');
 const {batchReport}=new Function('esc','plural','usd','relative','icon','gemDot','projectNameByRepo','state','ui',src+'return {batchReport};')(esc,(n,w)=>`${n} ${n===1?w:w+'s'}`,v=>`$${v.toFixed(2)}`,()=>'2m ago',()=>'',t=>`[${t}]`,r=>r.split('/')[1],{prs:[{id:'p3'}]},{factoryCosts:true});
 const r=fanoutReport({id:'q',items:[item(1),item(3)]},[goal('r1','rfr','green',1),goal('r3','blocked','Needs <approval>',2)],{prices});
 const html=batchReport({report:r});
 assert.match(html,/<strong>2 PRs: 1 ready for review, 1 blocked\.<\/strong><small>3 repair rounds · about \$1\.20 · finished 2m ago<\/small>/);
 assert.match(html,/<details class="batch-group is-green"><summary>\[green\]<b>1<\/b> ready for review/,'good news folds away');
 assert.match(html,/<details class="batch-group is-amber" open><summary>\[amber\]<b>1<\/b> blocked<\/summary><ul><li>NemoClaw <button class="link-button" data-do="prDetail" data-id="p3">#3<\/button> <span>Needs &lt;approval><\/span> <small>2 rounds<\/small>/);
 assert.match(html,/<li>NemoClaw #1 <span>green<\/span>/,'a PR no longer listed is plain text');
 assert.match(html,/href="\/api\/pr-queue\/report\.txt" download/);
 assert.match(app,/if\(q\?\.report\?\.done&&ui\.queueSeen!==q\.id&&items\.some\(i=>i\.runId\)\)return batchReport\(q\);/);
});
