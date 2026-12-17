// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

/* Where a PR's branch lives. A branch in the repository itself is pushed to origin; one on a fork goes to the fork, at
   the same host and in the same URL form as origin, so the same credentials reach it. '' when origin is not the
   repository, so nothing is pushed to the wrong place. */
export const isRepoRemote=(url,repo)=>new RegExp(`[/:]${repo.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')}(?:\\.git)?/?$`,'i').test(String(url||'').trim());

export function pushTarget(originUrl,repo,headRepo,baseName='origin'){
 const url=String(originUrl||'').trim();
 if(!isRepoRemote(url,repo))return '';
 if(!headRepo||headRepo.toLowerCase()===repo.toLowerCase())return baseName;
 const at=url.toLowerCase().lastIndexOf(repo.toLowerCase());
 return url.slice(0,at)+headRepo+url.slice(at+repo.length);
}

/* A branch on a fork the signed-in GitHub account owns may be rewritten by a rebase; any other branch only moves forward. */
export const ownFork=(repo,headRepo,login)=>!!(headRepo&&login&&headRepo.toLowerCase()!==repo.toLowerCase()&&headRepo.split('/')[0].toLowerCase()===login.toLowerCase());

export const uncertainPush=text=>/unexpected disconnect|remote end hung up|connection (?:reset|timed out|closed)|broken pipe|RPC failed|operation timed out/i.test(text)&&
 !/hook declined|pre-push|permission denied|access denied|\[rejected\]|remote rejected/i.test(text);

// Resolve the tracked base by repository identity, not the contributor's remote naming convention.
export async function baseRemote(git,dir,repo){
 const names=(await git(dir,['remote'])).split(/\s+/).filter(Boolean);
 for(const name of names){
  const url=await git(dir,['remote','get-url',name]).catch(()=>'');
  // A partial clone fetched by URL keeps remote.<url>.promisor; with no url set, git answers the name itself.
  if(url===name)continue;
  if(/^(?:https:\/\/github\.com\/|git@github\.com:|ssh:\/\/git@github\.com\/)/i.test(url)&&isRepoRemote(url,repo))return name;
 }
 return '';
}

// A strict branch or a repository that requires rebasing before updates
// cannot use the disjoint-files shortcut for an older candidate.
export const requiresCurrentBase=pr=>pr.mergeStateStatus==='BEHIND'||pr.repo?.toLowerCase()==='apache/airflow';

// An unrelated fast-forward can leave the signed candidate intact. A
// conflict, overlap (including a reverted edit) or failed probe needs a rebase.
async function independentAdvance(git,path,from,to,commit){
 try{
  const paths=async args=>new Set((await git(path,args)).split('\0').filter(Boolean));
  const diff=['diff','--no-ext-diff','--no-renames','--name-only','-z',from];
  const touched=await paths([...diff,commit]);
  if(!touched.size)return false;
  const upstream=await paths([...diff,to]);
  if([...touched].some(file=>upstream.has(file)))return false;
  const edits=await paths(['log','--format=','--name-only','--no-renames','-z',`${from}..${to}`]);
  if([...touched].some(file=>edits.has(file)))return false;
  return /^[a-f0-9]{40}$/.test(await git(path,['merge-tree','--write-tree',to,commit]));
 }catch{return false;}
}

// Detached handoffs only provide a candidate. The publication worker still owns validation and the conditional write.
export async function verifySavedCandidate({git,path,pr,commit,headRepo,own,restore=false,readHead,expectedBase,followAdvance=false}){
 const block=(code,blocked)=>({commit,code,blocked});
 let remote;
 try{remote=await baseRemote(git,path,pr.repo);}catch{}
 if(!remote)return block('base-remote','The saved checkout has no verified remote for the PR base repository.');
 const read=args=>git(path,args).catch(()=>'');
 if(!restore&&await read(['rev-parse','HEAD'])!==commit)return block('worktree-head','The saved worktree no longer points to the reported commit.');
 if(await read(['log','-1','--format=%G?',commit])!=='G')return block('signature','Git could not verify the saved commit signature.');
 const checkHead=async()=>{
  let actual;
  try{actual=await readHead();}catch(error){
   if(error.code==='ref-unavailable')return block(error.code,error.message);
  }
  if(!headRepo||!pr.headRefOid||!/^[0-9a-f]{40}$/.test(actual||''))return block('ref-unavailable','GitHub did not return a verified fork branch commit. The repair is saved.');
  if(actual!==pr.headRefOid)return block('published-head',`The fork branch no longer matches the observed PR head. Expected ${pr.headRefOid}, found ${actual}.`);
 };
 const mismatch=await checkHead();
 if(mismatch)return mismatch;
 const forward=await git(path,['merge-base','--is-ancestor',pr.headRefOid,commit]).then(()=>true,()=>false);
 const strict=requiresCurrentBase(pr);
 const candidate={commit,path,...(restore?{restore:true}:{})};
 if(forward&&!strict)return candidate;
 const unowned=()=>block('unowned-rebase','The saved commit would rewrite a branch outside the signed-in account’s fork.');
 if(!forward&&!own)return unowned();
 const baseRef=`refs/heads/${pr.baseRefName||'main'}`;
 const line=await read(['ls-remote','--refs',remote,baseRef]);
 const [base,ref]=line.split(/\s+/);
 if(expectedBase&&ref===baseRef&&/^[0-9a-f]{40}$/.test(base)&&base!==expectedBase){
  if(!followAdvance)return block('base-moved','The upstream branch advanced during verification.');
  // Fetch only the advertised object. Never move a tracking ref or a checkout here.
  if(await read(['cat-file','-t',base])!=='commit')
   await read(['fetch','--no-tags','--no-write-fetch-head','--no-recurse-submodules','--no-auto-maintenance',remote,base]);
  if(!await git(path,['merge-base','--is-ancestor',expectedBase,base]).then(()=>true,()=>false))
   return block('base-unverified','The new upstream tip is not a verified fast-forward of the prepared base.');
  const changed=await checkHead();
  if(changed)return changed;
 }
 if(ref!==baseRef||!/^[0-9a-f]{40}$/.test(base)||await read(['cat-file','-t',base])!=='commit')return block('base-unverified','Git could not verify the current upstream base in the saved checkout.');
 const forkPoint=await read(['merge-base',base,commit]);
 if(!forkPoint)return block('ancestry','The saved commit does not share history with the verified upstream base.');
 if(forward&&forkPoint===base)return {...candidate,base};
 if(!own)return unowned();
 const marks=(await read(['log','--max-count=101','--format=%G?',`${forkPoint}..${commit}`])).split('\n').filter(Boolean);
 if(!marks.length||marks.length>100||marks.some(mark=>mark!=='G'))return block('signature','The saved rebase does not have a verified signature on every candidate commit.');
 const advanced=!strict&&followAdvance&&forkPoint===expectedBase&&forkPoint!==base&&
  await independentAdvance(git,path,forkPoint,base,commit);
 return {...candidate,rebase:{base,headRepo,branch:pr.headRefName,needsRefresh:forkPoint!==base&&!advanced}};
}

export const fetchedPrompt=list=>{
 if(!list.length)return '';
 const own=list.filter(f=>f.own).map(f=>`#${f.number}`);
 return `\nWARP SPEED FETCHED, outside your sandbox, just before this turn: ${list.map(f=>`${f.remote||'origin'}/${f.base} at ${f.sha.slice(0,12)} for #${f.number}`).join('; ')}. Your sandbox cannot reach github.com with git, so do not fetch, pull or push: rebase or merge onto these refs, with GIT_NO_LAZY_FETCH=1 set so git never reaches for the network; the file contents a rebase of the PR onto them needs are already here. Warp Speed pushes your signed commit to the PR branch, on the fork when the PR comes from one, when it builds on the PR's current head. When a failing check is already fixed on the fetched base, bring that base in during this turn without waiting for direction: where the project forbids rewriting published commits or the branch is not on the signed-in account's own fork, make a signed merge commit of the fetched base (git merge -S --signoff), which builds on the PR's current head. When the commit hooks cannot run in your sandbox, do not skip them: stage the change and write its complete commit message to a file named after your worktree with .commit.txt appended (for /x/pr-1, /x/pr-1.commit.txt), and Warp Speed commits it signed with every hook running before it pushes.`+
  (own.length?` ${own.join(', ')} ${own.length>1?'are':'is'} on a fork the signed-in account owns, so when the base moved or the PR needs a rebase, rebase onto the fetched base with every commit signed (git rebase -S); Warp Speed then pushes it with a lease on the PR's current head.`:'');
};
