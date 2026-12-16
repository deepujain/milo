// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import {queueSettingsText} from './projects.js';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {join,resolve,dirname} from 'node:path';

const commandReference='library/references/commands.md';
const stages={
 testing:[],
 review:['library/skills/pr-review/SKILL.md'],
 repair:['library/references/execution-guardrails.md'],
 checks:['library/references/contribution-quality.md'],
 delivery:[commandReference,'library/references/pr-lifecycle.md'],
};

// The worker already has a route. An explicit issue launch has its own contract
// in the issue prompt and must not acquire the queue's repair or discovery steps.
function launchContract(text,{issueTask,next}){
 const row=next?'| `Warp Speed launch <project> next`':'| `Warp Speed launch [project]`';
 // Keep shared constraints and unfamiliar sections. Only trim the chat router,
 // the command-specific rows and the queue steps that don't apply to this route.
 const kept=[];
 let section='';
 for(const block of text.split(/\n\n+/)){
  if(block.startsWith('## '))section=block;
  if(section==='## Removed commands'||section==='## Command aliases')continue;
  if(block.startsWith('| Command |')||block.startsWith('| Public command |')){
   const selected=block.startsWith('| Public')?'| `launch`':row;
   if(issueTask&&selected===row)continue;
   // Fall back to the full table if the reference changes shape.
   const lines=block.split('\n');
   kept.push(lines.some(line=>line.startsWith(selected))?
    lines.filter(line=>!line.startsWith('| `')||line.startsWith(selected)).join('\n'):block);
  }else if(section==='## Bootstrap, Repair and Launch execution'){
   if(block.startsWith('Accept the obvious '))continue;
   if(block===section)kept.push('## Launch execution');
   else for(const step of block.split(/(?=^- )/m)){
    if(!step.startsWith('- `Warp Speed ')||!issueTask&&step.startsWith('- `Warp Speed launch '))kept.push(step.trimEnd());
   }
  }else if(section==='## Agent execution'){
   kept.push(block.replace(/^Autopilot, Goal and Chain [\s\S]*?\(delivery-commands\.md\) when one is invoked\.\n/,''));
  }else if(!issueTask||section!=='## Runtime compatibility'||!block.startsWith('The internal graph mode '))kept.push(block);
 }
 return kept.join('\n\n');
}

// Only omit clearly unrelated adapter sections. Keep mixed and unfamiliar headings,
// the policy preamble and code examples intact. Repository AGENTS.md is always whole.
const nonTestingSteps=new Set([
 'issue selection','issue selection preferences','select work','pick an issue','pick and claim the issue',
 'commit','commit and push','push','push and open pr','open the pr','publication','pr publication',
 'pr description','pr description and handoff','pr body','review','pr review','shepherd the pr','trigger phrases',
]);
function testingAdapter(text){
 let fence='',omitSection=false,omitStep=false;
 const kept=[];
 for(const line of text.split('\n')){
  const mark=/^ {0,3}(`{3,}|~{3,})/.exec(line)?.[1];
  if(fence){
   if(mark?.startsWith(fence)&&line.trim()===mark)fence='';
  }else if(mark)fence=mark;
  else{
   const title=/^#{1,6}\s+(?:[\d.]+\s+)?(.+)/.exec(line)?.[1];
   if(title){
    const name=title.trim().toLowerCase().replace(/\s+- the agent runs (commit|push) directly$/,'').replace(/\s+\((new contributions only|sign-off required)\)$/,'');
    omitSection=nonTestingSteps.has(name);
   }
   // Some adapters use numbered steps instead of headings. Only their indented body belongs to the step.
   if(/^\S/.test(line)){
    const step=/^\d+\.\s+\*\*(.+?)\.?\*\*\s*$/.exec(line)?.[1];
    omitStep=nonTestingSteps.has(step?.toLowerCase());
   }
  }
  if(!omitSection&&!omitStep)kept.push(line);
 }
 const excerpt=kept.join('\n');
 return excerpt===text?text:'[Testing excerpt. Consult the source above for any additional policy that applies to the scenario.]\n'+excerpt;
}

// Contents travel with the saved conversation. Hashes decide what needs refreshing;
// a restart or a failed turn cannot make a scheduled read count as loaded policy.
export async function stageGuidance({root,spec,scope=[],dirs=[],stage='review',previous,read=path=>readFile(path,'utf8')}){
 if(!stages[stage])stage='review';
 const adapters=new Set(scope.map(p=>p.adapter).filter(Boolean).map(p=>p.startsWith('/')?p:join(root,p)));
 const paths=new Set([
  ...['SKILL.md',...stages[stage]].map(p=>join(root,p)),
  ...adapters,
  ...dirs.map(d=>join(d,'AGENTS.md')),
  ...Object.keys(previous?.files||{}),
 ]);
 if(stage!=='delivery')paths.delete(join(root,commandReference));
 const files={},updates=[];
 for(const path of paths){
  if(previous?.version===1&&Object.entries(stages).some(([s,paths])=>s!==stage&&paths.some(x=>path===join(root,x)))){files[path]=previous.files[path];continue;}
  let text;
  try{text=await read(path);}catch(e){if(e.code!=='ENOENT')throw e;text=null;}
  // Hash what the conversation actually receives so a later Goal loads the full policy.
  if(spec?.command==='launch'&&text!==null){
   if(path===join(root,'SKILL.md')){
    const route=spec.issueTask?'Launch only the selected issues.':
     'Repair existing PRs first. '+(spec.next?'Launch at most one eligible issue.':'Launch eligible issues up to the live cap.');
    text=text.replace(/^Primary chat commands: .+(?:\n.+)*/m,
     `Routing is complete. ${route} Follow the supplied scope and permissions. Skip chat command lookup in linked guidance.`);
   }
   if(path===join(root,commandReference))text=launchContract(text,spec);
  }
  if(stage==='testing'&&adapters.has(path)&&text!==null)text=testingAdapter(text);
  const hash=text===null?null:createHash('sha256').update(text).digest('hex');
  files[path]=hash;
  if(previous?.version!==1||previous.files?.[path]!==hash){
   updates.push(text===null?`Policy unavailable or removed: ${path}. Verify the applicable policy before acting.`:`--- ${path} (sha256 ${hash}) ---\n${text}\n--- end ${path} ---`);
  }
 }
 const manifest={version:1,stage,files};
 return {manifest,prompt:`STAGE GUIDANCE v1 (${stage}). The attached policy is part of this saved conversation. Apply only the current stage and follow linked guidance when its condition applies. Reuse unchanged guidance; load another stage's owner only when entering that stage.\n${updates.length?updates.join('\n'):'No policy changed since the attached manifest.'}\nStage manifest: ${JSON.stringify(manifest)}${queueSettingsText(scope)}`};
}

// Record a linked reference only when a successful read actually supplied its full text to the conversation.
export async function loadedGuidance({manifest,commands=[],read=path=>readFile(path,'utf8')}){
 const files={...manifest.files},queue=Object.keys(files),seen=new Set();
 for(const path of queue){
  if(seen.has(path))continue;seen.add(path);
  let content;try{content=await read(path);}catch{continue;}
  for(const m of content.matchAll(/\]\(([^)]+\.md)(?:#[^)]*)?\)/g)){
   if(/^[a-z]+:/i.test(m[1]))continue;
   const linked=resolve(dirname(path),m[1]);
   if(seen.has(linked)||!commands.some(c=>/Exit: 0\s*$/.test(c)&&c.includes(m[1].split('/').at(-1))))continue;
   let text;try{text=await read(linked);}catch{continue;}
   if(!commands.some(c=>/Exit: 0\s*$/.test(c)&&c.includes(text)))continue;
   files[linked]=createHash('sha256').update(text).digest('hex');queue.push(linked);
  }
 }
 return {...manifest,files};
}

// A saved conversation is reusable only for the same selected work, authority, policy line and agent transport.
export function compatibleConversation(run,{spec,worker,prIds,projectIds=spec.scope.some(p=>p.branch||p.branchOf)?spec.scope.map(p=>p.id):[]}){
 const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 return Boolean(run?.threadId&&run.status!=='running'&&!run.abandonedAt&&run.agent===worker.agent&&run.model===worker.model&&
  same([...(run.prIds||[])].sort(),[...prIds].sort())&&same(run.scope,spec.scope.map(p=>p.repo))&&
  same(run.projectIds||[],projectIds||[])&&
  ['publish','merge','markReady','fullAccess'].every(k=>Boolean(run.permissions?.[k])===Boolean(spec[k]))&&
  (run.standing||'')===(spec.standing?.id||'')&&(run.direction||'')===(spec.direction||''));
}
