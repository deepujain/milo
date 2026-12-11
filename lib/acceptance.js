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
