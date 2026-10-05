import {appendFile,mkdir,readFile} from 'node:fs/promises';
import {join} from 'node:path';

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

const header=(run,what)=>[`${what}`,`Run: ${run.id}`,run.command&&`Command: ${run.command}`,`Started: ${run.startedAt||'unknown'}`,run.finishedAt&&`Finished: ${run.finishedAt}`,`Status: ${run.status||'unknown'}`,(run.agent||run.agentModel)&&`Agent: ${[run.agent,run.agentModel].filter(Boolean).join(' · ')}`].filter(Boolean).join('\n');

export async function runLogText(dataDir,run){
 await queues.get(run.id);
 const full=await readFile(runLogPath(dataDir,run.id),'utf8').catch(()=>null);
 if(full!=null)return `${header(run,'Agent log (full)')}\n\n${full}${run.diagnostics?`[diagnostics]\n${redact(run.diagnostics)}\n`:''}`;
 const steps=(run.progress||[]).map(p=>`[${p.at||''}] ${p.kind||p.stage||'step'}\n${redact(p.text).trimEnd()}\n`).join('\n');
 return `${header(run,'Agent log (partial)')}\nThis run finished before Pulsar kept full logs. Below are the last ${(run.progress||[]).length} recorded steps, each cut to 12,000 characters, then the agent's messages.\n\n${steps}\n[messages]\n${redact(run.output||'').trimEnd()}\n${run.diagnostics?`\n[diagnostics]\n${redact(run.diagnostics)}\n`:''}`;
}

export function runReportText(run){
 const report=run.report||run.output||'';
 return `${header(run,'Agent report')}\n\n${redact(report).trim()||'The agent did not write a report.'}\n`;
}
