// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import {queueSettingsText} from './projects.js';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {join,resolve,dirname} from 'node:path';

const commandReference='library/references/commands.md';
const stages={
 review:['library/skills/pr-review/SKILL.md'],
 repair:['library/references/execution-guardrails.md'],
 checks:['library/references/contribution-quality.md'],
 delivery:[commandReference,'library/references/pr-lifecycle.md'],
};

// Contents travel with the saved conversation. Hashes decide what needs refreshing;
// a restart or a failed turn cannot make a scheduled read count as loaded policy.
export async function stageGuidance({root,scope=[],dirs=[],stage='review',previous,read=path=>readFile(path,'utf8')}){
 if(!stages[stage])stage='review';
 const paths=new Set([
  ...['SKILL.md',...stages[stage]].map(p=>join(root,p)),
  ...scope.map(p=>p.adapter).filter(Boolean).map(p=>p.startsWith('/')?p:join(root,p)),
  ...dirs.map(d=>join(d,'AGENTS.md')),
  ...Object.keys(previous?.files||{}),
 ]);
 if(stage!=='delivery')paths.delete(join(root,commandReference));
 const files={},updates=[];
 for(const path of paths){
  if(previous?.version===1&&Object.entries(stages).some(([s,paths])=>s!==stage&&paths.some(x=>path===join(root,x)))){files[path]=previous.files[path];continue;}
  let text;
  try{text=await read(path);}catch(e){if(e.code!=='ENOENT')throw e;text=null;}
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
