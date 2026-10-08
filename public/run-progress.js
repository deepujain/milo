export function journeySteps(run){
 const steps=[['prepare','Prepare'],['review','Review'],['repair','Repair'],['checks','Checks']];
 if(['autopilot','chain'].includes(run.action))steps.push(['delivery','Delivery']);
 steps.push(['result','Result']);
 const events=run.progress||[];
 const current=run.status==='running'?(events.at(-1)?.stage||(run.agentStartedAt?'review':'prepare')):'result';
 const out=steps.map(([id,label])=>({id,label,state:id===current?(run.status==='running'?'active':run.status==='completed'?'finished':run.status==='failed'?'failed':'stopped'):events.some(e=>e.stage===id)?'visited':'waiting',logs:events.filter(e=>e.stage===id)}));
 if(run.action!=='loop')return out;
 // A Loop exits at ready for review, or at the reason it could not get there.
 const end=run.loop?.end,result=out.at(-1),checks=out.find(s=>s.id==='checks');
 result.label=LOOP_EXIT[end?.kind]||'Ready for review';
 if(end&&!['rfr','draft','merged'].includes(end.kind)&&result.state==='finished')result.state='blocked';
 if(run.status==='running'&&run.loop?.state==='waiting'&&checks)checks.note='Waiting on GitHub';
 return out;
}
export const LOOP_EXIT={rfr:'Ready for review',draft:'Ready except draft',merged:'Merged',closed:'Closed',blocked:'Blocked',cap:'Round limit',stuck:'Stuck'};
// What the Loop band says: the round, and what Pulsar is waiting for while the agent is paused.
export function loopBand(run){
 if(run?.action!=='loop')return null;
 const l=run.loop,round=l?.round||1,max=l?.max||5;
 return {round,max,text:`Round ${round} of ${max}`,waiting:run.status==='running'&&l?.state==='waiting'?l.waitingFor||'Waiting on GitHub':''};
}
export function addProgress(run,stage,text,kind){
 run.progress||=[];
 // Long entries keep their first line, the command itself, so readers of it never see output in its place.
 const s=String(text),nl=s.indexOf('\n'),head=nl<0?'':s.slice(0,Math.min(nl,2000));
 const kept=s.length<=12000?s:head?`${head}\n…\n${s.slice(-(12000-head.length-3))}`:s.slice(-12000);
 run.progress.push({stage,text:kept,at:new Date().toISOString(),...(kind?{kind}:{})});
 if(run.progress.length>250)run.progress.splice(0,run.progress.length-250);
}
export function stripStage(text){return String(text||'').replace(/\[PULSAR_STAGE:\w+\]\s*/g,'').trim();}
// The final answer is the agent messages after the last tool call; command output never joins it.
export function reportTracker(){
 let text='',fresh=true;
 return event=>{
  if(event?.kind==='command'){fresh=true;return null;}
  if(event?.kind!=='message')return null;
  const part=stripStage(event.text);if(!part)return null;
  text=fresh?part:text+'\n\n'+part;fresh=false;return text;
 };
}
function isMessage(run,entry){
 if(entry.kind)return entry.kind==='message';
 if(['prepare','result'].includes(entry.stage))return false;
 const text=String(entry.text||'').trim();
 return Boolean(text)&&String(run.output||'').includes(text);
}
// Older runs lack run.report: take the trailing agent messages from the output, located via progress entries.
export function runReport(run){
 if(run.status!=='completed')return '';
 if(run.report)return run.report;
 const output=String(run.output||'');
 if(!run.progress?.length)return stripStage(output);
 const entries=run.progress.filter(e=>e.stage!=='result');
 let first=null;
 for(let i=entries.length-1;i>=0&&isMessage(run,entries[i]);i--)first=entries[i];
 if(!first)return '';
 const at=output.lastIndexOf(String(first.text).trim());
 return stripStage(at<0?first.text:output.slice(at));
}
export function isCommandEntry(run,entry){
 if(entry.kind)return entry.kind==='command';
 return !['prepare','result'].includes(entry.stage)&&!isMessage(run,entry)&&!/^(Codex|Cursor) started\./.test(entry.text||'');
}
export function agentProgress(run,text){
 let stage=run.progress?.at(-1)?.stage||'review';
 if(stage==='prepare')stage='review';
 // Explicit agent stage announcements, not keyword guesses from arbitrary tool output.
 const valid=new Set(['review','repair','checks',...(['autopilot','chain'].includes(run.action)?['delivery']:[])]);
 const parts=String(text).split(/(\[PULSAR_STAGE:(?:review|repair|checks|delivery)\])/g);
 for(const part of parts){const marker=/^\[PULSAR_STAGE:(\w+)\]$/.exec(part);if(marker){if(valid.has(marker[1]))stage=marker[1];}else if(part.trim())addProgress(run,stage,part.trim(),'message');}
}

const prRefs=text=>[...String(text).matchAll(/(?:#|\/pull\/|\[PULSAR_PR:)(\d+)\b/g)].map(m=>Number(m[1]));
// Batch readiness matrices put one PR per column; keep the label columns and this PR's column.
function prTableColumn(paragraph,number){
 const rows=paragraph.trim().split('\n');
 if(rows.length<3||!rows.every(r=>/^\s*\|.*\|\s*$/.test(r)))return '';
 const cells=r=>r.trim().slice(1,-1).split('|').map(c=>c.trim()),head=cells(rows[0]).map(prRefs);
 const mine=head.filter(refs=>refs.includes(number)).length,others=head.some(refs=>refs.length&&!refs.includes(number));
 if(mine!==1||!others)return '';
 const keep=head.map(refs=>!refs.length||refs.includes(number));
 return rows.map(r=>`| ${cells(r).filter((_,i)=>keep[i]).join(' | ')} |`).join('\n');
}
// Shared batch narration is deliberately excluded from individual PR activity.
const commandUrls=run=>[...String(run.command||'').matchAll(/https:\/\/github\.com\/[^\s/]+\/[^\s/]+\/pull\/\d+/g)].map(m=>m[0]);
// A project run (pulsar repair <project>) names no PRs: it covers every open PR of its repositories while it runs,
// and afterwards the PRs it refreshed, which its prResults record.
const projectRun=run=>!(run.prIds||[]).length&&!run.prId&&!commandUrls(run).length&&!run.issueTask&&!run.reviewTask;
export function runCoversPR(run,pr){
 if(run.prId===pr.id||(run.prIds||[]).includes(pr.id)||commandUrls(run).includes(pr.url))return true;
 if(!projectRun(run))return false;
 if(run.prResults?.some(r=>r.prId===pr.id))return true;
 return run.status==='running'&&pr.state==='OPEN'&&(run.scope||[]).some(s=>String(s).toLowerCase()===String(pr.repo||'').toLowerCase());
}
export function prRunActivity(run,pr){
 const ids=run.prIds||[];
 const urls=commandUrls(run);
 if(!runCoversPR(run,pr))return null;
 const single=run.prId===pr.id||(ids.length===1&&urls.length<=1)||(!ids.length&&urls.length===1);
 const entries=run.progress?.length?run.progress:[{text:run.output||'',at:run.lastActivityAt||run.startedAt}];
 const aboutPR=paragraph=>{const refs=prRefs(paragraph);return refs.length&&refs.every(n=>n===pr.number);};
 const logs=[];
 for(const entry of entries){
  if(single){if(entry.text)logs.push(entry);continue;}
  for(const paragraph of String(entry.text||'').split(/\n\s*\n/))if(aboutPR(paragraph))logs.push({...entry,text:paragraph});
 }
 const full=runReport(run);
 const report=single?full:full.split(/\n\s*\n/).map(p=>aboutPR(p)?p:prTableColumn(p,pr.number)).filter(Boolean).join('\n\n');
 return {run,logs,single,report};
}
