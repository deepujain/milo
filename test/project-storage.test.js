// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {chmod,mkdtemp,mkdir,writeFile,readFile,lstat,rm,stat,symlink,utimes} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import net from 'node:net';
import {resolveCheckout} from '../lib/checkouts.js';
import {projectDisk} from '../public/project-priority.js';
import {realpath} from 'node:fs/promises';
import {restoredInternalCheckout,movingPath,prepareExternalHome,configureExternal,externalStatus,moveProjectStorage,recoverStorageMove} from '../lib/project-storage.js';
const exec=promisify(execFile);

test('where a project is stored never limits how many agents work on it',async()=>{
 const server=await readFile(new URL('../server.js',import.meta.url),'utf8'),slot=/function assertAgentSlot\([^)]*\)\{[\s\S]*?\n\}/.exec(server)[0];
 assert.doesNotMatch(slot,/external/i);
 assert.match(slot,/!rsiWorker&&workerCount\(\)>=maxAgents\(\)/);
});
async function fixture(){
 const dir=await mkdtemp(join(tmpdir(),'ws-storage-')),home=join(dir,'internal','owner','repo'),checkout=join(home,'checkout'),destination=join(dir,'external','owner','repo');
 await mkdir(checkout,{recursive:true});
 const git=args=>exec('git',['-C',checkout,...args]);
 await git(['init','--quiet']);await writeFile(join(checkout,'file'),'original\n');await git(['add','file']);
 await git(['-c','user.name=Fixture','-c','user.email=fixture@example.test','-c','commit.gpgsign=false','commit','-qm','fixture']);
 const tree=join(home,'pr-7');await git(['worktree','add','--quiet','--detach',tree]);
 await writeFile(join(tree,'file'),'uncommitted\n');await writeFile(join(tree,'.gitignore'),'cache/\n');await mkdir(join(tree,'cache'));await writeFile(join(tree,'cache','saved'),'ignored build');
 return {dir,home,checkout,destination,tree,options:{repo:'owner/repo',home,checkout,destination,exec}};
}

test('a cancelled internal move only adopts an explicitly selected standalone clone of the right project',async t=>{
 const f=await fixture();t.after(()=>rm(f.dir,{recursive:true,force:true}));
 const home=await realpath(f.home),repo='owner/repo',checkout=join(home,'checkout');
 const move={phase:'cancelled',location:'internal',repo,home};
 const settings={worktreeRoot:join(home,'../..'),projectStorage:{[repo]:{home,path:f.destination,location:'external'}},workspaces:{[repo]:checkout}};
 const check=()=>restoredInternalCheckout(move,settings,exec);
 await exec('git',['-C',checkout,'remote','add','origin','https://github.com/other/repo.git']);
 assert.equal(await check(),null);
 await exec('git',['-C',checkout,'remote','set-url','origin','git@github.com:owner/repo.git']);
 const result=await check();
 assert.equal(result.phase,'completed');assert.equal(result.source,f.destination);
 settings.workspaces[repo]=join(f.destination,'checkout');
 assert.equal(await check(),null);
 settings.workspaces[repo]=checkout;
 await writeFile(join(checkout,'.git','objects','info','alternates'),f.destination);
 assert.equal(await check(),null);
});

test('external moves preserve dirty worktrees, ignored files and existing paths, and can move back',async()=>{
 const f=await fixture();try{
  const moved=await moveProjectStorage({...f.options,location:'external'});
  assert.equal(moved.phase,'completed');assert.equal((await lstat(f.home)).isSymbolicLink(),true);
  assert.equal(await readFile(join(f.tree,'file'),'utf8'),'uncommitted\n');
  assert.equal(await readFile(join(f.tree,'cache','saved'),'utf8'),'ignored build');
  assert.match((await exec('git',['-C',f.tree,'status','--porcelain'])).stdout,/M file/);
  await assert.rejects(stat(moved.retired),{code:'ENOENT'});
  await moveProjectStorage({...f.options,location:'internal'});
  assert.equal((await lstat(f.home)).isSymbolicLink(),false);
  assert.equal(await readFile(join(f.tree,'cache','saved'),'utf8'),'ignored build');
  await assert.rejects(stat(f.destination),{code:'ENOENT'});
 }finally{await rm(f.dir,{recursive:true,force:true});}
});

test('retired issue worktrees release the original checkout without losing staged files',async t=>{
 const f=await fixture();t.after(()=>rm(f.dir,{recursive:true,force:true}));
 const issue=join(f.home,'issue-123');
 const git=args=>exec('git',['-C',f.checkout,...args]);
 await git(['worktree','add','--quiet','--detach',issue,'HEAD']);
 const move=await moveProjectStorage({...f.options,location:'external',yieldForReload:()=>true});
 await git(['worktree','remove',issue]);
 const unsafe=structuredClone(move);
 unsafe.proof.find(r=>r.path==='issue-123').status=' M work';
 await assert.rejects(recoverStorageMove(unsafe,{exec}));
 assert.equal(unsafe.phase,'verifying');
 await assert.rejects(recoverStorageMove({...move,source:f.destination},{exec}),/original checkout/);
 await recoverStorageMove(move,{exec});
 assert.equal(move.phase,'cancelled');
 assert.equal(movingPath([move],f.home),false);
 assert.equal(await readFile(join(move.stage,'issue-123/file'),'utf8'),'original\n');
 assert.equal(await readFile(join(f.tree,'file'),'utf8'),'uncommitted\n');
});

test('verification yields before switching and recovery handles a retired clean publication tree',async t=>{
 const f=await fixture();t.after(()=>rm(f.dir,{recursive:true,force:true}));
 const scratch=join(f.home,'pr-7-publish-abcdefabcdef');
 const git=args=>exec('git',['-C',f.checkout,...args]);
 await git(['worktree','add','--quiet','--detach',scratch,'HEAD']);
 const move=await moveProjectStorage({...f.options,location:'external',yieldForReload:()=>true});
 assert.equal(move.phase,'verifying');
 assert.equal((await lstat(f.home)).isSymbolicLink(),false);
 assert.equal(movingPath([move],scratch),true);
 assert.equal(movingPath([move],f.home+'-other'),false);
 assert.equal(movingPath([move],move.stage),true);
 await git(['worktree','remove',scratch]);
 const dirty=structuredClone(move);
 dirty.proof.find(r=>r.path.startsWith('pr-7-publish-')).status=' M saved';
 await assert.rejects(recoverStorageMove(dirty,{exec}));
 assert.equal(dirty.phase,'verifying');
 assert.equal((await lstat(f.home)).isSymbolicLink(),false);
 const seen=[];
 await recoverStorageMove(move,{exec,checkpoint:async m=>seen.push(m.phase)});
 assert.ok(seen.includes('copying'));
 assert.equal(move.phase,'completed');
 assert.equal(movingPath([move],scratch),false);
 assert.equal(await readFile(join(f.tree,'file'),'utf8'),'uncommitted\n');
 assert.equal(await readFile(join(f.tree,'cache/saved'),'utf8'),'ignored build');
});

test('an interrupted alias switch recovers from its checkpoint before deleting the original',async()=>{
 const f=await fixture();let receipt,cut=false;try{
  await assert.rejects(moveProjectStorage({...f.options,location:'external',checkpoint:async m=>{receipt=structuredClone(m);if(m.phase==='switched'&&!cut){cut=true;throw Error('simulated interruption');}}}),/simulated interruption/);
  assert.equal((await stat(receipt.retired)).isDirectory(),true,'original remains until verification');
  await recoverStorageMove(receipt,{exec});assert.equal(receipt.phase,'completed');
  assert.equal(await readFile(join(f.tree,'file'),'utf8'),'uncommitted\n');
  await assert.rejects(stat(receipt.retired),{code:'ENOENT'});
 }finally{await rm(f.dir,{recursive:true,force:true});}
});

test('interrupted verification resumes the saved copy instead of deleting and recopying it',async()=>{
 const f=await fixture();let receipt,cut=false,copies=0;
 const tracked=async(c,a,o)=>{if(c==='rsync'&&a.includes('-a'))copies++;return exec(c,a,o);};
 try{
  await assert.rejects(moveProjectStorage({...f.options,exec:tracked,location:'external',checkpoint:async m=>{receipt=structuredClone(m);if(m.phase==='verifying'&&!cut){cut=true;throw Error('interrupted verification');}}}),/interrupted verification/);
  assert.equal(receipt.phase,'verifying');assert.equal((await lstat(f.home)).isSymbolicLink(),false);
  assert.equal(await readFile(join(receipt.stage,'pr-7/cache/saved'),'utf8'),'ignored build');
  await recoverStorageMove(receipt,{exec:tracked});
  assert.equal(receipt.phase,'completed');assert.equal(copies,1);
  assert.equal((await lstat(f.home)).isSymbolicLink(),true);
  assert.equal(await readFile(join(f.tree,'file'),'utf8'),'uncommitted\n');
 }finally{await rm(f.dir,{recursive:true,force:true});}
});

test('relocation verification preserves dirty files even when size and mtime match the index',async()=>{
 const f=await fixture();try{
  await exec('git',['-C',f.tree,'checkout','--','file']);const file=join(f.tree,'file'),before=await stat(file);
  await writeFile(file,'modified\n');await utimes(file,before.atime,before.mtime);
  assert.match((await exec('git',['-C',f.tree,'status','--porcelain'])).stdout,/M file/);
  const moved=await moveProjectStorage({...f.options,location:'external'});
  assert.equal(moved.phase,'completed');assert.equal(await readFile(file,'utf8'),'modified\n');
  assert.match((await exec('git',['-C',f.tree,'status','--porcelain'])).stdout,/M file/);
 }finally{await rm(f.dir,{recursive:true,force:true});}
});

test('moves preserve ordinary socket-named files while leaving runtime Unix sockets behind',async()=>{
 const f=await fixture(),alias=await mkdtemp('/tmp/ws-socket-'),socket=net.createServer();
 try{
  const link=join(alias,'cache');await symlink(join(f.tree,'cache'),link);
  await new Promise((ok,no)=>{socket.once('error',no);socket.listen(join(link,'runtime.sock'),ok);});
  await writeFile(join(f.tree,'cache','saved.sock'),'ordinary saved file');
  const moved=await moveProjectStorage({...f.options,location:'external'});
  assert.equal(moved.phase,'completed');
  await assert.rejects(lstat(join(f.tree,'cache','runtime.sock')),{code:'ENOENT'});
  assert.equal(await readFile(join(f.tree,'cache','saved.sock'),'utf8'),'ordinary saved file');
  await assert.rejects(stat(moved.retired),{code:'ENOENT'});
 }finally{
  await new Promise(ok=>socket.close(ok));await rm(alias,{recursive:true,force:true});await rm(f.dir,{recursive:true,force:true});
 }
});

test('a failed checksum keeps the source until recovery repairs and verifies its staging copy',async()=>{
 const f=await fixture();let receipt;try{
  const changed=async(c,a,o)=>c==='rsync'&&a.includes('-rlpnc')?{stdout:'different file'}:exec(c,a,o);
  await assert.rejects(moveProjectStorage({...f.options,location:'external',exec:changed,checkpoint:async m=>{receipt=structuredClone(m);}}),/Copy verification/);
  assert.equal((await lstat(f.home)).isSymbolicLink(),false);assert.equal(await readFile(join(f.tree,'file'),'utf8'),'uncommitted\n');
  await recoverStorageMove(receipt,{exec});assert.equal(receipt.phase,'completed');
  await assert.rejects(stat(receipt.stage),{code:'ENOENT'});
 }finally{await rm(f.dir,{recursive:true,force:true});}
});

test('verified moves free read-only cache copies without changing the live cache or following symlinks',async()=>{
 const f=await fixture(),cache='pr-7/cache/readonly',outside=join(f.dir,'outside');let receipt;
 const unlock=async root=>{await chmod(join(root,cache),0o700).catch(()=>{});};
 try{
  await mkdir(join(f.home,cache));await writeFile(join(f.home,cache,'module'),'cached module');
  await chmod(join(f.home,cache,'module'),0o444);await chmod(join(f.home,cache),0o555);
  await mkdir(outside);await writeFile(join(outside,'saved'),'unrelated');await chmod(outside,0o555);
  await symlink(outside,join(f.tree,'cache','outside'));
  const moved=await moveProjectStorage({...f.options,location:'external',checkpoint:async m=>{receipt=structuredClone(m);}});
  assert.equal(moved.phase,'completed');await assert.rejects(stat(moved.retired),{code:'ENOENT'});
  assert.equal((await stat(join(f.home,cache))).mode&0o777,0o555,'live cache permissions are preserved');
  assert.equal(await readFile(join(f.home,cache,'module'),'utf8'),'cached module');
  assert.equal((await stat(outside)).mode&0o777,0o555,'cleanup did not follow a symlink to another directory');
  assert.equal(await readFile(join(outside,'saved'),'utf8'),'unrelated');
  const back=await moveProjectStorage({...f.options,location:'internal'});
  assert.equal(back.phase,'completed');await assert.rejects(stat(f.destination),{code:'ENOENT'});
  assert.equal((await stat(join(f.home,cache))).mode&0o777,0o555);
 }finally{
  for(const root of [f.home,f.destination,receipt?.retired].filter(Boolean))await unlock(root);
  await chmod(outside,0o700).catch(()=>{});await rm(f.dir,{recursive:true,force:true});
 }
});

test('failed-copy recovery repairs read-only staging fixtures and preserves saved files',async()=>{
 const f=await fixture(),cache='pr-7/cache/readonly';let receipt;
 try{
  await mkdir(join(f.home,cache));await writeFile(join(f.home,cache,'saved'),'source');await chmod(join(f.home,cache),0o500);
  const changed=async(c,a,o)=>c==='rsync'&&a.includes('-rlpnc')?{stdout:'>fcs....... pr-7/changed-file\n'}:exec(c,a,o);
  await assert.rejects(moveProjectStorage({...f.options,location:'external',exec:changed,checkpoint:async m=>{receipt=structuredClone(m);}}),/Copy verification/);
  assert.match(receipt.error,/pr-7\/changed-file/,'retain the paths needed to diagnose a checksum mismatch');
  await recoverStorageMove(receipt,{exec});assert.equal(receipt.phase,'completed');
  await assert.rejects(stat(receipt.stage),{code:'ENOENT'});
  assert.equal((await lstat(f.home)).isSymbolicLink(),true);
  assert.equal((await stat(join(f.home,cache))).mode&0o777,0o500);
  assert.equal(await readFile(join(f.home,cache,'saved'),'utf8'),'source');
 }finally{
  await chmod(join(f.home,cache),0o700).catch(()=>{});
  if(receipt?.stage)await chmod(join(receipt.stage,cache),0o700).catch(()=>{});
  await rm(f.dir,{recursive:true,force:true});
 }
});

test('an interrupted copy reuses staged files and refills missing files before switching',async()=>{
 const f=await fixture();let receipt,cut=false,inode;
 try{
  const interrupted=async(c,a,o)=>{const result=await exec(c,a,o);if(c==='rsync'&&a.includes('-a')&&!cut){cut=true;const stage=a.at(-1);inode=(await stat(join(stage,'pr-7/cache/saved'))).ino;await rm(join(stage,'pr-7/file'));await writeFile(join(stage,'.abandoned-partial'),'interrupted temporary file');throw Error('copy interrupted');}return result;};
  await assert.rejects(moveProjectStorage({...f.options,location:'external',exec:interrupted,checkpoint:async m=>{receipt=structuredClone(m);}}),/copy interrupted/);
  assert.equal(receipt.phase,'copying');assert.equal((await lstat(f.home)).isSymbolicLink(),false);
  await recoverStorageMove(receipt,{exec});assert.equal(receipt.phase,'completed');
  assert.equal((await stat(join(f.tree,'cache/saved'))).ino,inode);
  await assert.rejects(stat(join(f.home,'.abandoned-partial')),{code:'ENOENT'});
  assert.equal(await readFile(join(f.tree,'file'),'utf8'),'uncommitted\n');
 }finally{await rm(f.dir,{recursive:true,force:true});}
});

test('recovery repairs same-size same-time corruption using checksums before freeing the original',async()=>{
 const f=await fixture();let receipt,cut=false;
 try{
  const corrupt=async(c,a,o)=>{const result=await exec(c,a,o);if(c==='rsync'&&a.includes('-a')&&!cut){cut=true;const file=join(a.at(-1),'pr-7/file'),before=await stat(file);await writeFile(file,'xxxxxxxxxxx\n');await utimes(file,before.atime,before.mtime);}return result;};
  await assert.rejects(moveProjectStorage({...f.options,location:'external',exec:corrupt,checkpoint:async m=>{receipt=structuredClone(m);}}),/Copy verification/);
  assert.equal(receipt.verificationFailed,true);assert.equal((await lstat(f.home)).isSymbolicLink(),false);
  await recoverStorageMove(receipt,{exec});assert.equal(receipt.phase,'completed');
  assert.equal(await readFile(join(f.tree,'file'),'utf8'),'uncommitted\n');
 }finally{await rm(f.dir,{recursive:true,force:true});}
});

test('drive identity distinguishes a disconnected or replaced volume and keeps backups outside its folder',async()=>{
 const volume=await mkdtemp(join(tmpdir(),'ws-drive-')),volumes=[{path:volume}];try{
  await writeFile(join(volume,'backup'),'kept');const config=await configureExternal(volume,volumes);
  assert.equal((await externalStatus(config,{volumes})).connected,true);
  assert.equal((await externalStatus(config,{volumes:[]})).connected,false);
  await writeFile(join(config.root,'.milo-volume.json'),JSON.stringify({id:'another-drive'}));
  assert.equal((await externalStatus(config,{volumes})).connected,false);
  assert.equal(await readFile(join(volume,'backup'),'utf8'),'kept');
 }finally{await rm(volume,{recursive:true,force:true});}
});

test('a drive set up under an earlier name is still recognized after a rename',async()=>{
 const volume=await mkdtemp(join(tmpdir(),'ws-drive-')),volumes=[{path:volume}],root=join(volume,'Old');try{
  await mkdir(root);await writeFile(join(root,`.${'warp'+'speed'}-volume.json`),JSON.stringify({id:'drive-1'}));
  assert.equal((await externalStatus({volume,root,id:'drive-1'},{volumes})).connected,true);
  assert.equal((await externalStatus({volume,root,id:'drive-2'},{volumes})).connected,false);
 }finally{await rm(volume,{recursive:true,force:true});}
});

test('unreadable test fixtures move with their bytes and original permissions intact',async()=>{
 const f=await fixture(),locked=join(f.tree,'cache','locked.md'),outside=join(f.dir,'outside');
 try{
  await writeFile(locked,'fixture contents');await chmod(locked,0);
  await writeFile(outside,'outside contents');await chmod(outside,0);
  await symlink(outside,join(f.tree,'cache','outside-link'));
  const move=await moveProjectStorage({...f.options,location:'external'});
  assert.equal(move.phase,'completed');
  assert.equal((await stat(locked)).mode&0o777,0,'the moved fixture remains deliberately unreadable');
  assert.equal((await stat(outside)).mode&0o777,0,'permission recovery never follows a symlink');
  await chmod(locked,0o600);assert.equal(await readFile(locked,'utf8'),'fixture contents');
 }finally{await chmod(outside,0o600).catch(()=>{});await rm(f.dir,{recursive:true,force:true});}
});

test('permission recovery restores source permissions after interruption and resumes from its journal',async()=>{
 const f=await fixture(),folder=join(f.tree,'cache','locked'),file=join(folder,'saved');let receipt,cut=false;
 try{
  await mkdir(folder);await writeFile(file,'keep me');await chmod(file,0);await chmod(folder,0o100);
  await assert.rejects(moveProjectStorage({...f.options,location:'external',checkpoint:async move=>{
   receipt=structuredClone(move);if(move.phase==='verifying'&&!cut){cut=true;throw Error('verification interrupted');}
  }}),/verification interrupted/);
  assert.equal((await stat(folder)).mode&0o777,0o100);
  assert.equal((await stat(file)).mode&0o777,0);
  await recoverStorageMove(receipt,{exec});
  assert.equal(receipt.phase,'completed');assert.equal((await stat(folder)).mode&0o777,0o100);
  assert.equal((await stat(file)).mode&0o777,0);
  await chmod(folder,0o700);await chmod(file,0o600);assert.equal(await readFile(file,'utf8'),'keep me');
 }finally{
  for(const root of [f.home,f.destination,receipt?.stage,receipt?.retired].filter(Boolean))await chmod(join(root,'pr-7/cache/locked'),0o700).catch(()=>{});
  await rm(f.dir,{recursive:true,force:true});
 }
});

test('new projects clone directly on the drive and internal choices and Core branches stay local',async t=>{
 const dir=await realpath(await mkdtemp(join(tmpdir(),'ws-first-home-')));
 t.after(()=>rm(dir,{recursive:true,force:true}));
 const drive=join(dir,'external'),base=join(dir,'local'),repo='apache/iceberg',p={repo,id:'ice'},home=join(base,repo),destination=join(drive,repo);
 const settings={externalStorage:{root:drive,autoCold:false}},state={projects:[p],settings};
 assert.equal(projectDisk(p,state),'external');
 settings.projectDisks={[repo]:'internal'};assert.equal(projectDisk(p,state),'internal');
 delete settings.projectDisks;settings.quotaProtection={priorityProjects:['core']};
 state.projects.push({id:'core',repo});assert.equal(projectDisk(p,state),'internal');
 state.projects.pop();settings.workspaces={[repo]:'/existing'};assert.equal(projectDisk(p,state),'internal');
 await mkdir(drive);await mkdir(join(dir,'checkouts','apache--iceberg'),{recursive:true});
 const placement=await prepareExternalHome(home,destination,drive);
 assert.equal(placement.location,'external');
 assert.deepEqual(await prepareExternalHome(home,destination,drive),placement);
 const clone=await resolveCheckout({repo,worktrees:base,managedOnly:true,dataDir:dir,exec:async(cmd,args)=>{
  if(cmd==='gh'){await mkdir(args[3]);return {stdout:''};}
  return {stdout:'https://github.com/apache/iceberg'};
 }});
 assert.equal(clone.directory,join(destination,'checkout'));
 assert.equal(await realpath(home),destination);
 await assert.rejects(prepareExternalHome(join(dir,'another'),destination,drive),/already contains/);
 await mkdir(join(dir,'existing'));assert.equal(await prepareExternalHome(join(dir,'existing'),destination,drive),null);
});

test('moving back also repairs worktrees originally created on the physical external path',async t=>{
 const f=await fixture();t.after(()=>rm(f.dir,{recursive:true,force:true}));
 await moveProjectStorage({...f.options,location:'external'});
 const tree=join(f.destination,'issue-8');
 await exec('git',['-C',join(f.destination,'checkout'),'worktree','add','--quiet','--detach',tree]);
 await moveProjectStorage({...f.options,location:'internal'});
 await exec('git',['-C',join(f.home,'issue-8'),'status','--porcelain']);
});

test('reselecting a marked drive after a display rename reuses its existing project root',async t=>{
 const {BRAND}=await import('../lib/brand.js');
 const volume=await mkdtemp(join(tmpdir(),'ws-rename-')),former=BRAND.former.at(-1);
 t.after(()=>rm(volume,{recursive:true,force:true}));
 const root=join(volume,former.name);
 await mkdir(root);
 await writeFile(join(root,'.'+former.slug+'-volume.json'),JSON.stringify({id:'original'}));
 assert.deepEqual(await configureExternal(volume,[{path:volume}]),{volume,root,id:'original'});
 await assert.rejects(lstat(join(volume,BRAND.name)),{code:'ENOENT'});
});

test('SSD recovery replaces an interrupted copy with independent Git checkouts and exact patches',async t=>{
 const f=await fixture();t.after(()=>rm(f.dir,{recursive:true,force:true}));
 const git=async(path,...args)=>(await exec('git',['-C',path,...args])).stdout;
 await git(f.checkout,'remote','add','origin','https://github.com/owner/repo.git');
 const issue=join(f.home,'issue-42-2');
 await git(f.checkout,'worktree','add','-b','new-issue',issue);
 await writeFile(join(issue,'binary'),Buffer.from([0,1,255]));
 await git(issue,'add','binary');
 await git(issue,'-c','user.name=Fixture','-c','user.email=fixture@example.test','-c','commit.gpgsign=false','commit','-qm','local');
 const head=await git(issue,'rev-parse','HEAD');
 await writeFile(join(issue,'binary'),Buffer.from([1,0,255,44]));await git(issue,'add','binary');
 const index=await git(issue,'write-tree');
 await writeFile(join(issue,'binary'),Buffer.from([1,0,3]));
 await writeFile(join(issue,'extra'),'untracked');
 await moveProjectStorage({...f.options,location:'external'});
 let receipt;
 await assert.rejects(moveProjectStorage({...f.options,location:'internal',checkpoint:async m=>{
  receipt=structuredClone(m);throw Error('restart during copy');
 }}),/restart during copy/);
 await assert.rejects(recoverStorageMove(receipt,{exec,fastCheckout:true,checkpoint:async m=>{
  if(m.checkoutError)throw Error(m.checkoutError);if(m.phase==='prepared')throw Error('restart before switch');
 }}),/restart before switch/);
 assert.equal(receipt.checkoutRecovery,true,receipt.checkoutError);
 await recoverStorageMove(receipt,{exec,fastCheckout:true});
 assert.equal(receipt.phase,'completed');
 assert.equal(await git(issue,'rev-parse','HEAD'),head);
 assert.equal(await git(issue,'write-tree'),index);
 assert.deepEqual(await readFile(join(issue,'binary')),Buffer.from([1,0,3]));
 assert.equal(await readFile(join(issue,'extra'),'utf8'),'untracked');
 assert.equal(await readFile(join(f.tree,'file'),'utf8'),'uncommitted\n');
 assert.equal(await readFile(join(f.destination,'pr-7/cache/saved'),'utf8'),'ignored build');
 await assert.rejects(stat(join(f.tree,'cache','saved')),{code:'ENOENT'});
 assert.ok((await git(issue,'rev-parse','--absolute-git-dir')).trim().startsWith(await realpath(f.home)));
});
