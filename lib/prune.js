// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

/* Guidance grows by one rule per incident, and every run pays for all of it. Once a week each project's adapter is
   measured against its checks.json and its recent runs: a section that repeats a command checks.json already runs, or
   one whose commands, paths and names fewer than one run in thirty mentions in its own messages, is a pruning candidate.
   Generic names make nearly every section look used once, so the measure is a rate, not a count. Agent logs
   are not read for this: they print whole guidance files, so everything would look used. The applying run decides. */
export const PRUNE_EVERY_MS=7*864e5,PRUNE_WINDOW_DAYS=30,PRUNE_MIN_RUNS=8,PRUNE_MIN_BYTES=600,PRUNE_RARE=1/30;
const KEEP=/polic|licen|secur|disclos|authorit|consent|never|forbid|legal|privacy|\bAI\b/i;

export function adapterSections(text=''){
 const out=[];let cur=null;
 for(const line of String(text).replace(/^---\n[\s\S]*?\n---\n?/,'').split('\n')){
  const h=/^#{2,3}\s+(.+?)\s*$/.exec(line);
  if(h){cur={heading:h[1],body:''};out.push(cur);continue;}
  if(cur)cur.body+=`${line}\n`;
 }
 return out.map(s=>({heading:s.heading,bytes:Buffer.byteLength(s.body),body:s.body,tokens:[...new Set([...s.body.matchAll(/`([^`\n]{4,80})`/g)].map(m=>m[1].trim()))]}));
}

export function pruneReport({text,checks,messages=[]}){
 const commands=[...(checks?.preflight||[]).map(c=>c.run),...(checks?.stations||[]).map(s=>s.run),checks?.title?.run,checks?.body?.run].filter(Boolean).map(c=>c.replace(/\s*\{(?:files|tests|base)\}\s*/g,' ').trim()).filter(c=>c.length>=8);
 const said=messages.map(m=>String(m||'').toLowerCase());
 const sections=adapterSections(text).map(s=>{
  const enforced=commands.filter(c=>s.body.includes(c));
  const cited=said.filter(m=>m.includes(s.heading.toLowerCase())||s.tokens.some(t=>m.includes(t.toLowerCase()))).length;
  return {heading:s.heading,bytes:s.bytes,enforced,cited,keep:KEEP.test(s.heading),named:s.tokens.length>0};
 });
 const enforced=sections.filter(s=>s.enforced.length);
 const rare=sections.filter(s=>!s.enforced.length&&!s.keep&&s.named&&s.bytes>=PRUNE_MIN_BYTES&&s.cited<messages.length*PRUNE_RARE);
 return {bytes:Buffer.byteLength(String(text)),runs:messages.length,enforced,rare,candidateBytes:[...enforced,...rare].reduce((n,s)=>n+s.bytes,0)};
}

export function pruneFix({file,report}){
 if(!report.enforced.length&&!report.rare.length)return null;
 const kb=n=>`${(n/1024).toFixed(1)} KB`,list=a=>a.map(s=>`"${s.heading}" (${kb(s.bytes)})`).join(', ');
 return {fix:'project',
  problem:`The adapter is ${kb(report.bytes)}, read on every run; ${kb(report.candidateBytes)} of it repeats checks Warp Speed already runs or was used by almost none of the last ${report.runs} runs.`,
  proposal:[report.enforced.length&&`Shrink each section checks.json now enforces to one line that names the check: ${list(report.enforced)}.`,report.rare.length&&`Remove, or merge into the section that owns the topic, each section few runs used, keeping any sentence that states repository policy: ${report.rare.map(s=>`"${s.heading}" (${kb(s.bytes)}, used by ${s.cited} of ${report.runs} runs)`).join(', ')}.`].filter(Boolean).join(' '),
  file,evidence:`Measured from checks.json and the messages of the last ${report.runs} runs`};
}
export const pruneDue=(last,now=Date.now())=>now-(Date.parse(last?.at)||0)>=PRUNE_EVERY_MS;
