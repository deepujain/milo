import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,rmSync,existsSync,writeFileSync} from 'node:fs';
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
  assert.equal(JSON.parse(store.serialized()).prs.length,50,'a reader gets the pending state, written first');
  store.state.runs.unshift({id:'new',status:'running',progress:[long]});store.save();
  store.settleProgress(store.state.runs[0]);
  assert.ok(existsSync(join(dir,'progress','new.json')));
  store=createStore(dir);
  assert.equal(store.state.prs.length,50);assert.equal(store.state.runs[0].progress[0].slim,long.text.length);
  assert.deepEqual(store.fullProgress(store.state.runs[0]),[long]);
 }finally{rmSync(dir,{recursive:true,force:true});}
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
  const at=store.rev;store.state.prs.length=0;store.save();
  assert.deepEqual(mergeState(less,JSON.parse(store.delta(at))).prs,[],'a removed PR leaves the page');
 }finally{rmSync(dir,{recursive:true,force:true});}
});
