// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

// GitHub's API budget, from `gh api rate_limit`, which does not count against it.
const BUCKETS={graphql:'GraphQL',core:'REST',search:'Search'};
export const SECONDARY_WAIT=5*60000;

export function parseRateLimit(text,at=new Date().toISOString()){
  let data;try{data=JSON.parse(text);}catch{return null;}
  const out={at,buckets:[]};
  for(const [id,name] of Object.entries(BUCKETS)){
    const b=data?.resources?.[id];
    if(!b||!Number.isFinite(b.limit)||!Number.isFinite(b.remaining))continue;
    out.buckets.push({id,name,limit:b.limit,remaining:b.remaining,used:Number.isFinite(b.used)?b.used:b.limit-b.remaining,resetAt:Number.isFinite(b.reset)?new Date(b.reset*1000).toISOString():null});
  }
  return out.buckets.length?out:null;
}

// Why GitHub refused and when to try again. An exhausted bucket waits for its reset; otherwise GitHub's secondary limit
// (too many requests at once or too fast) tripped, which has no counter, so wait a few minutes. ours: the REST calls
// Warp Speed itself made in the last hour, so the message can say how much of the budget went elsewhere.
export function pauseFor(limits,{now=Date.now(),error='',ours=null}={}){
  const empty=(limits?.buckets||[]).filter(b=>b.remaining===0&&Date.parse(b.resetAt)>now).sort((a,b)=>Date.parse(b.resetAt)-Date.parse(a.resetAt))[0];
  if(empty){
    const share=empty.id==='core'&&Number.isFinite(ours)?` Warp Speed made ${Math.min(ours,empty.limit).toLocaleString('en-US')} of them; the rest came from agents and other tools signed in as you.`:'';
    return {kind:'rate-limit',limit:'primary',bucket:empty.name,retryAt:empty.resetAt,
      message:`GitHub ${empty.name} rate limit reached (${empty.limit.toLocaleString('en-US')} an hour). Saved data is shown; sync resumes when it resets.${share}`};
  }
  const secondary=/secondary rate limit|abuse/i.test(error)||Boolean(limits);
  return {kind:'rate-limit',limit:secondary?'secondary':'unknown',bucket:null,retryAt:new Date(now+(secondary?SECONDARY_WAIT:15*60000)).toISOString(),
    message:secondary?'GitHub secondary rate limit reached: too many requests at once. It has no counter; saved data is shown and sync resumes in a few minutes.':'GitHub rate limit reached. Saved data is shown; sync will resume automatically.'};
}

// A `gh api` call that spends the REST budget: anything but GraphQL and the free rate_limit read.
const pathOf=args=>args[0]==='api'?args.slice(1).find(a=>/^\/?repos\/|^\/?user\b|^\/?search\//.test(a))||'':'';
export const restCall=args=>args[0]==='api'&&args[1]!=='graphql'&&args[1]!=='rate_limit'&&Boolean(pathOf(args));
const restWrite=args=>{const i=args.findIndex(a=>a==='-X'||a==='--method');return i>=0&&String(args[i+1]).toUpperCase()!=='GET';};
// An endpoint with its numbers, hashes and names taken out, so calls of one kind count together.
export const restShape=args=>pathOf(args).replace(/^\//,'').split('?')[0].replace(/^repos\/[^/]+\/[^/]+/,'repos/:repo').replace(/\b[0-9a-f]{40}\b/g,':sha').replace(/\/\d+(?=\/|$)/g,'/:n').replace(/\/contents\/.+/,'/contents/:path');

/* How long a REST read may be answered from memory. What a commit hash or a finished thing's id names never changes:
   a compare of two commits, a file at a commit, a blob, a workflow's name, a finished job's annotations. A repository's own
   settings and files on a branch change rarely, so they are kept for a few minutes. Everything else is read live. */
const SHA='[0-9a-f]{40}';
const PINNED=[new RegExp(`/compare/${SHA}\\.{2,3}${SHA}$`),new RegExp(`/contents/[^?]+\\?ref=${SHA}$`),new RegExp(`/git/blobs/${SHA}$`),/\/actions\/workflows\/\d+$/,/\/check-runs\/\d+\/annotations$/];
const SLOW=[/^\/?repos\/[^/]+\/[^/]+$/,/\/contents\/[^?]+(\?ref=[^&]+)?$/,/^\/?user$/];
export function readTtl(args){
  if(!restCall(args)||restWrite(args)||args.includes('-f')&&!args.includes('GET'))return 0;
  const p=pathOf(args);
  if(PINNED.some(r=>r.test(p)))return 24*36e5;
  if(SLOW.some(r=>r.test(p)))return 10*60000;
  return 0;
}

// Warp Speed's own REST calls over the last hour, by kind.
// A GraphQL call by what it reads: the query's first field and its first nested field, or the gh pr subcommand.
export const graphqlCall=args=>args[0]==='pr'||args[0]==='api'&&args[1]==='graphql';
export const graphqlShape=args=>{if(args[0]==='pr')return `gh pr ${args[1]||''}`.trim();
  const q=String(args.find(a=>/^query=/.test(a))||'').slice(6).replace(/\s+/g,' ');
  const words=[...q.replace(/^\s*(?:query|mutation)\b[^{]*/,'').matchAll(/(?:\{|\})|\b([a-zA-Z_]\w*)\b(?=\s*[({])/g)].filter(m=>m[1]).map(m=>m[1]).filter(w=>!/^(?:on|query|mutation)$/.test(w));
  return `graphql ${words.slice(0,2).join('.')||'query'}`;};
export function createRestLedger({now=()=>Date.now(),match=restCall,shape=restShape}={}){
  const calls=[];
  const trim=()=>{const from=now()-36e5;while(calls.length&&calls[0].at<from)calls.shift();};
  return {
    note(args){if(match(args)){calls.push({at:now(),shape:shape(args)});trim();}},
    count(){trim();return calls.length;},
    top(n=8){trim();const m=new Map();for(const c of calls)m.set(c.shape,(m.get(c.shape)||0)+1);return [...m].sort((a,b)=>b[1]-a[1]).slice(0,n).map(([shape,count])=>({shape,count}));},
  };
}

/* How many PRs background work may re-read now. A full re-read costs about PR_COST REST calls. Background work spends
   only what is left above RESERVE, which stays for agents and for what you open, and spreads it evenly until the
   reset, so it never runs the hour dry. With no reading yet it takes one. */
export const PR_COST=40,RESERVE=1500;
export function backgroundReads(limits,{now=Date.now(),max=3}={}){
  const core=limits?.buckets?.find(b=>b.id==='core');
  if(!core)return 1;
  const spare=core.remaining-RESERVE;if(spare<PR_COST)return 0;
  const minutes=Math.max(1,(Date.parse(core.resetAt)-now)/60000||60);
  return Math.max(0,Math.min(max,Math.round(spare/minutes/PR_COST)));
}
