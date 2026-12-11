// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

// The life of a landed PR as facts in one file, so Self-improve reads where time went first and opens a run's log only
// where the facts point. Built from the PR's archive and GitHub; GitHub being unreadable leaves the runs-only half.
import {readdir,readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {checkState} from '../public/readiness.js';
import {headContexts,lapChecks,lapGroups} from './laps.js';

const mins=(a,b)=>a&&b?Math.max(0,Math.round((Date.parse(b)-Date.parse(a))/60000)):null;
const short=s=>String(s||'').slice(0,7);
const HANDBACK=new Set(['blocked','stuck','cap','budget','unmet','spend']);
// Words an agent uses when it ends while results are still coming in, which is a wait, not a hand-back.
const BUSY=/\b(still (running|evaluating|pending|in progress)|is (still )?running|in progress|must precede|not (yet )?finished|has not (started|finished))\b/i;

export async function archivedRuns(dir){
 const out=[];
 for(const day of (await readdir(dir).catch(()=>[])).filter(d=>/^\d{4}-\d\d-\d\d$/.test(d)).sort())
  for(const slot of await readdir(join(dir,day)).catch(()=>[]))
   try{const ctx=await readFile(join(dir,day,slot,'context.json'),'utf8').then(JSON.parse).catch(()=>null);out.push({...JSON.parse(await readFile(join(dir,day,slot,'run.json'),'utf8')),folder:`${day}/${slot}`,...(ctx?{context:ctx}:{})});}catch{}
 return out.filter(r=>!['self-improve','self-apply'].includes(r.intent)&&r.startedAt).sort((a,b)=>a.startedAt.localeCompare(b.startedAt));
}

/* What filled a run's context window, by kind: guidance (Warp Speed's library, the project adapter, the repository's own
   skills and docs) against code, GitHub and check output, and the agent's own text; with what was cut or read twice. */
const GUIDE=['prompt','warpspeed','adapter','project'];
export function contextFacts(c){
 if(!c?.window)return null;const t=c.totals||{},sum=ks=>ks.reduce((n,k)=>n+(t[k]||0),0);
 return {window:c.window,peak:c.peak,peakPct:Math.round(100*(c.peak||0)/c.window),compactions:c.compactions||0,requests:c.requests||0,
  guidance:sum(GUIDE),evidence:sum(['github','checks']),code:t.code||0,agent:t.agent||0,
  cuts:(c.cuts||[]).length,cutTokens:(c.cuts||[]).reduce((n,x)=>n+Math.max(0,(x.original||0)-(x.kept||0)),0),topCuts:(c.cuts||[]).slice(0,3).map(x=>({cmd:String(x.cmd).slice(0,120),original:x.original,kept:x.kept})),
  repeats:(c.repeats||[]).slice(0,3).map(x=>({cmd:String(x.cmd).slice(0,120),count:x.count,tokens:x.tokens}))};
}
export const prLifeQuery=pr=>{const [owner,name]=pr.repo.split('/');return `query{repository(owner:${JSON.stringify(owner)},name:${JSON.stringify(name)}){pullRequest(number:${Number(pr.number)}){createdAt mergedAt closedAt timelineItems(last:50,itemTypes:[READY_FOR_REVIEW_EVENT,CONVERT_TO_DRAFT_EVENT]){nodes{__typename ... on ReadyForReviewEvent{createdAt} ... on ConvertToDraftEvent{createdAt}}} commits(last:100){nodes{commit{oid committedDate messageHeadline statusCheckRollup{state} checkSuites(first:5){nodes{createdAt}}}}} reviews(last:100){nodes{author{login} state submittedAt commit{oid}}}}}}`;};

// Minutes covered by a set of [start,end] spans, overlaps counted once.
const covered=spans=>{let n=0,end=0;for(const [a,b] of spans.map(([a,b])=>[Date.parse(a),Date.parse(b)]).filter(([a,b])=>a&&b>=a).sort((x,y)=>x[0]-y[0])){if(b<=end)continue;n+=b-Math.max(a,end);end=b;}return Math.round(n/60000);};
/* Per station on one head: how long it queued after the push, how long its checks ran, and what failed. The PR Advisor
   counts where it reports a check on the head; otherwise its time is in the runs' Goal rounds. */
export function headStations(contexts,at){
 const g=lapGroups(contexts),out={};
 const advisor=g.ci.filter(c=>/advisor/i.test(`${c.workflowName} ${c.name}`));
 for(const [k,list] of Object.entries({ci:g.ci.filter(c=>!advisor.includes(c)),images:g.images,e2e:g.e2e,advisor,coderabbit:g.rabbit})){
  const ran=list.filter(c=>c.startedAt&&checkState(c)!=='skipped');if(!ran.length)continue;
  const first=ran.map(c=>c.startedAt).sort()[0];
  out[k]={checks:ran.length,queueMins:mins(at,first),runMins:covered(ran.map(c=>[c.startedAt,c.completedAt||c.startedAt])),failed:[...new Set(ran.filter(c=>['failed','blocked'].includes(checkState(c))).map(c=>c.name))]};}
 return out;
}
// A commit made early in a turn may be pushed much later; GitHub creates its check suites when it arrives.
const pushedAt=c=>{const s=(c.checkSuites?.nodes||[]).map(n=>n?.createdAt).filter(Boolean).sort()[0];return s&&s>String(c.committedDate)?s:c.committedDate;};
// One pushed head's checks: what failed, what never finished, and when the last result came in.
export function headResult(oid,at,contexts){
 if(!contexts)return {head:short(oid),at,unread:true};
 const checks=lapChecks(contexts).map(c=>({...c,st:checkState(c)}));
 const failed=checks.filter(c=>c.st==='failed'||c.st==='blocked'),done=checks.map(c=>c.completedAt).filter(Boolean).sort();
 return {head:short(oid),at,stations:headStations(contexts,at),checks:checks.length,failed:[...new Set(failed.map(c=>c.name))],running:checks.filter(c=>c.st==='running').length,
  firstFailAt:failed.map(c=>c.completedAt).filter(Boolean).sort()[0]||null,lastDoneAt:done.at(-1)||null,
  ran:checks.filter(c=>c.st!=='skipped'&&c.startedAt).map(c=>[c.startedAt,c.st==='running'?null:c.completedAt||c.startedAt])};
}
// Checks on a head that had started and not finished at a moment.
const busyAt=(h,t)=>(h?.ran||[]).filter(([a,b])=>a<=t&&(b===null||b>t)).length;

/* The derived facts. A stalemate is two or more hand-backs in a row on one head with no push between. A hand-back
   while busy ended while that head's results were still coming in. A push carried a failure when the head before it
   failed a check that still fails after it, and pushed early when the head before it was still reporting. */
export function lifeFacts({runs,heads=[],life=null}){
 // A run that pushed records the head it started on, so the head a run ended on is read from the pushes when known.
 const headAt=t=>t&&heads.filter(h=>h.at<=t).at(-1)?.head;
 const pushedBetween=(a,b)=>heads.some(h=>a&&b&&h.at>a&&h.at<=b);
 const list=runs.map(r=>{const g=r.goal||r.loop||{},end=g.end||null,rounds=(g.rounds||[]).map(x=>({at:x.at||x.startedAt||null,by:x.by||'agent',head:short(x.head),signature:String(x.signature||'').slice(0,240)}));
  const to=r.finishedAt||r.lastActivityAt||null;
  return {folder:r.folder,action:r.action||r.kind,status:r.status,from:r.startedAt,to,mins:mins(r.startedAt,to),context:contextFacts(r.context),end:end&&{kind:end.kind,reason:String(end.reason||'').slice(0,400),owner:end.owner||null},head:headAt(to||r.startedAt)||short(end?.head||rounds.at(-1)?.head||r.head),rounds};});
 const gaps=list.slice(1).map((r,i)=>{const p=list[i];
  return {after:p.folder,before:r.folder,from:p.to,to:r.from,mins:mins(p.to,r.from),cause:p.status==='interrupted'?'interrupted':HANDBACK.has(p.end?.kind)?'hand-back':p.end?.kind==='rfr'?'ready for review':'between runs'};});
 const stalemates=[];
 for(const r of list){const last=stalemates.at(-1),prev=list[list.indexOf(r)-1];
  if(!HANDBACK.has(r.end?.kind))continue;
  if(last&&prev&&last.runs.at(-1)===prev.folder&&last.head===r.head&&!pushedBetween(prev.to,r.to)){last.runs.push(r.folder);last.to=r.to;last.reasons.push(r.end.reason.slice(0,160));}
  else stalemates.push({head:r.head,runs:[r.folder],from:r.from,to:r.to,reasons:[r.end.reason.slice(0,160)]});}
 const byHead=new Map(heads.map(h=>[h.head,h]));
 const busy=list.filter(r=>HANDBACK.has(r.end?.kind)).map(r=>{const n=busyAt(byHead.get(r.head),r.to),said=BUSY.test(r.end.reason);
  return said||n?{folder:r.folder,head:r.head,at:r.to,why:[said&&'its reason says results were still coming in',n&&`${n} check${n>1?'s were':' was'} still running on the head`].filter(Boolean).join('; '),gapAfterMins:gaps.find(g=>g.after===r.folder)?.mins??null}:null;}).filter(Boolean);
 const repeated=list.flatMap(r=>{const seen=new Map();for(const x of r.rounds){const k=`${x.head}\u0000${x.signature.split(':')[0]}`;seen.set(k,(seen.get(k)||0)+1);}
  return [...seen].filter(([,n])=>n>1).map(([k,n])=>({folder:r.folder,head:k.split('\u0000')[0],round:k.split('\u0000')[1],times:n}));});
 const pushes=heads.slice(1).map((h,i)=>{const p=heads[i];if(p.unread||h.unread)return {head:h.head,at:h.at,after:p.head,unread:true};
  const carried=p.failed.filter(n=>h.failed.includes(n));
  return {head:h.head,at:h.at,after:p.head,fixed:p.failed.filter(n=>!h.failed.includes(n)),carried,new:h.failed.filter(n=>!p.failed.includes(n)),pushedWhileReporting:Boolean(p.lastDoneAt&&p.lastDoneAt>h.at||p.running)};});
 const sum=f=>gaps.filter(f).reduce((n,g)=>n+(g.mins||0),0);
 const ready=life?.readyAt||null,approved=life?.approvedAt||null,landed=life?.mergedAt||life?.closedAt||null;
 // Warp Speed is done when its last run reached ready for review; from there the wait is a reviewer's.
 const clear=list.filter(r=>r.end?.kind==='rfr'&&(!approved||r.to<=approved)).at(-1)?.to||null;
 const ledger={openedAt:life?.createdAt||list[0]?.from||null,readyAt:ready,warpspeedClearAt:clear,approvedAt:approved,landedAt:landed,
  toReadyMins:mins(life?.createdAt,ready),toClearMins:mins(life?.createdAt||list[0]?.from,clear),humanWaitMins:mins(clear,approved),approvalToLandMins:mins(approved,landed),totalMins:mins(life?.createdAt||list[0]?.from,landed),
  agentMins:list.reduce((n,r)=>n+(r.mins||0),0),runs:list.length,rounds:list.reduce((n,r)=>n+r.rounds.length,0),pushes:heads.length,
  idleAfterHandbackMins:sum(g=>g.cause==='hand-back'),idleAfterInterruptMins:sum(g=>g.cause==='interrupted'),
  handbacks:list.filter(r=>HANDBACK.has(r.end?.kind)).length,stalemateRuns:stalemates.filter(s=>s.runs.length>1).reduce((n,s)=>n+s.runs.length,0),
  busyHandbacks:busy.length,carriedPushes:pushes.filter(p=>p.carried?.length).length,earlyPushes:pushes.filter(p=>p.pushedWhileReporting).length};
 // Station time across the PR's life: which station the wall clock went to, its queue waits, and how often it failed.
 const stations={};
 for(const h of heads)for(const [k,v] of Object.entries(h.stations||{})){const t=stations[k]||={heads:0,runMins:0,queueMins:0,failedHeads:0,failures:{}};
  t.heads++;t.runMins+=v.runMins||0;t.queueMins+=v.queueMins||0;if(v.failed.length)t.failedHeads++;for(const n of v.failed)t.failures[n]=(t.failures[n]||0)+1;}
 // Guidance every run loads again, and the fullest any run got.
 const ctxs=list.map(r=>r.context).filter(Boolean);
 const context=ctxs.length?{runs:ctxs.length,guidanceTokens:ctxs.reduce((n,c)=>n+c.guidance,0),maxPeakPct:Math.max(...ctxs.map(c=>c.peakPct)),compactions:ctxs.reduce((n,c)=>n+c.compactions,0),cutTokens:ctxs.reduce((n,c)=>n+c.cutTokens,0)}:null;
 return {ledger,stations,context,runs:list,gaps,stalemates:stalemates.filter(s=>s.runs.length>1),busyHandbacks:busy,repeatedRounds:repeated,heads,pushes};
}

export async function prLife(pr,gh){
 const node=JSON.parse(await gh(['api','graphql','-f',`query=${prLifeQuery(pr)}`])).data?.repository?.pullRequest;
 if(!node)throw new Error('GitHub returned no pull request.');
 const ev=(node.timelineItems?.nodes||[]).filter(e=>e?.createdAt).sort((a,b)=>a.createdAt.localeCompare(b.createdAt));
 const readyAt=ev.filter(e=>e.__typename==='ReadyForReviewEvent').at(-1)?.createdAt||(ev.length?null:node.createdAt);
 const reviews=(node.reviews?.nodes||[]).filter(r=>r?.submittedAt).map(r=>({by:r.author?.login||null,state:r.state,at:r.submittedAt,head:short(r.commit?.oid)}));
 const approvedAt=reviews.filter(r=>r.state==='APPROVED'&&(!readyAt||r.at>=readyAt)).map(r=>r.at).sort()[0]||null;
 const pushed=(node.commits?.nodes||[]).map(n=>n?.commit).filter(c=>c?.oid&&c.statusCheckRollup);
 const ctx=await headContexts(pr.repo,pushed.map(c=>c.oid),gh);
 return {life:{createdAt:node.createdAt,readyAt,approvedAt,mergedAt:node.mergedAt||null,closedAt:node.closedAt||null,draftEvents:ev.map(e=>({at:e.createdAt,draft:e.__typename==='ConvertToDraftEvent'}))},reviews,
  heads:pushed.map(c=>({...headResult(c.oid,pushedAt(c),ctx.get(c.oid)),title:c.messageHeadline||''}))};
}

export async function writeTimeline(dir,pr,gh){
 const runs=await archivedRuns(dir);let github={life:null,reviews:[],heads:[]},note='';
 try{github=await prLife(pr,gh);}catch(e){note=`GitHub was not read: ${e.message}`;}
 const facts=lifeFacts({runs,heads:github.heads,life:github.life});
 const file=join(dir,'timeline.json');
 await writeFile(file,JSON.stringify({pr:pr.number,url:pr.url,builtAt:new Date().toISOString(),...(note&&{note}),life:github.life,reviews:github.reviews,...facts},null,1));
 return {file,ledger:facts.ledger,context:facts.context,note};
}
