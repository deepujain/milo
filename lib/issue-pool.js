// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import {skippedEntries,BLANK_REASON} from '../public/review-journey.js';
import {qaStanding} from './issue-qa.js';
// Triage's candidate pool, read from gh before the agent starts. An issue assigned to someone other than the user, or
// one that another contributor's open PR already closes, is skipped without screening. The rest are screened in the
// order invitation sets, newest first within it: unassigned issues are usually picked up within days of filing, so an
// older one is more likely already covered. Linked PRs are hints for the overlap check: an abandoned one can leave an
// issue available.
// Triage screens until READY_TARGET issues are ready and then stops; Warp Speed ends a run that keeps going. SCREEN_MAX
// only bounds the comments Warp Speed reads to confirm an issue is blank.
export const SCREEN_MAX=25,READY_TARGET=5;
export const SCREEN_READ_RULES=`Triage is read-only, including the local filesystem. Do not save API responses with shell redirection, tee, temporary files (including /tmp), or file-writing scripts. Use gh --jq, gh api --paginate, pipes, or a script that captures subprocess stdout in memory and prints a bounded result. Read issues and PRs in small batches instead of dumping the full issue list. If an attempted temporary-file write is rejected, keep the same permissions and continue with an in-memory read-only method; that rejected write alone is not an access blocker and is not a reason to stop screening. For overlap, prefer closingIssuesReferences and development links; broad PR-body search matches are leads, not proof that a PR claims an issue. If search is noisy, narrow to an exact issue URL/number and inspect the linked PR rather than abandoning the scan.`;
export function screenReadRecovery(error){
 const text=String(error||'');
 if(/monthly usage limit|insufficient_quota|out of credits|unauthenticated|authentication failed|token is invalid|not (?:logged|signed) in|(?:HTTP|status|response)[ :]*(?:401|403)\b/i.test(text))return null;
 const write=/(?:redirection|temporary[- ]file|temp[- ]file|\/tmp|save.{0,40}(?:data|response|candidate))/i.test(text)&&/(?:reject|denied|block|refus|read.only|not (?:continue|permitted)|could(?:n.t| not))/i.test(text);
 const search=/(?:search|overlap)/i.test(text)&&/(?:noisy|unrelated PR bod|broad.{0,20}match)/i.test(text);
 return write||search?`Recover this incomplete triage once, within the original read-only scope. ${SCREEN_READ_RULES} Continue checking the supplied ranked candidates and return the required warpspeed-issues result. Preserve already verified issue verdicts, but do not invent screening progress or bypass a genuine access denial. The original issue-selection gates and stop condition still apply.`:null;
}
/* A quick win is a ready issue likely to reach ready for review in one or two repair rounds. What makes a PR take many
   rounds is known from earlier runs: hardware-only E2E the repository cannot run, broad Advisor scope, pending design. */
export const QUICK_RULES=` Mark each ready issue that is a quick win: one you expect to reach ready for review in one or two repair rounds. Judge that from the current code and from what made earlier PRs in this repository take many rounds (the Warp Speed case files and the project adapter's lessons). Mark an issue quick only when all of these hold: the fix is small and local (about one module, roughly 150 changed lines or fewer with its test); a unit or integration test on a standard Linux CI runner proves it, so the PR Advisor's E2E floor for the files it touches needs no GPU, DGX, Jetson or other physical hardware; it changes no cross-component contract, schema, migration, security or network policy; the expected behavior is already stated in the issue or by accepted direction, so no design decision is pending; and it needs no prerequisite PR or upstream fix. Give each quick issue quick: {"rounds":1 or 2,"why":"one plain sentence naming the size, the test that proves it and why no slow gate applies"}, and leave quick out otherwise. Never mark an issue quick to fill a count, and never keep screening to find quick wins; say in the summary how many of the ready issues are quick wins.`;
// A report with no description and no substantive comment cannot be screened: nothing says what is wrong or what
// done looks like, and Research cannot recover what the reporter never wrote. Template comments do not count.
const BLANK_MIN=15,COMMENT_MIN=40;
export const blankText=t=>String(t||'').replace(/<!--[\s\S]*?-->/g,'').replace(/\s+/g,' ').trim().length<BLANK_MIN;
export const isBlank=i=>typeof i?.body==='string'&&blankText(i.body)&&!(i.comments||[]).some(c=>String(c?.body||'').replace(/\s+/g,' ').trim().length>=COMMENT_MIN);
export {BLANK_REASON};
/* Screening goes where a contributor can start: first the issues a maintainer opened to contributors, by a label or a
   milestone, then the rest, and last those a label holds back for a decision, more information or design. Newest
   issues are the least likely to be triaged yet, so a newest-first list alone screens almost nothing that is accepted. */
const INVITED=/good.?first|first.?timers?|beginner|easy|starter|help.?wanted|contributions?.?welcome|up.?for.?grabs|pr.?welcome|actionable|(?:^|\W)accepted|triage.?accepted|status.?ready|ready.?for.?(?:dev|work|pr)|confirmed|hacktoberfest/i;
const HELD=/needs?.?(?:triage|decision|info|more.?info|discussion|design|repro|reproduction|feedback|author)|more.?info|awaiting|question|wontfix|won.?t.?fix|invalid|duplicate|stale|rfc|proposal|discussion|on.?hold|blocked|frozen|missing|not.?(?:actionable|accepted|ready|planned)|non.?actionable|unactionable|unconfirmed/i;
const labelNames=i=>(i.labels||[]).map(l=>String(typeof l==='string'?l:l?.name||'')).filter(Boolean);
// The repository's labels that open an issue to contributors, for a search beyond the newest open issues.
export const invitedLabels=names=>names.filter(n=>INVITED.test(n)&&!HELD.test(n));
// Searches for unassigned issues with any of those labels, each within GitHub's 256-character query limit.
export function labelQueries(names,max=240){const out=[];let cur=[];const q=l=>`no:assignee label:${l.map(n=>JSON.stringify(n)).join(',')}`;
  for(const n of names){if(cur.length&&q([...cur,n]).length>max){out.push(q(cur));cur=[];}if(q([n]).length<=max)cur.push(n);}
  if(cur.length)out.push(q(cur));return out;}
// Adds issues the second listing found, keeping the first copy of each.
export const mergeIssues=(list,more)=>{const have=new Set(list.map(i=>i.number));return [...list,...more.filter(i=>Number.isInteger(i?.number)&&!have.has(i.number))];};
/* QA labels come before everything else, in the QA team's own order: what stops nightly testing, then proposed release
   blockers, then the rest it filed. They rank ahead of a hold label too: QA still needs an answer. */
const QA_RANK={'test-blocker':-3,'release-blocker':-2,filed:-1};
export const QA_LABELS=['QA Test Blocker','Recommended Blocker','NV QA'];
export function invitation(i){const names=labelNames(i),qa=qaStanding(names);
  if(qa)return {tier:QA_RANK[qa.tier],qa:qa.label,labels:qa.labels};
  const held=names.filter(n=>HELD.test(n));
  if(held.length)return {tier:2,labels:held};
  const by=names.filter(n=>INVITED.test(n));
  if(by.length||i.milestone?.title)return {tier:0,labels:i.milestone?.title?[...by,`milestone ${i.milestone.title}`]:by};
  return {tier:1,labels:[]};}
/* What a line is shipping now: the epics its recently merged PRs closed sub-issues of. Their open sub-issues are screened
   first, and an earlier verdict on one is screened again once its epic merges another PR after it, because an epic that
   moves often settles what held its other parts. */
export const TREND_DAYS=14;
export function trendEpics(merged,parents){
 const epics=new Map();
 for(const pr of merged)for(const r of pr.closingIssuesReferences||[]){const e=parents[r.number];if(!e)continue;
  const at=Date.parse(pr.mergedAt)||0,cur=epics.get(e.number);epics.set(e.number,{number:e.number,merged:(cur?.merged||0)+1,at:Math.max(cur?.at||0,at)});}
 return [...epics.values()].sort((a,b)=>b.at-a.at);
}
// A sub-issue read through GraphQL, in the shape gh issue list gives.
export const subIssueShape=n=>({number:n.number,title:n.title,body:n.body,createdAt:n.createdAt,updatedAt:n.updatedAt,assignees:n.assignees?.nodes||[],labels:n.labels?.nodes||[],milestone:n.milestone||null,closedByPullRequestsReferences:n.closedByPullRequestsReferences?.nodes||[]});
export function issuePool(list,login,repo,checked=[],openPRs=[],trend=new Map()){
  const me=String(login||'').toLowerCase(),same=String(repo||'').toLowerCase();
  const mine=i=>(i.assignees||[]).some(a=>String(a?.login||'').toLowerCase()===me);
  const taken=i=>(i.assignees||[]).length>0&&!(me&&mine(i));
  const covered=new Set(openPRs.filter(p=>String(p?.author?.login||'').toLowerCase()!==me).flatMap(p=>(p.closingIssuesReferences||[]).filter(r=>!r.repository||`${r.repository.owner?.login}/${r.repository.name}`.toLowerCase()===same).map(r=>r.number)));
  const free=list.filter(i=>Number.isInteger(i?.number)&&!taken(i)),open=free.filter(i=>!covered.has(i.number));
  // An entry is an issue number, or {number,at} from an earlier triage: that one is screened again once GitHub shows it
  // was updated after the screening, by a comment, label or edit, or once every open PR that blocked it has closed,
  // which leaves the issue itself unchanged.
  const seen=new Map(checked.map(c=>typeof c==='number'?[c,null]:[c?.number,Date.parse(c?.at)||null]));
  const openNumbers=new Set(openPRs.map(p=>p?.number).filter(Number.isInteger)),freed=new Set();
  for(const c of checked)if(c?.waitsOn?.length&&c.waitsOn.every(n=>!openNumbers.has(n)))freed.add(c.number);
  for(const c of checked)if(c?.waitsOn?.length&&c.waitsOn.some(n=>openNumbers.has(n)))freed.delete(c.number);
  // A bare number is a drop or a run's own screening, which no closed PR undoes.
  for(const c of checked)if(typeof c==='number')freed.delete(c);
  const done={has:n=>{if(!seen.has(n)||freed.has(n))return false;const at=seen.get(n),u=Date.parse(list.find(i=>i.number===n)?.updatedAt);if(at&&trend.get(n)?.at>at)return false;return !at||!u||u<=at;}};
  const blank=open.filter(i=>!done.has(i.number)&&isBlank(i)).map(i=>({number:i.number,title:String(i.title||'')}));
  const skip=new Set(blank.map(b=>b.number));
  const tier=new Map(open.map(i=>[i.number,invitation(i)]));
  const candidates=open.filter(i=>!done.has(i.number)&&!skip.has(i.number)).sort((a,b)=>tier.get(a.number).tier-tier.get(b.number).tier||(trend.has(b.number)?1:0)-(trend.has(a.number)?1:0)||(Date.parse(b.createdAt)||0)-(Date.parse(a.createdAt)||0)||b.number-a.number).map(i=>{const t=tier.get(i.number);return {number:i.number,
    linked:(i.closedByPullRequestsReferences||[]).filter(p=>!p.repository||`${p.repository.owner?.login}/${p.repository.name}`.toLowerCase()===same).map(p=>p.number).filter(Number.isInteger),
    ...(t.qa?{qa:t.qa}:t.tier===0?{invited:t.labels}:t.tier===2?{held:t.labels}:{}),...(trend.has(i.number)?{trend:{epic:trend.get(i.number).epic,merged:trend.get(i.number).merged}}:{})};});
  const byPR=new Map();for(const p of openPRs)for(const r of p?.closingIssuesReferences||[])if(covered.has(r.number))byPR.set(r.number,[...(byPR.get(r.number)||[]),{number:p.number,author:p.author?.login||null}]);
  const skipped=[...list.filter(taken).map(i=>({number:i.number,title:String(i.title||''),why:'assigned',who:(i.assignees||[]).map(a=>a?.login).filter(Boolean)})),
   ...free.filter(i=>covered.has(i.number)).map(i=>({number:i.number,title:String(i.title||''),why:'pr',prs:byPR.get(i.number)||[]}))];
  return {listed:list.length,assigned:list.filter(taken).length,hasPR:free.length-open.length,checkedBefore:open.length-candidates.length-blank.length,candidates,blank,skipped};
}
export function poolPrompt(pool){
  const note=c=>[c.qa,c.trend&&`epic #${c.trend.epic} merged ${c.trend.merged} PR${c.trend.merged===1?'':'s'} in the last ${TREND_DAYS} days`,c.linked.length&&`linked PR ${c.linked.map(n=>'#'+n).join(', ')}`,c.invited?.length&&`invited: ${c.invited.join(', ')}`].filter(Boolean).join('; ');
  const list=pool.candidates.map(c=>`#${c.number}${note(c)?` (${note(c)})`:''}`).join(', ');
  const invited=pool.candidates.filter(c=>c.invited).length,held=pool.candidates.filter(c=>c.held).length,qa=pool.candidates.filter(c=>c.qa).length;
  const order=invited||held||qa?`${qa?`the ${qa} QA labelled first (QA test blockers, then release blockers, then other QA filed bugs), `:''}${invited?`the ${invited} a maintainer opened to contributors by a label or milestone first, `:''}${invited||qa?'then ':''}the rest${held?`, and last the ${held} a label holds for a decision, more information or design`:''}, each group newest first`:'newest first';
  const trending=pool.candidates.filter(c=>c.trend).length;
  return `Warp Speed listed ${pool.listed} open issues with gh. ${pool.assigned} are assigned to other contributors${pool.hasPR?` and ${pool.hasPR} more already have another contributor's open PR that closes them`:''}: skip them without screening and leave them out of the issues list. ${pool.checkedBefore?`${pool.checkedBefore} more were checked in earlier triage runs and are left out: do not screen or list them again. `:''}Screen only these ${pool.candidates.length} candidates, in the order listed: ${order}${trending?`, and within each group first the ${trending} sub-issues of epics this line merged PRs into in the last ${TREND_DAYS} days, which is where the project is working now`:''}${pool.candidates.length?`: ${list}`:''}. An invitation label or milestone is the maintainer acceptance the accepted gate looks for; still check every other gate. Do not reorder screening otherwise, except that the issues in the project adapter's priority lanes are screened first; use the project's ranking only to order the issues you mark ready. A linked PR still needs the overlap check: an open, active PR rules the issue out; a closed, merged-elsewhere or abandoned one may leave it available. Keep screening in that order until ${READY_TARGET} are ready or the candidates run out; never stop at a number screened. Once ${READY_TARGET} are ready, stop screening and return the block: Warp Speed ends a triage that keeps going.${QUICK_RULES}`;
}

// Blank issues are ruled out by Warp Speed, whatever the agent said about them, and count as screened.
// Skipped issues join the results as ruled out, so every listed issue has a row.
export function withSkipped(shortlist,skipped,repo){
 if(!shortlist||!skipped?.length)return shortlist;
 const have=new Set(shortlist.issues.map(i=>i.number));
 return {...shortlist,issues:[...shortlist.issues,...skippedEntries(skipped,repo).filter(i=>!have.has(i.number))]};
}
export function withBlank(shortlist,blank,repo){
 if(!shortlist||!blank?.length)return shortlist;
 const url=n=>`https://github.com/${repo}/issues/${n}`,by=new Map(blank.map(b=>[b.number,b]));
 const issues=shortlist.issues.map(i=>by.has(i.number)?{...i,status:'blocked',reason:BLANK_REASON,brief:undefined}:i).map(({brief,...i})=>brief?{...i,brief}:i);
 const have=new Set(issues.map(i=>i.number));
 return {...shortlist,issues:[...issues,...blank.filter(b=>!have.has(b.number)).map(b=>({url:url(b.number),number:b.number,title:b.title||`Issue #${b.number}`,status:'blocked',reason:BLANK_REASON}))]};
}
