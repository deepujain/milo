// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import {createHash} from 'node:crypto';
import {BOT,maintainerApprovalRequired} from '../public/pr-status.js';

// Use a fixed vocabulary for durable learning. A PR author, reviewer or
// model must never be able to write instructions into the next run.
export const criteria={
 scope:'The diff solves the linked issue or stated PR objective and preserves adjacent behavior.',
 tests:'The changed behavior has credible regression evidence at this commit. For non-code changes cite an appropriate check.',
 policy:'The change follows applicable contribution rules, includes required artifacts and addresses maintainer requests.'
};
const lessons={
 scope:'Check the linked requirements and adjacent behavior before expanding the scope of a fix.',
 tests:'Demonstrate the failing behavior and cover the corrected path with a focused regression check.',
 policy:'Recheck the contributing guide, required artifacts and maintainer requests before submitting.',
 docs:'Check whether changed public behavior needs documentation, examples or a changelog entry.',
 compatibility:'Verify compatibility with existing callers and previously supported inputs.',
 security:'Review the trust boundary and test unauthorized access as well as the allowed path.'
};
const feedbackPatterns=[
 ['tests',/\b(tests?|coverage|regression|reproducer)\b/i],
 ['docs',/\b(docs?|documentation|changelog|release notes?)\b/i],
 ['compatibility',/\b(backwards? compatible|compatibility|breaking change|existing callers)\b/i],
 ['security',/\b(security|privileges?|authorization|permissions?|credentials?)\b/i],
 ['scope',/\b(out of scope|unrelated|separate pr|scope creep)\b/i],
 ['policy',/\b(contributing|contribution guidelines|dco|sign.off|pr template)\b/i]
];
export function maintainerFeedback(comments,author){
 const out=[];
 for(const c of comments){
  const login=c?.author?.login;
  if(c?.author?.is_bot||!login||!author||login.toLowerCase()===author.toLowerCase()||BOT.test(login)||
   !['OWNER','MEMBER','COLLABORATOR'].includes(c.authorAssociation)||!(c.url||c.id)||c.isMinimized||
   ['APPROVED','DISMISSED','PENDING'].includes(c.state))continue;
  const body=String(c.body||'').slice(0,4000);
  if(c.state!=='CHANGES_REQUESTED'&&!/\b(please|should|need|must|could you|can you|missing|add|remove|include|fix|avoid|require[sd]?)\b/i.test(body))continue;
  for(const [topic,pattern] of feedbackPatterns)if(pattern.test(body))out.push({topic,id:digest([c.url||c.id,topic])});
 }
 return out.slice(-24);
}
const digest=data=>createHash('sha256').update(JSON.stringify(data)).digest('hex').slice(0,24);
const sensitive=/(?:^|[/. _-])(?:auth(?:n|z|entication|orization)?|security|rbac|oauth|permissions?|credentials?|secrets?|sandbox|crypto|migrations?|billing|payments?|iam|access.control|session|tokens?|privileges?|polic(?:y|ies))(?:[/:. _-]|$)|^\.github\/workflows\//i;
export function verificationReason(pr,run,history=[]){
 if(run.goal?.grades?.some(g=>!g.met&&!g.diagnostic))return 'Recheck after a failed verification';
 if((run.goal?.rounds||[]).filter(r=>!r.interrupted&&r.by!=='milo'&&!r.retryKeys?.length).length>=2||
  pr.headRefOid&&history.some(r=>r.id!==run.id&&r.permissions?.publish&&!r.goal?.approvalWait&&r.goal?.end?.owner!=='maintainer'&&r.prIds?.includes(pr.id)&&!r.readOnly&&!r.intent&&['goal','repair'].includes(r.action)&&
   (r.goal?.end?.head||r.prHeads?.[pr.id])===pr.headRefOid&&
   (r.status==='failed'||['stuck','blocked','unmet','cap'].includes(r.goal?.end?.kind))))
  return 'Repeated repair';
 if(pr.reviewDecision==='CHANGES_REQUESTED'||pr.reviews?.some(r=>r.state==='CHANGES_REQUESTED'))return 'Requested changes';
 if(sensitive.test(pr.title||'')||pr.files?.some(f=>sensitive.test(f.path||f)))return 'Sensitive change';
 if(pr.changedFiles>=20||(pr.additions||0)+(pr.deletions||0)>=500)return 'Large change';
 if(!pr.files?.length||pr.files.length<pr.changedFiles)return 'Incomplete file list';
 return '';
}

export function verificationPlan(pr,run,history,factory,custom){
 if(maintainerApprovalRequired(pr))return null;
 const reason=factory.done?.selective&&verificationReason(pr,run,history);
 if(!reason&&!custom.length)return null;
 const rubric=[...new Set([...(factory.done?.selective?Object.values(criteria):[]),...custom])];
 return {rubric,reason:reason||'Project requirements',tries:factory.done?.tries||3};
}

// Promotion can start another CI cycle. Keep the grade only if the reviewed
// code, base, PR requirements, review requests and rubric are unchanged.
export function gradeKey(pr,rubric){
 return digest([pr.headRefOid,pr.baseRefOid,pr.title,pr.body,pr.closingIssuesReferences?.map(r=>r.url),
  pr.reviewDecision,pr.reviews?.map(r=>[r.id,r.state,r.body]),pr.comments?.map(c=>[c.id,c.body]),rubric]);
}

// A fresh GitHub read can reach handoff before the Goal wakes up from CI.
export function prepareVerification(pr,run,history,done){
 if(!run.permissions?.publish||run.readOnly||pr.state!=='OPEN'||!pr.headRefOid)return;
 const plan=verificationPlan(pr,run,history,{done},done?.rubric?.map(c=>c.trim())||[]);
 const last=run.goal.grades?.at(-1);
 if(!plan||last?.met&&!last.diagnostic&&last.key===gradeKey(pr,plan.rubric)){
  delete pr.qualityGate;
  return;
 }
 if(!run.goal.done?.grading)run.goal.done=plan;
 if(pr.qualityGate?.head!==pr.headRefOid||pr.qualityGate.base!==pr.baseRefOid)
  pr.qualityGate={head:pr.headRefOid,base:pr.baseRefOid,reason:plan.reason};
}

export function needsDiagnosis(pr,run,history){
 return Boolean(run.permissions?.publish&&!run.readOnly&&pr.state==='OPEN'&&pr.headRefOid&&!maintainerApprovalRequired(pr)&&
  !history.some(r=>r.prIds?.includes(pr.id)&&r.goal?.grades?.some(g=>g.head===pr.headRefOid&&g.diagnostic)));
}

export function qualitySignals(pr,grades=[],threads=[]){
 const signals=new Map();
 const add=(kind,topic,id)=>signals.set(id,{kind,topic,id});
 for(const g of grades){
  if(!g.valid||g.met)continue;
  for(const c of (g.criteria||[]).filter(c=>!c.met)){
   const topic=Object.keys(criteria).find(k=>criteria[k]===c.criterion)||'policy';
   add('verification',topic,digest([pr.url,g.head,topic]));
  }
 }
 const feedback=maintainerFeedback([...(pr.reviews||[]),...(pr.comments||[])],pr.author?.login);
 for(const f of [...feedback,...threads])if(Object.hasOwn(lessons,f.topic))add('maintainer',f.topic,f.id);
 return [...signals.values()].slice(0,24);
}

export function qualityFacts(signals,number){
 return signals.map(s=>({fact:lessons[s.topic],evidence:`PR #${number} · ${s.kind==='verification'?'independent verification':'maintainer feedback'}`}));
}
export function qualityProblem(s){
 if(!Object.hasOwn(lessons,s.topic))return;
 return (s.kind==='verification'?'Independent verification failed. ':'Recurring maintainer feedback. ')+lessons[s.topic];
}
