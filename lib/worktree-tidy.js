import {mkdir,rename,readFile,readdir,stat} from 'node:fs/promises';
import {join,dirname,resolve,isAbsolute} from 'node:path';
import {canonicalRemote,worktreeHome} from './checkouts.js';

const exists=p=>stat(p).then(()=>true,()=>false);
const slug=url=>/^https:\/\/github\.com\/([\w.-]+\/[\w.-]+)$/.exec(canonicalRemote(url||''))?.[1]||null;

export function parseWorktrees(porcelain){
 return String(porcelain||'').split(/\n\s*\n/).map(b=>({
  path:/^worktree (.+)$/m.exec(b)?.[1],head:/^HEAD ([0-9a-f]{40})$/m.exec(b)?.[1]||null,
  branch:/^branch refs\/heads\/(.+)$/m.exec(b)?.[1]||null,bare:/^bare$/m.test(b),locked:/^locked/m.test(b),prunable:/^prunable/m.test(b),
 })).filter(w=>w.path);
}

/* Moves a project's checkout to <worktrees>/<owner>/<repo>/checkout. A checkout's own .git folder moves with it and
   `git worktree repair` points its worktrees back at it; a checkout that is itself a linked worktree moves with git. */
export async function moveCheckout({repo,from,worktrees,exec}){
 const to=join(worktreeHome(worktrees,repo),'checkout');
 if(resolve(from)===to)return to;
 if(await exists(to))throw new Error(`${to} already exists. Move or delete it first.`);
 const git=(dir,args)=>exec('git',['-C',dir,...args],{timeout:120000}).then(r=>r.stdout.trim());
 const top=await git(from,['rev-parse','--show-toplevel']);
 if(resolve(top)!==resolve(from))throw new Error(`${from} is inside ${top}, not the top of a checkout.`);
 const [gitDir,common]=(await git(from,['rev-parse','--path-format=absolute','--git-dir','--git-common-dir'])).split('\n');
 await mkdir(dirname(to),{recursive:true});
 if(resolve(gitDir)===resolve(common)){
  try{await rename(from,to);}catch(e){throw new Error(e.code==='EXDEV'?`${from} is on another disk from ${worktrees}, so it cannot be moved in place.`:e.message);}
  await git(to,['worktree','repair']);
 }else await git(common,['worktree','move',from,to]);
 return to;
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

/* Worktrees of merged or closed PRs that can be deleted. The project's checkout, worktrees in use by a running agent,
   and ones whose PR is open or unknown are never offered. One with uncommitted changes, commits not on the PR, or a
   lock is offered unticked with the reason. */
export async function findCleanup({checkouts=[],folders=[],prs=[],busy=()=>false,exec}){
 const git=(dir,args,timeout=60000)=>exec('git',['-C',dir,...args],{timeout}).then(r=>r.stdout);
 const found=await gitFolders(folders),reconnected=(await Promise.all(found.filter(f=>f.linked).map(f=>reconnect(f.path,exec)))).filter(Boolean);
 const commons=new Map();
 for(const dir of [...checkouts,...found.map(f=>f.path)]){
  try{const common=resolve(dir,(await git(dir,['rev-parse','--path-format=absolute','--git-common-dir'])).trim());if(!commons.has(common))commons.set(common,dir);}catch{}
 }
 const offers=[],seen=new Set();let stale=0;
 for(const dir of commons.values()){
  let repo=null;for(const r of ['upstream','origin']){try{repo=slug(await git(dir,['remote','get-url',r]));if(repo)break;}catch{}}
  if(!repo)continue;
  const theirs=prs.filter(p=>String(p.repo).toLowerCase()===repo);
  let trees;try{trees=parseWorktrees(await git(dir,['worktree','list','--porcelain']));}catch{continue;}
  stale+=trees.filter(t=>t.prunable).length;
  for(const t of trees.slice(1)){
   if(t.prunable||t.bare||seen.has(t.path)||checkouts.some(c=>resolve(c)===resolve(t.path)))continue;
   const pr=worktreePR(t,theirs);
   if(!pr||!['MERGED','CLOSED'].includes(pr.state))continue;
   seen.add(t.path);
   if(busy(repo,t.path))continue;
   let keep=t.locked?'Locked by git':null;
   if(!keep&&(await git(t.path,['status','--porcelain']).catch(()=>'?')).trim())keep='Has uncommitted changes';
   if(!keep&&t.head&&pr.headRefOid&&t.head!==pr.headRefOid&&!await git(t.path,['merge-base','--is-ancestor',t.head,pr.headRefOid]).then(()=>true,()=>false))keep='Has commits that are not on the PR';
   offers.push({repo,checkout:trees[0].path,path:t.path,branch:t.branch,number:pr.number,state:pr.state,title:pr.title,keep});
  }
 }
 for(let i=0;i<offers.length;i+=4)await Promise.all(offers.slice(i,i+4).map(async o=>{o.bytes=await size(o.path,exec);}));
 return {offers:offers.sort((a,b)=>b.bytes-a.bytes),stale,reconnected:reconnected.length};
}

/* Removes the chosen worktrees, then forgets stale entries. One offered with a reason was ticked by the person, so it
   is forced; a clean one is forced only when git refuses for another reason, such as submodules. */
export async function removeWorktrees({remove=[],offers=[],exec}){
 const removed=[],failed=[];
 const drop=(o,force)=>exec('git',['-C',o.checkout,'worktree','remove',...(force?['--force','--force']:[]),o.path],{timeout:300000});
 for(const path of remove){
  const o=offers.find(x=>x.path===path);if(!o){failed.push({path,error:'No longer offered for cleanup. Scan again.'});continue;}
  try{await drop(o,!!o.keep).catch(e=>{if(o.keep)throw e;return drop(o,true);});removed.push({path,bytes:o.bytes||0});}
  catch(e){failed.push({path,error:String(e.stderr||e.message).trim().split('\n').pop()});}
 }
 for(const common of new Set(offers.map(o=>o.checkout)))await exec('git',['-C',common,'worktree','prune'],{timeout:60000}).catch(()=>{});
 return {removed,failed,freed:removed.reduce((n,r)=>n+r.bytes,0)};
}
