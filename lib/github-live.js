// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

// Batched, cached GitHub status for PRs shown on the Live tab.
// One GraphQL request covers up to BATCH PRs and reports the remaining quota, so the live view costs about one
// request per minute no matter how many PRs are in motion or how many browser tabs are open.
export const BATCH=20;
const NODES=`nodes{__typename ... on CheckRun{name status conclusion title detailsUrl startedAt completedAt checkSuite{workflowRun{workflow{name}}}} ... on StatusContext{context state targetUrl}}`;
const CONTEXTS=`contexts(first:100){totalCount pageInfo{hasNextPage endCursor} ${NODES}}`;
// A PR with more than 100 attached checks is read to the end; a list cut short could pass for "all checks passed".
export const CONTEXT_PAGES=6;
export const moreContextsQuery=(pr,after)=>{const [owner,name]=pr.repo.split('/');return `query{repository(owner:${JSON.stringify(owner)},name:${JSON.stringify(name)}){pullRequest(number:${Number(pr.number)}){commits(last:1){nodes{commit{statusCheckRollup{contexts(first:100,after:${JSON.stringify(after)}){pageInfo{hasNextPage endCursor} ${NODES}}}}}}}}}`;};
const contextOf=c=>c.__typename==='StatusContext'?{__typename:c.__typename,context:c.context,state:c.state,targetUrl:c.targetUrl||''}:{__typename:c.__typename,name:c.name,status:c.status,conclusion:c.conclusion,...(c.title?{title:c.title}:{}),detailsUrl:c.detailsUrl||'',startedAt:c.startedAt||'',completedAt:/^0001-/.test(c.completedAt||'')?'':c.completedAt||'',workflowName:c.checkSuite?.workflowRun?.workflow?.name||''};
// Same shape as `gh pr view --json reviewRequests`: users and bots by login, teams by name and owner/slug.
// The last few heads with their overall CI result, so Live can show the corrections that led to the current one.
export const RECENT=3;
const RECENT_COMMITS=`recent:commits(last:${RECENT}){totalCount nodes{commit{oid messageHeadline committedDate statusCheckRollup{state}}}}`;
const REVIEW_REQUESTS=`reviewRequests(first:20){nodes{requestedReviewer{__typename ... on User{login} ... on Bot{login} ... on Mannequin{login} ... on Team{name slug:combinedSlug}}}}`;

export function liveStatusQuery(prs){
  const parts=prs.map((pr,i)=>{
    const [owner,name]=pr.repo.split('/');
    return `p${i}:repository(owner:${JSON.stringify(owner)},name:${JSON.stringify(name)}){pullRequest(number:${Number(pr.number)}){state updatedAt mergedAt closedAt headRefOid mergeable reviewDecision isDraft ${REVIEW_REQUESTS} ${RECENT_COMMITS} commits(last:1){nodes{commit{statusCheckRollup{${CONTEXTS}}}}}}}`;
  });
  return `query{rateLimit{remaining resetAt cost} ${parts.join(' ')}}`;
}

function reviewRequest(r){
  if(!r?.__typename)return null;
  return r.__typename==='Team'?{__typename:'Team',name:r.name,slug:r.slug}:r.login?{__typename:r.__typename,login:r.login}:null;
}

export function parseLiveStatus(prs,data){
  const out=new Map();
  prs.forEach((pr,i)=>{
    const node=data?.[`p${i}`]?.pullRequest;if(!node)return;
    const page=node.commits?.nodes?.[0]?.commit?.statusCheckRollup?.contexts,contexts=page?.nodes||[];
    const patch={state:node.state,...(node.updatedAt?{updatedAt:node.updatedAt}:{}),mergedAt:node.mergedAt,closedAt:node.closedAt,headRefOid:node.headRefOid,mergeable:node.mergeable,reviewDecision:node.reviewDecision,isDraft:node.isDraft,
      statusCheckRollup:contexts.map(contextOf),checksTotal:page?.totalCount??contexts.length,checksIncomplete:false};
    if(page?.pageInfo?.hasNextPage)patch.nextChecks=page.pageInfo.endCursor;
    if(node.recent)patch.recentCommits={total:node.recent.totalCount||0,list:(node.recent.nodes||[]).map(n=>n?.commit).filter(c=>c?.oid).map(c=>({oid:c.oid,title:c.messageHeadline||'',at:c.committedDate||'',ci:c.statusCheckRollup?.state||null}))};
    if(node.reviewRequests)patch.reviewRequests=(node.reviewRequests.nodes||[]).map(n=>reviewRequest(n?.requestedReviewer)).filter(Boolean);
    out.set(pr.id,patch);
  });
  return out;
}

// ttl: freshness of cached status. lowWater: remaining-quota level where polling slows to backoffMs.
/* stale: once a snapshot exists, a request gets it at once and the refresh runs behind it; onUpdate receives the
   refreshed items. */
export function createLiveStatus({gh,now=()=>Date.now(),ttl=60000,lowWater=500,backoffMs=5*60000,stale=false,onUpdate=null}){
  const cache={at:0,key:'',items:new Map(),remaining:null,resetAt:null,backoffUntil:0,pending:null,read:false};
  async function fetchAll(prs){
    const items=new Map();
    for(let i=0;i<prs.length;i+=BATCH){
      const chunk=prs.slice(i,i+BATCH);
      const res=JSON.parse(await gh(['api','graphql','-f',`query=${liveStatusQuery(chunk)}`]));
      for(const [id,v] of parseLiveStatus(chunk,res.data))items.set(id,v);
      for(const pr of chunk){const v=items.get(pr.id);if(!v?.nextChecks)continue;
        let after=v.nextChecks,pages=1;delete v.nextChecks;
        try{while(after&&pages<CONTEXT_PAGES){const p=JSON.parse(await gh(['api','graphql','-f',`query=${moreContextsQuery(pr,after)}`])).data?.repository?.pullRequest?.commits?.nodes?.[0]?.commit?.statusCheckRollup?.contexts;
          if(!p)break;v.statusCheckRollup.push(...(p.nodes||[]).map(contextOf));after=p.pageInfo?.hasNextPage?p.pageInfo.endCursor:null;pages++;}}catch{}
        v.checksIncomplete=v.statusCheckRollup.length<v.checksTotal;}
      const rl=res.data?.rateLimit;
      if(rl){cache.remaining=rl.remaining;cache.resetAt=rl.resetAt;}
      if(cache.remaining!=null&&cache.remaining<lowWater)break;
    }
    return items;
  }
  function snapshot(){
    const t=now();
    return {items:cache.items,observedAt:cache.at?new Date(cache.at).toISOString():null,remaining:cache.remaining,
      backoff:cache.backoffUntil>t?{until:new Date(cache.backoffUntil).toISOString(),remaining:cache.remaining}:null};
  }
  async function get(prs){
    const key=prs.map(p=>p.id).sort().join();
    const t=now();
    const fresh=key===cache.key&&t-cache.at<ttl;
    if(!prs.length||fresh||cache.backoffUntil>t)return snapshot();
    cache.pending||=fetchAll(prs).then(items=>{
      cache.items=items;cache.key=key;cache.at=now();cache.read=true;
      if(cache.remaining!=null&&cache.remaining<lowWater){
        const reset=Date.parse(cache.resetAt)||0;
        cache.backoffUntil=cache.remaining<Math.max(50,lowWater/10)&&reset>now()?reset:now()+backoffMs;
      }else cache.backoffUntil=0;
      onUpdate?.(items);
    }).catch(()=>{cache.at=now();cache.key=key;}).finally(()=>{cache.pending=null;});
    if(stale&&cache.read)return snapshot();
    await cache.pending;
    return snapshot();
  }
  return {get,snapshot};
}

// Short-lived cache with in-flight de-duplication for other page-driven GitHub reads.
export function memo({ttl,now=()=>Date.now()}){
  const entries=new Map();
  return (key,load)=>{
    const hit=entries.get(key),t=now();
    if(hit&&(hit.pending||t-hit.at<ttl))return hit.pending||Promise.resolve(hit.value);
    const entry={at:t,pending:null,value:undefined};
    entry.pending=load().then(v=>{entry.value=v;entry.at=now();return v;},e=>{entries.delete(key);throw e;}).finally(()=>{entry.pending=null;});
    entries.set(key,entry);
    return entry.pending;
  };
}
// A rate limit says nothing about the sign-in: keep the last verified account rather than asking for gh auth login.
export async function githubSignIn(read,known={}){
  try{const u=await read();return known.user={connected:true,verifiedAt:new Date().toISOString(),login:u.login,name:u.name||''};}
  catch(e){const m=String(e?.stderr||e?.message||'');return /rate.?limit/i.test(m)?{...(known.user||{connected:false}),limited:true,message:m.split('\n')[0].slice(0,300)}:{connected:false,message:'Run gh auth login in your terminal.'};}
}
