// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

// Provider failures affect every project using that agent, rather than a PR's readiness.
export function providerFailure(text){
 const s=String(text||'');
 if(/monthly usage limit|usage limit.{0,40}(?:reached|exceeded)|reached.{0,40}usage limit|insufficient_quota|credit_balance_exhausted|organization_usage_limit_exceeded|out of credits/i.test(s))return 'quota';
 // A GitHub CLI (gh) auth error is not a Cursor/Codex provider sign-in failure.
 if(/github connection failed|authentication failed for [^\n]*github\.com|\bgh\b.{0,20}not (?:logged|signed) in|sign in to github/i.test(s))return null;
 if(/not (?:logged|signed) in|authentication (?:failed|required)|sign-in needs attention|invalid api key|unauthenticated|access token could not be refreshed|refresh token (?:was |has been |has |is )?(?:already used|expired|revoked|invalid)|log out and sign in again/i.test(s))return 'authentication';
 return null;
}
// verifiedAt is the last time this agent's sign-in was checked and connected; it supersedes older sign-in failures.
export function agentHealth(runs=[],agent='codex',now=Date.now(),{verifiedAt=null}={}){
 const name=({cursor:'Grok Build',codex:'Codex',claude:'Claude Code',perplexity:'Perplexity'})[agent]||agent;
 const signedIn=Date.parse(verifiedAt||'');
 const month=new Date(now);month.setDate(1);month.setHours(0,0,0,0);
 const ordered=runs.filter(r=>r.agent===agent&&r.finishedAt).sort((a,b)=>String(b.finishedAt).localeCompare(String(a.finishedAt)));
 for(const r of ordered){
  const text=String(r.error||r.diagnostics||''),kind=providerFailure(text);
  if(kind==='quota'&&Date.parse(r.finishedAt)<month.getTime())continue;
  if(kind==='authentication'&&signedIn>Date.parse(r.finishedAt))return null;
  if(kind)return {agent,kind,runId:r.id,at:r.finishedAt,message:kind==='quota'?`${name} usage limit reached. Agents using this account cannot continue. Switch agent in Settings or restore its allowance.`:`${name} sign-in needs attention. Reconnect in Settings.`};
  if(r.status==='completed'&&!r.error)return null;
 }
 return null;
}
