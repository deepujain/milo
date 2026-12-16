// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

/* "Launch next issue": once a PR is ready for review on its current head, request the project's reviewers, then
   start the next issue, so a PR waiting on people does not leave the agents idle. Each PR fires once. */
import {handoffClear} from '../public/pr-status.js';
import {launchPRNumbers} from '../public/run-progress.js';
export const REVIEWER=/^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/;
export const REVIEWERS_MAX=10,FIRED_MAX=200;
export function checkReviewers(list){
 const names=[...new Set((Array.isArray(list)?list:String(list||'').split(/[\s,]+/)).map(r=>String(r).trim().replace(/^@/,'')).filter(Boolean))];
 if(!names.length)throw new Error('Name at least one reviewer.');
 if(names.length>REVIEWERS_MAX)throw new Error(`Keep to ${REVIEWERS_MAX} reviewers.`);
 const bad=names.find(r=>!REVIEWER.test(r));if(bad)throw new Error(`"${bad}" is not a GitHub login.`);
 return names;
}

const asked=pr=>(pr.reviewRequests||[]).some(r=>r?.login||r?.name||r?.slug);
const sameRepo=(pr,repo)=>String(pr.repo).toLowerCase()===String(repo).toLowerCase();
// Warp Speed's last word on the PR was "ready for review", on the head the PR has now.
export function readyOnHead(pr,runs){
 const last=runs.filter(r=>r.finishedAt&&r.prIds?.includes(pr.id)&&r.goal?.end).sort((a,b)=>String(a.finishedAt).localeCompare(String(b.finishedAt))).at(-1);
 return last?.goal.end.kind==='rfr'&&(!last.goal.end.head||last.goal.end.head===pr.headRefOid);
}
// Warp Speed's own read of the head says it is ready for a first human review, when no Repair round said so.
export const handoffOnHead=pr=>pr.readiness?.head===pr.headRefOid&&pr.readiness.state==='handoff'&&!pr.readiness.rereview?.length&&pr.reviewDecision!=='CHANGES_REQUESTED';
export const inReview=(prs,repo)=>prs.filter(p=>p.state==='OPEN'&&!p.isDraft&&sameRepo(p,repo)&&asked(p)).map(p=>p.number);

export function reviewSteps(rule,{prs,runs,repo}){
 const fired=new Set(rule.fired||[]),ask=[],launch=[];
 for(const pr of prs.filter(p=>p.state==='OPEN'&&!p.isDraft&&sameRepo(p,repo)&&!fired.has(p.number))){
  if(runs.some(r=>r.status==='running'&&r.prIds?.includes(pr.id)))continue;
  if(!handoffClear(pr))continue;
  if(asked(pr))launch.push(pr);
  else if(readyOnHead(pr,runs)||handoffOnHead(pr))ask.push(pr);
 }
 return {ask,launch};
}
// Requesting reviewers needs triage rights on the repository; without them the review note still goes out.
export const noReviewRights=e=>/permission|forbidden|not authorized|403/i.test(String(e?.stderr||e?.message||e));
export async function addReviewers(gh,pr,logins){
 if(!logins.length)return [];
 try{await gh(['pr','edit',String(pr.number),'-R',pr.repo,...logins.flatMap(r=>['--add-reviewer',r])]);return logins;}
 catch(e){if(noReviewRights(e))return [];throw e;}
}
export const reviewersFor=(rule,pr)=>(rule.reviewers||[]).filter(r=>r.toLowerCase()!==String(pr.author?.login||'').toLowerCase());

/* What Triage offers to launch, best first: issues research found ready, then the ready ones from the latest triage
   and the triage runs it continues, leaving out anything launched, being researched, dropped, closed by an open PR or
   found not ready later. GitHub is read again before launching, so age alone does not retire a candidate. */
export function launchCandidates(projectId,{runs,prs,dropped={}}){
 const rs=runs.filter(r=>r.kind==='command'&&r.projectIds?.includes(projectId)&&(r.issueTask||['launch','train'].includes(r.action))).sort((a,b)=>String(b.startedAt).localeCompare(String(a.startedAt)));
 const head=triageHead(rs);if(!head)return [];
 const ids=new Set([head.id,...(head.triageChain||[])]),since=Date.parse(head.startedAt)||0,later=new Map();
 for(const r of rs)if(r.issueTask!=='discover'&&Date.parse(r.startedAt)>=since)for(const i of r.issueShortlist?.issues||[])if(!later.has(i.url))later.set(i.url,i.status);
 const closed=new Set(prs.filter(p=>p.state==='OPEN').flatMap(p=>(p.closingIssuesReferences||[]).map(i=>i?.url)).filter(Boolean));
 const work=url=>rs.filter(r=>['assess','implement'].includes(r.issueTask)&&r.issueUrls?.includes(url));
 const gone=url=>Boolean(dropped[url])||closed.has(url)||work(url).some(r=>r.issueTask==='implement'||r.status==='running');
 const out=[],seen=new Set(),ok=(i,url=i.url)=>i.status==='ready'&&!seen.has(url)&&seen.add(url);
 for(const r of rs.filter(r=>r.issueTask==='assess'&&r.status==='completed'))for(const i of r.issueShortlist?.issues||[])if(!gone(i.url)&&ok(i))out.push(i);
 for(const r of rs.filter(r=>ids.has(r.id)&&r.issueTask==='discover'&&r.status==='completed'))for(const i of r.issueShortlist?.issues||[])if((later.get(i.url)??'ready')==='ready'&&!dropped[i.url]&&!closed.has(i.url)&&!work(i.url).length&&ok(i))out.push(i);
 return out.sort((a,b)=>Boolean(b.quick)-Boolean(a.quick));
}
// The triage Triage shows: the newest one that is running or finished; a failed or stopped one hides nothing.
export const triageHead=runs=>runs.find(r=>r.issueTask==='discover'&&['running','completed'].includes(r.status));
// One at a time: the PR the rule's last launch is still racing to ready for review, or that launch while it has no PR yet.
export function inFlight(rule,{runs,prs}){
 if(rule.pending)return {triage:true};
 const last=[...(rule.history||[])].reverse().find(h=>h.issue&&h.runId);if(!last)return null;
 const run=runs.find(r=>r.id===last.runId);
 const pr=prs.find(p=>p.state==='OPEN'&&(run?.prIds?.includes(p.id)||(run&&launchPRNumbers(run).includes(p.number))||(p.closingIssuesReferences||[]).some(i=>i?.url===last.issue)));
 if(pr)return asked(pr)||readyOnHead(pr,runs)?null:{pr:pr.number};
 return run?.status==='running'?{issue:last.issue}:null;
}
/* A project whose adapter declares a plan-fit gate launches only issues with a public in-plan signal: a milestone, a
   Project status past triage, a QA label or the line's own label, or a comment from a repository member. */
const MEMBER=new Set(['OWNER','MEMBER','COLLABORATOR']);
export function planSignal(issue,project={}){
 if(issue?.milestone?.title)return 'milestone';
 if((issue?.projectItems||[]).some(p=>p.status?.name&&!/no status|triage/i.test(p.status.name)))return 'project status';
 const labels=(issue?.labels||[]).map(l=>String(l.name||l));
 if(labels.some(l=>/\bQA\b/.test(l)||project.issueLabel&&l.toLowerCase()===String(project.issueLabel).toLowerCase()))return 'label';
 if((issue?.comments||[]).some(c=>MEMBER.has(c.authorAssociation)))return 'maintainer comment';
 return '';
}
// The lines in launch order: the one after the line the rule launched last goes first, so lines alternate.
export function launchTurns(rule,lines){
 const at=lines.findIndex(l=>l.id===rule?.lastLine)+1;
 return [...lines.slice(at),...lines.slice(0,at)];
}
export const waitText=f=>`Waiting for ${f.pr?`#${f.pr}`:f.triage?'its triage':`#${String(f.issue).split('/').pop()}`} to reach ready for review`;
export function markFired(rule,number){
 rule.fired=[...new Set([...(rule.fired||[]),number])].slice(-FIRED_MAX);
 return rule;
}
