// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

// Members the server adds to every state reply rather than keeping in the store.
const SERVED=['capabilities','standing'];

/* Applies a state delta: changed keys replace their value, and runs and PRs follow the server's order, taking the
   changed items and keeping the page's own object for the rest. Null when an item is neither changed nor held. */
export function mergeState(cur,delta){
 const next={...cur},kept=new Set([...delta.keys,...SERVED]);
 for(const k of Object.keys(next))if(!kept.has(k))delete next[k];
 Object.assign(next,delta.set);
 for(const k of ['runs','prs']){
  if(!delta[k])continue;
  const fresh=new Map(delta[k].items.map(x=>[x.id,x])),old=new Map((cur[k]||[]).map(x=>[x.id,x]));
  const list=delta[k].ids.map(id=>fresh.get(id)||old.get(id));
  if(list.some(x=>!x))return null;
  const previous=cur[k];
  next[k]=previous?.length===list.length&&list.every((item,i)=>item===previous[i])?previous:list;
 }
 return next;
}
