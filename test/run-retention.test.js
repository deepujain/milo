// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,mkdirSync,writeFileSync,existsSync,readFileSync,symlinkSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,dirname} from 'node:path';
import {createStore} from '../lib/store.js';
import {pruneHistory,trimActivity} from '../lib/run-retention.js';
import {archiveRun,compactLearning,pruneLearning,recordLearning} from '../lib/run-archive.js';
import {observeHandoff} from '../lib/pr-execution.js';
import {pastActivityWindow,handoffReceipt} from '../public/run-progress.js';

const now=Date.now(),week=7*864e5,old=new Date(now-week-1).toISOString();
const run=(id,extra={})=>({id,kind:'command',action:'goal',startedAt:old,status:'completed',finishedAt:old,...extra});
function fixture(t){
 const dir=mkdtempSync(join(tmpdir(),'ws-history-'));
 t.after(()=>rmSync(dir,{recursive:true,force:true}));
 return dir;
}
function file(dir,name,body='sample'){
 const path=join(dir,name);
 mkdirSync(dirname(path),{recursive:true});writeFileSync(path,body);return path;
}

test('seven days from completion, keeping current work and recovery inputs intact',()=>{
 const boundary=run('boundary',{finishedAt:new Date(now-week).toISOString()});
 assert.equal(pastActivityWindow(boundary,now),false);
 const saved=run('saved',{savedWork:{branch:'keep'}}),parked=run('parked',{prIds:['p'],goal:{approvalWait:{head:'abc'}}});
 const keep=[boundary,saved,run('active',{status:'running',planRunId:'plan'}),run('plan'),run('queued',{status:'queued'}),
  run('invalid',{finishedAt:'bad'}),run('latest',{prIds:['p']}),parked,run('pending',{resumeTest:true}),run('live'),run('batch-input')];
 const expired=run('expired',{prIds:['p'],spend:{usd:4}});
 Object.defineProperty(expired,'output',{get(){throw Error('read a cold body');}});
 const batch=run('batch',{status:'running',projects:[{runId:'batch-input'}]});
 const state={prs:[{id:'p',state:'OPEN',headRefOid:'abc'}],runs:[...keep,expired],batches:[batch,run('old-batch')]};
 assert.equal(trimActivity(state,{now,alive:id=>id==='live'}),2);
 assert.deepEqual(state.batches,[batch]);assert.deepEqual(state.runs.slice(0,-1),keep);
 const receipt=state.runs.at(-1);
 assert.ok(receipt.historyExpired);assert.equal(receipt.spend.usd,4);assert.ok(!('output' in receipt));
});

test('checkpoint before deletion, resume after failed save, preserve unrelated files and reject foreign archives',async t=>{
 const dir=fixture(t),slot='archive/project/10/2026-01-01/goal-1',foreign=slot+'0';
 const remove=['run-details/old.json','run-details/old-'+'a'.repeat(64)+'.json','progress/old.json','logs/old.log','logs/old.log.done','archive/logs/old.log.gz',slot+'/report.md'].map(n=>file(dir,n));
 remove.push(file(dir,slot+'/run.json','{"id":"old"}'));
 const keep=['logs/live.log','logs/old.log.backup','progress/older.json',slot+'/notes.md',foreign+'/agent-log.txt'].map(n=>file(dir,n));
 keep.push(file(dir,foreign+'/run.json','{"id":"different"}'));
 const outside=join(dir,'other/project/10/2026-01-01/goal-2');
 keep.push(file(outside,'run.json','{"id":"old"}'));
 const store={state:{prs:[],runs:[run('old',{archive:[join(dir,slot),join(dir,foreign),outside]})]},save(){},flush:()=>false};
 assert.equal((await pruneHistory(store,dir,{now})).cleaned,0);
 assert.ok(remove.every(p=>existsSync(p)));
 store.flush=()=>true;
 assert.equal((await pruneHistory(store,dir,{now})).cleaned,1);
 assert.ok(remove.every(p=>!existsSync(p)));assert.ok(keep.every(p=>existsSync(p)));
 assert.equal((await pruneHistory(store,dir,{now})).cleaned,0);
 assert.deepEqual(await archiveRun(store.state.runs[0],{dataDir:dir}),[]);
});

test('an offline archive does not block local cleanup and is retried when connected',async t=>{
 const dir=fixture(t),path=file(dir,'logs/old.log');
 const external=join(dir,'external'),target=join(external,'.archive',dir.split('/').pop()+'-archive');
 symlinkSync(target,join(dir,'archive'),'dir');
 const store={state:{prs:[],runs:[run('old')]},save(){},flush:()=>true};
 await pruneHistory(store,dir,{now});
 assert.equal(existsSync(path),false);assert.ok(store.state.runs[0].cleanupPending);
 const compressed=file(target,'logs/old.log.gz');
 await pruneHistory(store,dir,{now,externalRoot:external});
 assert.equal(existsSync(compressed),false);assert.ok(!store.state.runs[0].cleanupPending);
});

test('real store reopens cleanly with a recent report and no references to expired sidecars',async t=>{
 const dir=fixture(t),store=createStore(dir),output='x'.repeat(10000);
 store.state.runs.push(run('current',{output,finishedAt:new Date(now).toISOString()}),run('old',{output}));
 store.save();store.flush();
 const path=join(dir,'run-details','old-'+store.state.runs[1].detailsVersion+'.json');
 assert.ok(existsSync(path));
 assert.equal((await pruneHistory(store,dir,{now})).cleaned,1);
 assert.equal(existsSync(path),false);
 const checkpoint=JSON.parse(readFileSync(join(dir,'state.json'),'utf8'));
 assert.ok(!checkpoint.runs[1].detailsFile);
 store.flush();
 const reopened=createStore(dir);
 assert.equal(reopened.state.runs[0].output,output);
 assert.equal(reopened.state.runs[1].output,undefined);
 assert.ok(!reopened.state.runs[1].cleanupPending);
 reopened.flush();
});

test('the dashboard keeps confirmed handoff dates after activity cleanup',()=>{
 const p={id:'p',number:7,state:'OPEN',headRefOid:'head'};
 const r=run('a',{prIds:['p'],agentStartedAt:old,prHeads:{p:'head'}});
 const gate={state:'external',owner:'maintainer',blocker:'ci-approval',head:'head',updatedAt:old};
 observeHandoff(p,gate,[r]);
 assert.equal(handoffReceipt(r,p),undefined,'cold startup is not a handoff');
 p.execution={state:'waiting',runId:r.id,head:'head'};
 const poll={state:'scheduled',action:'poll',head:'head',updatedAt:old};
 observeHandoff(p,poll,[r]);p.execution=poll;
 observeHandoff(p,{...gate,head:'other'},[r]);
 assert.equal(handoffReceipt(r,p),undefined);
 observeHandoff(p,gate,[r]);
 observeHandoff(p,{...gate,updatedAt:new Date(now).toISOString()},[r]);
 const ready=run('b',{prIds:['p'],agentStartedAt:old,goal:{end:{kind:'rfr',head:'head'}}});
 const state={prs:[{...p,state:'MERGED'}],runs:[r,ready]};
 assert.equal(trimActivity(state,{now}),2);
 assert.deepEqual(handoffReceipt(state.runs[0],p),{outcome:'approval',at:old,head:'head'});
 assert.deepEqual(handoffReceipt(state.runs[1],p),{outcome:'ready',at:old,head:'head'});
});

test('retain signed receipts and unfinished evidence, release reconciled reports',()=>{
 const results={a:{state:'applied',commit:'abc',files:['lib/test.js']}};
 const apply=run('fix',{intent:'self-apply',autoImprove:'hourly',improvementKeys:['a'],improvementResults:results,fixes:[{problem:'delay',proposal:'details'}]});
 const state={prs:[],runs:[apply,run('analysis',{intent:'self-improve',learned:true}),
  run('pending',{intent:'self-apply',improvementKeys:['b']}),run('unrecorded',{intent:'self-improve'})]};
 assert.equal(trimActivity(state,{now}),2);
 const [saved]=state.runs;
 assert.deepEqual(saved.improvementResults,results);assert.equal(saved.autoImprove,'hourly');
 assert.equal(saved.fixes[0].key,'a');assert.equal(saved.fixes[0].proposal,undefined);
 assert.equal(state.runs[2].historyExpired,undefined);assert.equal(state.runs[3].historyExpired,undefined);
});

test('retain raw findings for a week, deduplicate summaries for four weeks and preserve concurrent appends',async t=>{
 const dir=fixture(t),pr={number:7,url:'https://github.com/a/b/pull/7',repo:'a/b'};
 const row=days=>JSON.stringify({pr:7,url:pr.url,at:new Date(now-days*864e5).toISOString(),run:'r'+days,ledger:{agentMins:9},
  findings:[{fix:'engine',cause:'same',problem:'Slow',proposal:'Fix',evidence:'raw log'}]})+'\n';
 const text=row(29)+row(14)+row(8);
 assert.equal(compactLearning(row(7),now),row(7));
 assert.equal(compactLearning(row(29),now),'');
 assert.equal(compactLearning(text+'broken',now),text+'broken');
 const compact=compactLearning(text,now);
 assert.equal(compactLearning(compact,now),compact);
 assert.equal(JSON.parse(compact).run,'r8');assert.doesNotMatch(compact,/raw log|ledger/);
 const path=file(dir,'learning/a-b.jsonl',text);
 const report='```warpspeed-learn\n{"findings":[]}\n```';
 const record=()=>recordLearning(run('new',{intent:'self-improve',finishedAt:new Date(now).toISOString()}),pr,{dataDir:dir,projects:[],report});
 await Promise.all([pruneLearning(dir,now),record()]);
 assert.deepEqual(readFileSync(path,'utf8').trim().split('\n').map(line=>JSON.parse(line).run),['r8','new']);
});
