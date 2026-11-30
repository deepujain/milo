import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,readFile,lstat,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {execFile,spawn} from 'node:child_process';
import {promisify} from 'node:util';
import {once} from 'node:events';
import net from 'node:net';
import {moveProjectStorage} from '../lib/project-storage.js';
const exec=promisify(execFile),sleep=ms=>new Promise(r=>setTimeout(r,ms));

test('configured storage moves Active and Quiet projects, defers new work until moved, and supports new worktrees and pushes externally',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'ws-auto-storage-')),data=join(dir,'data'),base=join(dir,'internal'),external=join(dir,'external'),bin=join(dir,'bin');
 await Promise.all([data,external,bin].map(p=>mkdir(p,{recursive:true})));
 const projects=[{id:'missing',repo:'fixture/missing',name:'Missing',historyFull:true},{id:'slow',repo:'fixture/slow',name:'Slow',historyFull:true},{id:'cold',repo:'fixture/cold',name:'Cold',historyFull:true},{id:'active',repo:'fixture/active',name:'Active',historyFull:true},{id:'home',repo:'fixture/home',name:'Home',historyFull:true}];
 const workspaces={};
 for(const p of projects){
  const checkout=join(base,p.repo,'checkout');workspaces[p.repo]=checkout;if(p.id==='missing')continue;await mkdir(checkout,{recursive:true});
  await exec('git',['-C',checkout,'init','-q']);await exec('git',['-C',checkout,'remote','add','origin',`https://github.com/${p.repo}`]);await writeFile(join(checkout,'saved'),'keep me');await writeFile(join(checkout,'.gitignore'),'.ws-tmp/\n');await exec('git',['-C',checkout,'add','.']);
  await exec('git',['-C',checkout,'-c','user.name=Fixture','-c','user.email=fixture@example.test','-c','commit.gpgsign=false','-c','core.hooksPath=/dev/null','commit','-qm','fixture']);
 }
 await mkdir(join(workspaces['fixture/cold'],'.ws-tmp/cargo-target'),{recursive:true});await writeFile(join(workspaces['fixture/cold'],'.ws-tmp/cargo-target/CACHEDIR.TAG'),'Signature: 8a477f597d28d172789f06886806bc55\n');
 await writeFile(join(workspaces['fixture/cold'],'.ws-tmp/cargo-target/compiled'),'rebuildable');await writeFile(join(workspaces['fixture/cold'],'.ws-tmp/saved.patch'),'saved work');
 const config={volume:'/Volumes/Fixture',root:external,id:'fixture-drive',autoCold:true};
 await writeFile(join(external,'.warpspeed-volume.json'),JSON.stringify({id:config.id}));
 let interrupted;
 await assert.rejects(moveProjectStorage({repo:'fixture/slow',home:join(base,'fixture/slow'),checkout:workspaces['fixture/slow'],destination:join(external,'fixture/slow'),location:'external',exec,checkpoint:async m=>{interrupted=structuredClone(m);if(m.phase==='verifying')throw Error('simulated restart');}}),/simulated restart/);
 delete interrupted.error; // A process exit preserves the checkpoint without recording a completed copy failure.
 await writeFile(join(data,'state.json'),JSON.stringify({projects,prs:[],runs:[],storageMoves:{'fixture/slow':interrupted},settings:{worktreeRoot:base,workspaces,externalStorage:config,priorityRepairOnly:true,priorityRepairScope:'hot',projectPriorities:{active:'hot'},quotaProtection:{priorityProjects:['home']}}}));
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
 const release=join(dir,'release'),started=join(dir,'started'),realRsync=(await exec('which',['rsync'])).stdout.trim();
 await writeFile(join(bin,'rsync'),`#!/bin/sh
case "$*" in
 *'/fixture/slow/'*)
  if [ "$1" = '-rlpnc' ]; then
   touch "$FIXTURE_STORAGE_STARTED"
   while [ ! -f "$FIXTURE_STORAGE_RELEASE" ]; do sleep 0.1; done
  fi;;
esac
exec "$FIXTURE_REAL_RSYNC" "$@"
`,{mode:0o755});
 const probe=net.createServer();await new Promise(r=>probe.listen(0,'127.0.0.1',r));const port=probe.address().port;await new Promise(r=>probe.close(r));
 const child=spawn(process.execPath,['--import',preload,'server.js'],{cwd:resolve('.'),env:{...process.env,PORT:String(port),WARPSPEED_SETUP:'off',WARPSPEED_DATA_DIR:data,FIXTURE_DRIVE:external,FIXTURE_REAL_RSYNC:realRsync,FIXTURE_STORAGE_STARTED:started,FIXTURE_STORAGE_RELEASE:release,PATH:bin+':'+process.env.PATH},stdio:['ignore','pipe','pipe']});
 let output='';child.stdout.on('data',b=>output+=b);child.stderr.on('data',b=>output+=b);
 try{
  for(let i=0;i<200&&!output.includes('Warp Speed is ready');i++)await sleep(50);
  assert.match(output,/Warp Speed is ready/);
  const deferred=await fetch(`http://127.0.0.1:${port}/api/commands`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({command:'repair',target:'active'})});
  assert.equal(deferred.status,409);
  assert.match((await deferred.json()).error,/storage.*(?:queued|moving)/i,'new repair work waits for the external move instead of growing internal storage');
  let state;
  for(let i=0;i<400;i++){
   state=await fetch(`http://127.0.0.1:${port}/api/state`).then(r=>r.json());
   if(state.storageMoves?.['fixture/cold']?.phase==='completed'&&state.monitor?.lastTickAt)break;
   await sleep(100);
  }
  assert.equal(state.storageMoves?.['fixture/cold']?.phase,'completed',JSON.stringify({output,events:state.events,moves:state.storageMoves}));
  assert.equal((await lstat(join(base,'fixture/cold'))).isSymbolicLink(),true);
  assert.equal(await readFile(join(workspaces['fixture/cold'],'saved'),'utf8'),'keep me');
  await assert.rejects(lstat(join(workspaces['fixture/cold'],'.ws-tmp/cargo-target')),{code:'ENOENT'},'Cold moves do not copy tagged disposable build output');
  assert.equal(await readFile(join(workspaces['fixture/cold'],'.ws-tmp/saved.patch'),'utf8'),'saved work');
  assert.equal((await lstat(join(base,'fixture/home'))).isSymbolicLink(),false);
  assert.equal(state.settings.projectStorage['fixture/cold'].location,'external');
  assert.equal(state.settings.projectStorage['fixture/active'].location,'external','Active projects also move automatically');
  assert.equal(state.runs.length,0,'no agent starts during a storage transition');
  const activeHome=join(base,'fixture/active'),issue=join(activeHome,'issue-694'),fork=join(dir,'fork.git');
  assert.equal((await lstat(activeHome)).isSymbolicLink(),true);
  await exec('git',['-C',workspaces['fixture/active'],'worktree','add','-b','fix/external-storage',issue]);
  await writeFile(join(issue,'new-fix'),'built on the external drive');
  await exec('git',['-C',issue,'add','new-fix']);
  await exec('git',['-C',issue,'-c','user.name=Fixture','-c','user.email=fixture@example.test','-c','commit.gpgsign=false','-c','core.hooksPath=/dev/null','commit','-qm','External worktree contribution']);
  await exec('git',['init','--bare','-q',fork]);
  await exec('git',['-C',issue,'push',fork,'HEAD:refs/heads/fix/external-storage']);
  assert.equal(await readFile(join(external,'fixture/active/issue-694/new-fix'),'utf8'),'built on the external drive');
  assert.match((await exec('git',['--git-dir',fork,'show','refs/heads/fix/external-storage:new-fix'])).stdout,/built on the external drive/,'the PR branch can be pushed from the external worktree');
  assert.equal(state.storageMoves['fixture/slow'].phase,'verifying','a slow checksum cannot prevent an independent Cold project from freeing space');
  assert.equal((await lstat(join(base,'fixture/slow'))).isSymbolicLink(),false,'slow original stays until verified');
  for(let i=0;i<100&&!await lstat(started).then(()=>true,()=>false);i++)await sleep(50);
  await lstat(started);
  const storage=await fetch(`http://127.0.0.1:${port}/api/storage`).then(r=>r.json());
  assert.equal(storage.moving,true,'the storage API keeps its boolean contract with parallel moves');
  const duplicate=await fetch(`http://127.0.0.1:${port}/api/storage/move`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({projectId:'slow',location:'external'})});
  assert.equal(duplicate.ok,false,'the same project cannot occupy both storage slots');
  await writeFile(release,'continue');
  for(let i=0;i<200;i++){
   state=await fetch(`http://127.0.0.1:${port}/api/state`).then(r=>r.json());
   if(state.storageMoves['fixture/slow'].phase==='completed')break;
   await sleep(50);
  }
  assert.equal(state.storageMoves['fixture/slow'].phase,'completed');
  assert.equal((await lstat(join(base,'fixture/slow'))).isSymbolicLink(),true);
  assert.equal(state.storageMoves['fixture/missing'],undefined,'a deleted checkout cannot starve the remaining move queue');
  assert.ok(state.monitor?.lastTickAt,'freeing space wakes Shepherd without waiting ten minutes');
 }finally{
  await writeFile(release,'continue');
  if(child.exitCode===null&&child.signalCode===null){const ended=once(child,'close');child.kill('SIGTERM');await ended;}
  await rm(dir,{recursive:true,force:true});
 }
});
