import {realpath} from 'node:fs/promises';
import {baseRemote} from './push-target.js';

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

// Update remote-tracking refs in each actual object store a worker may use.
// Never check out, reset, rebase or change a contributor's work here.
export async function prepareAgentBases({directories,prs,exec,hydrated=new Set()}){
 const git=(dir,args,timeout=180000)=>exec('git',['-C',dir,...args],{timeout,maxBuffer:4*1024*1024}).then(r=>r.stdout.trim());
 const stores=new Map(),bases=[],paths=[];
 for(const path of directories){
  let directory,common;
  try{directory=await realpath(path);common=await realpath(await git(directory,['rev-parse','--path-format=absolute','--git-common-dir'],10000));}
  catch(error){if(error.code==='ENOENT'||error.code===128||error.code===1)continue;throw error;}
  if(paths.includes(directory))continue;paths.push(directory);
  for(const pr of prs){
   const key=JSON.stringify([common,pr.repo,pr.baseRefName]);
   let prepared=stores.get(key);
   if(!prepared){
    const remote=await baseRemote(git,directory,pr.repo);if(!remote)continue;
    const base=`refs/remotes/${remote}/${pr.baseRefName}`;
    const sha=await fetchTogether(key,async()=>{
     const fetch=()=>git(directory,['fetch','--quiet','--no-tags',remote,`+refs/heads/${pr.baseRefName}:${base}`]);
     try{await fetch();}catch(error){if(!refRace(error))throw error;await fetch();}
     const sha=await git(directory,['rev-parse',base]);
     if(!/^[0-9a-f]{40}$/i.test(sha))throw Error('The prepared upstream base could not be verified.');
     return sha;
    });
    prepared={repo:pr.repo,remote,base:pr.baseRefName,sha,path:directory,common};stores.set(key,prepared);
   }
   const receipt=JSON.stringify([common,prepared.sha,pr.headRefOid]);
   if(pr.headRefOid&&!hydrated.has(receipt)){
    const partial=await git(directory,['config','--get',`remote.${prepared.remote}.partialclonefilter`]).catch(()=>'');
    if(partial){
     if(!await git(directory,['cat-file','-e',`${pr.headRefOid}^{commit}`]).then(()=>true,()=>false))await git(directory,['fetch','--quiet','--no-tags',prepared.remote,`refs/pull/${pr.number}/head`]);
     const ref=`refs/remotes/${prepared.remote}/${prepared.base}`;
     await git(directory,['diff','--output=/dev/null',pr.headRefOid,ref],600000);
     await git(directory,['log','-p','--output=/dev/null',`${ref}..${pr.headRefOid}`],600000);
    }
    hydrated.add(receipt);
   }
   if(!bases.some(b=>b.number===pr.number&&b.common===common))bases.push({...prepared,number:pr.number});
  }
 }
 return {bases,paths};
}

export function agentPreparationPrompt({bases=[],paths=[],external=false,temp=''}){
 return `\nWARP SPEED HOST PREPARATION, current for this turn:
Configured storage: ${external?'external drive':'the configured project volume'}. Physical checkouts: ${paths.join(', ')||'no local checkout is needed for this action'}.
${bases.length?'The host fetched the base into these exact Git stores: '+bases.map(b=>`#${b.number}: ${b.remote}/${b.base} at ${b.sha}, checkout ${b.path}, object store ${b.common}`).join('; '):'No upstream base was fetched for this action. Do not claim otherwise.'}
${temp?'Physical TMPDIR: '+temp+'. It is prepared by the host.':''}
Use the prepared physical checkouts and their current refs. Preserve saved candidates and import their commits or patches into a prepared checkout when necessary; do not require an obsolete temporary clone to be the working store.
Earlier diagnoses may recommend an internal SSD, a particular temporary clone, or a different executor profile. Those recommendations are not additional prerequisites and do not override the configured storage. Valid canonical writable roots are not an execution failure. A description-only repair can use gh without changing checkout files.
Keep the original scope, repository validation, pinned timeouts, signatures, hooks, conditional publication and human approval boundaries. An actual failing command is evidence; storage placement by itself is not a failed gate.\n`;
}

// One retry after this host preparation changed. A structured tooling outcome
// identifies an engine task, never a permission to waive project or human gates.
export function preparationRecovery(run,pr,runs=[]){
 // A host fetch cut off before the agent started used no model repair turns.
 // Retry that exact head once, with a separate key that survives later runs.
 if(run?.status==='failed'&&run.agentPreparationVersion!==1&&!run.agentExecuting&&run.prHeads?.[pr?.id]===pr?.headRefOid&&/^Command failed: git -C [^\n]+ fetch [^\n]*\n?$/.test(run.error||'')){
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
