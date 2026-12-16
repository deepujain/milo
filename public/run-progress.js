// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

// A turn a Warp Speed restart cut off did not finish, so it neither repeats a problem nor spends the budget.
export const agentRounds=rounds=>rounds.filter(r=>r.by!=='warpspeed'&&!r.retryKeys?.length&&!r.local&&!r.interrupted);

// A handoff has a dated, verified result. Legacy observations without a
// head could have been created by a startup refresh and have no reliable date.
export function targetForRun(run){
 if(run.historyExpired)return run.healthFacts?.target;
 const goal=run.goal,end=goal?.end;
 if(end?.kind==='rfr')return 'ready';
 if(end?.kind==='blocked'&&(end.publicationCode==='publication-authority'||
    goal.approvalWait?.head&&goal.approvalWait.head===end.head&&!goal.approvalWait.released||
    end.deniedReruns?.length&&end.owner==='maintainer'))return 'approval';
 return null;
}
export function handoffReceipt(run,pr){
 const direct=run.finishedAt&&!(run.prIds?.length>1)&&targetForRun(run);
 if(direct)return {outcome:direct,at:run.finishedAt,head:run.goal?.end?.head||run.healthFacts?.head||run.prHeads?.[pr.id]};
 const seen=run.healthTargets?.[pr.id];
 if(seen?.head)return seen;
}

const finishedStates=new Set(['completed','failed','interrupted','stopped','blocked','skipped']);
export function pastActivityWindow(run,now=Date.now()){
 if(!finishedStates.has(run.status))return false;
 if(run.historyExpired)return true;
 const end=Date.parse(run.finishedAt||run.restartedAt||run.lastActivityAt||run.startedAt);
 return end<now-7*864e5;
}

// Older Shepherd runs recorded a dispatch refusal as a crash. Match only the
// workflow gate, never a real agent failure or an unrelated access error.
export function shepherdApprovalWait(run){
 if(run.kind!=='nudge'||run.startedRun||run.error)return false;
 return run.waitReason==='ci-approval'||(run.status==='failed'&&run.refused===true&&
  /\*\*Could not start the agent:\*\* [^\n]+wait for a maintainer to approve running workflows/i.test(run.output||''));
}
export const approvalWaitSummary='Repair did not start. A maintainer must approve the CI workflows on GitHub.';

export function journeySteps(run){
 const steps=[['prepare','Prepare'],['review','Review'],['repair','Repair'],['checks','Checks']];
 if(['autopilot','chain'].includes(run.action))steps.push(['delivery','Delivery']);
 steps.push(['result','Result']);
 const events=run.progress||[];
 const current=run.status==='running'?(events.at(-1)?.stage||(run.agentStartedAt?'review':'prepare')):'result';
 const out=steps.map(([id,label])=>({id,label,state:id===current?(run.status==='running'?'active':run.status==='completed'?'finished':run.status==='failed'?'failed':'stopped'):events.some(e=>e.stage===id)?'visited':'waiting',logs:events.filter(e=>e.stage===id)}));
 if(run.action!=='goal')return out;
 // A Goal exits at ready for review, or at the reason it could not get there.
 const end=run.goal?.end,result=out.at(-1),checks=out.find(s=>s.id==='checks');
 result.label=GOAL_EXIT[end?.kind]||'Ready for review';
 if(end&&!['rfr','draft','merged'].includes(end.kind)&&result.state==='finished')result.state='blocked';
 if(run.status==='running'&&run.goal?.state==='waiting'&&checks)checks.note='Waiting on GitHub';
 return out;
}
export const GOAL_EXIT={rfr:'Ready for review',draft:'Ready except draft',merged:'Merged',closed:'Closed',blocked:'Blocked',cap:'Round limit',budget:'Round budget',stuck:'Stalled',unmet:'Not done',spend:'Spending limit'};
// What the Goal band says: the round, and what Warp Speed is waiting for while the agent is paused.
export function goalBand(run){
 if(run?.action!=='goal')return null;
 const l=run.goal,round=l?.round||1,max=l?.max||5;
 return {round,max,text:`Round ${round} of ${max}`,waiting:run.status==='running'&&l?.state==='waiting'?l.waitingFor||'Waiting on GitHub':''};
}
export function addProgress(run,stage,text,kind){
 run.progress||=[];
 // Long entries keep their first line, the command itself, so readers of it never see output in its place.
 const s=String(text),nl=s.indexOf('\n'),head=nl<0?'':s.slice(0,Math.min(nl,2000));
 const kept=s.length<=12000?s:head?`${head}\n…\n${s.slice(-(12000-head.length-3))}`:s.slice(-12000);
 run.progress.push({stage,text:kept,at:new Date().toISOString(),...(kind?{kind}:{})});
 if(run.progress.length>250)trimProgress(run.progress,250);
}
// Where turns start and pause: the timeline's rounds are cut at these, so trimming never drops them.
export const TURN_MARK=/^Round \d+ of \d+: (?:resumed|started)|The agent is paused|so the agent starts once they finish|Waiting for the rerun\.|so Warp Speed took the PR out of draft|^The checks finished, so the agent starts now|^Warp Speed pushed /;
// The oldest entries go first, turn marks last.
export function trimProgress(list,max){
 const mark=e=>TURN_MARK.test(String(e.text||''));
 for(let i=0;i<list.length&&list.length>max;)if(mark(list[i]))i++;else list.splice(i,1);
 if(list.length>max)list.splice(0,list.length-max);
}
/* A finished run's commands keep their first line, the exit code and the output lines the review evidence reads:
   the commit a checkout landed on and the checks a Python wrapper ran. A diff summary keeps its output, whose file
   list is the evidence. The full text stays in the run's progress file and its log. */
const SLIM_AT=1200,KEEP_OUTPUT=/--stat\b|--name-only\b|--name-status\b/;
const CALLS=/subprocess\.(?:run|call|check_call|check_output|Popen)\(\s*\[[^\]]*\]/g,HEADS=/^HEAD is now at .*$/gm,EXIT=/^Exit:.*$/gm;
export function slimEntry(e){
 const t=String(e.text??'');
 if(e.kind!=='command'||e.slim||t.length<=SLIM_AT)return e;
 const nl=t.indexOf('\n'),line=nl<0?t:t.slice(0,nl);
 if(KEEP_OUTPUT.test(line))return e;
 // Entries cut before their first line was kept start mid-output: that line is not a command.
 const cut=t.length>=12000&&t.split('\n',2)[1]!=='…';
 const facts=[...(/\bpython3?\b/.test(line)?t.match(CALLS)||[]:[]),...(t.match(HEADS)||[]),...(t.match(EXIT)||[]).slice(-1)];
 return {...e,text:[line.slice(0,2000),'…',...facts].join('\n'),slim:t.length,...(cut?{cut:true}:{})};
}
export function slimProgress(list){
 if(!list?.length)return list;
 const out=list.map(slimEntry);
 return out.some((e,i)=>e!==list[i])?out:list;
}
/* The agent's status line: one line of JSON it writes at each milestone, kept on the run and pinned to it, and never
   shown as message text. */
export const STATUS_NOTE='\nSTATUS: at each milestone (a stage finished, a push made, a wait starting, a blocker found) put one line in your message: [WARPSPEED_STATUS] {"station":"review|repair|checks|delivery|research|implement","done":"what is finished now","next":"what you do next","roundsLeft":1,"blocked":""}. Keep it on one line, each field under 140 characters; roundsLeft is your estimate of repair rounds left, or null when you cannot tell; blocked says why only when you are blocked. Warp Speed pins the latest one to the run for the person watching.\n';
const STATUS_LINE=/^[ \t]*\[WARPSPEED_STATUS\][ \t]*(\{[^\n]*\})[ \t]*$/gm;
const field=(v,n=160)=>typeof v==='string'?v.replace(/\s+/g,' ').trim().slice(0,n):'';
export function agentStatus(text){
 let last=null;
 for(const m of String(text||'').matchAll(STATUS_LINE)){
  let v;try{v=JSON.parse(m[1]);}catch{continue;}
  const s={station:field(v?.station,40),done:field(v?.done),next:field(v?.next),blocked:field(v?.blocked),roundsLeft:Number.isInteger(v?.roundsLeft)&&v.roundsLeft>=0&&v.roundsLeft<100?v.roundsLeft:null};
  if(s.done||s.next||s.blocked)last=s;
 }
 return last;
}
export function stripStage(text){return String(text||'').replace(STATUS_LINE,'').replace(/\[WARPSPEED_STAGE:\w+\]\s*/g,'').replace(/\n{3,}/g,'\n\n').trim();}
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
 if(shepherdApprovalWait(run))return run.report||approvalWaitSummary;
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
 const parts=String(text).replace(STATUS_LINE,'').split(/(\[WARPSPEED_STAGE:(?:review|repair|checks|delivery)\])/g);
 for(const part of parts){const marker=/^\[WARPSPEED_STAGE:(\w+)\]$/.exec(part);if(marker){if(valid.has(marker[1]))stage=marker[1];}else if(part.trim())addProgress(run,stage,part.trim(),'message');}
}

const prRefs=text=>[...String(text).matchAll(/(?:#|\/pull\/|\[WARPSPEED_PR:)(\d+)\b/g)].map(m=>Number(m[1]));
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
// Each page render asks about every PR against every run; state objects are replaced on reload, so answers are kept per object.
const urlMemo=new WeakMap(),activityMemo=new WeakMap();
const commandUrls=run=>{let u=urlMemo.get(run);if(!u||u.c!==run.command)urlMemo.set(run,u={c:run.command,v:[...String(run.command||'').matchAll(/https:\/\/github\.com\/[^\s/]+\/[^\s/]+\/pull\/\d+/g)].map(m=>m[0])});return u.v;};
// A project run (Warp Speed repair <project>) names no PRs: it covers every open PR of its repositories while it runs,
// and afterwards the PRs it refreshed, which its prResults record.
const projectRun=run=>!(run.prIds||[]).length&&!run.prId&&!commandUrls(run).length&&!run.issueTask&&!run.reviewTask;
/* Whether a running write agent blocks new work in the same repository. Each PR repairs in its own worktree and each
   issue Launch in its own, so a PR run clashes only on the same PR and a Launch only on its issue, or on the PR it opened
   once it carries that PR on as a Goal; a run scoped to
   neither (project Repair) holds the whole repository. Pass no PRs and no issues to ask whether the repository is free. */
/* Issue work (Triage, Research, Launch) runs in its own worktree or reads only, so it holds its issues and the PRs it
   carries on, never the repository. issueTask names the issue work asked for; one Triage per repository at a time. */
const ISSUE_TASKS=['discover','assess','implement'];
export function runHolds(run,prIds=[],issueUrls=[],issueTask=''){
 const held=[run.prId,...(run.prIds||[])].filter(Boolean),issueRun=ISSUE_TASKS.includes(run.issueTask);
 if(!prIds.length&&!issueUrls.length&&!ISSUE_TASKS.includes(issueTask))return true;
 if(issueTask==='discover'&&run.issueTask==='discover')return true;
 if(issueRun)return issueUrls.some(u=>(run.issueUrls||[]).includes(u))||held.some(id=>prIds.includes(id));
 if(!held.length)return true;
 return held.some(id=>prIds.includes(id));
}
// A launch's PR is one it created after it started, or an open PR it reports continuing. An earlier merged or closed PR
// on the same issue is prior work the launch builds on, never its PR, even when the agent names it.
// me: the user's GitHub login, when known. Another contributor's PR for the same issue is never the launch's own.
export function launchOwnsPR(run,pr,me=''){
 if(!pr||!(run.scope||[]).some(s=>String(s).toLowerCase()===String(pr.repo||'').toLowerCase()))return false;
 if(me&&pr.author?.login&&String(pr.author.login).toLowerCase()!==String(me).toLowerCase())return false;
 const start=Date.parse(run.startedAt),made=Date.parse(pr.createdAt),ended=Date.parse(pr.mergedAt||pr.closedAt);
 // Older records keep no creation time: a PR that ended before the launch started still cannot be its PR.
 if(Number.isNaN(made)?Number.isNaN(ended)||ended>=start:made>=start)return true;
 return pr.state==='OPEN'&&(run.issueShortlist?.issues||[]).some(i=>i.pr?.number===pr.number&&i.pr.action==='continued');
}
// The PR numbers a launch reported in its result or named while it ran.
export const launchPRNumbers=run=>[...new Set([...(run.issueShortlist?.issues||[]).map(i=>i.pr?.number),...(run.openedPRs||[])].filter(Boolean))];
export function runCoversPR(run,pr){
 if(run.prId===pr.id||(run.prIds||[]).includes(pr.id)||commandUrls(run).includes(pr.url))return true;
 if(run.issueTask==='implement')return launchPRNumbers(run).includes(pr.number)&&launchOwnsPR(run,pr);
 if(!projectRun(run))return false;
 if(run.prResults?.some(r=>r.prId===pr.id))return true;
 return run.status==='running'&&pr.state==='OPEN'&&(run.scope||[]).some(s=>String(s).toLowerCase()===String(pr.repo||'').toLowerCase());
}
// A render needs the same matching runs for status, round counts, and evidence.
// Keep run order and let runCoversPR make the final decision for every candidate.
export function indexRunCoverage(runs){
 const ids=new Map(),urls=new Map(),launches=new Map(),repos=new Map(),matches=new WeakMap();
 const repo=s=>String(s||'').toLowerCase();
 const launchKey=(repoName,number)=>JSON.stringify([repo(repoName),number]);
 const add=(map,key,i)=>{let list=map.get(key);if(!list)map.set(key,list=[]);list.push(i);};
 for(const [i,run] of runs.entries()){
  for(const id of [run.prId,...(run.prIds||[])])if(id!=null)add(ids,id,i);
  for(const url of commandUrls(run))add(urls,url,i);
  if(run.issueTask==='implement'){
   const numbers=launchPRNumbers(run);
   for(const name of run.scope||[])for(const number of numbers)add(launches,launchKey(name,number),i);
  }
  if(!projectRun(run))continue;
  for(const result of run.prResults||[])if(result.prId!=null)add(ids,result.prId,i);
  if(run.status==='running')for(const name of run.scope||[])add(repos,repo(name),i);
 }
 return pr=>{
  if(pr.id==null)return runs.filter(run=>runCoversPR(run,pr));
  if(matches.has(pr))return matches.get(pr);
  const candidates=new Set([
   ...(ids.get(pr.id)||[]),...(urls.get(pr.url)||[]),...(launches.get(launchKey(pr.repo,pr.number))||[]),
   ...(pr.state==='OPEN'?(repos.get(repo(pr.repo))||[]):[]),
  ]);
  const result=[...candidates].sort((a,b)=>a-b).map(i=>runs[i]).filter(run=>runCoversPR(run,pr));
  matches.set(pr,result);
  return result;
 };
}
export function prRunActivity(run,pr){
 const sig=`${run.progress?.length}|${run.status}|${run.command}|${run.report?.length}|${run.output?.length}`;
 let byPR=activityMemo.get(run);if(byPR?.sig!==sig)activityMemo.set(run,byPR={sig,map:new WeakMap()});
 if(!byPR.map.has(pr))byPR.map.set(pr,runActivity(run,pr));
 return byPR.map.get(pr);
}
function runActivity(run,pr){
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

// A rerun that only sends its output to a log, or through tail or tee, is the same check run again.
export const sameCheck=cmd=>String(cmd).replace(/\s*\|\s*(?:tee|tail|head)\b[^|;&'"]*/g,'').replace(/\s*\d?>>?&?\s*(?:&\d|[^\s'";&|]+)/g,'').replace(/\s+/g,' ').trim();
