/* "When a PR goes to review": once a PR is ready for review on its current head, request the project's reviewers, then
   start the next issue, so a PR waiting on people does not leave the agents idle. Each PR fires once. */
import {launchPRNumbers} from '../public/run-progress.js';
export const REVIEWER=/^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/;
export const REVIEWERS_MAX=10,FIRED_MAX=200;
// A shortlist older than this is triaged again before launching from it: issues get claimed and closed.
export const SHORTLIST_FRESH_MS=2*864e5;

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
export const inReview=(prs,repo)=>prs.filter(p=>p.state==='OPEN'&&!p.isDraft&&sameRepo(p,repo)&&asked(p)).map(p=>p.number);

export function reviewSteps(rule,{prs,runs,repo}){
 const fired=new Set(rule.fired||[]),ask=[],launch=[];
 for(const pr of prs.filter(p=>p.state==='OPEN'&&!p.isDraft&&sameRepo(p,repo)&&!fired.has(p.number))){
  if(runs.some(r=>r.status==='running'&&r.prIds?.includes(pr.id)))continue;
  if(asked(pr))launch.push(pr);
  else if(readyOnHead(pr,runs))ask.push(pr);
 }
 return {ask,launch};
}
export const reviewersFor=(rule,pr)=>(rule.reviewers||[]).filter(r=>r.toLowerCase()!==String(pr.author?.login||'').toLowerCase());

// The next ready issue from the project's latest triage that no run has taken and no open PR closes, or '' to triage first.
export function nextIssue(projectId,{runs,prs,now=Date.now()}){
 const t=runs.filter(r=>r.issueTask==='discover'&&r.status==='completed'&&r.projectIds?.includes(projectId)&&r.issueShortlist).sort((a,b)=>String(b.startedAt).localeCompare(String(a.startedAt)))[0];
 if(!t||now-Date.parse(t.finishedAt||t.startedAt)>SHORTLIST_FRESH_MS)return '';
 const taken=new Set(runs.filter(r=>r.issueTask!=='discover').flatMap(r=>r.issueUrls||[]));
 for(const pr of prs.filter(p=>p.state==='OPEN'))for(const i of pr.closingIssuesReferences||[])if(i?.url)taken.add(i.url);
 return (t.issueShortlist.issues||[]).find(i=>i.status==='ready'&&!taken.has(i.url))?.url||'';
}
// One at a time: the PR the rule's last launch is still racing to ready for review, or that launch while it has no PR yet.
export function inFlight(rule,{runs,prs}){
 if(rule.pending)return {triage:true};
 const last=[...(rule.history||[])].reverse().find(h=>h.issue&&h.runId);if(!last)return null;
 const run=runs.find(r=>r.id===last.runId);
 const pr=prs.find(p=>p.state==='OPEN'&&(run?.prIds?.includes(p.id)||(run&&launchPRNumbers(run).includes(p.number))||(p.closingIssuesReferences||[]).some(i=>i?.url===last.issue)));
 if(pr)return asked(pr)||readyOnHead(pr,runs)?null:{pr:pr.number};
 return run&&!run.finishedAt?{issue:last.issue}:null;
}
export const waitText=f=>`Waiting for ${f.pr?`#${f.pr}`:f.triage?'its triage':`#${String(f.issue).split('/').pop()}`} to reach ready for review`;
export function markFired(rule,number){
 rule.fired=[...new Set([...(rule.fired||[]),number])].slice(-FIRED_MAX);
 return rule;
}
