import {failedChecks,pendingChecks} from './goal.js';

/* The Monitor watches every open PR Warp Speed carries and keeps each one moving until it lands. A Goal judges its PR
   from inside its own run, so a Goal that stopped cannot notice it stopped; the Monitor reads each PR from outside,
   names its state, and nudges a stalled one with a fresh Goal whose direction a separate read-only agent writes from
   the evidence. It never merges: landing is the reviewers' and the merge queue's step. */
export const MONITOR_EVERY_MS=10*60000;
export const NUDGES_PER_DAY=4;
export const NUDGE_GAP_MS=30*60000;
export const RECHECK_WAIT_MS=12*3600000;
export const NUDGES_PER_TICK=3;
const DAY=24*3600000;

const clip=(s,n)=>String(s||'').replace(/\u2014/g,', ').replace(/\s+/g,' ').trim().slice(0,n);
const short=s=>String(s||'').slice(0,7);
const when=r=>Date.parse(r?.startedAt||r?.createdAt||0)||0;
const END_LABEL={stuck:'kept hitting the same problem',cap:'used all its rounds',budget:'used its rounds for the day',unmet:'did not meet the definition of done',blocked:'stopped blocked',draft:'stopped at draft'};

// What the PR looks like now; a nudge or an escalation stands until this changes.
export function prKey(pr,end){
 return [pr?.headRefOid,pr?.reviewDecision,pr?.mergeable,pr?.isDraft?1:0,failedChecks(pr).map(c=>c.name).sort().join(','),end?.kind||''].join('|');
}

const changesAfter=(pr,at)=>(pr?.reviews||[]).filter(r=>r?.state==='CHANGES_REQUESTED'&&(Date.parse(r.submittedAt||0)||0)>at).map(r=>r.author?.login).filter(Boolean);

/* One PR's state, from its GitHub facts and Warp Speed's runs on it:
   landed, closed, working (a run or a waiting Goal has it), waiting (on reviewers or a gate outside Warp Speed),
   held (you stopped it or capped its spend), or stalled (nothing is moving it and nobody else owns the next step). */
export function classify({pr,runs=[],busy=false}){
 if(pr?.state==='MERGED')return {state:'landed',reason:'Merged.',key:prKey(pr)};
 if(pr?.state==='CLOSED')return {state:'closed',reason:'Closed without merging.',key:prKey(pr)};
 if(busy)return {state:'working',reason:'A Warp Speed run is working on it.',key:prKey(pr)};
 const last=[...runs].filter(r=>['goal','launch'].includes(r.action)).sort((a,b)=>when(b)-when(a))[0];
 if(!last)return {state:'stalled',reason:'No Goal has carried it yet.',key:prKey(pr)};
 if(last.resumeGoal)return {state:'working',reason:'Its Goal is waiting on GitHub and resumes on its own.',key:prKey(pr)};
 const end=last.goal?.end,key=prKey(pr,end),at=Date.parse(last.finishedAt||last.lastActivityAt||0)||0,head=short(pr.headRefOid);
 if(last.status==='stopped')return {state:'held',reason:'You stopped its last run. Start a Goal to continue.',key,last};
 if(end?.kind==='spend')return {state:'held',reason:`Its last Goal reached its spending limit: ${clip(end.reason,160)}`,key,last};
 const failed=failedChecks(pr).map(c=>c.name),asked=changesAfter(pr,at);
 const moved=end?.head&&pr.headRefOid&&end.head!==pr.headRefOid;
 if(['rfr','draft'].includes(end?.kind)||end?.kind==='blocked'&&['maintainer','reviewer','upstream'].includes(end.owner)){
  if(failed.length&&!pendingChecks(pr).length)return {state:'stalled',reason:`${failed.slice(0,3).join(', ')}${failed.length>3?` and ${failed.length-3} more`:''} now fail${failed.length===1?'s':''} on ${head}.`,key,last};
  if(pr.mergeable==='CONFLICTING')return {state:'stalled',reason:`It now conflicts with ${pr.baseRefName||'its base'}.`,key,last};
  if(asked.length)return {state:'stalled',reason:`${[...new Set(asked)].join(', ')} requested changes after its last Goal.`,key,last};
  if(moved)return {state:'stalled',reason:`Its head moved to ${head} after its last Goal ended on ${short(end.head)}.`,key,last};
  if(end.kind==='rfr')return {state:'waiting',owner:'reviewers',reason:clip(end.reason,200)||'Ready for review; waiting on reviewers.',key,last};
  if(end.kind==='draft')return {state:'waiting',owner:'you',reason:clip(end.reason,200),key,last};
  return {state:'waiting',owner:end.owner,reason:clip(end.reason,240),key,last};
 }
 const what=end?END_LABEL[end.kind]||end.kind:last.status==='failed'?'failed':last.status==='interrupted'?'was interrupted':`ended ${last.status}`;
 return {state:'stalled',reason:`Its last ${last.action==='launch'?'Launch':'Goal'} ${what}${end?.reason?`: ${clip(end.reason,240)}`:last.error?`: ${clip(last.error,200)}`:'.'}`,key,last};
}

/* Whether the Monitor acts on a PR this tick. A stalled PR is diagnosed and nudged; one that was nudged twice and still
   looks the same goes to you instead of a third try. A waiting PR is rechecked twice a day, since gates and reviews
   outside Warp Speed can clear without anything on the PR changing; a PR only waiting on reviewers is not, since a
   review, a new failure or a conflict changes what classify reads. */
export function nudgePlan({entry={},cls,now=Date.now()}){
 if(cls.state==='waiting'&&cls.owner==='reviewers')return {act:'skip'};
 if(cls.state==='waiting')return now-(Date.parse(entry.checkedAt||0)||0)>=RECHECK_WAIT_MS?{act:'diagnose'}:{act:'skip'};
 if(cls.state!=='stalled')return {act:'skip'};
 if(entry.escalated?.key===cls.key)return {act:'skip',why:'Waiting for you: nothing on the PR changed since the Monitor handed it to you.'};
 const nudges=entry.nudges||[],recent=nudges.filter(n=>now-(Date.parse(n.at)||0)<DAY),last=nudges.at(-1);
 if(recent.length>=NUDGES_PER_DAY)return {act:'skip',why:`Nudged ${recent.length} times today; the next nudge waits for tomorrow.`};
 if(last&&now-(Date.parse(last.at)||0)<NUDGE_GAP_MS)return {act:'skip'};
 if(nudges.length>=2&&nudges.slice(-2).every(n=>n.key===cls.key))return {act:'escalate',why:`Two nudges left it exactly as it was: ${cls.reason}`};
 return {act:'diagnose'};
}

export function monitorPrompt({pr,cls,report='',rounds=[],nudges=[]}){
 const checks=failedChecks(pr).map(c=>`${c.name}${c.url?` (${c.url})`:''}`),pending=pendingChecks(pr);
 const reviews=(pr.reviews||[]).slice(-6).map(r=>`${r.author?.login||'someone'}: ${r.state} at ${r.submittedAt||'?'}`);
 return `You are Warp Speed's Monitor, a read-only agent. You do not edit files, push, comment or merge. Your one job: decide what moves this pull request toward landing, and write the direction for the next Goal that carries it.

PR: ${pr.url}
Title: ${clip(pr.title,200)}
Head: ${pr.headRefOid} on ${pr.headRefName||'?'} into ${pr.baseRefName||'?'}; draft: ${Boolean(pr.isDraft)}; mergeable: ${pr.mergeable||'unknown'}; review decision: ${pr.reviewDecision||'none'}
Failed checks: ${checks.join('; ')||'none'}
Pending checks: ${pending.join(', ')||'none'}
Reviews: ${reviews.join('; ')||'none'}
Warp Speed's readiness: ${clip(pr.readiness?.detail||pr.readiness?.label,400)||'unknown'}
The Monitor's reading: ${cls.state}. ${cls.reason}
Its last Goal's rounds: ${rounds.map(r=>clip(r,140)).join(' | ')||'none'}
Earlier nudges: ${nudges.slice(-3).map(n=>`${n.at}: ${clip(n.why,160)}`).join(' | ')||'none'}
The end of its last agent report:
${String(report||'').slice(-3500)||'(none)'}

Read the PR on GitHub with gh when these facts are not enough (failed job logs, review threads, the PR Review Advisor's findings). Then decide:
- goal: a fresh Goal can make progress. Write its direction: the specific next step, the evidence for it, and what earlier rounds got wrong if they repeated themselves. Name concrete jobs, findings or files. A Goal that ended blocked on its own environment (sandbox, hooks, access) should be told what Warp Speed now does for it rather than to retry the same thing.
- wait: the next step belongs to reviewers, a merge queue or a gate outside this PR, and nothing a Goal does helps now. Say who and what.
- needs-you: only a decision or an access the person running Warp Speed holds can move it. Say exactly what they must decide or do.

End with exactly one fenced block:
\`\`\`warpspeed-monitor
{"action":"goal|wait|needs-you","direction":"...","why":"one sentence"}
\`\`\``;
}

export function parseMonitor(text){
 const t=String(text||''),pick=re=>[...t.matchAll(re)].map(m=>{try{return JSON.parse(m[1]);}catch{return null;}}).filter(o=>o&&['goal','wait','needs-you'].includes(o.action)).at(-1);
 const o=pick(/```warpspeed-monitor\s*([\s\S]*?)```/g)||pick(/```json\s*([\s\S]*?)```/g);
 if(!o)return null;
 const direction=clip(o.direction,1500),why=clip(o.why,300);
 if(o.action==='goal'&&!direction)return null;
 return {action:o.action,direction,why};
}

// Without a diagnosis the nudge still carries what the Monitor saw, so a stalled PR is never left alone for a parse error.
export const fallbackDirection=cls=>`Warp Speed's Monitor found this PR stalled: ${cls.reason} Read the PR's current state from scratch (every failed job's log, every open finding and review thread on the current head), take the next step toward ready for review, and if that step belongs to someone else, say exactly who and what.`;
