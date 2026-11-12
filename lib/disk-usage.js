import {parseWorktrees,worktreePR} from './worktree-tidy.js';

/* How much disk each project takes, split three ways: its clone (checkout), worktrees of PRs still being worked on
   (open, or in use by a running agent), and older ones (merged or closed PRs, or made for no PR). */
export async function diskUsage({workspaces={},prs=[],busy=()=>false,exec,size}){
 const du=size||(async p=>{try{return Number((await exec('du',['-sk',p],{timeout:600000})).stdout.split(/\s/)[0])*1024||0;}catch{return 0;}});
 const projects=[];
 for(const [repo,checkout] of Object.entries(workspaces)){
  let trees=[];
  try{trees=parseWorktrees((await exec('git',['--no-optional-locks','-C',checkout,'worktree','list','--porcelain'],{timeout:60000})).stdout);}catch{}
  const theirs=prs.filter(p=>String(p.repo).toLowerCase()===repo.toLowerCase());
  const row={repo,checkout:await du(checkout),active:0,older:0,activeTrees:0,olderTrees:0};
  for(const t of trees.slice(1)){
   if(t.prunable||t.bare)continue;
   const pr=worktreePR(t,theirs),kind=busy(repo,t.path)||pr?.state==='OPEN'?'active':'older';
   row[kind]+=await du(t.path);row[`${kind}Trees`]++;
  }
  projects.push(row);
 }
 return projects.sort((a,b)=>(b.checkout+b.active+b.older)-(a.checkout+a.active+a.older));
}
