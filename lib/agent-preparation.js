// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {open,realpath,lstat,unlink,readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {baseRemote} from './push-target.js';
import {cleanDiagnostic} from './agent-runtime.js';

// Only touch the selected worktree. A long-running git may still own
// an old lock, so require an explicit no-open-descriptors result.
export const STALE_LOCK_MS=6*3600000,EMPTY_LOCK_MS=15*60000;
const checkFile=promisify(execFile);
export async function clearStaleLocks(gitDir,now=Date.now()){
 const file=join(gitDir,'index.lock');
 const info=await lstat(file).catch(()=>null);
 if(!info?.isFile()||now-info.mtimeMs<=(info.size?STALE_LOCK_MS:EMPTY_LOCK_MS))return [];
 try{
  await checkFile('lsof',['-nP','-t','--',file],{timeout:4000});
  return [];
 }catch(error){
  if(error.code!==1||error.stdout||error.stderr)return [];
 }
 const latest=await lstat(file).catch(()=>null);
 if(!latest?.isFile()||['dev','ino','ctimeMs','mtimeMs','size'].some(k=>info[k]!==latest[k]))return [];
 return unlink(file).then(()=>[file],()=>[]);
}
export async function recoverIndexLock(git,directory){
 const dir=await git(directory,['rev-parse','--absolute-git-dir']).catch(()=>'');
 if(!dir.startsWith('/'))return [];
 return clearStaleLocks(dir);
}

// An agent without index access must name the files it intended to
// stage. Never expand globs, directories or an old handoff on a new head.
export async function stageRepair(git,dir,head,message){
 if(!/^[a-f0-9]{40}$/.test(head)||await git(dir,['rev-parse','HEAD'])!==head)return false;
 const manifest=message+'.json';
 const info=await lstat(manifest).catch(()=>null);
 if(!info?.isFile()||info.size>65536)return false;
 const data=JSON.parse(await readFile(manifest,'utf8'));
 if(data?.head!==head||!Array.isArray(data.files)||!data.files.length)return false;
 for(const file of data.files){
  if(typeof file!=='string'||file.split('/').some(s=>!s||s==='.'||s==='..'||s.toLowerCase()==='.git')||file.includes('\0'))return false;
  const path=join(dir,file);
  const entry=await lstat(path).catch(e=>{if(e.code!=='ENOENT')throw e;});
  if(entry&&!entry.isFile()&&!entry.isSymbolicLink())return false;
  if(!entry&&await git(dir,['--literal-pathspecs','ls-files','-z','--',file])!==file+'\0')return false;
 }
 if(await git(dir,['diff','--cached','--name-only']))return false;
 await git(dir,['--literal-pathspecs','add','--',...data.files]);
 return true;
}

// Large repositories on an external drive can take several minutes to fetch or report status.
export const SLOW_GIT_MS=15*60*1000;
export function gitTimeout(error,args,timeout){
 if(!error?.killed||error.signal!=='SIGTERM')return error;
 const span=timeout<60000?`${Math.round(timeout/1000)} seconds`:`${Math.round(timeout/60000)} minute${timeout>=90000?'s':''}`;
 return Object.assign(Error(`git ${args[0]} timed out after ${span}.`),{code:'ETIMEDOUT',cause:error});
}
// git -C dir with a per-call time limit (the default when none is given) and the trimmed stdout. Even a rev-parse can
// take tens of seconds on a busy external drive, so the default leaves room for that.
export const gitRunner=(exec,fallback=120000)=>(dir,args,timeout=fallback)=>
 exec('git',['-C',dir,...args],{timeout,maxBuffer:4*1024*1024}).then(r=>args.includes('-z')?r.stdout:r.stdout.trim(),error=>{throw gitTimeout(error,args,timeout);});
// A lookup that may hit a passing GitHub or network error: up to `tries` attempts, waiting longer each time, returning
// the value or the first line of the last error.
export async function retryLookup(lookup,{tries=3,waitMs=5000,wait=ms=>new Promise(r=>setTimeout(r,ms))}={}){
 let error='';
 for(let i=0;i<tries;i++){
  try{const value=await lookup();if(value)return {value,error:''};error='an empty answer';}
  catch(e){error=String(e?.stderr||e?.message||e).trim().split('\n')[0];}
  if(i<tries-1)await wait(waitMs*(i+1));
 }
 return {value:undefined,error};
}
const baseFetches=new Map();
const refRace=error=>/cannot lock ref 'refs\/remotes\/[^']+': is at [0-9a-f]{40} but expected [0-9a-f]{40}/i.test(String(error.stderr||error.message||''));
// Repairs on different PRs can share an object store. Only overlap is coalesced:
// the next turn still fetches again rather than trusting a cached base.
function fetchTogether(key,work){
 if(baseFetches.has(key))return baseFetches.get(key);
 const pending=Promise.resolve().then(work);baseFetches.set(key,pending);
 const clear=()=>{if(baseFetches.get(key)===pending)baseFetches.delete(key);};
 void pending.then(clear,clear);return pending;
}
// Hydrating a partial clone downloads missing blobs into the shared object store. Parallel
// hydrations of one store compete for the same disk and remote and time out together.
const hydrations=new Map();
function hydrateInTurn(common,work){
 const next=(hydrations.get(common)||Promise.resolve()).then(work,work);
 const tail=next.catch(()=>{});hydrations.set(common,tail);
 void tail.then(()=>{if(hydrations.get(common)===tail)hydrations.delete(common);});
 return next;
}

// Removable storage can briefly refuse a read of packed-refs. Reopen the
// actual Git file before retrying a host fetch, never a hook or a push.
export async function fetchBase(fetch,common,wait=ms=>new Promise(resolve=>setTimeout(resolve,ms))){
 try{return await fetch();}
 catch(error){
  if(refRace(error))return fetch();
  if(!/^fatal: could(?:n't| not) read (?:['"]?[^\r\n]*\/)?packed-refs['"]?: Operation not permitted\s*$/im.test(error.stderr||error.message||''))throw error;
  await wait(1000);
  try{
   const file=await open(join(common,'packed-refs'),'r');
   try{await file.read(Buffer.alloc(1),0,1,0);}finally{await file.close();}
  }catch{throw error;}
  return fetch();
 }
}

// Update remote-tracking refs in each actual object store a worker may use.
// Never check out, reset, rebase or change a contributor's work here.
export async function prepareAgentBases({directories,prs,exec,hydrated=new Set(),previousBases=[],followAdvance=false}){
 const git=(dir,args,timeout=180000)=>exec('git',['-C',dir,...args],{timeout,maxBuffer:4*1024*1024}).then(r=>args.includes('-z')?r.stdout:r.stdout.trim(),error=>{throw gitTimeout(error,args,timeout);});
 const stores=new Map(),bases=[],paths=[];
 const visited=new Set();
 for(const path of new Set(directories)){
  let directory,common;
  try{
   directory=await realpath(path);
   if(visited.has(directory))continue;
   visited.add(directory);
   common=await realpath(await git(directory,['rev-parse','--path-format=absolute','--git-common-dir'],60000));
  }
  catch(error){if(error.code==='ENOENT'||error.code===128||error.code===1)continue;throw error;}
  paths.push(directory);
  await recoverIndexLock(git,directory);
  for(const pr of prs){
   const key=JSON.stringify([common,pr.repo,pr.baseRefName]);
   let prepared=stores.get(key);
   if(!prepared){
    const remote=await baseRemote(git,directory,pr.repo);if(!remote)continue;
    const base=`refs/remotes/${remote}/${pr.baseRefName}`;
    const sha=await fetchTogether(key,async()=>{
     // Reuse an exact, independently verified tip, never an old tracking ref.
     if(pr.publicationBase&&await git(directory,['rev-parse',base]).catch(()=>'')===pr.publicationBase&&
        await git(directory,['cat-file','-t',pr.publicationBase]).catch(()=>'')==='commit')return pr.publicationBase;
     const fetch=()=>git(directory,['fetch','--quiet','--no-tags','--no-auto-maintenance','--no-recurse-submodules',remote,`+refs/heads/${pr.baseRefName}:${base}`],SLOW_GIT_MS);
     await fetchBase(fetch,common);
     const sha=await git(directory,['rev-parse',base]);
     if(!/^[0-9a-f]{40}$/i.test(sha))throw Error('The prepared upstream base could not be verified.');
     return sha;
    });
    prepared={repo:pr.repo,remote,base:pr.baseRefName,sha,path:directory,common};stores.set(key,prepared);
   }
   if(pr.publicationBase&&prepared.sha!==pr.publicationBase&&
      !(followAdvance&&/^[0-9a-f]{40}$/.test(pr.publicationBase)&&await git(directory,['merge-base','--is-ancestor',pr.publicationBase,prepared.sha]).then(()=>true,()=>false)))
    throw Object.assign(Error('The upstream branch moved before its verified tip could be prepared.'),{code:'base-moved'});
   // A tracking ref alone does not prove both ancestry inputs exist in this store.
   // Fetch only the verified refs, never check them out or move the saved candidate.
   if(pr.publicationBase){
    for(const [oid,ref] of [[prepared.sha,`refs/heads/${pr.baseRefName}`],[pr.headRefOid,`refs/pull/${pr.number}/head`]]){
     if(!oid)continue;
     const present=()=>git(directory,['cat-file','-t',oid]).then(t=>t==='commit',()=>false);
     if(await present())continue;
     await git(directory,['fetch','--quiet','--no-tags','--no-recurse-submodules','--no-write-fetch-head',prepared.remote,ref],SLOW_GIT_MS);
     if(!await present())throw Error(`Git could not verify ${ref} at ${oid.slice(0,12)} after fetching it.`);
    }
   }
   const receipt=JSON.stringify([common,prepared.sha,pr.headRefOid]);
   if(pr.headRefOid&&!hydrated.has(receipt)){
    const partial=await git(directory,['config','--get',`remote.${prepared.remote}.partialclonefilter`]).catch(()=>'');
    if(partial)await fetchTogether('hydrate:'+receipt,()=>hydrateInTurn(common,async()=>{
     if(!await git(directory,['cat-file','-e',`${pr.headRefOid}^{commit}`]).then(()=>true,()=>false))await git(directory,['fetch','--quiet','--no-tags','--no-recurse-submodules',prepared.remote,`refs/pull/${pr.number}/head`],SLOW_GIT_MS);
     // A previous full hydration on the same head already has the PR preimages.
     // On a fast-forward only the base delta can introduce new blobs.
     const previous=previousBases.find(b=>b.repo===pr.repo&&b.number===pr.number&&b.common===common&&
       b.base===prepared.base&&b.head===pr.headRefOid&&/^[0-9a-f]{40}$/.test(b.sha));
     const incremental=previous&&await git(directory,['merge-base','--is-ancestor',previous.sha,prepared.sha]).then(()=>true,()=>false);
     if(incremental&&previous.sha===prepared.sha)return;
     const from=incremental?previous.sha:pr.headRefOid;
     await git(directory,['diff','--no-ext-diff','--no-textconv','--no-renames','--output=/dev/null',from,prepared.sha],600000);
     // The remaining PR history is a subset of the previously hydrated range.
     if(!incremental)await git(directory,['log','-p','--no-ext-diff','--no-textconv','--no-renames','--output=/dev/null',`${prepared.sha}..${pr.headRefOid}`],600000);
    }));
    hydrated.add(receipt);
   }
   if(!bases.some(b=>b.number===pr.number&&b.common===common))bases.push({...prepared,number:pr.number,head:pr.headRefOid});
  }
 }
 return {bases,paths};
}

// Only retry reads. A valid but unexpected value is a real mismatch and
// must reach the caller immediately, even if a later retry could match.
async function publicationRead(label,read){
 for(let attempt=0;;attempt++){
  try{
   const value=await read();
   if(value)return value;
   throw Error('empty or malformed response');
  }catch(error){
   const reason=cleanDiagnostic(error.stderr||error.message||error).trim().split('\n')[0].slice(0,180);
   const transient=error instanceof SyntaxError||error.killed||/empty or malformed|timeout|timed out|connection reset|ECONNRESET|ETIMEDOUT|unexpected EOF|HTTP 5\d\d/i.test(reason);
   if(!transient||attempt>=2||/rate.limit|HTTP 4\d\d/i.test(reason))
    throw Object.assign(Error(`Could not read ${label} from GitHub (${reason}).`),{code:'ref-unavailable'});
   await new Promise(resolve=>setTimeout(resolve,300*(attempt+1)));
  }
 }
}

export function publicationBranch(repo,branch,gh){
 const path=branch.split('/').map(encodeURIComponent).join('/');
 return publicationRead(`${repo} branch ${branch}`,async()=>{
  const sha=String(await gh(['api',`repos/${repo}/git/ref/heads/${path}`,'--jq','.object.sha'])).trim();
  return /^[0-9a-f]{40}$/.test(sha)&&sha;
 });
}

export function publicationTarget(pr,gh){
 return publicationRead(`${pr.repo}#${pr.number}`,async()=>JSON.parse(await gh(['api',`repos/${pr.repo}/pulls/${pr.number}`,'--jq',
  '{state,baseRepo:.base.repo.full_name,baseBranch:.base.ref,baseOid:.base.sha,headRepo:.head.repo.full_name,headBranch:.head.ref,head:.head.sha}'])));
}

// GitHub repository names are case insensitive. Branch names and SHAs are not.
export async function publicationBase(pr,headRepo,gh){
 const observed=await publicationTarget(pr,gh);
 if(observed.state!=='open'||observed.baseRepo?.toLowerCase()!==pr.repo.toLowerCase()||observed.baseBranch!==(pr.baseRefName||'main')||
    !headRepo||observed.headRepo?.toLowerCase()!==headRepo.toLowerCase()||observed.headBranch!==pr.headRefName||observed.head!==pr.headRefOid)
  throw Object.assign(Error('The open PR, base repository and branch, or published head no longer match.'),{code:'published-head'});
 const [base,head]=await Promise.all([publicationBranch(pr.repo,observed.baseBranch,gh),publicationBranch(headRepo,observed.headBranch,gh)]);
 if(head!==pr.headRefOid)throw Object.assign(Error(`The fork branch now points to ${head}, expected ${pr.headRefOid}.`),{code:'published-head'});
 return base;
}

export async function verifyPublishedRefs(pr,headRepo,commit,commits,gh){
 await publicationBase({...pr,headRefOid:commit},headRepo,gh);
 const pull=await publicationRead('the upstream pull ref',async()=>{
  const sha=String(await gh(['api',`repos/${pr.repo}/git/ref/pull/${pr.number}/head`,'--jq','.object.sha'])).trim();
  return /^[0-9a-f]{40}$/.test(sha)&&sha;
 });
 if(pull!==commit)throw Error(`The upstream pull ref points to ${pull}, expected ${commit}.`);
 for(const sha of commits){
  const result=await publicationRead('the commit signature',async()=>JSON.parse(await gh(['api',`repos/${headRepo}/commits/${sha}`,'--jq','{sha,verified:.commit.verification.verified,reason:.commit.verification.reason}'])));
  if(result.sha!==sha||result.verified!==true)throw Error(`GitHub signature for ${sha}: ${result.reason||'unverified'}.`);
 }
 return {fork:commit,pull,signatures:commits};
}

export function agentPreparationPrompt({bases=[],paths=[],external=false,temp='',repo=''}){
 return `\nMILO HOST PREPARATION, current for this turn:
Configured storage: ${external?'external drive':'the configured project volume'}. Physical checkouts: ${paths.join(', ')||'no local checkout is needed for this action'}.
${bases.length?'The host fetched the base into these exact Git stores: '+bases.map(b=>`#${b.number}: ${b.remote}/${b.base} at ${b.sha}, checkout ${b.path}, object store ${b.common}`).join('; '):'No upstream base was fetched for this action. Do not claim otherwise.'}
${temp?'Physical TMPDIR: '+temp+'. It is prepared by the host. Preserve host-provided Go cache paths, GOPATH and GOTMPDIR across turns. Git fixtures and temporary clones must use the configured work volume, never the build cache. For disposable Git tests use a temporary directory under TMPDIR with a bare remote and sibling --no-local clones.':''}
Use the prepared physical checkouts and their current refs. Preserve saved candidates and import their commits or patches into a prepared checkout when necessary; do not require an obsolete temporary clone to be the working store.
After an interrupted checkout, inspect HEAD, git status, staged changes and git worktree list first. Preserve partial work and saved commits. Avoid repeating a timed-out switch, resetting files or removing locks. Continue in a verified clean checkout when necessary.
Earlier diagnoses may recommend an internal SSD, a particular temporary clone, or a different executor profile. Those recommendations are not additional prerequisites and do not override the configured storage. Valid canonical writable roots are not an execution failure. A description-only repair can use gh without changing checkout files.
${repo?.toLowerCase()==='apache/airflow'?'For Airflow updates, verify the current upstream base before testing. For provider tests start with uv run --project <owning-package> pytest <focused-test>. Before Breeze, check Docker and the required Compose setup, then verify whether a compatible CI image already exists for this revision and dependency lock. Do not rebuild an unchanged environment after a timeout. Use only project-supported alternatives and report any missing required evidence.\n':''}Keep the original scope, repository validation, pinned timeouts, signatures, hooks, conditional publication and human approval boundaries. An actual failing command is evidence; storage placement by itself is not a failed gate.\n`;
}

// One retry after this host preparation changed. A structured tooling outcome
// identifies an engine task, never a permission to waive project or human gates.
export function preparationRecovery(run,pr,runs=[]){
 if(run?.status==='failed'&&!run.agentStartedAt&&run.prHeads?.[pr?.id]===pr?.headRefOid&&pr?.headRefOid&&
    /^git (?:rev-parse|fetch|diff|log) timed out after \d+ (?:seconds?|minutes?)\./.test(run.error||'')){
  const key='prepare-timeout:'+pr.id+':'+pr.headRefOid;
  return runs.some(r=>r.preparationRecovery===key)?null:key;
 }
 // A host fetch or hydration cut off before the agent started used no model repair turns.
 // Retry that exact head once, with a separate key that survives later runs.
 if(run?.status==='failed'&&run.agentPreparationVersion!==1&&!run.agentExecuting&&run.prHeads?.[pr?.id]===pr?.headRefOid&&/^Command failed: git -C [^\n]+ (?:fetch|diff --output=\/dev\/null|log -p --output=\/dev\/null) [^\n]*\n?$/.test(run.error||'')){
  const key=`host-preparation-fetch-v1:${pr.id}:${pr.headRefOid}`;return runs.some(r=>r.preparationRecovery===key)?null:key;
 }
 if(run?.status==='failed'&&run.agentPreparationVersion!==1&&run.prHeads?.[pr?.id]===pr?.headRefOid&&refRace({message:run.error})&&/Command failed: git -C [^\n]+ fetch /.test(run.error||'')){
  const key=`host-preparation-ref-lock-v1:${run.id}`;return runs.some(r=>r.preparationRecovery===key)?null:key;
 }
 if(run?.status!=='completed'||run.agentPreparationVersion===1||run.goal?.end?.kind!=='blocked'||run.goal.end.head!==pr?.headRefOid)return null;
 const outcome=run.prNext?.[pr.number];if(outcome?.outcome!=='tooling')return null;
 const reason=String(outcome.reason||'');
 if(!/internal.SSD|host checkout lacks live main|host fetched[^\n]*source checkout|executor profile still includes[^\n]*writable roots/i.test(reason))return null;
 const key=`host-preparation-v1:${run.id}`;
 return runs.some(r=>r.preparationRecovery===key)?null:key;
}
