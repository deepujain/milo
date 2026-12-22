// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

// Provider failures affect every project using that agent, rather than a PR's readiness.
export function providerFailure(text){
 const s=String(text||'');
 if(/monthly usage limit|usage limit.{0,40}(?:reached|exceeded)|(?:reached|hit).{0,40}usage limit|insufficient_quota|credit_balance_exhausted|organization_usage_limit_exceeded|out of credits/i.test(s))return 'quota';
 // A GitHub CLI (gh) auth error is not a Cursor/Codex provider sign-in failure.
 if(/github connection failed|authentication failed for [^\n]*github\.com|\bgh\b.{0,20}not (?:logged|signed) in|sign in to github/i.test(s))return null;
 if(/not (?:logged|signed) in|authentication (?:failed|required)|sign-in needs attention|invalid api key|unauthenticated|access token could not be refreshed|refresh token (?:was |has been |has |is )?(?:already used|expired|revoked|invalid)|log out and sign in again/i.test(s))return 'authentication';
 return null;
}
// Provider errors can outlive a model switch. Use only the failed run's
// reported model, or its requested model if the provider never replied.
export function failureModel(run){
 for(const value of [run?.agentModel,run?.model]){
  const model=typeof value==='string'?value.trim().replace(/\s+/g,' '):'';
  if(model&&!/^(auto|default|unknown)$/i.test(model))return model;
 }
 return '';
}
// verifiedAt is the last time this agent's sign-in was checked and connected; it supersedes older sign-in failures.
export function agentHealth(runs=[],agent='codex',now=Date.now(),{verifiedAt=null}={}){
 const name=({cursor:'Grok Build',codex:'Codex',claude:'Claude Code',perplexity:'Perplexity',devin:'Devin'})[agent]||agent;
 const signedIn=Date.parse(verifiedAt||'');
 const month=new Date(now);month.setDate(1);month.setHours(0,0,0,0);
 const ordered=runs.filter(r=>r.agent===agent&&r.finishedAt).sort((a,b)=>String(b.finishedAt).localeCompare(String(a.finishedAt)));
 for(const r of ordered){
  const text=String(r.error||r.diagnostics||''),kind=providerFailure(text);
  if(kind==='quota'&&Date.parse(r.finishedAt)<month.getTime())continue;
  if(kind==='authentication'&&signedIn>Date.parse(r.finishedAt))return null;
  if(kind){
   const model=failureModel(r),context=model?` (model: ${model})`:'';
   const message=kind==='quota'?`${name} usage limit reached${context}. Agents using this account cannot continue. Switch agent in Settings or restore its allowance.`:`${name} sign-in needs attention${context}. Reconnect in Settings.`;
   return {agent,kind,model,requestedModel:r.model,runId:r.id,at:r.finishedAt,message};
  }
  if(r.status==='completed'&&!r.error)return null;
 }
 return null;
}

// A real model reply can supersede an older quota failure. A settings edit
// or a successful login alone says nothing about the account's allowance.
export function accountHealth(state,agent,now=Date.now(),options){
 const check=state.quotaBudget?.[agent]?.modelCheck,runs=state.runs||[];
 const health=agentHealth(check?[check,...runs]:runs,agent,now,options);
 if(!health||agent!=='cursor'||health.kind!=='quota')return health;
 const selected=state.settings?.model;
 if(selected===undefined||selected===health.requestedModel)return health;
 return {...health,unverified:true,message:`Grok Build previously reported a usage limit. Check ${selected||'Auto'} in Settings to verify access before resuming runs.`};
}
