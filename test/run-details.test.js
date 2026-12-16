// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import fs,{mkdtempSync,readFileSync,writeFileSync,rmSync,statSync} from 'node:fs';
import {syncBuiltinESMExports} from 'node:module';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createStore} from '../lib/store.js';

function fixture(t){const dir=mkdtempSync(join(tmpdir(),'ws-run-details-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));return dir;}
const long='Useful evidence and commands.\n'.repeat(1000);

test('a finished run previews every stage and message but only its last ten commands',async()=>{
 const {progressPreviews,PREVIEW_COMMANDS}=await import('../lib/run-details.js');
 const list=[{stage:'repair',text:'Round 1 of 12'},...Array.from({length:30},(_,i)=>({stage:'repair',kind:'command',text:`git status ${i}`})),{stage:'repair',kind:'message',text:'Pushed.'}];
 const out=progressPreviews(list);
 assert.equal(out.filter(e=>e.kind==='command').length,PREVIEW_COMMANDS);
 assert.equal(out.find(e=>e.kind==='command').text,'git status 20');
 assert.deepEqual([out[0].text,out.at(-1).text],['Round 1 of 12','Pushed.']);
 assert.equal(progressPreviews(undefined),undefined);
});

test('reopening a 600-character preview does not read or overwrite the archived direction and diagnostics',t=>{
 const dir=fixture(t),store=createStore(dir),direction=long+'final instruction',diagnostics=long+'last diagnostic';
 store.state.runs.push({id:'history',status:'completed',direction,diagnostics,progress:[{text:'saved'}]});
 store.save();store.flush();
 const before=JSON.parse(store.serialized()).runs[0];
 assert.equal(before.direction.length,602);
 const read=fs.readFileSync;let reads=0;
 t.mock.method(fs,'readFileSync',(path,...args)=>{if(String(path).includes('/run-details/'))reads++;return read(path,...args);});
 syncBuiltinESMExports();
 try{
  const reopened=createStore(dir),saved=JSON.parse(reopened.serialized()).runs[0];
  assert.equal(reads,0,'restart should use the stored previews');
  assert.equal(saved.detailsVersion,before.detailsVersion);
  const full=reopened.fullRun(reopened.state.runs[0]);
  assert.equal(full.direction===direction,true);
  assert.equal(full.diagnostics===diagnostics,true);
 }finally{t.mock.restoreAll();syncBuiltinESMExports();}
});

test('historical bodies leave live state without losing full reports, logs or issue results',t=>{
 const dir=fixture(t),run={id:'history',status:'completed',output:long+'FINAL',report:long+'REPORT',issueShortlist:{issues:[{url:'https://github.com/o/r/issues/7',status:'ready'}]},progress:[{kind:'message',stage:'review',at:'2026-11-27',text:long}]};
 writeFileSync(join(dir,'state.json'),JSON.stringify({runs:[run]}));
 let store=createStore(dir),live=JSON.parse(store.serialized()).runs[0];
 assert.equal(live.detailsFile,true);assert.ok(live.output.length<1000&&live.progress[0].text.length<500);
 assert.equal(store.state.runs[0].output,run.output);assert.equal(store.state.runs[0].report,run.report);
 assert.deepEqual(store.fullProgress(store.state.runs[0]),run.progress);assert.deepEqual(live.issueShortlist,run.issueShortlist);
 assert.equal(statSync(join(dir,'run-details',`history-${live.detailsVersion}.json`)).mode&0o777,0o600);
 store=createStore(dir);
 assert.deepEqual(store.fullRun(store.state.runs[0]),{output:run.output,report:run.report,progress:run.progress});
});

test('resuming an archived run checkpoints its current mutable body inline, including after cache eviction',t=>{
 const dir=fixture(t),store=createStore(dir),run={id:'resume',status:'completed',output:long,progress:[{kind:'message',text:'old'}]};
 store.state.runs.push(run);store.save();store.flush();
 run.status='running';run.output+=' resumed';run.progress.push({kind:'message',text:'new'});
 for(let i=0;i<20;i++)store.state.runs.push({id:`other-${i}`,status:'completed',output:'x'.repeat(1024*1024)});
 store.save();store.flush();
 const saved=JSON.parse(readFileSync(join(dir,'state.json'),'utf8')).runs[0];
 assert.equal(saved.detailsFile,undefined);assert.ok(saved.output.endsWith(' resumed'));assert.equal(saved.progress.at(-1).text,'new');
 const reopened=createStore(dir),restored=reopened.state.runs[0];assert.equal(restored.status,'interrupted');
 assert.ok(restored.output.endsWith(' resumed'));assert.equal(restored.progress.at(-1).text,'new');
});

test('edits to an archived report and its progress survive a new checkpoint and reopen',t=>{
 const dir=fixture(t),store=createStore(dir),run={id:'edit',status:'completed',report:long,progress:[{text:'before'}]};
 store.state.runs.push(run);store.save();store.flush();
 run.report+=' corrected';run.progress.push({text:'after'});store.save();store.flush();
 const restored=createStore(dir).state.runs[0];assert.ok(restored.report.endsWith(' corrected'));assert.equal(restored.progress.at(-1).text,'after');
});

test('a prior checkpoint still resolves its original body after a later body version was saved',t=>{
 const dir=fixture(t),store=createStore(dir),run={id:'atomic',status:'completed',report:long};
 store.state.runs.push(run);store.save();store.flush();
 const previous=readFileSync(join(dir,'state.json'),'utf8'),version=JSON.parse(previous).runs[0].detailsVersion;
 run.report+=' next version';store.save();store.flush();
 assert.notEqual(JSON.parse(store.serialized()).runs[0].detailsVersion,version);
 writeFileSync(join(dir,'state.json'),previous);
 const reopened=createStore(dir);assert.equal(reopened.fullRun(reopened.state.runs[0]).report,long);
});

test('Self-improve controls retain the complete structured report in live state, including older previews',t=>{
 const dir=fixture(t),store=createStore(dir),report=long+'```warpspeed-learn\n{"findings":[{"problem":"retry loop"}]}\n```';
 store.state.runs.push({id:'self',intent:'self-improve',status:'completed',output:long,report});store.save();store.flush();
 const saved=JSON.parse(store.serialized());assert.equal(saved.runs[0].report,report);assert.ok(saved.runs[0].output.length<1000);
 saved.runs[0].report='Old preview…';writeFileSync(join(dir,'state.json'),JSON.stringify(saved));
 assert.equal(JSON.parse(createStore(dir).serialized()).runs[0].report,report);
});

test('an archive write failure preserves inline history and a later save retries migration',t=>{
 const dir=fixture(t),store=createStore(dir),rename=fs.renameSync;let full=true;
 t.mock.method(fs,'renameSync',(from,to)=>{if(full&&String(to).includes('/run-details/'))throw Object.assign(new Error('full'),{code:'ENOSPC'});return rename(from,to);});syncBuiltinESMExports();
 try{
  store.state.runs.push({id:'retry',status:'completed',output:long});store.save();assert.equal(store.flush(),true);
  const inline=JSON.parse(readFileSync(join(dir,'state.json'),'utf8')).runs[0];assert.equal(inline.detailsFile,undefined);assert.equal(inline.output,long);
  full=false;store.save();store.flush();assert.equal(JSON.parse(store.serialized()).runs[0].detailsFile,true);assert.equal(store.fullRun(store.state.runs[0]).output,long);
 }finally{t.mock.restoreAll();syncBuiltinESMExports();}
});

test('delta state stays small when an archived run changes and body updates remain retrievable',t=>{
 const dir=fixture(t),store=createStore(dir),run={id:'delta',status:'completed',report:long};
 store.state.runs.push(run);store.save();store.serialized();const rev=store.rev;
 run.report+=' fixed';store.save();const d=JSON.parse(store.delta(rev));
 assert.ok(JSON.stringify(d).length<4000);assert.equal(d.runs.items[0].detailsFile,true);assert.ok(store.fullRun(run).report.endsWith(' fixed'));
 run.issueShortlist={issues:[{status:'ready'}]};store.save();store.serialized();
 run.issueShortlist.issues[0].status='blocked';store.save();
 assert.equal(JSON.parse(store.serialized()).runs[0].issueShortlist.issues[0].status,'blocked','cached body encoding must not hide nested metadata edits');
 store.flush();
});

test('startup scans archived progress asynchronously and leaves short histories untouched',async t=>{
 const dir=fixture(t),store=createStore(dir);
 store.state.runs.push({id:'short',status:'completed',output:long,progress:[{text:'only'}]},
  {id:'full',status:'completed',output:long,progress:Array.from({length:250},(_,i)=>({text:String(i),kind:'command'}))});
 store.save();store.flush();
 const state=JSON.parse(store.serialized());
 for(const r of state.runs)delete r.detailsProgressCount;
 writeFileSync(join(dir,'state.json'),JSON.stringify(state));
 const reopened=createStore(dir),[short,full]=reopened.state.runs;
 assert.equal(await reopened.longHistory(short,250),null);
 assert.equal(short.detailsProgressCount,1);
 assert.equal((await reopened.longHistory(full,250)).length,250);
 assert.equal(full.detailsProgressCount,250);
 reopened.save();reopened.flush();
 assert.equal(JSON.parse(reopened.serialized()).runs[1].detailsVersion,state.runs[1].detailsVersion);
});
