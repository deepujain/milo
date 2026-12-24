// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import {access,constants} from 'node:fs/promises';
import {join,delimiter,isAbsolute} from 'node:path';

// Check only mandatory host tools. Workspace installs, file-specific checks
// and optional verification belong to the worker and the publication gates.
export async function hostBlocker({project,home,path=process.env.PATH,checks=project.checks,probe}){
 const tools=new Set(['git']);
 if(project.provider==='github')tools.add('gh');
 for(const r of checks?.requirements||[]){
  if(r.optional)continue;
  for(const cmd of r.run.split('&&')){
   const tool=cmd.trim().match(/^([\w.+-]+)\s+(?:--version|-V|version)$/)?.[1];
   if(tool)tools.add(tool);
  }
 }
 const installed=probe|| (async name=>{
  for(const dir of (path||'').split(delimiter).filter(isAbsolute)){
   try{await access(join(dir,name),constants.X_OK);return true;}catch{}
  }
  return false;
 });
 for(const tool of tools)if(!await installed(tool))return 'Missing required tool '+tool+'.';
 if(home)try{await access(home,constants.W_OK|constants.X_OK);}catch{return 'The project workspace is unavailable or read-only.';}
 return '';
}

export function issueBlocker(issue,login,{assignmentRequired=false}={}){
 if(issue.state!=='OPEN')return 'closed';
 const assigned=issue.assignees||[];
 if(assigned.length&&!assigned.some(a=>a.login.toLowerCase()===login.toLowerCase()))return 'assigned to another contributor';
 if(assignmentRequired&&!assigned.length)return 'waiting for assignment';
 const gate=issue.labels?.find(l=>/^needs[:/ ]\s*(triage|design|unblock)/i.test(l.name));
 return gate?'waiting for '+gate.name:'';
}

// Keep short holds separate from permanently dropped issues. Limit API work
// per project per pass, including a pass where every candidate is blocked.
export async function screenedLaunch({choose,check,holds={},now=Date.now(),limit=4}){
 const active=Object.fromEntries(Object.entries(holds).filter(([,v])=>v.until>now));
 let reason='';
 for(let i=0;i<limit;i++){
  const next=choose(active);
  if(!next.launch){
   if(!Object.keys(active).length||(!next.triage&&!reason))return {...next,holds:active};
   break;
  }
  try{reason=await check(next.launch);}
  catch{return {wait:'Issue access unavailable. Retrying on the next pass.',holds:active};}
  if(!reason)return {...next,holds:active};
  active[next.launch]={reason,until:now+30*60000};
 }
 return {wait:reason||Object.values(active)[0]?.reason||'Waiting for issue eligibility.',holds:active};
}
