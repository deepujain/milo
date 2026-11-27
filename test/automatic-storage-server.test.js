import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,readFile,lstat,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {execFile,spawn} from 'node:child_process';
import {promisify} from 'node:util';
import {once} from 'node:events';
import net from 'node:net';
const exec=promisify(execFile),sleep=ms=>new Promise(r=>setTimeout(r,ms));

test('configured storage automatically moves cold projects and keeps Home internal',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'ws-auto-storage-')),data=join(dir,'data'),base=join(dir,'internal'),external=join(dir,'external'),bin=join(dir,'bin');
 await Promise.all([data,external,bin].map(p=>mkdir(p,{recursive:true})));
 const projects=[{id:'missing',repo:'fixture/missing',name:'Missing',historyFull:true},{id:'cold',repo:'fixture/cold',name:'Cold',historyFull:true},{id:'home',repo:'fixture/home',name:'Home',historyFull:true}];
 const workspaces={};
 for(const p of projects){
  const checkout=join(base,p.repo,'checkout');workspaces[p.repo]=checkout;if(p.id==='missing')continue;await mkdir(checkout,{recursive:true});
  await exec('git',['-C',checkout,'init','-q']);await writeFile(join(checkout,'saved'),'keep me');await exec('git',['-C',checkout,'add','.']);
  await exec('git',['-C',checkout,'-c','user.name=Fixture','-c','user.email=fixture@example.test','-c','commit.gpgsign=false','-c','core.hooksPath=/dev/null','commit','-qm','fixture']);
 }
 const config={volume:'/Volumes/Fixture',root:external,id:'fixture-drive',autoCold:true};
 await writeFile(join(external,'.warpspeed-volume.json'),JSON.stringify({id:config.id}));
 await writeFile(join(data,'state.json'),JSON.stringify({projects,prs:[],runs:[],settings:{worktreeRoot:base,workspaces,externalStorage:config,priorityRepairOnly:true,quotaProtection:{priorityProjects:['home']}}}));
 // Represent the mount using real temporary directories. Copy, checksum, Git,
 // symlink and original deletion still run through the real engine and tools.
 const preload=join(dir,'mount.mjs');
 await writeFile(preload,`import fs from 'node:fs/promises';import {syncBuiltinESMExports} from 'node:module';
const read=fs.readdir,stat=fs.stat,access=fs.access,space=fs.statfs;
fs.readdir=(p,...a)=>String(p)==='/Volumes'?Promise.resolve([{name:'Fixture',isDirectory:()=>true}]):read(p,...a);
fs.stat=(p,...a)=>String(p)==='/Volumes/Fixture'?Promise.resolve({dev:-1}):stat(p,...a);
fs.access=(p,...a)=>String(p)==='/Volumes/Fixture'?Promise.resolve():access(p,...a);
fs.statfs=(p,...a)=>String(p)==='/Volumes/Fixture'?space(process.env.FIXTURE_DRIVE,...a):space(p,...a);
syncBuiltinESMExports();
`);
 await writeFile(join(bin,'gh'),'#!/bin/sh\nexit 1\n',{mode:0o755});
 const probe=net.createServer();await new Promise(r=>probe.listen(0,'127.0.0.1',r));const port=probe.address().port;await new Promise(r=>probe.close(r));
 const child=spawn(process.execPath,['--import',preload,'server.js'],{cwd:resolve('.'),env:{...process.env,PORT:String(port),WARPSPEED_SETUP:'off',WARPSPEED_DATA_DIR:data,FIXTURE_DRIVE:external,PATH:bin+':'+process.env.PATH},stdio:['ignore','pipe','pipe']});
 let output='';child.stdout.on('data',b=>output+=b);child.stderr.on('data',b=>output+=b);
 try{
  for(let i=0;i<200&&!output.includes('Warp Speed is ready');i++)await sleep(50);
  assert.match(output,/Warp Speed is ready/);
  let state;
  for(let i=0;i<400;i++){
   state=await fetch(`http://127.0.0.1:${port}/api/state`).then(r=>r.json());
   if(state.storageMoves?.['fixture/cold']?.phase==='completed'&&state.monitor?.lastTickAt)break;
   await sleep(100);
  }
  assert.equal(state.storageMoves?.['fixture/cold']?.phase,'completed',JSON.stringify({output,events:state.events,moves:state.storageMoves}));
  assert.equal((await lstat(join(base,'fixture/cold'))).isSymbolicLink(),true);
  assert.equal(await readFile(join(workspaces['fixture/cold'],'saved'),'utf8'),'keep me');
  assert.equal((await lstat(join(base,'fixture/home'))).isSymbolicLink(),false);
  assert.equal(state.settings.projectStorage['fixture/cold'].location,'external');
  assert.equal(state.storageMoves['fixture/missing'],undefined,'a deleted checkout cannot starve the remaining move queue');
  assert.ok(state.monitor?.lastTickAt,'freeing space wakes Shepherd without waiting ten minutes');
 }finally{
  if(child.exitCode===null&&child.signalCode===null){const ended=once(child,'close');child.kill('SIGTERM');await ended;}
  await rm(dir,{recursive:true,force:true});
 }
});
