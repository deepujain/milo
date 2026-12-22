// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import {randomUUID} from 'node:crypto';
import {join} from 'node:path';
import {captureHandoff,handoffPrompt} from './worker-handoff.js';
import {workspaceReceipt} from './worker-workspace.js';

// The run id survives a resumed conversation. The dispatch id never does.
export function beginDispatch(run,prior,now=Date.now()){
 const previous=prior?.checkpoint;
 const ticket={id:randomUUID(),prior:previous};
 run.checkpoint={dispatch:ticket.id,from:previous?.dispatch,attempt:(previous?.attempt||0)+1,
  phase:'preparing',heartbeat:new Date(now).toISOString(),workspaces:previous?.workspaces||[]};
 return ticket;
}
export const ownsDispatch=(run,ticket)=>run.checkpoint?.dispatch===ticket.id&&!run.checkpoint.interruptedAt;
export function pulse(run,ticket,phase,now=Date.now()){
 if(!ownsDispatch(run,ticket))return false;
 const cp=run.checkpoint;
 cp.phase=phase;
 cp.heartbeat=new Date(now).toISOString();
 cp.stage=run.progress?.at(-1)?.stage||cp.stage;
 cp.round=run.goal?.rounds?.length||0;
 cp.activity=run.lastActivityAt||run.startedAt;
 return true;
}
export function interruptDispatch(run,now=Date.now()){
 if(!run.checkpoint)return;
 run.agentExecuting=false;
 run.checkpoint.interruptedAt=new Date(now).toISOString();
 run.checkpoint.phase='interrupted';
}
// A receipt grants access only to a known task in this project. Count
// changes without collecting names, file contents or invoking an external
// diff driver. A timeout or large tree leaves status unknown, never clean.
async function treeState(path,tree,exec){
 const result={name:tree.name,head:tree.head,dirty:null,changes:null};
 try{
  const {stdout}=await exec('git',['--no-optional-locks','-C',path,'-c','core.fsmonitor=false',
   'status','--porcelain=v1','-z','--no-renames','--untracked-files=normal','--ignore-submodules=all'],
   {timeout:3000,maxBuffer:128*1024});
  if(stdout&&!stdout.endsWith('\0'))return result;
  result.changes=stdout.split('\0').length-1;
  result.dirty=result.changes>0;
 }catch{}
 return result;
}

export async function checkpointTrees({run,ticket,home,repo,tasks,exec,restore=false,prs=[]}){
 if(!home||!tasks.length||!ownsDispatch(run,ticket))return '';
 const trees=[],states=[],paths=[];
 for(const task of tasks.slice(0,10)){
  const saved=restore?ticket.prior?.workspaces?.find(t=>t.label===task.label&&t.repo===repo):null;
  if(restore&&!saved)continue;
  const tree=await workspaceReceipt({home,repo,task,exec,saved}).catch(()=>null);
  if(!ownsDispatch(run,ticket))return '';
  if(!tree)continue;
  const path=join(home,tree.name);
  trees.push(tree);
  states.push(await treeState(path,tree,exec));
  if(!ownsDispatch(run,ticket))return '';
  if(saved)paths.push({task,path});
 }
 if(restore&&!trees.length){
  run.checkpoint.workspaces=[];
  delete run.checkpoint.handoff;
  return '';
 }
 for(const {task,path} of paths)task.path=path;
 const prior=restore?ticket.prior.handoff||ticket.prior:null;
 const handoff=captureHandoff({run,trees:states,prs,prior});
 run.checkpoint.workspaces=trees;
 run.checkpoint.handoff=handoff;
 return restore?handoffPrompt(run):'';
}
