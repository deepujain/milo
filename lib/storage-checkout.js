// SPDX-License-Identifier: Apache-2.0

import {copyFile,lstat,mkdir,readFile,realpath,rm,statfs} from 'node:fs/promises';
import {dirname,join,resolve} from 'node:path';
import {randomUUID} from 'node:crypto';
import {canonicalRemote} from './checkouts.js';
import {parseWorktrees} from './worktree-tidy.js';

const info=path=>lstat(path).catch(e=>{if(e.code!=='ENOENT')throw e;});
const limits={timeout:180000,maxBuffer:64*1024*1024};

// Rebuild managed checkouts from a private Git database. Never copy caches or
// borrow objects via alternates. Preserve the old drive, including ignored files.
export async function rebuildCheckouts(move,exec){
 const {source,home,proof,repo}=move,main=join(source,'checkout');
 if(proof?.[0]?.path!=='checkout'||await realpath(home)!==source||!(await lstat(home)).isSymbolicLink())return;
 const git=async(path,...args)=>(await exec('git',['--no-optional-locks','-C',path,...args],limits)).stdout;
 const db=join(main,'.git');
 if(!(await lstat(db)).isDirectory()||await info(join(db,'objects/info/alternates'))||
    await info(join(db,'modules'))||await info(join(db,'index.lock'))||
    await info(join(main,'.gitmodules'))||await info(join(db,'info/sparse-checkout')))return;
 if(canonicalRemote(await git(main,'remote','get-url','origin'))!=='https://github.com/'+repo.toLowerCase())return;
 const listing=()=>git(main,'worktree','list','--porcelain');
 const initial=await listing(),trees=parseWorktrees(initial);
 if(trees.length!==proof.length)return;
 for(const tree of trees)tree.path=await realpath(tree.path);
 const rows=[];
 for(const row of proof){
  if(!/^(checkout|(?:issue|pr)-\d+(?:-[\w-]+)?)$/.test(row.path))return;
  const from=join(source,row.path),tree=trees.find(t=>t.path===from);
  if(!tree||tree.locked||tree.prunable||tree.head!==row.head||!tree.head||await realpath(from)!==from)return;
  const unstaged=[],extra=[];
  for(const entry of row.status.split('\0').filter(Boolean)){
   if(!/^(?:[ MAD][ MD]|\?\?) /.test(entry))return;
   const name=entry.slice(3);
   if(!name||name.includes('\ufffd')||name.startsWith('/')||name.split('/').some(s=>!s||s==='..'||s==='.'||s.toLowerCase()==='.git'))return;
   if(entry.startsWith('??'))extra.push(name);
   else if(entry[1]!==' ')unstaged.push(name);
  }
  rows.push({row,tree,from,unstaged,extra});
 }
 const disk=await statfs(dirname(home));
 if(Number(disk.bavail)*Number(disk.bsize)<20*2**30)throw Error('Insufficient SSD reserve for checkout recovery.');
 const stage=join(await realpath(dirname(home)),home.split('/').pop()+'.checkout-'+randomUUID()),checkout=join(stage,'checkout');
 await mkdir(stage,{mode:0o700});
 try{
  // Copy repository metadata once, retaining local-only refs, signatures,
  // promisor settings, remotes and hooks. Recreate all worktree links locally.
  await mkdir(checkout);
  await exec('rsync',['-a','--no-specials','--exclude=/worktrees','--exclude=/index','--exclude=/logs','--exclude=/FETCH_HEAD','--',db+'/',join(checkout,'.git')+'/'],limits);
  if(await info(join(checkout,'.git/objects/info/alternates'))||resolve((await git(checkout,'rev-parse','--show-toplevel')).trim())!==checkout)
   throw Error('The new Git database is not independent.');
  const patch=async(from,to,staged,names)=>{
   const file=join(stage,'changes.patch');
   const diff=['--literal-pathspecs','diff','--binary','--no-ext-diff','--no-textconv','--no-renames',...(staged?['--cached']:[])];
   await git(from,...diff,'--output='+file,'--',...names);
   const bytes=await readFile(file);
   if(bytes.length)await git(to,'apply',...(staged?['--index']:[]),'--whitespace=nowarn',file);
   await git(to,...diff,'--output='+file,'--',...names);
   if(!bytes.equals(await readFile(file)))throw Error('Recovered patch differs from the original.');
   await rm(file);
  };
  for(const {row,tree,from,unstaged,extra} of rows){
   const to=join(stage,row.path);
   if(to===checkout)await git(to,'read-tree','--reset','-u','HEAD');
   else await git(checkout,'worktree','add','--quiet',...(tree.branch?[]:['--detach']),to,tree.branch||tree.head);
   await patch(from,to,true,[]);
   if(unstaged.length)await patch(from,to,false,unstaged);
   for(const name of extra){
    const src=join(from,name),dst=join(to,name);
    if(await realpath(src)!==src||!(await lstat(src)).isFile()||await info(dst))throw Error('Unsupported untracked entry.');
    let parent=to;
    for(const part of name.split('/').slice(0,-1)){
     parent=join(parent,part);
     if(!await info(parent))await mkdir(parent);
     if(!(await lstat(parent)).isDirectory())throw Error('Unsafe checkout parent.');
    }
    await copyFile(src,dst);
    if(!(await readFile(src)).equals(await readFile(dst)))throw Error('Untracked file changed during recovery.');
   }
   if((await git(to,'rev-parse','HEAD')).trim()!==tree.head||
      await git(to,'status','--porcelain=v1','-z','--untracked-files=all')!==row.status)
    throw Error('Checkout verification failed for '+row.path);
  }
  if(await listing()!==initial||await realpath(home)!==source)throw Error('Source changed during checkout recovery.');
  return stage;
 }catch(e){
  // Only this private, never-activated directory can be discarded here.
  await rm(stage,{recursive:true,force:true});
  throw e;
 }
}
