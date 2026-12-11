// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

/* Issues the account asked to take: a comment on the issue asking a maintainer to assign it, where the project lets
   only the assignee open the PR. Shepherd watches each one until the issue is assigned to the account, and then starts
   the PR build, or until it is taken, closed or superseded, and then drops it so triage picks another. */
export const ASK_EVERY_MS=30*60000;
export const ASK_SCAN_MS=60*60000;
export const ASK_READS_PER_TICK=10;
export const ASK_DAYS=30;

const ASK=/\b(?:I(?:'d| would) like to (?:take|work on)|I can take|I(?:'ll| will) take|happy to (?:take|work on)|(?:could|can|would) (?:you|a maintainer|someone) assign|please assign|assign (?:it|this) to me)\b/i;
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
 if(assignees.some(a=>lower(a)===lower(me)))return {state:'assigned',reason:`#${issue.number} is assigned to the account.`};
 if(String(issue?.state||'').toUpperCase()!=='OPEN')return {state:'dropped',reason:`#${issue.number} was closed${String(issue.stateReason||'').toUpperCase()==='NOT_PLANNED'?' as not planned':''}.`};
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
export const askDue=(a,now=Date.now())=>a&&(a.state==='waiting'||a.state==='assigned'&&!a.started)&&now-(Date.parse(a.checkedAt||0)||0)>=ASK_EVERY_MS;
