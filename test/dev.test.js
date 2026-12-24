// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {spawn} from 'node:child_process';
import net from 'node:net';
import http from 'node:http';
import {stopSpeed} from '../scripts/stop.js';
import {checkReloadBusy,createSupervisor,serverFile} from '../scripts/dev.js';
import {ignoredPath,watchPublic,reloadEvent,busyCount,createReloadHold,PORT_IN_USE_EXIT} from '../lib/dev.js';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const until=async(fn,ms=1000)=>{for(const end=Date.now()+ms;Date.now()<end;await sleep(5))if(fn())return true;return false;};

function fakeServer({refuse=()=>false}={}){
 const spawned=[];
 const spawnServer=()=>{
  const c=new EventEmitter();c.signals=[];
  c.kill=sig=>{c.signals.push(sig);if(!refuse(sig))setTimeout(()=>c.emit('exit',0,null),5);};
  spawned.push(c);return c;
 };
 return {spawned,spawnServer};
}
const opts={debounceMs:10,pollMs:15,exitWaitMs:60};

test('stop targets the supervisor, leaves unrelated services alone and detects port races',async()=>{
 const sent=[],signal=(...args)=>sent.push(args),wait=async()=>{};
 const server={parent:42,command:'/bin/node server.js',cwd:resolve('.')};
 const inspect=async pid=>pid===43?server:{command:'node scripts/dev.js',cwd:resolve('.')};
 const ports=[43,43,null],owner=async()=>ports.shift();
 assert.match(await stopSpeed(4317,{owner,inspect,signal,wait}),/is free/);
 assert.deepEqual(sent,[[42,'SIGTERM']]);
 ports.push(43,44);
 await assert.rejects(stopSpeed(4317,{owner,inspect,signal,wait}),/listener changed/);
 server.cwd='/other';
 await assert.rejects(stopSpeed(4317,{owner:async()=>43,inspect,signal,wait}),/does not belong/);
 assert.equal(sent.length,1);
});

test('repeated reload polls during storage work leave Shepherd and Repair admission open',()=>{
 let now=1000;const hold=createReloadHold({now:()=>now});
 hold.request({busy:true,runs:1});assert.equal(hold.draining(),true);
 for(let i=0;i<30;i++){
  now+=3000;hold.request({busy:true,runs:0,storageBusy:true});
  assert.equal(hold.pending(),true,'another automatic move must not start before reload');
  assert.equal(hold.draining(),false,'a long storage move must not freeze unrelated repair');
 }
 hold.request({busy:true,runs:1});assert.equal(hold.draining(),true,'drain non-resumable work once storage is safe');
 now+=30001;assert.equal(hold.pending(),false);assert.equal(hold.draining(),false,'an abandoned supervisor cannot leave scheduling paused');
});

test('a reload waits only for runs a restart would lose, and lets resumable Goals and tests start meanwhile',()=>{
 const source=readFileSync(new URL('../server.js',import.meta.url),'utf8');
 const hostCommits=new Set();
 const resumes=new Function('goalWaiting','goalTurn','hostCommits','builds',/function resumesAfterRestart\(run, child\) \{[^\n]+/.exec(source)[0]+';return resumesAfterRestart;')(
  (run,child)=>!child&&run.goal?.state==='waiting',run=>['goal','launch'].includes(run.action)&&run.prIds?.length===1,hostCommits,{running:()=>false});
 assert.equal(resumes({action:'goal',prIds:['a']},{}),true,'a Goal mid-turn resumes in its conversation');
 hostCommits.add('c');assert.equal(resumes({id:'c',action:'goal',prIds:['a']},{}),false,'running commit hooks would start over');hostCommits.clear();
 assert.equal(resumes({intent:'testing',threadId:'t',prIds:['a']},{}),true);
 assert.equal(resumes({intent:'testing',threadId:'t',brev:true},{}),false,'a remote GPU test is not restarted');
 assert.equal(resumes({action:'launch',prIds:[]},{}),false,'a launch with no PR yet would be lost');
 assert.equal(resumes({action:'triage'},{}),false);
 assert.match(source,/function devBusy\(\) \{ const runs = \[\.\.\.processes\]\.filter\(\(\[id, child\]\) => \{ const run = store\.state\.runs\.find\(r => r\.id === id\); return !resumesAfterRestart\(run, child\); \}\)/);
 assert.match(source,/const accepted=fromQueue\|\|data\.origin==='page'\|\|Boolean\(batchId&&activeBatch\?\.id===batchId\)\|\|\(data\.command==='goal'\|\|data\.intent==='testing'&&!data\.brev&&!data\.gpu\)&&\(data\.prIds\|\|\[\]\)\.length===1;/);
});

test('only a user-started file copy holds a reload; cleanup scans never do',()=>{
 const source=readFileSync(new URL('../server.js',import.meta.url),'utf8');
 assert.match(/async function finishedCleanup\(\)\{[\s\S]*?\n if\([^\n]+/.exec(source)[0],/if\(shuttingDown\|\|finishedCleaning\|\|devReload\.pending\(\)\)return;/);
 assert.match(source,/const storageBusy=Boolean\(storageMoving\);/);
});

test('Milo never moves a project on its own, and finishing a started move does not wait for the reload',()=>{
 const source=readFileSync(new URL('../server.js',import.meta.url),'utf8');
 assert.doesNotMatch(source,/autoStorageTick/,'agents run from whichever disk holds the checkout');
 assert.match(source,/externalStorage=\{\.\.\.await configureExternal\(data\.volume\),autoCold:false\}/);
 const recover=/function recoverStorageTick\(\)\{\n([^\n]+)/.exec(source)[1];
 assert.doesNotMatch(recover,/devReload\.pending\(\)/,'the reload waits for storage, so recovery waiting for the reload never finishes');
});

test('an unsaved storage warning releases the agent drain while keeping reload pending',()=>{
 const hold=createReloadHold();hold.request({busy:false});assert.equal(hold.draining(),true);
 hold.request({busy:true,storageWarning:{code:'ENOSPC'}});
 assert.equal(hold.pending(),true);assert.equal(hold.draining(),false);
});

test('the server drain route keeps real run admission open during storage, then closes it for reload',()=>{
 const source=readFileSync(new URL('../server.js',import.meta.url),'utf8');
 const declarations=/(?:let devDrainUntil=0;|const devReload=createReloadHold\(\);)\nconst devDraining=[^\n]+/.exec(source)[0];
 const admission=/function assertRunStartAllowed\(accepted=false\)\{[\s\S]*?\n\}/.exec(source)[0];
 const start=source.indexOf("if(dev && url.pathname==='/api/dev/drain'");
 const route=source.slice(start,source.indexOf("if(url.pathname==='/api/execution'",start));
 const status={busy:true,runs:0,batch:null,storageBusy:true};
 const context={createReloadHold,Date,dev:true,shuttingDown:false,url:{pathname:'/api/dev/drain'},req:{method:'POST'},res:{},
  devBusy:()=>({...status}),json:(_res,_code,data)=>data,busyError:message=>Object.assign(new Error(message),{busy:true})};
 vm.runInNewContext(`${declarations}\n${admission}\nfunction request(){${route}}\nglobalThis.request=request;globalThis.admit=assertRunStartAllowed;`,context);
 for(let i=0;i<3;i++){assert.equal(context.request().storageBusy,true);assert.doesNotThrow(()=>context.admit());}
 status.storageBusy=false;status.runs=1;context.request();
 assert.throws(()=>context.admit(),e=>e.devReload===true,'accepted work drains after storage is safe');
 assert.doesNotThrow(()=>context.admit(true),'already accepted work can finish');
 status.storageBusy=true;context.request();assert.doesNotThrow(()=>context.admit(),'a storage operation also releases an existing drain');
});

test('a pending reload never refuses work started on the page; only background starts hold off',()=>{
 const source=readFileSync(new URL('../server.js',import.meta.url),'utf8');
 assert.match(source,/const accepted=fromQueue\|\|data\.origin==='page'\|\|/);
 const startRun=source.slice(source.indexOf('async function startRun(pr, action) {'),source.indexOf('\n}\n',source.indexOf('async function startRun(pr, action) {')));
 assert.doesNotMatch(startRun,/assertRunStartAllowed\(\)/,'PR actions are only started from the page');
 for(const p of ['/api/pr-queue','/api/project-runs','/api/top-up']){
  const i=source.indexOf(`url.pathname==='${p}'&&req.method==='POST'`),route=source.slice(i,source.indexOf('return json(',i));
  assert.match(route,/assertRunStartAllowed\(fromPage\(req\)\)/,p);assert.doesNotMatch(route,/assertRunStartAllowed\(\)/,p);
 }
});

test('supervisor waits for storage without misreporting a nonexistent agent',async()=>{
 const {spawned,spawnServer}=fakeServer(),logs=[];let moving=true;
 const s=createSupervisor({spawnServer,checkBusy:async()=>moving?{busy:true,runs:0,storageBusy:true}:{busy:false,runs:0},log:m=>logs.push(m),...opts});
 try{
  s.start();s.change('server.js');
  assert.ok(await until(()=>logs.some(l=>l.includes('storage work to finish'))));await sleep(40);
  assert.deepEqual(spawned[0].signals,[]);assert.equal(logs.length,1);
  assert.doesNotMatch(logs[0],/1 run/);moving=false;
  assert.ok(await until(()=>spawned.length===2));
 }finally{await s.stop();}
});

test('supervisor defers restart while runs are active, then restarts once idle',async()=>{
 const {spawned,spawnServer}=fakeServer(),logs=[];
 const answers=[{busy:true,runs:2},{busy:true,runs:2},{busy:true,runs:1},{busy:false,runs:0}];let checks=0;
 const s=createSupervisor({spawnServer,checkBusy:async()=>answers[Math.min(checks++,answers.length-1)],log:m=>logs.push(m),...opts});
 s.start();s.change('lib/store.js');s.change('server.js');
 await until(()=>logs.some(l=>l.includes('waiting for 2 runs')));
 assert.equal(spawned.length,1);assert.deepEqual(spawned[0].signals,[],'a busy server is never signalled');
 assert.ok(await until(()=>spawned.length===2),'restarts after the server reports idle');
 assert.deepEqual(spawned[0].signals,['SIGUSR2']);
 assert.equal(logs.filter(l=>l.includes('waiting for 2 runs')).length,1,'repeated polls do not repeat the same log');
 assert.ok(logs.some(l=>l.includes('waiting for 1 run to finish')));
 assert.match(logs.at(-1),/Restarted server \(lib\/store\.js, server\.js\)/);
 assert.equal(checks,4);
 await s.stop();
});

test('supervisor treats an unanswered busy check as busy and never kills',async()=>{
 const {spawned,spawnServer}=fakeServer(),logs=[];let fail=true;
 const s=createSupervisor({spawnServer,checkBusy:async()=>{if(fail)throw new Error('ECONNREFUSED');return {busy:false,runs:0};},log:m=>logs.push(m),...opts});
 s.start();s.change('lib/x.js');
 await until(()=>logs.some(l=>l.includes('did not answer')));await sleep(50);
 assert.deepEqual(spawned[0].signals,[]);assert.equal(spawned.length,1);
 fail=false;assert.ok(await until(()=>spawned.length===2));
 await s.stop();
});

test('a busy check missed between answers keeps the last state instead of logging it again',async()=>{
 const {spawned,spawnServer}=fakeServer(),logs=[];let polls=0;
 const s=createSupervisor({spawnServer,checkBusy:async()=>{if(++polls%2===0)throw new Error('timeout');return {busy:true,runs:1};},log:m=>logs.push(m),...opts});
 s.start();s.change('lib/x.js');
 await until(()=>polls>=8);
 assert.equal(logs.filter(l=>l.includes('waiting for 1 run')).length,1);
 assert.equal(logs.filter(l=>l.includes('did not answer')).length,0);
 assert.deepEqual(spawned[0].signals,[]);
 await s.stop();
});

test('supervisor keeps the server when it declines to stop, and retries',async()=>{
 let declines=1;const {spawned,spawnServer}=fakeServer({refuse:sig=>sig==='SIGUSR2'&&declines-->0}),logs=[];
 const s=createSupervisor({spawnServer,checkBusy:async()=>({busy:false,runs:0}),log:m=>logs.push(m),...opts});
 s.start();s.change('lib/x.js');
 assert.ok(await until(()=>logs.some(l=>l.includes('declined to stop'))));
 assert.equal(spawned.length,1,'no second server starts while the first is still alive');
 assert.ok(await until(()=>spawned.length===2));assert.deepEqual(spawned[0].signals,['SIGUSR2','SIGUSR2']);
 await s.stop();
});

test('supervisor restarts a crashed server on the next change without a busy check',async()=>{
 const {spawned,spawnServer}=fakeServer(),logs=[];let checks=0;
 const s=createSupervisor({spawnServer,checkBusy:async()=>{checks++;return {busy:false};},log:m=>logs.push(m),...opts});
 s.start();spawned[0].emit('exit',1,null);
 assert.match(logs[0],/Server exited \(1\)/);
 s.change('lib/x.js');assert.ok(await until(()=>spawned.length===2));assert.equal(checks,0);
 await s.stop();assert.deepEqual(spawned[1].signals,['SIGTERM']);
});

test('supervisor recovers SIGKILL without a file change and never asks the dead child if it is busy',async()=>{
 const {spawned,spawnServer}=fakeServer(),logs=[];let checks=0;
 const s=createSupervisor({spawnServer,checkBusy:async()=>{checks++;return {busy:true,runs:1};},log:m=>logs.push(m),...opts,crashDelayMs:10});
 s.start();spawned[0].emit('exit',null,'SIGKILL');
 assert.ok(await until(()=>spawned.length===2));assert.equal(checks,0);
 assert.match(logs[0],/SIGKILL.*Recovering/);assert.deepEqual(spawned[0].signals,[]);
 await s.stop();await sleep(30);assert.equal(spawned.length,2,'stopping does not restart the service');
});

test('supervisor bounds a crash loop and accepts a corrected file after the limit',async()=>{
 const {spawned,spawnServer}=fakeServer(),logs=[];
 const s=createSupervisor({spawnServer,checkBusy:async()=>({busy:false}),log:m=>logs.push(m),...opts,crashDelayMs:5,crashLimit:2});
 s.start();
 for(let i=0;i<3;i++){spawned[i].emit('exit',1,null);if(i<2)assert.ok(await until(()=>spawned.length===i+2));}
 await sleep(50);assert.equal(spawned.length,3);assert.match(logs.at(-1),/Stopped after 2 automatic recovery attempts/);
 s.change('server.js');assert.ok(await until(()=>spawned.length===4));await s.stop();
});

test('manual stop cancels a queued crash recovery',async()=>{
 const {spawned,spawnServer}=fakeServer();
 const s=createSupervisor({spawnServer,checkBusy:async()=>({busy:false}),log:()=>{},...opts,crashDelayMs:40});
 s.start();spawned[0].emit('exit',null,'SIGABRT');await s.stop();await sleep(70);assert.equal(spawned.length,1);
});

test('a port conflict permanently stops this supervisor without recovery or signals',async()=>{
 const {spawned,spawnServer}=fakeServer(),logs=[];let checks=0,conflicts=0;
 const s=createSupervisor({spawnServer,checkBusy:async()=>{checks++;return {busy:false};},onPortConflict:()=>conflicts++,log:m=>logs.push(m),...opts,crashDelayMs:5});
 try{
  s.start();s.change('server.js');spawned[0].emit('exit',PORT_IN_USE_EXIT,null);
  s.change('lib/store.js');await sleep(60);
  assert.equal(spawned.length,1);assert.equal(checks,0);assert.equal(conflicts,1);
  assert.deepEqual(spawned[0].signals,[]);assert.equal(logs.length,1);assert.doesNotMatch(logs[0],/Recovering/);
 }finally{await s.stop();}
});

test('a real SIGKILL restarts the child without a source change',async()=>{
 const children=[];
 const s=createSupervisor({spawnServer:()=>{
  const child=spawn(process.execPath,['-e',"console.log('ready');setInterval(()=>{},1000)"],{stdio:['ignore','pipe','pipe']});
  child.stdout.on('data',d=>{if(String(d).includes('ready'))child.ready=true;});children.push(child);return child;
 },checkBusy:async()=>{throw new Error('a dead server has no busy state');},log:()=>{},...opts,crashDelayMs:10});
 try{
  s.start();assert.ok(await until(()=>children[0]?.ready,3000));children[0].kill('SIGKILL');
  assert.ok(await until(()=>children[1]?.ready,3000));assert.notEqual(children[0].pid,children[1].pid);assert.equal(children[0].signalCode,'SIGKILL');
 }finally{await s.stop();}
});

test('dev file filters ignore state, tests, dependencies and editor temp files',()=>{
 for(const f of ['.milo/state.json','test/dev.test.js','node_modules/x/index.js','lib/.store.js.swp','lib/store.js~','lib/4913','lib/.#store.js','public/styles.css.tmp'])assert.ok(ignoredPath(f),f);
 assert.ok(serverFile('server.js'));assert.ok(serverFile('lib/store.js'));assert.ok(serverFile('public/run-progress.js',['public/run-progress.js']));
 for(const f of ['public/app.js','README.md','test/x.js','.milo/state.json','lib/store.js.swp','lib/notes.md'])assert.equal(serverFile(f,['public/run-progress.js']),false,f);
 assert.equal(busyCount({runs:0,batch:'b1'}),1);assert.equal(busyCount({runs:3}),3);
 assert.deepEqual(JSON.parse(reloadEvent(['styles.css']).split('data: ')[1]),{files:['styles.css'],css:true});
 assert.equal(JSON.parse(reloadEvent(['app.js','styles.css']).split('data: ')[1]).css,false);
});

test('a refused native watcher falls back to detecting real source edits',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'milo-watch-')),files=[];
 const w=watchPublic({dir,watchFn(){throw Object.assign(Error('watch'),{code:'EMFILE'});},onChange:f=>files.push(...f)});
 try{
  await sleep(100);
  await writeFile(join(dir,'app.js'),'changed');
  assert.ok(await until(()=>files.includes('app.js'),3000));
 }finally{w.close();await rm(dir,{recursive:true,force:true});}
});

test('public watcher debounces changes and skips temp files',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'milo-dev-'));const batches=[];
 const w=watchPublic({dir,debounceMs:80,onChange:f=>batches.push(f)});
 try{
  await sleep(50);
  await writeFile(join(dir,'.app.js.swp'),'x');await writeFile(join(dir,'styles.css'),'a{}');await writeFile(join(dir,'styles.css'),'b{}');
  assert.ok(await until(()=>batches.length>0,2000));await sleep(150);
  assert.equal(batches.length,1);assert.deepEqual(batches[0],['styles.css']);
 }finally{w.close();await rm(dir,{recursive:true,force:true});}
});

async function startServer(env){
 const temp=await mkdtemp(join(tmpdir(),'milo-dev-server-'));
 const probe=net.createServer();await new Promise(r=>probe.listen(0,'127.0.0.1',r));const port=probe.address().port;await new Promise(r=>probe.close(r));
 const base={...process.env};delete base.MILO_DEV;
 const child=spawn(process.execPath,['server.js'],{cwd:resolve('.'),env:{...base,...env,PORT:String(port),MILO_SETUP:'off',MILO_DATA_DIR:join(temp,'data')},stdio:['ignore','pipe','pipe']});
 let output='';child.stdout.on('data',d=>output+=d);child.stderr.on('data',d=>output+=d);
 const stop=async()=>{
  if(child.exitCode===null&&child.signalCode===null)await new Promise(r=>{child.once('close',r);child.kill('SIGTERM');});
  await rm(temp,{recursive:true,force:true});
 };
 await until(()=>output.includes('Milo is ready')||child.exitCode!==null||child.signalCode!==null,15000);
 if(!output.includes('Milo is ready')){
  await stop();
  assert.fail('Temporary server did not start. '+output);
 }
 const firstEvents=async()=>{const ac=new AbortController();const r=await fetch(`http://127.0.0.1:${port}/api/events`,{signal:ac.signal});const reader=r.body.getReader();let text='';const end=Date.now()+300;while(Date.now()<end){const t=setTimeout(()=>ac.abort(),300);try{const {value,done}=await reader.read();clearTimeout(t);if(done)break;text+=new TextDecoder().decode(value);}catch{break;}}ac.abort();return text;};
 return {port,firstEvents,output:()=>output,stop,child};
}

test('dev endpoint and dev events are absent without MILO_DEV',async()=>{
 const s=await startServer({});
 try{
  const r=await fetch(`http://127.0.0.1:${s.port}/api/dev/busy`);assert.equal(r.status,404);
  const drain=await fetch(`http://127.0.0.1:${s.port}/api/dev/drain`,{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'});assert.equal(drain.status,404);
  const events=await s.firstEvents();assert.match(events,/"connected"/);assert.doesNotMatch(events,/dev-/);
  const js=await fetch(`http://127.0.0.1:${s.port}/dev-reload.js`);assert.equal(js.status,200);
 }finally{await s.stop();}
});

test('reload requests drain the dev server without turning its busy status read into a drain',async()=>{
 const s=await startServer({MILO_DEV:'1'});
 const base=`http://127.0.0.1:${s.port}`;
 const post=(path,data={})=>fetch(base+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
 try{
  assert.equal((await fetch(base+'/api/dev/busy')).status,200);
  assert.equal((await post('/api/commands')).status,400,'the invalid command reaches ordinary validation after a status read');
  assert.deepEqual(await checkReloadBusy(s.port),{busy:false,runs:0,reloading:false,batch:null});
  assert.equal((await (await fetch(base+'/api/dev/busy')).json()).reloading,true);
  const background=path=>new Promise((resolve,reject)=>{const r=http.request(base+path,{method:'POST',headers:{'Content-Type':'application/json'}},res=>{let text='';res.on('data',c=>text+=c);res.on('end',()=>resolve({status:res.statusCode,body:JSON.parse(text)}));});r.on('error',reject);r.end('{}');});
  for(const path of ['/api/commands','/api/project-runs','/api/top-up']){
   const response=await background(path);
   assert.equal(response.status,503,path);
   assert.equal(response.body.reloading,true);
   assert.match(response.body.error,/active runs to finish before reloading/);
  }
  assert.equal((await post('/api/commands')).status,400,'work started on the page is not refused by the pending reload');
  assert.equal((await fetch(base+'/api/state')).status,200);
  s.child.kill('SIGUSR2');
  assert.equal(await new Promise(resolve=>s.child.once('exit',resolve)),0);
 }finally{await s.stop();}
});

test('a new supervisor can read the busy state of a server without a drain endpoint',async()=>{
 const requests=[];
 const server=http.createServer((req,res)=>{
  requests.push(`${req.method} ${req.url}`);
  if(req.url==='/api/dev/drain'){res.writeHead(404);res.end();return;}
  res.end(JSON.stringify({busy:true,runs:1,batch:null}));
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 try{
  assert.deepEqual(await checkReloadBusy(server.address().port),{busy:true,runs:1,batch:null});
  assert.deepEqual(requests,['POST /api/dev/drain','GET /api/dev/busy']);
 }finally{await new Promise(resolve=>server.close(resolve));}
});

test('dev mode exposes the busy endpoint and a boot id on the event stream',async()=>{
 const s=await startServer({MILO_DEV:'1'});
 try{
  const r=await fetch(`http://127.0.0.1:${s.port}/api/dev/busy`);assert.equal(r.status,200);
  assert.deepEqual(await r.json(),{busy:false,runs:0,reloading:false,batch:null});
  const foreign=await new Promise((ok,fail)=>http.get({host:'127.0.0.1',port:s.port,path:'/api/dev/busy',headers:{Host:'evil.test'}},res=>{res.resume();ok(res.statusCode);}).on('error',fail));
  assert.equal(foreign,403,'the dev endpoint keeps the loopback host check');
  assert.match(await s.firstEvents(),/event: dev-hello\ndata: \{"boot":"[\w-]+"\}/);
  s.child.kill('SIGUSR2');const code=await new Promise(r=>s.child.once('exit',r));assert.equal(code,0,'an idle dev server exits on a restart request');
 }finally{await s.stop().catch(()=>{});}
});

test('the server gets enough file threads that a slow external drive cannot stall every request',()=>{
 const dev=readFileSync(new URL('../scripts/dev.js',import.meta.url),'utf8'),pkg=JSON.parse(readFileSync(new URL('../package.json',import.meta.url),'utf8'));
 assert.match(dev,/export const SERVER_THREADPOOL='32';/);
 assert.match(dev,/env:\{UV_THREADPOOL_SIZE:SERVER_THREADPOOL,\.\.\.process\.env,MILO_DEV:'1'\}/);
 assert.match(pkg.scripts.start,/^UV_THREADPOOL_SIZE=\$\{UV_THREADPOOL_SIZE:-32\} node server\.js$/);
});

test('a protected launch can hold reload for an hour without starving resumable repairs',()=>{
 let now=0;const hold=createReloadHold({now:()=>now});
 for(;now<3600000;now+=3000){
  hold.request({busy:true,runs:1});
  assert.equal(hold.draining(),true,'new background launches wait');
  assert.equal(hold.draining('repair'),false,'Shepherd can still dispatch resumable goals');
 }
 hold.request({busy:false,runs:0});
 assert.equal(hold.draining('repair'),true,'admission closes for the actual restart');
 now+=30001;assert.equal(hold.draining('repair'),false);
});
