// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import {linkedIssues} from '../public/pr-status.js';
// The parent issue (epic) of each issue, read from GitHub's sub-issue links. Display only; Warp Speed never edits the link.
const TTL=10*60e3,cache=new Map();
const key=(repo,n)=>`${repo.toLowerCase()}#${n}`;

export async function issueParents(gh,repo,numbers,now=Date.now()){
 const want=[...new Set(numbers.map(Number).filter(n=>Number.isInteger(n)&&n>0))];
 const stale=want.filter(n=>!(now-(cache.get(key(repo,n))?.at??-Infinity)<TTL));
 if(stale.length){
  const [owner,name]=repo.split('/');
  const query=`query{repository(owner:${JSON.stringify(owner)},name:${JSON.stringify(name)}){${stale.map(n=>`i${n}:issueOrPullRequest(number:${n}){... on Issue{parent{number title url state}}}`).join(' ')}}}`;
  const data=JSON.parse(await gh(['api','graphql','-f',`query=${query}`]))?.data?.repository||{};
  for(const n of stale){const p=data[`i${n}`]?.parent;cache.set(key(repo,n),{at:now,epic:p?{number:p.number,title:p.title,url:p.url,state:String(p.state||'').toLowerCase()}:null});}
 }
 return Object.fromEntries(want.map(n=>[n,cache.get(key(repo,n))?.epic||null]));
}

// A PR's epic: the parent of the first issue it is for that has one. A number its description names may be a PR.
export function prEpic(pr,parents){
 for(const i of linkedIssues(pr)){const e=parents[i.number];if(e)return e;}
 return null;
}
