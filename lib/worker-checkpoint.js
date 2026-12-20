// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import {randomUUID} from 'node:crypto';
import {join} from 'node:path';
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
export async function checkpointTrees({run,ticket,home,repo,tasks,exec,restore=false}){
 if(!home||!tasks.length||!ownsDispatch(run,ticket))return '';
 const notes=[],trees=[];
 for(const task of tasks.slice(0,10)){
  const saved=restore?ticket.prior?.workspaces?.find(t=>t.label===task.label&&t.repo===repo):null;
  if(restore&&!saved)continue;
  const tree=await workspaceReceipt({home,repo,task,exec,saved}).catch(()=>null);
  if(!ownsDispatch(run,ticket))return '';
  if(!tree)continue;
  trees.push(tree);
  if(saved){
   task.path=join(home,tree.name);
   notes.push(task.label+' in '+tree.name+' at '+tree.head);
  }
 }
 if(trees.length||restore)run.checkpoint.workspaces=trees;
 if(!notes.length)return '';
 return '\nRecovered workspace verified on disk. '+notes.join(', ')+'. Last stage '+(ticket.prior.stage||ticket.prior.phase)+', round '+(ticket.prior.round||0)+'. Inspect uncommitted changes, current upstream head and existing PRs first. Continue from the first unfinished step. Reuse only evidence matching the exact inputs. All publication checks still apply.\n';
}
