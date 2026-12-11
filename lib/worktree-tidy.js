// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import {REBUILDABLE_DIRS} from './build-cache.js';
import {mkdir,rename,readFile,readdir,rm,stat} from 'node:fs/promises';
import {join,dirname,basename,resolve,isAbsolute} from 'node:path';
import {canonicalRemote,worktreeHome} from './checkouts.js';

// A scan gets its own cache; deletion gets a fresh one. Never treat a failed GitHub read as zero open PRs.
export function cleanupLookup(gh){
 const reads=new Map(),read=args=>{const key=JSON.stringify(args);if(!reads.has(key))reads.set(key,gh(args).then(JSON.parse));return reads.get(key);};
 const fields='number,state,title,headRefName,headRefOid';
 return async(repo,tree,known)=>{
  const matches=[];
  if(known?.number){const pr=await read(['pr','view',String(known.number),'-R',repo,'--json',fields]);matches.push(pr);if(pr.state==='OPEN')return pr;}
  if(tree.branch){
   const rows=await read(['pr','list','-R',repo,'--head',tree.branch,'--state','all','--limit','100','--json',fields]);
   if(!Array.isArray(rows)||rows.length>=100)throw new Error('Could not verify every PR for this branch.');
   matches.push(...rows);
  }
  if(!tree.branch){
   const pages=await read(['api',`repos/${repo}/commits/${tree.head}/pulls`,'--paginate','--slurp']);
   if(!Array.isArray(pages)||!pages.every(Array.isArray))throw new Error('Could not verify the PRs for this commit.');
   const rows=pages.flat();
   if(rows.some(p=>!['open','closed'].includes(p?.state)))throw new Error('GitHub returned an unknown PR state.');
   matches.push(...rows.map(p=>({number:p.number,state:p.state==='open'?'OPEN':p.merged_at?'MERGED':'CLOSED',title:p.title,headRefName:p.head?.ref,headRefOid:p.head?.sha})));
  }
  if(matches.some(p=>!['OPEN','CLOSED','MERGED'].includes(p?.state)))throw new Error('GitHub returned an unknown PR state.');
  return matches.find(p=>p.state==='OPEN')||matches.find(p=>p.number===known?.number)||matches[0]||null;
 };
}

const exists=p=>stat(p).then(()=>true,()=>false);
const slug=url=>/^https:\/\/github\.com\/([\w.-]+\/[\w.-]+)$/.exec(canonicalRemote(url||''))?.[1]||null;

export function parseWorktrees(porcelain){
 return String(porcelain||'').split(/\n\s*\n/).map(b=>({
  path:/^worktree (.+)$/m.exec(b)?.[1],head:/^HEAD ([0-9a-f]{40})$/m.exec(b)?.[1]||null,
  branch:/^branch refs\/heads\/(.+)$/m.exec(b)?.[1]||null,bare:/^bare$/m.test(b),locked:/^locked/m.test(b),prunable:/^prunable/m.test(b),
 })).filter(w=>w.path);
}

const under=(path,dir)=>path===dir||path.startsWith(dir+'/');
const rebase=(path,from,to)=>under(path,from)?to+path.slice(from.length):path;

/* Where a project's folders belong: its checkout at <worktrees>/<owner>/<repo>/checkout and every worktree of it beside
   that, named pr-N or issue-N the way runs name them. A checkout that holds its own target (it is the project folder, with worktrees
   inside it) steps aside under a temporary name and moves down into place; its worktrees then move out next to it.
   Locked and missing worktrees stay where they are. */
// The name a run gives a worktree: pr-N for a PR's branch or head, issue-N for an issue; anything else keeps its name.
function runName(tree,prs){
 const name=tree.path.split('/').pop(),pr=(tree.branch&&prs.find(p=>p.headRefName===tree.branch))||(tree.head&&prs.find(p=>p.headRefOid===tree.head));
 const n=pr?.number||/(?:^|[-_])pr-?(\d{1,7})(?!\d)/i.exec(name)?.[1]||(!/issue/i.test(name)&&worktreePR({path:tree.path},prs)?.number);
 if(n)return `pr-${n}`;
 const issue=/(?:^|[-_])issue-?(\d{1,7})(?!\d)/i.exec(name)?.[1];
 return issue?`issue-${issue}`:name;
}
export async function planTidy({repo,checkout,worktrees,prs=[],exec}){
 const git=(dir,args)=>exec('git',['-C',dir,...args],{timeout:120000}).then(r=>r.stdout);
 const home=worktreeHome(worktrees,repo),target=join(home,'checkout');
 const trees=parseWorktrees(await git(checkout,['worktree','list','--porcelain']));
 const main=resolve(trees[0].path),plan={repo,home,main:null,moves:[],kept:[]};
 if(main!==target){
  if(!under(target,main)&&await exists(target))plan.kept.push({path:main,reason:`${target} already holds something else.`});
  else plan.main={from:main,to:target,through:under(target,main)?`${main}.tidy-${Date.now().toString(36)}`:null};
 }
 const at=p=>plan.main?rebase(p,plan.main.from,plan.main.to):p,taken=new Set([target]);
 // Everything inside a checkout that is the project folder moves down with it, so those names come free.
 const occupied=async p=>!(plan.main?.through&&under(p,plan.main.from))&&await exists(p);
 const linked=trees.slice(1).map(t=>({...t,path:resolve(t.path)})).sort((a,b)=>b.path.split('/').length-a.path.split('/').length);
 for(const t of linked){
  if(t.prunable){plan.kept.push({path:t.path,reason:'Its folder is gone.'});continue;}
  if(t.locked){plan.kept.push({path:t.path,reason:'Locked by git.'});continue;}
  const now=at(t.path);
  const name=runName(t,prs);
  if(dirname(now)===home&&!under(now,target)&&(now.split('/').pop()===name||now.split('/').pop().startsWith(name+'-'))){taken.add(now);continue;}
  let to=join(home,name);
  for(let n=2;taken.has(to)||(await occupied(to)&&to!==now);n++)to=join(home,`${name}-${n}`);
  taken.add(to);plan.moves.push({from:now,was:t.path,to});
 }
 plan.repoDir=plan.main?plan.main.to:main;
 return plan;
}
export async function applyTidy(plan,{exec,moved=()=>{}}){
 const git=(dir,args)=>exec('git',['-C',dir,...args],{timeout:300000});
 const done=[],failed=[];
 if(plan.main){
  const {from,to,through}=plan.main;
  try{
   if(through)await rename(from,through);
   await mkdir(dirname(to),{recursive:true});
   await rename(through||from,to);
   await git(to,['worktree','repair',...plan.moves.filter(m=>m.from!==m.was).map(m=>m.from)]);
   done.push({from,to});moved(from,to);
  }catch(e){failed.push({path:from,error:e.code==='EXDEV'?'It is on another disk from the worktree folder.':String(e.stderr||e.message).trim().split('\n').pop()});return {done,failed};}
 }
 for(const m of plan.moves){
  try{await mkdir(dirname(m.to),{recursive:true});await git(plan.repoDir,['worktree','move',m.from,m.to]);done.push({from:m.was,to:m.to});moved(m.from,m.to);}
  catch(e){failed.push({path:m.was,error:String(e.stderr||e.message).trim().split('\n').pop()});}
 }
 return {done,failed};
}
// Saved paths at or under `from` read as the same place under `to`; prose that mentions a path is left as it was.
export function relocate(node,from,to){
 if(Array.isArray(node)){node.forEach((v,i)=>{if(typeof v==='string')node[i]=rebase(v,from,to);else relocate(v,from,to);});return node;}
 if(node&&typeof node==='object')for(const [k,v] of Object.entries(node)){if(typeof v==='string')node[k]=rebase(v,from,to);else relocate(v,from,to);}
 return node;
}

// Checkouts and worktrees under the given folders, found by their .git; a folder with one is not walked further.
async function gitFolders(dirs,depth=4){
 const out=[];
 async function walk(dir,d){
  let entries;try{entries=await readdir(dir,{withFileTypes:true});}catch{return;}
  const git=entries.find(e=>e.name==='.git');
  if(git){out.push({path:dir,linked:git.isFile()});return;}
  if(d>=depth)return;
  for(const e of entries)if(e.isDirectory()&&!['node_modules','.venv','venv','.cache'].includes(e.name))await walk(join(dir,e.name),d+1);
 }
 for(const dir of dirs)await walk(dir,0);
 return out;
}
/* A worktree folder that moved without git (an earlier rename of Warp Speed's data folder) still names its checkout,
   but the checkout lists it at the old path. Repairing from the folder reconnects them. */
async function reconnect(tree,exec){
 try{
  const admin=/^gitdir:\s*(.+)$/m.exec(await readFile(join(tree,'.git'),'utf8'))?.[1]?.trim();if(!admin)return null;
  const abs=isAbsolute(admin)?admin:resolve(tree,admin),back=(await readFile(join(abs,'gitdir'),'utf8').catch(()=>'')).trim();
  if(!back||resolve(dirname(back))===resolve(tree))return null;
  await exec('git',['-C',tree,'worktree','repair'],{timeout:60000});return tree;
 }catch{return null;}
}
async function size(path,exec){
 try{return Number((await exec('du',['-sk',path],{timeout:120000})).stdout.split(/\s/)[0])*1024||0;}catch{return 0;}
}

// The PR a worktree was made for: the branch it is on, its exact head, or a PR number in its folder name.
export function worktreePR(tree,prs){
 return (tree.branch&&prs.find(p=>p.headRefName===tree.branch))||(tree.head&&prs.find(p=>p.headRefOid===tree.head))
  ||(()=>{const name=tree.path.split('/').pop();for(const m of name.matchAll(/(?<!\d)(\d{2,7})(?!\d)/g)){const pr=prs.find(p=>p.number===Number(m[1]));if(pr)return pr;}return null;})();
}

// An earlier worktree of an open PR, such as an old repair branch, once another worktree holds the PR's own branch.
export const staleCopy=(tree,pr,trees)=>pr?.state==='OPEN'&&Boolean(pr.headRefName)&&tree.branch!==pr.headRefName&&trees.some(o=>o!==tree&&!o.prunable&&o.branch===pr.headRefName);

/* Worktrees of merged or closed PRs that can be deleted. The project's checkout, worktrees in use by a running agent,
   and ones whose PR is open or unknown are never offered. One with uncommitted changes, commits not on the PR, or a
   lock is offered unticked with the reason. */
export const IDLE_DAYS=14;
/* busy says a running agent works in that folder. active says an agent runs somewhere in the project; then a folder
   changed in the last RECENT_MS may be one it made for itself, so it is left alone too. */
export const RECENT_MS=2*3600000;
// Ignored files outside rebuildable caches are local work that a safe cleanup keeps.
const localFiles=async(exec,path)=>(await exec('git',['--no-optional-locks','-C',path,'ls-files','--others','--ignored','--exclude-standard','--directory'],{timeout:60000})).stdout
 .split('\n').some(p=>p&&!REBUILDABLE_DIRS.has(p.split('/')[0])&&p!=='.DS_Store');
export const LOCAL_FILES='Has local files outside rebuildable caches';
export const WAITING='Waits for running work in this project';

// waiting(repo) mirrors the removal guard: a project with running write work cannot have folders deleted yet.
export async function findCleanup({checkouts=[],folders=[],prs=[],busy=()=>false,active=()=>false,waiting=()=>false,lookup,exec,now=Date.now(),sizes=new Map()}){
 const git=(dir,args,timeout=60000)=>exec('git',['--no-optional-locks','-C',dir,...args],{timeout}).then(r=>r.stdout);
 const local=path=>localFiles(exec,path).catch(()=>true);
 const touchedAt=async path=>{const admin=(await git(path,['rev-parse','--path-format=absolute','--git-dir']).catch(()=>'')).trim();
  return admin?stat(join(admin,'index')).then(s=>s.mtimeMs,()=>stat(admin).then(s=>s.mtimeMs,()=>now)):now;};
 const inUse=async(repo,path)=>busy(repo,path)||active(repo)&&now-await touchedAt(path)<RECENT_MS;
 /* Automatic scans retain unpublished work. A live manual scan can offer clean no-PR folders: branches stay,
    and removal saves detached commits under a recovery ref. Local changes still require explicit selection. */
 const bases=new Map();
 const base=async dir=>{if(!bases.has(dir)){let ref=null;for(const r of ['upstream/HEAD','origin/HEAD','upstream/main','origin/main','origin/master']){try{await git(dir,['rev-parse','--verify','--quiet',r]);ref=r;break;}catch{}}bases.set(dir,ref);}return bases.get(dir);};
 async function loose(t,dir,repo){
  if(!t.head||t.locked)return null;
  const touched=await touchedAt(t.path);
  const dirty=Boolean((await git(t.path,['status','--porcelain']).catch(()=>'?')).trim());
  const ref=await base(dir),landed=Boolean(ref)&&await git(dir,['merge-base','--is-ancestor',t.head,ref]).then(()=>true,()=>false);
  const days=Math.floor((now-touched)/864e5);
  const keep=dirty?'Has uncommitted changes':lookup||landed?(await local(t.path)?LOCAL_FILES:null):days<IDLE_DAYS?`No PR, and its commits are not on ${ref||'the default branch'}`:`No PR, and its commits are not on ${ref||'the default branch'}; untouched for ${days} days`;
  return {repo,path:t.path,branch:t.branch,number:null,state:landed&&!dirty?'LANDED':'IDLE',title:basename(t.path),keep};
 }
 const found=await gitFolders(folders),reconnected=(await Promise.all(found.filter(f=>f.linked).map(f=>reconnect(f.path,exec)))).filter(Boolean);
 const commons=new Map();
 for(const dir of [...checkouts,...found.map(f=>f.path)]){
  try{const common=resolve(dir,(await git(dir,['rev-parse','--path-format=absolute','--git-common-dir'])).trim());if(!commons.has(common))commons.set(common,dir);}catch{}
 }
 const offers=[],seen=new Set(),errors=[];let stale=0;
 for(const dir of commons.values()){
  let repo=null;for(const r of ['upstream','origin']){try{repo=slug(await git(dir,['remote','get-url',r]));if(repo)break;}catch{}}
  if(!repo)continue;
  const theirs=prs.filter(p=>String(p.repo).toLowerCase()===repo);
  let trees;try{trees=parseWorktrees(await git(dir,['worktree','list','--porcelain']));}catch{continue;}
  stale+=trees.filter(t=>t.prunable).length;
  const linked=trees.slice(1).filter(t=>!t.prunable&&!t.bare&&!seen.has(t.path)&&!checkouts.some(c=>resolve(c)===resolve(t.path))),live=new Map();
  // Bound independent GitHub reads instead of making every worktree wait on the previous network round trip.
  if(lookup)for(let i=0;i<linked.length;i+=4)await Promise.all(linked.slice(i,i+4).map(async t=>{
   try{live.set(t.path,{pr:await lookup(repo,t,worktreePR(t,theirs))});}catch{live.set(t.path,{error:true});}
  }));
  for(const t of linked){
   let pr=worktreePR(t,theirs);
   if(lookup){const row=live.get(t.path);if(row.error){errors.push({repo,path:t.path,error:'Could not verify open PRs on GitHub. Kept this folder.'});continue;}pr=row.pr;}
   const copy=staleCopy(t,pr,trees);
   if(lookup&&pr?.state==='OPEN')continue;
   if(pr&&!copy&&!['MERGED','CLOSED'].includes(pr.state))continue;
   if(!pr){const o=await loose(t,dir,repo);if(o){seen.add(t.path);if(!await inUse(repo,t.path))offers.push({...o,head:t.head,verified:!!lookup,checkout:trees[0].path});}continue;}
   seen.add(t.path);
   if(await inUse(repo,t.path))continue;
   let keep=t.locked?'Locked by git':null;
   if(!keep&&(await git(t.path,['status','--porcelain']).catch(()=>'?')).trim())keep='Has uncommitted changes';
   if(!keep&&!lookup&&t.head&&pr.headRefOid&&t.head!==pr.headRefOid&&!await git(t.path,['merge-base','--is-ancestor',t.head,pr.headRefOid]).then(()=>true,()=>false))keep='Has commits that are not on the PR';
   if(!keep&&await local(t.path))keep=LOCAL_FILES;
   offers.push({repo,checkout:trees[0].path,path:t.path,head:t.head,verified:!!lookup,branch:t.branch,number:pr.number,state:copy?'COPY':pr.state,title:pr.title,keep});
  }
 }
 for(const o of offers)if(waiting(o.repo))o.wait=WAITING;
 for(let i=0;i<offers.length;i+=4)await Promise.all(offers.slice(i,i+4).map(async o=>{o.bytes=sizes.get(o.path)??await size(o.path,exec);}));
 return {offers:offers.sort((a,b)=>b.bytes-a.bytes),stale,reconnected:reconnected.length,...(lookup?{checkedAt:new Date().toISOString(),errors}:{})};
}

/* What a finished PR leaves beside its worktree that git does not track: scratch files and plain copies named after
   the folder (pr-12.tmp, pr-12.pr.md, pr-12-before, issue-7.commit.txt). Anything holding a .git, or a path a running
   agent uses, stays. */
export async function dropLeftovers({dir,names=[],inUse=()=>false,onFailure=()=>{}}){
 const want=new Set(names),removed=[];if(!want.size)return removed;
 const entries=await readdir(dir).catch(()=>[]);
 for(const e of entries){
  const name=[...want].find(n=>e===n||e.startsWith(`${n}.`)||e.startsWith(`${n}-`)||e.startsWith(`${n} `));if(!name)continue;
  const path=join(dir,e);
  if(inUse(path)||await exists(join(path,'.git')))continue;
  try{await rm(path,{recursive:true,force:true});removed.push(path);}catch(e){onFailure({path,error:e});}
 }
 return removed;
}
/* Recheck the chosen worktrees before removing them. Discarding scanned local changes requires explicit consent;
   a clean submodule worktree can require --force, but locks and other git errors never trigger a forced retry. */
export async function removeWorktrees({remove=[],offers=[],exec,lookup,busy=()=>false,discardChanges=false,preserveIgnored=false}){
 const removed=[],failed=[];
 const git=(o,args)=>exec('git',['--no-optional-locks','-C',o.checkout,...args],{timeout:60000}).then(r=>r.stdout);
 const drop=(o,force)=>exec('git',['-C',o.checkout,'worktree','remove',...(force?['--force']:[]),o.path],{timeout:300000});
 for(const path of remove){
  const o=offers.find(x=>x.path===path);if(!o){failed.push({path,error:'No longer offered for cleanup. Scan again.'});continue;}
  try{
   const trees=parseWorktrees(await git(o,['worktree','list','--porcelain'])),tree=trees.find(t=>t.path===path);
   if(!tree||tree===trees[0]||tree.locked||tree.prunable)throw new Error('This folder is no longer eligible for cleanup. Scan again.');
   if(o.head&&tree.head!==o.head||tree.branch!==o.branch)throw new Error('This worktree changed since the scan. Scan again.');
   if(busy(o.repo,path))throw new Error('An agent is using this folder.');
   if(o.verified&&!lookup)throw new Error('Recheck open PRs before deleting this folder.');
   if(lookup&&(await lookup(o.repo,tree,o))?.state==='OPEN')throw new Error('This worktree belongs to an open PR.');
   const current=parseWorktrees(await git(o,['worktree','list','--porcelain'])).find(t=>t.path===path);
   if(!current||current.head!==tree.head||current.branch!==tree.branch||current.locked)throw new Error('This worktree changed during the check. Scan again.');
   const dirty=Boolean((await exec('git',['--no-optional-locks','-C',path,'status','--porcelain'],{timeout:60000})).stdout.trim());
   if(dirty&&(!discardChanges||!o.keep))throw new Error('This folder has local changes. Scan again and review them first.');
   if(preserveIgnored){
    if(await localFiles(exec,path))throw new Error('Kept local files outside rebuildable caches.');
   }
   if(busy(o.repo,path))throw new Error('An agent is using this folder.');
   // Removing a detached worktree must not leave its unpublished commits unreachable.
   const recoveryRef=!tree.branch&&tree.head?`refs/recovery/${tree.head}`:null;
   if(recoveryRef)await git(o,['update-ref',recoveryRef,tree.head]);
   await drop(o,dirty).catch(e=>{if(dirty||!/submodules/i.test(e.stderr||e.message))throw e;return drop(o,true);});
   removed.push({path,bytes:o.bytes||0,...(recoveryRef?{recoveryRef}:{})});
  }
  catch(e){failed.push({path,error:String(e.stderr||e.message).trim().split('\n').pop()});}
 }
 for(const common of new Set(offers.filter(o=>removed.some(r=>r.path===o.path)).map(o=>o.checkout)))await exec('git',['-C',common,'worktree','prune'],{timeout:60000}).catch(()=>{});
 return {removed,failed,freed:removed.reduce((n,r)=>n+r.bytes,0)};
}
