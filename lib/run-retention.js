// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import {lstat,readdir,readFile,realpath,rmdir,unlink} from 'node:fs/promises';
import {basename,join,resolve} from 'node:path';
import {pastActivityWindow,targetForRun} from '../public/run-progress.js';

// Old logs are disposable. Keep only the accounting and PR linkage used by
// Tokenomics, Journey and the scheduler. Never invoke the lazy body getters.
const fields=['id','kind','action','status','intent','startedAt','finishedAt','agentStartedAt','agent','model','agentModel',
 'scope','projectIds','prId','prIds','head','prHeads','prSize','spend','spendMeter','origin','monitorNudge','startedRun','refused','learned','carriedOn','abandonedAt','issueTask','issueUrls','issueShortlist','validationRecovery',
 'autoImprove','improvementKeys','improvementProject','improvementResults'];
function receipt(run){
 const result={historyExpired:true,cleanupPending:true};
 for(const key of fields)if(run[key]!==undefined)result[key]=run[key];
 if(run.improvementKeys?.length&&Array.isArray(run.fixes))result.fixes=run.fixes.map(({key,fix,problem},i)=>({key:key||run.improvementKeys[i],fix,problem}));
 const target=targetForRun(run);
 if(target)result.healthFacts={target,head:run.goal?.end?.head};
 if(run.healthTargets)result.healthTargets=run.healthTargets;
 if(run.archive?.length)result.archive=run.archive;
 return result;
}

function neededForRecovery(r,now){
 if(r.resumeGoal||r.resumeTest||r.launchRetry?.until>now)return true;
 // Protect unrecorded analysis and any pending signature verification.
 if(r.intent==='self-improve'&&r.status==='completed'&&!r.learned)return true;
 if(r.improvementKeys?.some(k=>!r.improvementResults?.[k]))return true;
 if(r.abandonedAt)return false;
 return r.savedWork||r.handover||r.handovers?.length||r.launchHandoff||r.userCommitMessage||r.userPRBody||
  (!r.carriedOn&&r.issueTask==='implement'&&(r.validationCommit||r.validationTree||r.issueShortlist?.issues?.some(i=>i.handover)));
}

export function trimActivity(state,{now=Date.now(),alive=()=>false}={}){
 const open=new Map(state.prs.filter(p=>p.state==='OPEN').map(p=>[p.id,p.headRefOid]));
 const seen=new Set(),keep=new Set();
 for(const item of state.prQueue?.items||[])if(!pastActivityWindow(item,now))keep.add(item.runId);
 for(const batch of state.batches||[])if(!pastActivityWindow(batch,now))for(const p of batch.projects||[])keep.add(p.runId);
 // Runs are newest first. Protect the most recent decision and proof for
 // each open PR, active handovers and inputs of pending work.
 for(const r of state.runs){
  if(r.historyExpired)continue;
  if(!pastActivityWindow(r,now)||alive(r.id)||neededForRecovery(r,now))keep.add(r.id);
  if(r.kind==='command'){
   for(const id of [r.prId,...(r.prIds||[])])if(open.has(id)){
    const key=id+':'+(r.intent||r.action);
    if(!seen.has(key)){seen.add(key);keep.add(r.id);}
    if(r.goal?.end?.publication||r.publicationNeedsDiagnosis||r.goal?.approvalWait?.head&&r.goal.approvalWait.head===open.get(id))keep.add(r.id);
   }
   if(r.issueTask==='discover'||r.issueTask==='assess'){
    const key=JSON.stringify([r.issueTask,r.projectIds,r.scope]);
    if(!seen.has(key)){seen.add(key);keep.add(r.id);}
   }
  }
  if(keep.has(r.id))for(const ref of [r.resumeRunId,r.planRunId,r.carriedFrom,r.continueRunId])if(ref)keep.add(ref);
 }
 const batches=state.batches||[];
 const retained=batches.filter(b=>!pastActivityWindow(b,now));
 let count=batches.length-retained.length;
 if(count)state.batches=retained;
 state.runs=state.runs.map(r=>{
  if(r.historyExpired||keep.has(r.id)||!r.id||!/^[-\w]+$/.test(r.id))return r;
  count++;
  return receipt(r);
 });
 return count;
}

const optional=async promise=>promise.catch(e=>{if(e.code!=='ENOENT')throw e;});
const files=['agent-log.txt','report.md','context.json','session.jsonl','run.json'];
async function removeArchive(base,dir,id){
 // An old checkout name may be a symlink. Only accept the exact expected
 // layout under our archive, with the matching run ID in the archive record.
 if(typeof dir!=='string')return;
 const path=await optional(realpath(dir));
 if(!path||!path.startsWith(base+'/'))return;
 const parts=path.slice(base.length+1).split('/');
 if(parts.length!==4||!/^\d{4}-\d{2}-\d{2}$/.test(parts[2])||!/^[-\w.]+-\d+$/.test(parts[3]))return;
 const meta=join(path,'run.json');
 if(!(await optional(lstat(meta)))?.isFile())return;
 if(JSON.parse(await readFile(meta,'utf8')).id!==id)return;
 for(const name of files)await optional(unlink(join(path,name)));
 await rmdir(path).catch(e=>{if(!['ENOTEMPTY','ENOENT'].includes(e.code))throw e;});
}

// A checkpoint must stop referencing the files before the first unlink.
// Interrupted sweeps resume from the pending receipts on the next pass.
export async function pruneHistory(store,dataDir,options={}){
 const {state}=store;
 const count=trimActivity(state,options);
 if(count)store.save();
 const pending=state.runs.filter(r=>r.historyExpired&&r.cleanupPending&&/^[-\w]+$/.test(r.id));
 if(!pending.length)return {count,cleaned:0};
 if(!store.flush())return {count,cleaned:0,errors:pending.length};
 const root=await realpath(dataDir),archive=join(root,'archive');
 const target=await optional(realpath(archive));
 if(target&&target!==archive){
  const external=options.externalRoot&&await optional(realpath(options.externalRoot));
  if(!external||target!==resolve(external,'.archive',basename(root)+'-archive'))throw Error('Unexpected run archive location');
 }
 const offline=!target&&Boolean(await optional(lstat(archive)));
 const byId=new Map(pending.map(r=>[r.id,[]]));
 for(const [dir,pattern] of [
  ['run-details',/^([\w-]+?)(?:-[a-f0-9]{64})?\.json$/],
  ['progress',/^([\w-]+)\.json$/],['logs',/^([\w-]+)\.log(?:\.done)?$/],['archive/logs',/^([\w-]+)\.log\.gz$/]
 ]){
  if(!target&&dir==='archive/logs')continue;
  const folder=join(root,dir),info=await optional(lstat(folder));
  if(!info)continue;
  if(!info.isDirectory())throw Error('Unexpected run history directory: '+dir);
  for(const name of await readdir(folder)){
   const match=pattern.exec(name);
   if(match)byId.get(match[1])?.push(join(folder,name));
  }
 }
 let cleaned=0,errors=0;
 for(const r of pending){
  try{
   for(const path of byId.get(r.id))await optional(unlink(path));
   if(offline){errors++;continue;}
   if(target)for(const path of r.archive||[])await removeArchive(target,path,r.id);
   delete r.archive;delete r.cleanupPending;cleaned++;
  }catch{errors++;}
 }
 if(cleaned)store.save();
 return {count,cleaned,errors};
}
