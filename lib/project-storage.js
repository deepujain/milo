import {access,lstat,mkdir,readdir,readFile,realpath,rename,rm,stat,statfs,symlink,writeFile} from 'node:fs/promises';
import {constants} from 'node:fs';
import {join,dirname,resolve,relative} from 'node:path';
import {randomUUID} from 'node:crypto';
import {parseWorktrees} from './worktree-tidy.js';
import {removeOwnedTree} from './remove-tree.js';
import {verifyStorageEntries} from './storage-entries.js';
import {withStorageReadAccess,restoreStorageReadAccess} from './storage-read-access.js';

const exists=p=>lstat(p).then(()=>true,()=>false);
const inside=(p,root)=>p===root||p.startsWith(root+'/');
const marker='.warpspeed-volume.json';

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
 const root=join(volume,'WarpSpeed');await mkdir(root,{recursive:true});
 if((await lstat(root)).isSymbolicLink())throw Error('Choose a drive with a real WarpSpeed folder.');
 let saved;
 try{saved=JSON.parse(await readFile(join(root,marker),'utf8'));}catch(e){if(e.code!=='ENOENT')throw e;}
 if(!saved){saved={id:randomUUID()};await writeFile(join(root,marker),JSON.stringify(saved),{flag:'wx'});}
 if(typeof saved.id!=='string'||!saved.id)throw new Error('The external storage identity could not be verified.');
 return {volume,root,id:saved.id};
}

export async function externalStatus(config,{volumes}={}){
 if(!config)return {connected:false,configured:false};
 try{
  if(!(volumes||await storageVolumes()).some(v=>v.path===config.volume))throw Error('The external drive is not mounted.');
  const saved=JSON.parse(await readFile(join(config.root,marker),'utf8'));
  if(saved.id!==config.id)throw Error('A different external drive is mounted here.');
  await access(config.root,constants.W_OK);const s=await statfs(config.root);
  return {configured:true,connected:true,...config,freeBytes:Number(s.bavail)*Number(s.bsize),totalBytes:Number(s.blocks)*Number(s.bsize)};
 }catch(e){return {configured:true,connected:false,...config,error:e.message};}
}

// Every external project shares one USB drive; more writers than this starve each other's git until its commands time out.
export const EXTERNAL_WRITERS=3;
export function externalWritersFull({repos=[],runs=[],live=new Set(),storage={},limit=EXTERNAL_WRITERS}){
 const external=repo=>storage[String(repo).toLowerCase()]?.location==='external';
 if(!repos.some(external))return '';
 const writers=runs.filter(r=>live.has(r.id)&&!r.readOnly&&(r.scope||[]).some(external)).length;
 return writers>=limit?`${limit} agents are already working on the external drive. Start this when one finishes.`:'';
}

export async function assertExternal(config){const s=await externalStatus(config);if(!s.connected)throw Object.assign(new Error('External project storage is unavailable. Reconnect its drive; Warp Speed keeps the project paused and does not clone it internally.'),{busy:true,storageHold:true});return s;}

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
 await verify(move.home,move.proof,exec,{relocated:true});
 move.phase='verified';await checkpoint(move);
 if(move.location==='external')await removeOwnedTree(move.retired,{exec});
 else{await rm(move.retired,{force:true});await removeOwnedTree(move.source,{exec});}
 move.phase='completed';move.finishedAt=new Date().toISOString();delete move.error;await checkpoint(move);return move;
}

async function verifyAndSwitch(move,{exec,checkpoint}){
 await verify(move.home,move.proof,exec);
 try{await verifyStorageEntries(move.source,move.stage);}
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

async function copyAndVerify(move,{exec,checkpoint}){
 return withStorageReadAccess(move,{checkpoint},async()=>{
 // Reuse our private staging folder after interruption. A real content mismatch
 // needs checksum-based recopying even when size and timestamps still match.
 await exec('rsync',[move.verificationFailed?'-ac':'-a','--no-specials','--delete','--',move.source+'/',move.stage+'/'],{timeout:24*3600000,maxBuffer:4*1024*1024});
 move.phase='verifying';delete move.verificationFailed;delete move.error;await checkpoint(move);
 return verifyAndSwitch(move,{exec,checkpoint});
 });
}

// Stable internal aliases preserve worktree gitdirs and saved run paths. The old
// copy is kept until checksum comparison and Git verification both succeed.
export async function moveProjectStorage({repo,home,checkout,destination,location,exec,checkpoint=async()=>{}}){
 home=resolve(home);const source=await realpath(home),id=randomUUID();
 if(location==='external'&&(await lstat(home)).isSymbolicLink())throw Error('This project is already external.');
 if(location==='internal'&&source===home)throw Error('This project is already internal.');
 if(location==='external'&&await exists(destination))throw Error('The destination already contains this project. No files were replaced.');
 const move={id,repo,home,source,destination:location==='internal'?home:resolve(destination),location,stage:(location==='internal'?home:resolve(destination))+`.moving-${id}`,retired:home+`.previous-${id}`,phase:'copying',startedAt:new Date().toISOString(),proof:await proof(home,checkout,exec)};
 await checkpoint(move);
 try{
  await mkdir(dirname(move.stage),{recursive:true});await mkdir(move.stage);
  const usage=await withStorageReadAccess(move,{checkpoint},()=>exec('du',['-sk',source],{timeout:600000}));
  const bytes=Number(usage.stdout.split(/\s/)[0])*1024;
  const capacity=await statfs(move.stage);
  if(!Number.isFinite(bytes)||Number(capacity.bavail)*Number(capacity.bsize)<bytes+20*2**30)throw Error('The destination needs room for the project plus a 20 GiB reserve.');
  // Unix sockets and FIFOs belong to processes and cannot be relocated. In
  // particular old agent sockets exceed sockaddr_un's path limit in staging.
  return await copyAndVerify(move,{exec,checkpoint});
 }catch(error){
  // If switching was interrupted, startup recovery uses this durable record. A
  // failed copy never removes the original, including ignored or unpublished files.
  move.error=String(error.message||error);await checkpoint(move);throw error;
 }
}

export async function recoverStorageMove(move,{exec,checkpoint=async()=>{}}){
 if(['completed','cancelled'].includes(move.phase))return move;
 delete move.error;delete move.failedAt;await checkpoint(move);
 if(['switched','verified'].includes(move.phase))return finish(move,{exec,checkpoint});
 if(await exists(move.retired)&&await exists(move.home))return finish(move,{exec,checkpoint});
 if(move.phase==='verifying'&&await exists(move.stage))return withStorageReadAccess(move,{checkpoint},()=>verifyAndSwitch(move,{exec,checkpoint}));
 if(move.phase==='copying'&&await exists(move.stage)&&await exists(move.home)&&!await exists(move.destination)){
  await verify(move.home,move.proof,exec);
  return copyAndVerify(move,{exec,checkpoint});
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
