// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import {createHash} from 'node:crypto';
import {BOT} from '../public/pr-status.js';

// Use a fixed vocabulary for durable learning. A PR author, reviewer or
// model must never be able to write instructions into the next run.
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
export function qualitySignals(pr,threads=[]){
 const signals=new Map();
 const feedback=maintainerFeedback([...(pr.reviews||[]),...(pr.comments||[])],pr.author?.login);
 for(const f of [...feedback,...threads])if(Object.hasOwn(lessons,f.topic))signals.set(f.id,{kind:'maintainer',topic:f.topic,id:f.id});
 return [...signals.values()].slice(0,24);
}

export function qualityFacts(signals,number){
 return signals.map(s=>({fact:lessons[s.topic],evidence:`PR #${number} · maintainer feedback`}));
}
export function qualityProblem(s){
 if(s.kind!=='maintainer'||!Object.hasOwn(lessons,s.topic))return;
 return 'Recurring maintainer feedback. '+lessons[s.topic];
}
