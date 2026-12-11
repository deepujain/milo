// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,rmSync,existsSync,writeFileSync} from 'node:fs';
import fs from 'node:fs';
import {syncBuiltinESMExports} from 'node:module';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createStore} from '../lib/store.js';
import {mergeState} from '../public/state-merge.js';
import {slimEntry,slimProgress} from '../public/run-progress.js';
import {rjChecks,rjCodeReview} from '../public/review-journey.js';

const out=n=>Array.from({length:n},(_,i)=>`output line ${i}`).join('\n');
const cmd=text=>({stage:'review',kind:'command',text,at:'2026-10-10T10:00:00.000Z'});

test('a long command keeps its first line, the commit it checked out and its exit code',()=>{
 const e=cmd(`/bin/zsh -lc 'git fetch origin pull/7/head && git checkout --detach FETCH_HEAD'\n${out(200)}\nHEAD is now at 1234567 Fix\n${out(50)}\nExit: 0`);
 const s=slimEntry(e);
 assert.equal(s.text,"/bin/zsh -lc 'git fetch origin pull/7/head && git checkout --detach FETCH_HEAD'\n…\nHEAD is now at 1234567 Fix\nExit: 0");
 assert.equal(s.slim,e.text.length);
 assert.equal(slimEntry(cmd('/bin/zsh -lc ls\nExit: 0')).text,'/bin/zsh -lc ls\nExit: 0','a short command is left alone');
 const msg={stage:'review',kind:'message',text:out(400)};assert.equal(slimEntry(msg),msg,'agent messages are never cut');
});

test('slimmed commands still give the review the same checks and files',()=>{
 const py=cmd(`/bin/zsh -lc "python3 - <<'PY'\nimport subprocess\nsubprocess.run(['npm','run','typecheck'],check=True)\nPY"\n${out(300)}\nExit: 1`);
 const stat=cmd(`/bin/zsh -lc 'git diff --stat base...head'\n src/a.ts | 3 +\n${out(300)}\nExit: 0`);
 const run={progress:[py,stat]},slim={progress:slimProgress(run.progress)};
 assert.equal(slim.progress[1],stat,'a diff summary keeps its file list');
 assert.deepEqual(rjChecks(slim),rjChecks(run));
 assert.deepEqual(rjCodeReview(slim),rjCodeReview(run));
 const cut=slimEntry(cmd('x'.repeat(12000)));assert.equal(cut.cut,true,'an entry that lost its first line says so');
});

test('saves coalesce, reopening flushes them, and finished runs keep full progress beside the state',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'warpspeed-store-'));
 try{
  const long=cmd(`/bin/zsh -lc 'cat big.log'\n${out(500)}\nExit: 0`);
  writeFileSync(join(dir,'state.json'),JSON.stringify({runs:[{id:'old',status:'completed',progress:[long]}]}));
  let store=createStore(dir);
  const old=store.state.runs[0];
  assert.equal(old.progress[0].text,"/bin/zsh -lc 'cat big.log'\n…\nExit: 0");
  assert.deepEqual(store.fullProgress(old),[long],'the full text moved to the run progress file');
  assert.equal(JSON.parse(readFileSync(join(dir,'state.json'),'utf8')).runs[0].progress[0].slim,long.text.length);
  for(let i=0;i<50;i++){store.state.prs.push({id:String(i)});store.save();}
  assert.equal(JSON.parse(readFileSync(join(dir,'state.json'),'utf8')).prs.length,0,'fifty saves wait for one write');
  assert.equal(JSON.parse(store.serialized()).prs.length,50,'a reader gets the pending state');
  assert.equal(JSON.parse(readFileSync(join(dir,'state.json'),'utf8')).prs.length,0,'reading leaves the write to the save timer');
  assert.equal(store.delta(0)!==null,true);
  assert.equal(JSON.parse(readFileSync(join(dir,'state.json'),'utf8')).prs.length,0,'a delta read does not write either');
  store.state.runs.unshift({id:'new',status:'running',progress:[long]});store.save();
  store.settleProgress(store.state.runs[0]);
  assert.ok(existsSync(join(dir,'progress','new.json')));
  store=createStore(dir);
  assert.equal(store.state.prs.length,50);assert.equal(store.state.runs[0].progress[0].slim,long.text.length);
  assert.deepEqual(store.fullProgress(store.state.runs[0]),[long]);
 }finally{rmSync(dir,{recursive:true,force:true});}
});

test('a slow write spaces out the next one in proportion, so a large state does not block the server every second',t=>{
 const dir=mkdtempSync(join(tmpdir(),'warpspeed-store-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const file=join(dir,'state.json'),write=fs.writeFileSync;let writes=0,lastWriteEnd=0;
 t.mock.timers.enable({apis:['setTimeout','Date'],now:1_000_000});
 t.mock.method(fs,'writeFileSync',(path,text,options)=>{if(path===file+'.tmp'){writes++;lastWriteEnd=Date.now()+500;t.mock.timers.setTime(lastWriteEnd);}return write(path,text,options);});
 syncBuiltinESMExports();
 try{
  const store=createStore(dir);
  store.state.settings.workspace='/a';store.save();t.mock.timers.tick(1000);
  assert.equal(writes,1,'the first save waits only the usual second');
  const done=lastWriteEnd;
  store.state.settings.workspace='/b';store.save();t.mock.timers.tick(done+9999-Date.now());
  assert.equal(writes,1,'a 500 ms write holds the next one for 20 times as long');
  t.mock.timers.tick(1);
  assert.equal(writes,2);
  assert.equal(JSON.parse(readFileSync(file,'utf8')).settings.workspace,'/b');
 }finally{t.mock.restoreAll();syncBuiltinESMExports();}
});

test('a full disk leaves the last checkpoint intact while coalescing and retrying the latest state',t=>{
 const dir=mkdtempSync(join(tmpdir(),'warpspeed-store-'));
 const file=join(dir,'state.json'),warnings=[];
 const store=createStore(dir,{onStorageChange:warning=>warnings.push(warning)});
 const write=fs.writeFileSync;
 let full=true,attempts=0;
 t.mock.timers.enable({apis:['setTimeout']});
 t.mock.method(fs,'writeFileSync',(path,text,options)=>{
  if(path===file+'.tmp'){
   attempts++;
   if(full){
    write(path,'{"partial":',options);
    throw Object.assign(new Error('no space left on device'),{code:'ENOSPC'});
   }
  }
  return write(path,text,options);
 });
 syncBuiltinESMExports();
 try{
  store.state.settings.workspace='/first';store.save();
  t.mock.timers.tick(999);
  assert.equal(attempts,0,'saves wait a second to coalesce');
  t.mock.timers.tick(1);
  assert.equal(attempts,1);
  assert.match(store.storageWarning,/volume is full/);
  assert.equal(JSON.parse(readFileSync(file,'utf8')).settings.workspace,'');
  assert.equal(existsSync(file+'.tmp'),false,'the failed write leaves no partial checkpoint');
  assert.equal(JSON.parse(store.serialized()).settings.workspace,'/first');
  store.state.settings.workspace='/latest';store.save();
  assert.equal(JSON.parse(store.refresh()).settings.workspace,'/latest');
  t.mock.timers.tick(14999);
  assert.equal(attempts,1,'reads and new saves do not break the retry delay');
  const rev=store.rev;
  full=false;
  t.mock.timers.tick(1);
  assert.equal(attempts,2);
  assert.equal(JSON.parse(readFileSync(file,'utf8')).settings.workspace,'/latest');
  assert.equal(store.storageWarning,null);
  assert.deepEqual(warnings,[warnings[0],null]);
  assert.equal(JSON.parse(store.delta(rev,'"storageWarning":null')).set.storageWarning,null,'clients can clear a storage warning without another data change');
  store.refresh();
  assert.equal(attempts,2,'an unchanged refresh does not rewrite the checkpoint');
 }finally{
  t.mock.restoreAll();
  syncBuiltinESMExports();
  rmSync(dir,{recursive:true,force:true});
 }
});

test('a progress sidecar quota failure leaves the full output inline and allows a later retry',t=>{
 const dir=mkdtempSync(join(tmpdir(),'warpspeed-store-'));
 const store=createStore(dir),long=cmd(`cat big.log\n${out(500)}\nExit: 0`);
 const run={id:'run',progress:[long]};
 store.state.runs.push(run);store.save();
 const rename=fs.renameSync;
 let full=true;
 t.mock.method(fs,'renameSync',(from,to)=>{
  if(full&&to===join(dir,'progress','run.json'))throw Object.assign(new Error('disk quota exceeded'),{code:'EDQUOT'});
  return rename(from,to);
 });
 syncBuiltinESMExports();
 try{
  store.settleProgress(run);
  assert.equal(existsSync(join(dir,'progress','run.json.tmp')),false);
  assert.deepEqual(store.fullProgress(run),[long]);
  assert.equal(store.flush(),true);
  assert.deepEqual(JSON.parse(readFileSync(join(dir,'state.json'),'utf8')).runs[0].progress,[long]);
  full=false;
  store.settleProgress(run);store.flush();
  assert.equal(run.progressFile,true);
  assert.deepEqual(store.fullProgress(run),[long]);
 }finally{
  t.mock.restoreAll();
  syncBuiltinESMExports();
  rmSync(dir,{recursive:true,force:true});
 }
});

test('a reader holding a revision gets only the runs, PRs and keys that changed, and merges to the full state',()=>{
 const dir=mkdtempSync(join(tmpdir(),'warpspeed-store-'));
 try{
  const store=createStore(dir);
  store.state.prs.push({id:'a',n:1},{id:'b',n:2});store.state.runs.push({id:'r1',status:'running',progress:[]},{id:'r2',status:'completed'});store.save();
  let page=JSON.parse(store.serialized());const rev=store.rev;
  assert.equal(store.delta(rev),null,'nothing newer');
  store.state.runs[0].progress.push({kind:'note',text:'hi'});store.state.runs.unshift({id:'r0',status:'running'});store.state.prs.splice(1,1);store.state.settings.workspace='/w';store.save();
  const delta=JSON.parse(store.delta(rev));
  assert.deepEqual(delta.runs.items.map(r=>r.id).sort(),['r0','r1']);
  assert.deepEqual(delta.prs.items,[]);assert.deepEqual(delta.prs.ids,['a']);
  assert.deepEqual(Object.keys(delta.set),['settings']);
  const kept=page.runs[1],next=mergeState(page,delta);
  assert.deepEqual(next,JSON.parse(store.serialized()),'the merge equals the full state');
  assert.equal(next.runs[2],kept,'an unchanged run keeps its object');
  assert.equal(mergeState({runs:[]},delta),null,'a run the page never held asks for the full state');
  delete store.state.celebrations;store.save();
  const less=mergeState(next,JSON.parse(store.delta(delta.rev)));
  assert.ok(!('celebrations' in less),'a removed key leaves the page');
  assert.equal(less.prs,next.prs,'an unrelated update keeps the PR list reference');
  assert.equal(less.runs,next.runs,'an unrelated update keeps the run list reference');
  const at=store.rev;store.state.prs.length=0;store.save();
  assert.deepEqual(mergeState(less,JSON.parse(store.delta(at))).prs,[],'a removed PR leaves the page');
  store.flush();
 }finally{rmSync(dir,{recursive:true,force:true});}
});
