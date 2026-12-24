// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

/* Issues the account asked to take: a comment on the issue asking a maintainer to assign it, where the project lets
   only the assignee open the PR. Shepherd watches each one until the issue is assigned to the account, and then starts
   the PR build, or until it is taken, closed or superseded, and then drops it so triage picks another. */
export const ASK_EVERY_MS=30*60000;
export const ASK_SCAN_MS=60*60000;
export const ASK_READS_PER_TICK=10;
export const ASK_DAYS=30;

const ASK=/\b(?:I(?:['’]d| would) like to (?:take|work on|pick (?:this|it) up)|I can take|I(?:'ll| will) take|happy to (?:take|work on)|(?:could|can|would) (?:you|a maintainer|someone) assign|please assign|assign (?:it|this) to me)\b/i;
const TAKEN=/\b(?:already (?:being )?(?:worked on|taken|assigned|in progress|fixed|addressed|done|handled)|superseded|duplicate of|is (?:already )?working on (?:it|this)|not planned|won'?t (?:fix|do)|no longer (?:needed|relevant|an issue)|closing (?:this|in favou?r))\b/i;
const BOT=/\[bot\]$|^(?:github-actions|dependabot|coderabbitai|copilot)$/i;
const lower=s=>String(s||'').toLowerCase();
const who=c=>c?.author?.login||c?.user?.login||'';
const at=c=>c?.createdAt||c?.created_at||'';

// The account's latest comment on the issue asking to take it, or null.
export function askOf(comments=[],me=''){
 const mine=comments.filter(c=>lower(who(c))===lower(me)&&ASK.test(String(c.body||'')));
 return mine.length?{askedAt:at(mine.at(-1)),url:mine.at(-1).url||mine.at(-1).html_url||''}:null;
}

/* What the issue says now about the ask: assigned to the account, dropped (closed, someone else assigned, another PR
   open for it, or a reply saying it is taken or superseded), or still waiting. mine are the account's PR numbers. */
export function askVerdict({issue,me,askedAt,mine=[],now=Date.now()}){
 const assignees=(issue?.assignees||[]).map(a=>a.login||a).filter(Boolean);
 if(String(issue?.state||'').toUpperCase()!=='OPEN')return {state:'dropped',reason:`#${issue.number} was closed${String(issue.stateReason||'').toUpperCase()==='NOT_PLANNED'?' as not planned':''}.`};
 if(assignees.some(a=>lower(a)===lower(me)))return {state:'assigned',reason:`#${issue.number} is assigned to the account.`};
 const others=assignees.filter(a=>lower(a)!==lower(me));
 if(others.length)return {state:'dropped',reason:`#${issue.number} is assigned to ${others.join(', ')}.`};
 const pr=(issue.closedByPullRequestsReferences||[]).find(p=>!mine.includes(Number(p.number)));
 if(pr)return {state:'dropped',reason:`PR #${pr.number} is open for #${issue.number}.`};
 const replies=(issue.comments||[]).filter(c=>at(c)>String(askedAt||'')&&lower(who(c))!==lower(me)&&!BOT.test(who(c)));
 const taken=replies.find(c=>TAKEN.test(String(c.body||'')));
 if(taken)return {state:'dropped',reason:`${who(taken)} replied that #${issue.number} is taken or superseded.`};
 if(now-(Date.parse(askedAt)||now)>ASK_DAYS*864e5)return {state:'dropped',reason:`Nobody assigned #${issue.number} in the ${ASK_DAYS} days since the ask.`};
 return {state:'waiting',reason:replies.length?`${who(replies.at(-1))} replied without assigning #${issue.number}.`:`Waiting for a maintainer to assign #${issue.number}.`,replied:replies.length>0};
}

// Whether an ask is read this tick: waiting ones every half hour, an assigned one until its PR build has started.
export const askDue=(a,now=Date.now())=>a&&!a.started&&['waiting','assigned'].includes(a.state)&&
 (!a.checkedAt||now-Date.parse(a.checkedAt)>=(a.state==='assigned'?60000:ASK_EVERY_MS));

// An explicit dashboard drop has no matching Shepherd receipt. Never undo it.
export function automaticDrop(ask,drop){
 return Boolean(drop?.reason&&ask?.resolvedAt===drop.at&&(ask.dropReason||ask.reason)===drop.reason);
}

export function observeAssignment({asks,dropped,issue,repo,me}){
 const url='https://github.com/'+repo+'/issues/'+issue.number,old=asks[url];
 if(issue.state!=='open'||issue.pull_request||!issue.assignees?.some(a=>lower(a.login)===lower(me))||
    old?.started||dropped[url]&&!automaticDrop(old,dropped[url]))return;
 if(old?.state==='assigned'&&old.seen===issue.updated_at)return;
 // Search results may lag. Restore the issue to triage only after a live read.
 return asks[url]={...old,repo,url,number:issue.number,title:issue.title,state:'assigned',
  seen:issue.updated_at,checkedAt:null,reason:'Verifying GitHub assignment.',dropReason:dropped[url]?.reason,discovered:!old?.askedAt};
}

// Deadlines affect ordering only. Co-assignees can be project maintainers
// even when GitHub shows their comment association as CONTRIBUTOR.
export function assignmentDeadline(comments=[],me,assignees=[]){
 for(const c of [...comments].reverse()){
  if(lower(who(c))===lower(me)||!['MEMBER','OWNER','COLLABORATOR'].includes(c.authorAssociation||c.author_association)&&
     !assignees.some(a=>lower(a.login)===lower(who(c))))continue;
  const body=String(c.body||'').split(/\n\s*\n/).find(p=>lower(p).split(/[^a-z0-9@-]+/).includes('@'+lower(me)));
  const match=body?.match(/\b(?:before|by)\s+(\d{1,2})\s+([a-z]{3,9})(?:\s+(\d{4}))?\b/i);
  if(!match)continue;
  const year=new Date(at(c)).getUTCFullYear();
  const date=y=>Date.parse(match[1]+' '+match[2]+' '+y+' 00:00 UTC');
  const ms=date(match[3]||year+(date(year)<Date.parse(at(c))-86400000?1:0));
  if(Number.isFinite(ms))return new Date(ms).toISOString();
 }
}

export function orderedAsks(asks){
 return Object.values(asks).sort((a,b)=>Number(b.state==='assigned')-Number(a.state==='assigned')||
  (a.deadline||'~').localeCompare(b.deadline||'~')||(a.checkedAt||'').localeCompare(b.checkedAt||''));
}
