// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import {appendFile,mkdir,readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {UPPER} from './brand.js';
import {shepherdApprovalWait,approvalWaitSummary} from '../public/run-progress.js';

// Every run's full agent log on disk: each message, command and its whole output, uncut. Stored progress keeps only the
// last 250 steps of 12,000 characters each, so this file is what a reviewer reads.
const redact=t=>String(t??'').replace(/\x1b\[[0-9;]*m/g,'').replace(/\bsk-[\w-]+/g,'[redacted]').replace(/\b(?:gh[pousr]_[A-Za-z0-9_]+|github_pat_[A-Za-z0-9_]+)/g,'[redacted]').replace(/(Bearer\s+)\S+/gi,'$1[redacted]');
const safeId=id=>String(id).replace(/[^\w-]/g,'');
export const runLogPath=(dataDir,id)=>join(dataDir,'logs',`${safeId(id)}.log`);

const queues=new Map();
export function appendRunLog(dataDir,id,kind,text){
 const line=`[${new Date().toISOString()}] ${kind}\n${redact(text).trimEnd()}\n\n`;
 const prev=queues.get(id)||Promise.resolve();
 const next=prev.then(()=>mkdir(join(dataDir,'logs'),{recursive:true})).then(()=>appendFile(runLogPath(dataDir,id),line)).catch(()=>{});
 queues.set(id,next);next.finally(()=>{if(queues.get(id)===next)queues.delete(id);});
 return next;
}

const header=(run,what)=>[`${what}`,`Run: ${run.id}`,run.command&&`Command: ${run.command}`,`Started: ${run.startedAt||'unknown'}`,run.finishedAt&&`Finished: ${run.finishedAt}`,`Status: ${shepherdApprovalWait(run)?'Maintainer Approval Required':run.status||'unknown'}`,(run.agent||run.agentModel)&&`Agent: ${[run.agent,run.agentModel].filter(Boolean).join(' · ')}`].filter(Boolean).join('\n');

export async function runLogText(dataDir,run){
 await queues.get(run.id);
 const full=await readFile(runLogPath(dataDir,run.id),'utf8').catch(()=>null);
 if(full!=null)return `${header(run,'Agent log (full)')}\n\n${full}${run.diagnostics?`[diagnostics]\n${redact(run.diagnostics)}\n`:''}`;
 const steps=(run.progress||[]).map(p=>`[${p.at||''}] ${p.kind||p.stage||'step'}\n${redact(p.text).trimEnd()}\n`).join('\n');
 return `${header(run,'Agent log (partial)')}\nThis run finished before Warp Speed kept full logs. Below are the last ${(run.progress||[]).length} recorded steps, each cut to 12,000 characters, then the agent's messages.\n\n${steps}\n[messages]\n${redact(run.output||'').trimEnd()}\n${run.diagnostics?`\n[diagnostics]\n${redact(run.diagnostics)}\n`:''}`;
}

export function runReportText(run){
 const report=run.report||(shepherdApprovalWait(run)?approvalWaitSummary:run.output)||'';
 return `${header(run,'Agent report')}\n\n${redact(report).trim()||'The agent did not write a report.'}\n`;
}

/* A Goal's turns as its full log recorded them: each round starts with Warp Speed's round prompt, and the agent's turn ended
   at its last message before the next one. Stored progress is trimmed, so these restore the rounds it lost. */
// What a Goal round's prompt asks the agent to fix, named the way the timeline names its stations.
export function turnAsks(message){
 const text=String(message||''),out=[],line=p=>text.split('\n').filter(l=>p.test(l));
 for(const l of line(/^- Checks that failed on /)){const items=l.replace(/^- Checks that failed on [^:]+:\s*/,'').split(/;\s*/).map(s=>s.replace(/\s*\(https?:[^)]*\)/g,'').replace(/[.\s]+$/,'').trim()).filter(Boolean).map(s=>/^Advisor\b/.test(s)?s:s.replace(/:\s[\s\S]*$/,'').replace(/,\s.*$/,''));
  const advisor=items.filter(s=>/^Advisor\b/.test(s)),checks=items.filter(s=>!/^Advisor\b/.test(s));
  if(checks.length)out.push(`CI: ${checks.join(', ')}`);for(const a of advisor)out.push(`PR Advisor: ${a.replace(/^Advisor[^:]*:\s*/,'')}`);}
 const rabbit=line(/^- Comment from @coderabbitai/).length;if(rabbit)out.push(`CodeRabbit: ${rabbit} ${rabbit===1?'comment':'comments'}`);
 for(const who of new Set(line(/^- (?:Review|Comment)\b.* from @/).map(l=>/from @([\w-]+(?:\[bot\])?)/.exec(l)?.[1]).filter(w=>w&&!/^coderabbitai/.test(w))))out.push(`review from ${who}`);
 const local=/^Warp Speed reviewed your commit /m.test(text)?line(/^- \S+:\d+/).length:0;if(local)out.push(`local review: ${local} ${local===1?'finding':'findings'}`);
 if(/but the E2E this repository dispatches for PRs has not run/.test(text))out.push('E2E not run on this head');
 return out;
}

const GOAL_ROUND=new RegExp(`^${UPPER} GOAL, round (\\d+) of (\\d+)\\.`);
export function goalTurns(text){
 const entries=[...String(text||'').matchAll(/^\[(\d{4}-\d\d-\d\dT[\d:.]+Z)\] (\w+)\n([\s\S]*?)(?=\n\n\[\d{4}-\d\d-\d\dT|$(?![\s\S]))/gm)].map(m=>({at:m[1],kind:m[2],head:m[3].split('\n')[0],body:m[3]}));
 const turns=[];let lastMessage=null;
 for(const e of entries){const m=e.kind==='prompt'&&GOAL_ROUND.exec(e.head);
  if(m){turns.push({round:Number(m[1]),max:Number(m[2]),at:e.at,pausedAt:lastMessage,prev:turns.at(-1)?.round,asks:turnAsks(e.body)});lastMessage=null;}
  else if(e.kind==='message')lastMessage=e.at;}
 return turns;
}
