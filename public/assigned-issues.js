// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import {linkedIssues} from './pr-status.js';

/* Open issues assigned to you or addressed by your PRs, each with the PR that addresses it and where that PR stands. GitHub links a PR to an
   issue through a closing keyword or the Development sidebar; both appear as closedByPullRequestsReferences. A PR that
   only mentions the issue ("Part of #12589") is not linked, so your own PRs that mention it count too, marked as
   mentions. Shared by the server, which reads GitHub, and the page, which prefers its own richer status for PRs it
   already tracks. */
export const ASSIGNED_LIMIT=100;
const PR_FIELDS='number title url state isDraft mergedAt updatedAt author{login} reviewDecision repository{nameWithOwner} commits(last:1){nodes{commit{statusCheckRollup{state}}}}';
const ISSUE_FIELDS=`number title url state updatedAt createdAt repository{nameWithOwner} labels(first:6){nodes{name}} closedByPullRequestsReferences(first:6,includeClosedPrs:true){nodes{${PR_FIELDS}}} timelineItems(last:25,itemTypes:[CROSS_REFERENCED_EVENT]){nodes{... on CrossReferencedEvent{source{... on PullRequest{${PR_FIELDS}}}}}}`;
export const MINE_PRS=50;
// Your open issues and your latest PRs in one call: an issue your PR closes or mentions is yours too, assigned or not.
export function assignedQuery(repos,login,only='',prOnly=''){
 const scope=repos.map(r=>`repo:${r}`).join(' ');
 const issues=`${scope}${only?` ${only}`:''} is:issue is:open assignee:${login} sort:updated-desc`,prs=`${scope}${prOnly?` ${prOnly}`:''} is:pr author:${login} sort:updated-desc`;
 return `query{search(query:${JSON.stringify(issues)},type:ISSUE,first:${ASSIGNED_LIMIT}){issueCount nodes{... on Issue{${ISSUE_FIELDS}}}} mine:search(query:${JSON.stringify(prs)},type:ISSUE,first:${MINE_PRS}){nodes{... on PullRequest{${PR_FIELDS} body closingIssuesReferences(first:6){nodes{number repository{nameWithOwner}}}}}}}`;
}

/* Issues your open or merged PRs close or mention, in the scoped repositories, not already listed. A bare #N points at
   the PR's own repository; a full link names its own. A PR closed without merging addresses nothing. */
const REF=/(?:https:\/\/github\.com\/([\w.-]+\/[\w.-]+)\/issues\/|(?<![\w/&])#)(\d{1,7})\b/g;
export function mentionedRefs(data,repos,skip=[]){
 const inScope=new Map(repos.map(r=>[r.toLowerCase(),r])),seen=new Set(skip.map(u=>u.toLowerCase())),out=[];
 for(const pr of data?.mine?.nodes||[]){
  if(!pr?.repository||(pr.state==='CLOSED'&&!pr.mergedAt))continue;
  const home=pr.repository.nameWithOwner;
  const refs=[...(pr.closingIssuesReferences?.nodes||[]).map(i=>[i.repository?.nameWithOwner||home,i.number]),...[...String(pr.body||'').matchAll(REF)].map(m=>[m[1]||home,Number(m[2])])];
  for(const [r,n] of refs){const repo=inScope.get(String(r).toLowerCase()),url=repo&&`https://github.com/${repo}/issues/${n}`.toLowerCase();
   if(repo&&n>0&&!seen.has(url)){seen.add(url);out.push({repo,number:n,via:pr});}}
 }
 return out.slice(0,ASSIGNED_LIMIT);
}
export function refsQuery(refs){
 const byRepo=new Map();for(const r of refs)byRepo.set(r.repo,[...(byRepo.get(r.repo)||[]),r.number]);
 return `query{${[...byRepo].map(([repo,ns],i)=>{const [owner,name]=repo.split('/');return `r${i}:repository(owner:${JSON.stringify(owner)},name:${JSON.stringify(name)}){${ns.map(n=>`i${n}:issueOrPullRequest(number:${n}){... on Issue{${ISSUE_FIELDS}}}`).join(' ')}}`;}).join(' ')}}`;
}
// The open issues a refsQuery returned that belong to this project line: label:x requires the label, -label:x excludes it.
export function onLine(labels,only=''){
 const has=new Set(labels.map(l=>l.toLowerCase()));
 return [...String(only).matchAll(/(-?)label:(?:"([^"]+)"|(\S+))/g)].every(([,neg,q,b])=>has.has((q||b).toLowerCase())!==Boolean(neg));
}
// Each keeps the PR that named it, since a busy issue's recent history may no longer show that PR.
export function refIssues(data,only='',refs=[]){
 const via=new Map(refs.map(r=>[`https://github.com/${r.repo}/issues/${r.number}`.toLowerCase(),r.via]));
 return Object.values(data||{}).flatMap(r=>Object.values(r||{})).filter(i=>i?.number&&i.url&&i.state==='OPEN'&&onLine((i.labels?.nodes||[]).map(l=>l.name),only))
  .map(i=>({...i,via:via.get(i.url.toLowerCase())}));
}

const ci=p=>String(p.commits?.nodes?.[0]?.commit?.statusCheckRollup?.state||'').toUpperCase()||null;
const pr=(p,mentioned)=>({number:p.number,title:String(p.title||''),url:p.url,repo:p.repository?.nameWithOwner||'',
 state:p.mergedAt?'MERGED':String(p.state||'').toUpperCase(),draft:Boolean(p.isDraft),author:p.author?.login||null,review:p.reviewDecision||null,ci:ci(p),updatedAt:p.updatedAt||null,
 ...(mentioned?{mentioned:true}:{})});
// GitHub sometimes returns an empty issue timeline even when a PR says
// "Fixes #N". Use the same repository-scoped links as the Pull requests tab.
export function withIssuePRs(items,pulls,login){
 const me=login?.toLowerCase();
 if(!me||!items.length)return items;
 const byURL=new Map(items.map(i=>[i.url.toLowerCase(),i])),updates=new Map();
 for(const pull of pulls){
  if(!pull?.url||pull.author?.login?.toLowerCase()!==me||pull.state==='CLOSED'&&!pull.mergedAt)continue;
  const repo=pull.repo||pull.repository?.nameWithOwner;
  if(!repo)continue;
  const refs=pull.closingIssuesReferences;
  const tracked=pull.repo&&Array.isArray(refs)?pull:{...pull,repo,closingIssuesReferences:refs?.nodes||[]};
  for(const link of linkedIssues(tracked)){
   const home=link.repository?.nameWithOwner||repo;
   const item=byURL.get((link.url||`https://github.com/${home}/issues/${link.number}`).toLowerCase());
   if(!item)continue;
   const prs=updates.get(item)||item.prs||[],url=pull.url.toLowerCase();
   const old=prs.find(p=>p.url.toLowerCase()===url);
   if(old&&(!old.mentioned||link.kind!=='closes'))continue;
   const row={...pr(pull,link.kind!=='closes'),repo};
   updates.set(item,[...prs.filter(p=>p!==old),row]);
  }
 }
 return updates.size?items.map(i=>updates.has(i)?{...i,prs:updates.get(i)}:i):items;
}
export function normalizeAssigned(data,{login,extra=[]}={}){
 const s=data?.search||{},me=String(login||'').toLowerCase(),assignedUrls=new Set((s.nodes||[]).map(i=>i?.url));
 const fromPRs=extra.filter(i=>i?.url&&!assignedUrls.has(i.url));
 const listed=[...(s.nodes||[]),...fromPRs].filter(i=>i&&i.number&&i.url).map(i=>{
  const linked=(i.closedByPullRequestsReferences?.nodes||[]).filter(p=>p&&p.url).map(p=>pr(p,false)),seen=new Set(linked.map(p=>p.url));
  const mentioned=me?[...(i.timelineItems?.nodes||[]).map(n=>n?.source),i.via].filter(p=>p?.url&&String(p.author?.login||'').toLowerCase()===me&&!seen.has(p.url)&&seen.add(p.url)).map(p=>pr(p,true)):[];
  return {repo:i.repository?.nameWithOwner||'',number:i.number,title:String(i.title||''),url:i.url,updatedAt:i.updatedAt||null,createdAt:i.createdAt||null,
   labels:(i.labels?.nodes||[]).map(l=>l.name).filter(Boolean),prs:[...linked,...mentioned],...(assignedUrls.has(i.url)?{}:{assigned:false})};
 });
 const items=withIssuePRs(listed,data?.mine?.nodes||[],login);
 // One PR often mentions several sibling issues ("Slice 3, follows #12589"). It belongs most to the issue it alone mentions.
 const reach=new Map();for(const i of items)for(const p of i.prs)if(p.mentioned)reach.set(p.url,(reach.get(p.url)||0)+1);
 for(const i of items)for(const p of i.prs)if(p.mentioned)p.reach=reach.get(p.url);
 return {total:(Number(s.issueCount)||0)+fromPRs.length||items.length,items};
}

/* The PR that says most about the issue: a linked one before one that only mentions it, then open before merged before
   closed unmerged, then the mention fewest of your assigned issues share, then the newest. */
const RANK={OPEN:0,MERGED:1,CLOSED:2};
export function mainPR(issue){
 return [...(issue.prs||[])].sort((a,b)=>Number(Boolean(a.mentioned))-Number(Boolean(b.mentioned))||(RANK[a.state]??3)-(RANK[b.state]??3)
  ||(a.reach||1)-(b.reach||1)||String(b.updatedAt||'').localeCompare(String(a.updatedAt||'')))[0]||null;
}

/* Where the issue stands, from its main PR. Review comes before CI: a requested change is the author's next step even
   while checks run. */
export function assignedStatus(issue){
 const pr=mainPR(issue);
 if(!pr)return {key:'no-pr',label:'No PR yet',tone:'muted'};
 if(pr.state==='MERGED')return {key:'merged',label:'PR merged, issue still open',tone:'green',pr};
 if(pr.state==='CLOSED')return {key:'closed',label:'PR closed without merging',tone:'amber',pr};
 if(pr.draft)return {key:'draft',label:'Draft PR',tone:'muted',pr};
 if(pr.review==='CHANGES_REQUESTED')return {key:'changes',label:'Changes requested',tone:'red',pr};
 if(['FAILURE','ERROR'].includes(pr.ci))return {key:'ci-failed',label:'Checks failing',tone:'red',pr};
 if(['PENDING','EXPECTED'].includes(pr.ci))return {key:'ci-running',label:'Checks running',tone:'purple',pr};
 if(pr.review==='APPROVED')return {key:'approved',label:'Approved',tone:'green',pr};
 return {key:'review',label:'In review',tone:'blue',pr};
}
