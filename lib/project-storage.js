// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import {access,lstat,mkdir,readdir,readFile,realpath,rename,rm,stat,statfs,symlink,writeFile} from 'node:fs/promises';
import {constants} from 'node:fs';
import {join,dirname,resolve,relative} from 'node:path';
import {randomUUID} from 'node:crypto';
import {rebuildCheckouts} from './storage-checkout.js';
import {BRAND} from './brand.js';
import {canonicalRemote,worktreeHome} from './checkouts.js';
import {parseWorktrees} from './worktree-tidy.js';
import {removeOwnedTree} from './remove-tree.js';
import {verifyStorageEntries} from './storage-entries.js';
import {withStorageReadAccess,restoreStorageReadAccess} from './storage-read-access.js';

const exists=p=>lstat(p).then(()=>true,()=>false);
const inside=(p,root)=>p===root||p.startsWith(root+'/');
const marker=`.${BRAND.slug}-volume.json`;
// A drive set up under an earlier name keeps its folder and marker; the marker is read under any former name.
async function readMarker(root){
 for(const name of [marker,...BRAND.former.map(f=>`.${f.slug}-volume.json`)]){
  try{return JSON.parse(await readFile(join(root,name),'utf8'));}catch(e){if(e.code!=='ENOENT')throw e;}
 }
 return null;
}

export async function storageVolumes(volumesDir='/Volumes'){
 const rootDev=(await stat('/')).dev,out=[];
 for(const e of await readdir(volumesDir,{withFileTypes:true}).catch(()=>[])){
  if(!e.isDirectory())continue;
  const path=join(volumesDir,e.name);
  try{if((await stat(path)).dev===rootDev)continue;await access(path,constants.W_OK);const s=await statfs(path);
   out.push({name:e.name,path,freeBytes:Number(s.bavail)*Number(s.bsize),totalBytes:Number(s.blocks)*Number(s.bsize)});
  }catch{}
 }
 return out;
}

// An identity marker prevents a different drive at the same mount path, or a
// missing mount's local directory, from silently taking a project's writes.
export async function configureExternal(volume,volumes){
 volumes||=await storageVolumes();
 if(!volumes.some(v=>v.path===volume))throw new Error('Choose a connected writable external drive.');
 // Re-selecting a previously configured drive must keep its marked tree.
 let root=join(volume,BRAND.name);
 for(const brand of [BRAND,...BRAND.former.slice().reverse()]){
  const path=join(volume,brand.name);
  if(!(await lstat(path).catch(e=>{if(e.code!=='ENOENT')throw e;}))?.isDirectory())continue;
  if(await readMarker(path)){root=path;break;}
 }
 await mkdir(root,{recursive:true});
 if((await lstat(root)).isSymbolicLink())throw Error('Choose a drive with a real Milo folder.');
 let saved=await readMarker(root);
 if(!saved){saved={id:randomUUID()};await writeFile(join(root,marker),JSON.stringify(saved),{flag:'wx'});}
 if(typeof saved.id!=='string'||!saved.id)throw new Error('The external storage identity could not be verified.');
 return {volume,root,id:saved.id};
}

export async function externalStatus(config,{volumes}={}){
 if(!config)return {connected:false,configured:false};
 try{
  if(!(volumes||await storageVolumes()).some(v=>v.path===config.volume))throw Error('The external drive is not mounted.');
  const saved=await readMarker(config.root);
  if(!saved)throw Error('The external storage identity could not be verified.');
  if(saved.id!==config.id)throw Error('A different external drive is mounted here.');
  await access(config.root,constants.W_OK);const s=await statfs(config.root);
  return {configured:true,connected:true,...config,freeBytes:Number(s.bavail)*Number(s.bsize),totalBytes:Number(s.blocks)*Number(s.bsize)};
 }catch(e){return {configured:true,connected:false,...config,error:e.message};}
}

export async function assertExternal(config){const s=await externalStatus(config);if(!s.connected)throw Object.assign(new Error('External project storage is unavailable. Reconnect its drive; Milo keeps the project paused and does not clone it internally.'),{busy:true,storageHold:true});return s;}

// Establish the same stable alias as a verified move, before the first clone.
// Never replace an existing checkout or adopt another project's directory.
export async function prepareExternalHome(home,destination,root){
 const info=async path=>lstat(path).catch(e=>{if(e.code!=='ENOENT')throw e;return null;});
 const current=await info(home);
 if(current&&!current.isSymbolicLink())return null;
 const parent=dirname(destination);
 if(dirname(parent)!==resolve(root)||!inside(destination,root))throw Error('Invalid external project folder.');
 await mkdir(parent).catch(e=>{if(e.code!=='EEXIST')throw e;});
 if(!(await lstat(parent)).isDirectory())throw Error('Invalid external owner folder.');
 if(!current){
  const target=await info(destination);
  if(!target)await mkdir(destination);
  else if(!target.isDirectory()||(await readdir(destination)).length)throw Error('The drive already contains a project at this path. No files were replaced.');
  await mkdir(dirname(home),{recursive:true});
  await symlink(destination,home,'dir').catch(e=>{if(e.code!=='EEXIST')throw e;});
 }
 if(!(await lstat(home)).isSymbolicLink()||!(await lstat(destination)).isDirectory()||await realpath(home)!==await realpath(destination))throw Error('Project storage does not match the configured drive.');
 return {location:'external',home,path:destination};
}

// A failed move may be followed by an explicit workspace change to a fresh
// checkout. Only reconcile the placement. Never retire the old drive's files.
export async function restoredInternalCheckout(move,settings,exec){
 if(move?.phase!=='cancelled'||move.location!=='internal'||!settings.worktreeRoot||!move.home||!move.repo)return null;
 const {repo,home}=move,previous=settings.projectStorage?.[repo],checkout=join(home,'checkout');
 if(previous?.location!=='external'||previous.home!==home||home!==worktreeHome(settings.worktreeRoot,repo)||
    settings.workspaces?.[repo]!==checkout)return null;
 try{
  if(await realpath(checkout)!==checkout||await realpath(join(checkout,'.git'))!==join(checkout,'.git')||
     !(await lstat(join(checkout,'.git'))).isDirectory()||await exists(join(checkout,'.git','objects','info','alternates')))return null;
  const git=async(...args)=>(await exec('git',['-C',checkout,...args],{timeout:5000})).stdout.trim();
  if(canonicalRemote(await git('remote','get-url','origin'))!=='https://github.com/'+repo||
     await git('rev-parse','--show-toplevel')!==checkout)return null;
  const head=await git('rev-parse','--verify','HEAD^{commit}');
  return {repo,home,source:previous.path,destination:home,location:'internal',phase:'completed',
   startedAt:move.startedAt,finishedAt:new Date().toISOString(),restoredHead:head};
 }catch{return null;}
}

async function proof(home,checkout,exec){
 const source=await realpath(home),git=async(path,args)=>(await exec('git',['--no-optional-locks','-C',path,...args],{timeout:120000})).stdout;
 const trees=parseWorktrees(await git(checkout,['worktree','list','--porcelain']));
 const rows=[];
 for(const t of trees){
  if(t.prunable)continue;
  if(t.locked)throw Error('A locked worktree must be unlocked before moving this project.');
  const actual=await realpath(t.path);
  if(!inside(actual,source))throw Error('Organize this project’s folders before moving it to another drive.');
  rows.push({path:relative(source,actual),head:(await git(t.path,['rev-parse','HEAD'])).trim(),status:await git(t.path,['status','--porcelain=v1','-z','--untracked-files=all'])});
 }
 if(!rows.length)throw Error('No Git checkout was verified.');
 return rows;
}
async function verify(home,rows,exec,{relocated=false}={}){
 // Separate worktrees share object stores and the same drive. Two read-only
 // verifications overlap filesystem latency without flooding the volume.
 for(let i=0;i<rows.length;i+=2){
 const results=await Promise.allSettled(rows.slice(i,i+2).map(async row=>{
  const path=join(home,row.path),git=async(args,fast=relocated)=>(await exec('git',['--no-optional-locks',...(fast?['-c','core.checkStat=minimal','-c','core.trustctime=false']:[]),'-C',path,...args],{timeout:120000})).stdout;
  if((await git(['rev-parse','HEAD'])).trim()!==row.head)throw Error('The moved checkout did not preserve its head and working changes.');
  // The full checksum pass already proved file bytes. Device/inode/ctime change
  // during relocation, so they should not force Git to rehash every clean file.
  // Retain ordinary Git's verdict for a saved change with matching size/mtime.
  const args=['status','--porcelain=v1','-z','--untracked-files=all'];let status=await git(args);
  if(status!==row.status&&relocated)status=await git(args,false);
  if(status!==row.status)throw Error('The moved checkout did not preserve its head and working changes.');
 }));
 const failed=results.find(r=>r.status==='rejected');if(failed)throw failed.reason;
 }
}

async function finish(move,{exec,checkpoint}){
 // Git resolves symlinks when creating a linked worktree. Repair links made
 // on the external volume before retiring its physical path on a move back.
 if(move.location==='internal'&&move.proof.length>1){
  const [main,...linked]=move.proof.map(row=>join(move.home,row.path));
  await exec('git',['-C',main,'worktree','repair',...linked],{timeout:120000});
  const base=await realpath(move.home);
  for(const tree of linked){
   const gitdir=(await exec('git',['-C',tree,'rev-parse','--absolute-git-dir'],{timeout:30000})).stdout.trim();
   if(!inside(await realpath(gitdir),base))throw Error('A worktree still depends on the external drive. The original was kept.');
  }
 }
 await verify(move.home,move.proof,exec,{relocated:true});
 move.phase='verified';await checkpoint(move);
 if(move.location==='external')await removeOwnedTree(move.retired,{exec});
 else{
  await rm(move.retired,{force:true});
  if(!move.checkoutRecovery)await removeOwnedTree(move.source,{exec});
 }
 move.phase='completed';move.finishedAt=new Date().toISOString();delete move.error;await checkpoint(move);return move;
}

// Cleanup may have retired a publication or issue worktree after inventory.
// Only drop clean, absent, unregistered scratch trees whose commit still exists.
// Recheck every surviving checkout and resync the private stage before switching.
async function reconcileScratch(move,{exec,checkpoint}){
 const [main,...linked]=move.proof;
 const missing=[];
 for(const row of linked){
  if(row.status!==''||!/^(?:pr-\d+-publish-[a-f0-9]{12}|issue-\d+)$/.test(row.path))continue;
  const present=await lstat(join(move.home,row.path)).catch(e=>{if(e.code!=='ENOENT')throw e;});
  if(!present)missing.push(row);
 }
 if(!missing.length)return;
 const checkout=join(move.home,main.path);
 // The copy path below checks the heads and dirty state again before
 // touching staging. Do not run a second full status scan here.
 const listing=await exec('git',['--no-optional-locks','-C',checkout,'worktree','list','--porcelain'],{timeout:30000});
 const current=parseWorktrees(listing.stdout),source=await realpath(move.home);
 const remaining=move.proof.filter(row=>!missing.includes(row));
 if(current.some(t=>t.locked||missing.some(row=>join(source,row.path)===t.path))||
    current.filter(t=>!t.prunable).length!==remaining.length||
    remaining.some(row=>!current.some(t=>!t.prunable&&join(source,row.path)===t.path&&t.head===row.head)))
  throw Error('Git worktrees changed during the move. The original project was kept.');
 for(const row of missing){
  if(!/^[0-9a-f]{40}$/.test(row.head))throw Error('Missing worktree has no verified commit.');
  await exec('git',['--no-lazy-fetch','-C',checkout,'cat-file','-e',row.head+'^{commit}'],{timeout:30000});
 }
 // An issue checkout may contain ignored files in the staging copy.
 // Before a switch the original is authoritative. Release it for repairs
 // without rsync --delete discarding the last copy of those files.
 if(missing.some(row=>row.path.startsWith('issue-'))){
  const link=(await lstat(move.home)).isSymbolicLink();
  const original=move.location==='external'?!link&&!await exists(move.destination):
   move.location==='internal'&&link&&move.destination===move.home;
  if(!original||source!==move.source||await exists(move.retired))
   throw Error('Cannot confirm the original checkout. The staging copy was preserved.');
  await restoreStorageReadAccess(move);delete move.readPermissions;
  move.phase='cancelled';
  move.error='Issue worktrees retired during the move. The original checkout remains active. The staging copy was preserved.';
  await checkpoint(move);
  return true;
 }
 await verify(move.home,remaining,exec);
 move.proof=remaining;move.phase='copying';
 await checkpoint(move);
 return true;
}

export function movingPath(moves,path){
 return Object.values(moves||{}).some(m=>!['completed','cancelled','queued'].includes(m.phase)&&
  [m.home,m.source,m.stage,m.destination,m.retired].some(root=>root&&(inside(path,root)||inside(root,path))));
}

async function verifyAndSwitch(move,{exec,checkpoint,yieldForReload}){
 await verify(move.home,move.proof,exec);
 // Verification is read-only and already checkpointed. A reload can resume it
 // without rerunning the copy. Never yield during the switch or retirement.
 try{if(await verifyStorageEntries(move.source,move.stage,{yieldForReload})===false)return move;}
 catch(e){move.phase='copying';move.verificationFailed=true;await checkpoint(move);throw e;}
 const comparison=await exec('rsync',['-rlpnc','--no-specials','--out-format=%i %n%L','--',move.source+'/',move.stage+'/'],{timeout:24*3600000,maxBuffer:4*1024*1024});
 // Apple rsync reports intentionally excluded sockets on stdout as well as
 // itemized changes. Only that exact informational line is not a difference.
 const differences=comparison.stdout.split(/\r?\n/).filter(line=>line.trim()&&!/^skipping non-regular file ".*"$/.test(line)).join('\n');
 if(differences.trim()){
  move.phase='copying';move.verificationFailed=true;await checkpoint(move);
  throw Error(`Copy verification found a difference. The original project was kept. ${differences.trim().slice(0,1200)}`);
 }
 await restoreStorageReadAccess(move);delete move.readPermissions;
 move.phase='prepared';await checkpoint(move);
 if(move.location==='external')await rename(move.stage,move.destination);
 await rename(move.home,move.retired);
 if(move.location==='external')await symlink(move.destination,move.home,'dir');else await rename(move.stage,move.home);
 move.phase='switched';await checkpoint(move);
 return finish(move,{exec,checkpoint});
}

async function copyAndVerify(move,{exec,checkpoint,yieldForReload}){
 return withStorageReadAccess(move,{checkpoint},async()=>{
 // Reuse our private staging folder after interruption. A real content mismatch
 // needs checksum-based recopying even when size and timestamps still match.
 await exec('rsync',[move.verificationFailed?'-ac':'-a','--no-specials','--delete','--',move.source+'/',move.stage+'/'],{timeout:24*3600000,maxBuffer:4*1024*1024});
 move.phase='verifying';delete move.verificationFailed;delete move.error;await checkpoint(move);
 return verifyAndSwitch(move,{exec,checkpoint,yieldForReload});
 });
}

// A restart can arrive between either rename. Only switch after every patch
// and Git head was verified, and retain the original external directory.
async function switchCheckouts(move,{exec,checkpoint}){
 if(await exists(move.stage)){
  if(!await exists(move.retired)){
   if(!(await lstat(move.home)).isSymbolicLink()||await realpath(move.home)!==move.source)
    throw Error('The project alias changed during checkout recovery.');
   await rename(move.home,move.retired);
  }
  if(await exists(move.home))throw Error('The internal project path is occupied.');
  await rename(move.stage,move.home);
 }
 if(!await exists(move.retired)||!(await lstat(move.home)).isDirectory())
  throw Error('Cannot verify the internal checkout switch.');
 move.phase='switched';await checkpoint(move);
 return finish(move,{exec,checkpoint});
}

async function tryCheckoutRecovery(move,options){
 if(move.location!=='internal'||!options.fastCheckout||move.readPermissions?.length||
    !['copying','verifying'].includes(move.phase)||await exists(move.retired))return;
 let stage;
 try{stage=await rebuildCheckouts(move,options.exec);}
 catch(e){
  move.checkoutError=String(e.message).split('\n')[0].slice(0,240);
  await options.checkpoint(move);
  return;
 }
 if(!stage)return;
 if(await exists(move.stage))move.previousStage=move.stage;
 move.stage=stage;move.checkoutRecovery=true;move.phase='prepared';
 await options.checkpoint(move);
 return switchCheckouts(move,options);
}

// Stable internal aliases preserve worktree gitdirs and saved run paths. The old
// copy is kept until checksum comparison and Git verification both succeed.
export async function moveProjectStorage({repo,home,checkout,destination,location,exec,checkpoint=async()=>{},yieldForReload,fastCheckout=false}){
 home=resolve(home);const source=await realpath(home),id=randomUUID();
 if(location==='external'&&(await lstat(home)).isSymbolicLink())throw Error('This project is already external.');
 if(location==='internal'&&source===home)throw Error('This project is already internal.');
 if(location==='external'&&await exists(destination))throw Error('The destination already contains this project. No files were replaced.');
 const move={id,repo,home,source,destination:location==='internal'?home:resolve(destination),location,stage:(location==='internal'?home:resolve(destination))+`.moving-${id}`,retired:home+`.previous-${id}`,phase:'copying',startedAt:new Date().toISOString(),proof:await proof(home,checkout,exec)};
 await checkpoint(move);
 const rebuilt=await tryCheckoutRecovery(move,{exec,checkpoint,fastCheckout});
 if(rebuilt)return rebuilt;
 try{
  await mkdir(dirname(move.stage),{recursive:true});await mkdir(move.stage);
  const usage=await withStorageReadAccess(move,{checkpoint},()=>exec('du',['-sk',source],{timeout:600000}));
  const bytes=Number(usage.stdout.split(/\s/)[0])*1024;
  const capacity=await statfs(move.stage);
  if(!Number.isFinite(bytes)||Number(capacity.bavail)*Number(capacity.bsize)<bytes+20*2**30)throw Error('The destination needs room for the project plus a 20 GiB reserve.');
  // Unix sockets and FIFOs belong to processes and cannot be relocated. In
  // particular old agent sockets exceed sockaddr_un's path limit in staging.
  return await copyAndVerify(move,{exec,checkpoint,yieldForReload});
 }catch(error){
  // If switching was interrupted, startup recovery uses this durable record. A
  // failed copy never removes the original, including ignored or unpublished files.
  move.error=String(error.message||error);await checkpoint(move);throw error;
 }
}

export async function recoverStorageMove(move,{exec,checkpoint=async()=>{},yieldForReload,fastCheckout=false}){
 if(['completed','cancelled'].includes(move.phase))return move;
 delete move.error;delete move.failedAt;await checkpoint(move);
 if(move.checkoutRecovery&&move.phase==='prepared')return switchCheckouts(move,{exec,checkpoint});
 const rebuilt=await tryCheckoutRecovery(move,{exec,checkpoint,fastCheckout});
 if(rebuilt)return rebuilt;
 if(['switched','verified'].includes(move.phase))return finish(move,{exec,checkpoint});
 if(await exists(move.retired)&&await exists(move.home))return finish(move,{exec,checkpoint});
 const reconciled=['copying','verifying'].includes(move.phase)&&await exists(move.stage)&&await exists(move.home)&&
  await reconcileScratch(move,{exec,checkpoint});
 if(move.phase==='cancelled')return move;
 if(move.phase==='verifying'&&await exists(move.stage))return withStorageReadAccess(move,{checkpoint},()=>verifyAndSwitch(move,{exec,checkpoint,yieldForReload}));
 if(move.phase==='copying'&&await exists(move.stage)&&await exists(move.home)&&(move.location==='internal'||!await exists(move.destination))){
  if(!reconciled)await verify(move.home,move.proof,exec);
  return copyAndVerify(move,{exec,checkpoint,yieldForReload});
 }
 if(await exists(move.retired)&&!await exists(move.home))await rename(move.retired,move.home);
 // No alias was committed, so retain the original and discard only our staging copy.
 if(await exists(move.home)){
  await removeOwnedTree(move.stage,{exec});
  if(move.location==='external')await removeOwnedTree(move.destination,{exec});
  move.phase='cancelled';await checkpoint(move);return move;
 }
 throw Error('Project storage recovery needs its original or verified copy.');
}
