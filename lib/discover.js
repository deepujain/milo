// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

// Discover: read-only GitHub search for popular, active AI and AI agent repositories whose maintainers
// merge outside contributions quickly. Two GraphQL calls: one topic search, one batch of merge stats.
export const DISCOVER_TOPICS=['ai-agents','agents','agentic-ai','llm','llm-agents','generative-ai','mcp','rag','large-language-models','llm-inference'];
export const DISCOVER_WINDOW_DAYS=30;
const MIN_STARS=1000,PER_TOPIC=25,CANDIDATES=40,SHOWN=20,MIN_OUTSIDE=3,SAMPLE=100;
export const DISCOVER_SAMPLE=SAMPLE;
const OUTSIDE=new Set(['CONTRIBUTOR','FIRST_TIME_CONTRIBUTOR','FIRST_TIMER','NONE']);
const LIST=/^awesome|(^|-)awesome(-|$)/i;
const BOT=/\[bot\]$|^(dependabot|renovate|github-actions)/i;
const day=864e5,iso=t=>new Date(t).toISOString().slice(0,10);
const gql=s=>JSON.stringify(String(s));

export function discoverSearchQuery(now=Date.now(),topics=DISCOVER_TOPICS){
 const since=iso(now-DISCOVER_WINDOW_DAYS*day);
 return `query{${topics.map((t,i)=>`s${i}:search(type:REPOSITORY,first:${PER_TOPIC},query:${gql(`topic:${t} stars:>${MIN_STARS} pushed:>=${since} archived:false fork:false sort:stars`)}){nodes{...on Repository{nameWithOwner stargazerCount}}}`).join(' ')}}`;
}
export function parseSearch(data){
 const stars=new Map();
 for(const v of Object.values(data||{}))for(const n of v?.nodes||[])if(n?.nameWithOwner)stars.set(n.nameWithOwner,n.stargazerCount||0);
 return [...stars].sort((a,b)=>b[1]-a[1]).map(([r])=>r);
}
export function discoverStatsQuery(repos){
 return `query{${repos.map((r,i)=>{const [o,n]=r.split('/');return `r${i}:repository(owner:${gql(o)},name:${gql(n)}){nameWithOwner url description stargazerCount isArchived primaryLanguage{name} repositoryTopics(first:6){nodes{topic{name}}} openPRs:pullRequests(states:OPEN){totalCount} merged:pullRequests(states:MERGED,first:${SAMPLE},orderBy:{field:UPDATED_AT,direction:DESC}){nodes{authorAssociation author{login} createdAt mergedAt}}}`;}).join(' ')}}`;
}
const median=xs=>{if(!xs.length)return null;const s=[...xs].sort((a,b)=>a-b),m=s.length>>1;return s.length%2?s[m]:(s[m-1]+s[m])/2;};
export function repoStats(r,now=Date.now()){
 const since=now-DISCOVER_WINDOW_DAYS*day;
 const recent=(r.merged?.nodes||[]).filter(p=>Date.parse(p.mergedAt)>=since&&!BOT.test(p.author?.login||''));
 const outside=recent.filter(p=>OUTSIDE.has(p.authorAssociation));
 const days=median(outside.map(p=>(Date.parse(p.mergedAt)-Date.parse(p.createdAt))/day));
 return {repo:r.nameWithOwner,url:r.url,description:r.description||'',stars:r.stargazerCount||0,language:r.primaryLanguage?.name||'',
  topics:(r.repositoryTopics?.nodes||[]).map(n=>n.topic?.name).filter(Boolean),openPRs:r.openPRs?.totalCount||0,
  merged:recent.length,capped:(r.merged?.nodes||[]).length>=SAMPLE&&recent.length===(r.merged?.nodes||[]).filter(p=>!BOT.test(p.author?.login||'')).length,outsideMerged:outside.length,medianDays:days==null?null:Math.round(days*10)/10};
}
// Outside merges carry the score; a fast median merge and stars break ties.
export const discoverScore=s=>s.outsideMerged*(1/(1+(s.medianDays??30)/7))+Math.log10(1+s.stars);
export function rankDiscovered(data,{exclude=[],now=Date.now()}={}){
 const skip=new Set(exclude.map(r=>r.toLowerCase()));
 return Object.values(data||{}).filter(r=>r&&!r.isArchived&&!LIST.test(r.nameWithOwner.split('/')[1])&&!(r.repositoryTopics?.nodes||[]).some(n=>/^awesome/.test(n.topic?.name||''))&&!skip.has(r.nameWithOwner.toLowerCase())).map(r=>repoStats(r,now))
  .filter(s=>s.outsideMerged>=MIN_OUTSIDE).sort((a,b)=>discoverScore(b)-discoverScore(a)).slice(0,SHOWN);
}
export async function findProjects(gh,{exclude=[],now=Date.now()}={}){
 const ask=async q=>{const out=JSON.parse(await gh(['api','graphql','-f',`query=${q}`]));if(!out.data)throw new Error(out.errors?.[0]?.message||'GitHub search failed.');return out.data;};
 const skip=new Set(exclude.map(r=>r.toLowerCase()));
 const found=parseSearch(await ask(discoverSearchQuery(now))).filter(r=>!skip.has(r.toLowerCase())).slice(0,CANDIDATES);
 if(!found.length)return [];
 return rankDiscovered(await ask(discoverStatsQuery(found)),{exclude,now});
}
