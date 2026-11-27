import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,readFile,lstat,rm,stat} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {configureExternal,externalStatus,moveProjectStorage,recoverStorageMove} from '../lib/project-storage.js';
const exec=promisify(execFile);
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

test('an interrupted alias switch recovers from its checkpoint before deleting the original',async()=>{
 const f=await fixture();let receipt,cut=false;try{
  await assert.rejects(moveProjectStorage({...f.options,location:'external',checkpoint:async m=>{receipt=structuredClone(m);if(m.phase==='switched'&&!cut){cut=true;throw Error('simulated interruption');}}}),/simulated interruption/);
  assert.equal((await stat(receipt.retired)).isDirectory(),true,'original remains until verification');
  await recoverStorageMove(receipt,{exec});assert.equal(receipt.phase,'completed');
  assert.equal(await readFile(join(f.tree,'file'),'utf8'),'uncommitted\n');
  await assert.rejects(stat(receipt.retired),{code:'ENOENT'});
 }finally{await rm(f.dir,{recursive:true,force:true});}
});

test('a failed checksum never frees the source; recovery removes only the staging copy',async()=>{
 const f=await fixture();let receipt;try{
  const changed=async(c,a,o)=>c==='rsync'&&a.includes('-rlpnc')?{stdout:'different file'}:exec(c,a,o);
  await assert.rejects(moveProjectStorage({...f.options,location:'external',exec:changed,checkpoint:async m=>{receipt=structuredClone(m);}}),/Copy verification/);
  assert.equal((await lstat(f.home)).isSymbolicLink(),false);assert.equal(await readFile(join(f.tree,'file'),'utf8'),'uncommitted\n');
  await recoverStorageMove(receipt,{exec});assert.equal(receipt.phase,'cancelled');
  await assert.rejects(stat(receipt.stage),{code:'ENOENT'});
 }finally{await rm(f.dir,{recursive:true,force:true});}
});

test('drive identity distinguishes a disconnected or replaced volume and keeps backups outside its folder',async()=>{
 const volume=await mkdtemp(join(tmpdir(),'ws-drive-')),volumes=[{path:volume}];try{
  await writeFile(join(volume,'backup'),'kept');const config=await configureExternal(volume,volumes);
  assert.equal((await externalStatus(config,{volumes})).connected,true);
  assert.equal((await externalStatus(config,{volumes:[]})).connected,false);
  await writeFile(join(config.root,'.warpspeed-volume.json'),JSON.stringify({id:'another-drive'}));
  assert.equal((await externalStatus(config,{volumes})).connected,false);
  assert.equal(await readFile(join(volume,'backup'),'utf8'),'kept');
 }finally{await rm(volume,{recursive:true,force:true});}
});
