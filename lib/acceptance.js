// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

// Projects that accept a PR without GitHub's merge: Spark merges with a script and closes it, PyTorch labels it Merged,
// and Hermes lands the PR's own commits through another PR.
// These classify contribution credit; they never rewrite GitHub's PR state.
export const creditRepos = new Set(['apache/spark','pytorch/pytorch','nousresearch/hermes-agent']);
export function directCredit(repo, pr, comments=[]) {
  if(pr.state!=='CLOSED'||pr.mergedAt)return null;
  if(repo.toLowerCase()==='pytorch/pytorch'&&pr.labels?.some(l=>l.name==='Merged'))return {kind:'label',url:pr.url,reason:'PyTorch marked this closed PR with its Merged label.'};
  if(repo.toLowerCase()==='apache/spark')for(const c of comments){
    if(!['MEMBER','OWNER','COLLABORATOR'].includes(c.author_association))continue;
    const body=(c.body||'').split('\n').filter(l=>!l.trim().startsWith('>')).join('\n');
    const commit=body.match(/https:\/\/github\.com\/apache\/spark\/commit\/[a-f0-9]{7,40}\b/i);
    if((/merged into\s+/i.test(body)&&commit&&/merge_spark_pr\.py/i.test(body))||/(?:^|[.!]\s+|\n)merging to (?:master|branch-4\.[\w.-]+|4\.x)\b/i.test(body))return {kind:'maintainer-comment',url:c.html_url,commitUrl:commit?.[0],reason:'Spark maintainer recorded an upstream merge.'};
  }
  return null;
}
export function matchingCommit(original, candidate){return original.some(a=>candidate.some(b=>{
  const x=a.commit?.author,y=b.commit?.author;
  return x?.email&&x?.name&&x.email===y?.email&&x.name===y?.name&&a.commit.message.split('\n')[0]===b.commit.message.split('\n')[0];
}));}
export async function acceptanceCredit(repo,pr,gh){
  const direct=directCredit(repo,pr);if(direct)return direct;
  if(pr.state!=='CLOSED'||pr.mergedAt)return null;
  const pages=async path=>JSON.parse(await gh(['api',path,'--paginate','--slurp'])).flat();
  if(repo.toLowerCase()==='apache/spark')return directCredit(repo,pr,await pages(`repos/${repo}/issues/${pr.number}/comments`));
  if(repo.toLowerCase()!=='nousresearch/hermes-agent')return null;
  const timeline=await pages(`repos/${repo}/issues/${pr.number}/timeline`);
  const candidates=timeline.filter(e=>e.event==='cross-referenced'&&e.source?.issue?.pull_request?.merged_at).map(e=>e.source.issue).filter(i=>i.pull_request.html_url?.startsWith(`https://github.com/${repo}/pull/`));
  if(!candidates.length)return null;
  const originals=await pages(`repos/${repo}/pulls/${pr.number}/commits`);
  // Only compare original commits attributed by GitHub to this PR's contributor.
  const authored=originals.filter(c=>c.author?.login?.toLowerCase()===pr.author?.login?.toLowerCase());
  for(const c of candidates){const upstream=JSON.parse(await gh(['api',`repos/${repo}/pulls/${c.number}`]));
    const mention=new RegExp(`(?:#${pr.number}\\b|/pull/${pr.number}\\b)`);
    if(!upstream.merged_at||!mention.test(`${upstream.title}\n${upstream.body}`))continue;
    const commits=await pages(`repos/${repo}/pulls/${c.number}/commits`);
    if(matchingCommit(authored,commits))return {kind:'salvaged',url:upstream.html_url,reason:`Contribution accepted in merged PR #${c.number}, with matching author name, email, and commit subject.`};
  }
  return null;
}

// GitHub's mergeCommit can be a test merge. Only the latest close event can
// identify a commit that actually closed this PR. Verify it on the target ref.
const lower=s=>String(s||'').toLowerCase();
const repository=repo=>{
 const [owner,name]=repo.split('/');
 return `repository(owner:${JSON.stringify(owner)},name:${JSON.stringify(name)})`;
};
const query=async(gh,parts)=>{
 let reply;
 try{reply=JSON.parse(await gh(['api','graphql','-f',`query=query{${parts.join(' ')}}`]));}
 catch(e){
  // gh exits nonzero even when just one alias failed.
  try{reply=JSON.parse(e.stdout);}catch{throw e;}
  if(!reply?.data)throw e;
 }
 if(!reply.data||reply.errors?.some(e=>!e.path?.length))throw new Error('GitHub could not verify the closing commits.');
 for(const error of reply.errors||[])delete reply.data[error.path[0]];
 return reply.data;
};

function closingCommit(pr,row){
 const event=row.timelineItems?.nodes?.at(-1),commit=event?.closer;
 if(!commit||!/^[a-f0-9]{40}$/.test(commit.oid)||lower(commit.repository?.nameWithOwner)!==lower(pr.repo)||
    !(Math.abs(Date.parse(event.createdAt)-Date.parse(pr.closedAt))<=5000)||!row.baseRefName)return;
 if(commit.oid===row.headRefOid)return commit.oid;
 // Squash/rebase changes the SHA. A casual mention, a revert, or another
 // author's commit closing an obsolete PR is insufficient.
 const message=String(commit.message||''),subject=message.split('\n')[0].trim();
 const resolved=message.split('\n').some(line=>lower(line.trim())===`pull request resolved: https://github.com/${lower(pr.repo)}/pull/${pr.number}`);
 if(!row.author?.login||lower(commit.author?.user?.login)!==lower(row.author.login)||/^revert\b/i.test(subject))return;
 if(resolved||subject===`${row.title} (#${pr.number})`)return commit.oid;
}

// One bounded read per batch, and one comparison query only if a closer
// matches. A missing response is never stored as a negative result.
export async function landingEvidence(prs,gh){
 const results=new Map(),compare=[],candidates=[];
 if(!prs.length)return results;
 const rows=await query(gh,prs.map((pr,i)=>`p${i}:${repository(pr.repo)}{pullRequest(number:${Number(pr.number)}){
  state closedAt title author{login} headRefOid baseRefName labels(first:100){nodes{name}}
  timelineItems(last:1,itemTypes:[CLOSED_EVENT]){nodes{...on ClosedEvent{createdAt closer{...on Commit{oid message repository{nameWithOwner} author{user{login}}}}}}}
 }}`));
 for(const [i,pr] of prs.entries()){
  const row=rows['p'+i]?.pullRequest;
  if(row?.state!=='CLOSED'||Date.parse(row.closedAt)!==Date.parse(pr.closedAt)||
     lower(row.author?.login)!==lower(pr.author?.login)||row.baseRefName!==pr.baseRefName||
     pr.headRefOid&&row.headRefOid!==pr.headRefOid)continue;
  const credit=directCredit(pr.repo,{...pr,labels:row.labels?.nodes||[]});
  const oid=closingCommit(pr,row);
  if(!oid){results.set(pr,credit);continue;}
  compare.push(`p${i}:${repository(pr.repo)}{ref(qualifiedName:${JSON.stringify('refs/heads/'+row.baseRefName)}){compare(headRef:"${oid}"){status aheadBy}}}`);
  candidates.push({pr,i,oid,credit});
 }
 if(compare.length){
  const refs=await query(gh,compare);
  for(const {pr,i,oid,credit} of candidates){
   const relation=refs['p'+i]?.ref?.compare;
   if(!relation){if(credit)results.set(pr,credit);continue;}
   const url=`https://github.com/${pr.repo}/commit/${oid}`;
   results.set(pr,relation.aheadBy===0&&['BEHIND','IDENTICAL'].includes(relation.status)?
    {kind:'closing-commit',url,commitUrl:url,reason:`GitHub confirms the commit that closed #${pr.number} is on ${pr.baseRefName}.`}:credit);
  }
 }
 return results;
}

export function needsLandingCheck(pr,now=Date.now()){
 if(pr.state!=='CLOSED'||pr.mergedAt||!pr.author?.login||!pr.baseRefName||!Number.isSafeInteger(pr.number)||
    !Number.isFinite(Date.parse(pr.closedAt))||!/^[-\w.]+\/[-\w.]+$/.test(pr.repo))return false;
 if(pr.acceptance&&pr.acceptance.kind!=='label')return false;
 const checked=Date.parse(pr.landingCheckedAt);
 // A label or closing event can arrive after the first state change.
 return !checked||checked<Date.parse(pr.closedAt)||checked-Date.parse(pr.closedAt)<3600000&&now-checked>=300000;
}
