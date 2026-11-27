import {lstat,realpath,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {CACHE_DIRS} from './disk-usage.js';
import {parseWorktrees} from './worktree-tidy.js';
import {canonicalRemote,worktreeHome} from './checkouts.js';

const signature=text=>createHash('sha256').update(text).digest('hex');
const bytes=async(path,exec)=>Number((await exec('du',['-sk',path],{timeout:120000})).stdout.split(/\s/)[0])*1024||0;

// Only Warp's managed checkout is removable. User checkouts, other worktrees and retained PR evidence stay.
export async function findIdleProjects({workspaces={},projects=[],worktrees,gh,exec,busy=()=>false,sizes=new Map()}){
 const idleProjects=[],offers=[],errors=[];
 for(const [repo,checkout] of Object.entries(workspaces)){
  const project=projects.find(p=>String(p.repo).toLowerCase()===repo.toLowerCase());
  if(project?.openCount>0)continue;
  const git=args=>exec('git',['--no-optional-locks','-C',checkout,...args],{timeout:60000,maxBuffer:8*1024*1024}).then(r=>r.stdout.trim());
  let path;try{path=await realpath(checkout);}catch{continue;}
  let rows;
  try{rows=JSON.parse(await gh(['pr','list','-R',repo,'--author','@me','--state','open','--limit','1','--json','number']));if(!Array.isArray(rows))throw new Error('Invalid open PR response.');}
  catch{errors.push({repo,path,error:'Could not verify this project’s open PRs. Kept its files.'});continue;}
  if(rows.length)continue;
  const row={repo,path,bytes:sizes.get(checkout)??await bytes(path,exec).catch(()=>0),reclaimable:0,reason:null};idleProjects.push(row);
  try{
   const managed=await realpath(worktrees),expected=join(worktreeHome(managed,repo),'checkout');
   if(path!==expected||(await lstat(checkout)).isSymbolicLink()){row.reason='User checkout kept';continue;}
   if(busy(repo,path)){row.reason='Agent working';continue;}
   const urls=await Promise.all(['upstream','origin'].map(r=>git(['remote','get-url',r]).catch(()=>'')));
   if(!urls.some(u=>canonicalRemote(u)===`https://github.com/${repo.toLowerCase()}`)){row.reason='Repository identity could not be verified';continue;}
   const trees=parseWorktrees(await git(['worktree','list','--porcelain'])),head=await git(['rev-parse','HEAD']),refs=signature(await git(['show-ref']));
   let keep=trees.length!==1||trees[0]?.path!==path?'Has linked worktrees':null;
   if(!keep&&(await lstat(join(path,'.git'))).isSymbolicLink())keep='Git metadata kept';
   if(!keep&&!(await lstat(join(path,'.git'))).isDirectory())keep='Linked checkout kept';
   if(!keep&&await git(['status','--porcelain','--untracked-files=normal']))keep='Has local changes';
   if(!keep&&await git(['rev-list','--max-count=1','--all','--not','--remotes']))keep='Has unpublished commits or saved work';
   if(!keep&&await git(['submodule','status','--recursive']))keep='Has submodule checkouts';
   const ignored=await git(['ls-files','--others','--ignored','--exclude-standard','--directory']);
   if(!keep&&ignored.split('\n').some(p=>p&&!CACHE_DIRS.has(p.split('/')[0])&&p!=='.DS_Store'))keep='Has local files outside build caches';
   row.reason=keep;
   if(!keep){
    offers.push({kind:'checkout',repo,path,checkout:path,head,refs,state:'IDLE_PROJECT',title:'Project checkout',bytes:row.bytes,keep:null,verified:true});row.reclaimable=row.bytes;continue;
   }
   // A protected checkout can still release ignored, untracked build caches. Never follow a symlink or touch code.
   for(const name of CACHE_DIRS){
    const cache=join(path,name);let info;try{info=await lstat(cache);}catch{continue;}
    if(!info.isDirectory()||info.isSymbolicLink()||await git(['ls-files','--',name]))continue;
    if(!await git(['check-ignore','--',name]).then(()=>true,()=>false))continue;
    const size=await bytes(cache,exec);if(!size)continue;
    offers.push({kind:'cache',repo,path:cache,checkout:path,head,refs,state:'PROJECT_CACHE',title:`Build cache · ${name}`,bytes:size,keep:null,verified:true});row.reclaimable+=size;
   }
  }catch{row.reason='Local files could not be verified';errors.push({repo,path,error:'Could not verify local project files. Kept this checkout.'});}
 }
 return {idleProjects,offers,errors};
}

export async function removeIdleResources({remove=[],offers=[],workspaces,projects,worktrees,gh,exec,busy=()=>false}){
 const removed=[],failed=[];
 for(const path of remove){
  const offer=offers.find(o=>o.path===path&&['checkout','cache'].includes(o.kind));
  if(!offer){failed.push({path,error:'No longer offered for cleanup. Check again.'});continue;}
  try{
   const fresh=await findIdleProjects({workspaces:{[offer.repo]:workspaces[offer.repo]},projects,worktrees,gh,exec,busy});
   const current=fresh.offers.find(o=>o.path===path&&o.kind===offer.kind);
   if(!current)throw new Error(fresh.idleProjects[0]?.reason||fresh.errors[0]?.error||'This project has open PRs or could not be verified.');
   if(current.head!==offer.head||current.refs!==offer.refs)throw new Error('Git state changed since the scan. Check again.');
   if(busy(offer.repo,offer.checkout))throw new Error('An agent is using this project.');
   await rm(path,{recursive:true});removed.push({...offer,bytes:current.bytes});
  }catch(e){failed.push({path,error:String(e.stderr||e.message).trim().split('\n').pop()});}
 }
 return {removed,failed,freed:removed.reduce((n,o)=>n+o.bytes,0)};
}
