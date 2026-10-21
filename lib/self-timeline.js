// The life of a landed PR as facts in one file, so Self-improve reads where time went first and opens a run's log only
// where the facts point. Built from the PR's archive and GitHub; GitHub being unreadable leaves the runs-only half.
import {readdir,readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {checkState} from '../public/readiness.js';
import {headContexts,lapChecks} from './laps.js';

const mins=(a,b)=>a&&b?Math.max(0,Math.round((Date.parse(b)-Date.parse(a))/60000)):null;
const short=s=>String(s||'').slice(0,7);
const HANDBACK=new Set(['blocked','stuck','cap']);
// Words an agent uses when it ends while results are still coming in, which is a wait, not a hand-back.
const BUSY=/\b(still (running|evaluating|pending|in progress)|is (still )?running|in progress|must precede|not (yet )?finished|has not (started|finished))\b/i;

export async function archivedRuns(dir){
 const out=[];
 for(const day of (await readdir(dir).catch(()=>[])).filter(d=>/^\d{4}-\d\d-\d\d$/.test(d)).sort())
  for(const slot of await readdir(join(dir,day)).catch(()=>[]))
   try{out.push({...JSON.parse(await readFile(join(dir,day,slot,'run.json'),'utf8')),folder:`${day}/${slot}`});}catch{}
 return out.filter(r=>r.intent!=='self-improve'&&r.startedAt).sort((a,b)=>a.startedAt.localeCompare(b.startedAt));
}

export const prLifeQuery=pr=>{const [owner,name]=pr.repo.split('/');return `query{repository(owner:${JSON.stringify(owner)},name:${JSON.stringify(name)}){pullRequest(number:${Number(pr.number)}){createdAt mergedAt closedAt timelineItems(last:50,itemTypes:[READY_FOR_REVIEW_EVENT,CONVERT_TO_DRAFT_EVENT]){nodes{__typename ... on ReadyForReviewEvent{createdAt} ... on ConvertToDraftEvent{createdAt}}} commits(last:100){nodes{commit{oid committedDate messageHeadline statusCheckRollup{state}}}} reviews(last:100){nodes{author{login} state submittedAt commit{oid}}}}}}`;};

// One pushed head's checks: what failed, what never finished, and when the last result came in.
export function headResult(oid,at,contexts){
 if(!contexts)return {head:short(oid),at,unread:true};
 const checks=lapChecks(contexts).map(c=>({...c,st:checkState(c)}));
 const failed=checks.filter(c=>c.st==='failed'||c.st==='blocked'),done=checks.map(c=>c.completedAt).filter(Boolean).sort();
 return {head:short(oid),at,checks:checks.length,failed:[...new Set(failed.map(c=>c.name))],running:checks.filter(c=>c.st==='running').length,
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
  return {folder:r.folder,action:r.action||r.kind,status:r.status,from:r.startedAt,to,mins:mins(r.startedAt,to),end:end&&{kind:end.kind,reason:String(end.reason||'').slice(0,400),owner:end.owner||null},head:headAt(to||r.startedAt)||short(end?.head||rounds.at(-1)?.head||r.head),rounds};});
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
 // Pulsar is done when its last run reached ready for review; from there the wait is a reviewer's.
 const clear=list.filter(r=>r.end?.kind==='rfr'&&(!approved||r.to<=approved)).at(-1)?.to||null;
 const ledger={openedAt:life?.createdAt||list[0]?.from||null,readyAt:ready,pulsarClearAt:clear,approvedAt:approved,landedAt:landed,
  toReadyMins:mins(life?.createdAt,ready),toClearMins:mins(life?.createdAt||list[0]?.from,clear),humanWaitMins:mins(clear,approved),approvalToLandMins:mins(approved,landed),totalMins:mins(life?.createdAt||list[0]?.from,landed),
  agentMins:list.reduce((n,r)=>n+(r.mins||0),0),runs:list.length,rounds:list.reduce((n,r)=>n+r.rounds.length,0),pushes:heads.length,
  idleAfterHandbackMins:sum(g=>g.cause==='hand-back'),idleAfterInterruptMins:sum(g=>g.cause==='interrupted'),
  handbacks:list.filter(r=>HANDBACK.has(r.end?.kind)).length,stalemateRuns:stalemates.filter(s=>s.runs.length>1).reduce((n,s)=>n+s.runs.length,0),
  busyHandbacks:busy.length,carriedPushes:pushes.filter(p=>p.carried?.length).length,earlyPushes:pushes.filter(p=>p.pushedWhileReporting).length};
 return {ledger,runs:list,gaps,stalemates:stalemates.filter(s=>s.runs.length>1),busyHandbacks:busy,repeatedRounds:repeated,heads,pushes};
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
  heads:pushed.map(c=>({...headResult(c.oid,c.committedDate,ctx.get(c.oid)),title:c.messageHeadline||''}))};
}

export async function writeTimeline(dir,pr,gh){
 const runs=await archivedRuns(dir);let github={life:null,reviews:[],heads:[]},note='';
 try{github=await prLife(pr,gh);}catch(e){note=`GitHub was not read: ${e.message}`;}
 const facts=lifeFacts({runs,heads:github.heads,life:github.life});
 const file=join(dir,'timeline.json');
 await writeFile(file,JSON.stringify({pr:pr.number,url:pr.url,builtAt:new Date().toISOString(),...(note&&{note}),life:github.life,reviews:github.reviews,...facts},null,1));
 return {file,ledger:facts.ledger,note};
}
