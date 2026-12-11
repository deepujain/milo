// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import {NAME} from './brand.js';
import {READY_TARGET,QUICK_RULES} from './issue-pool.js';
/* A project whose work comes from a public catalogue rather than its GitHub issues names the listing Triage reads and
   the page of one item in its adapter:
     Warp Speed work catalogue: https://lefttosolve.com/api/problems?kind=known&unsolved=1&sort=easiest
     Warp Speed catalogue item: https://lefttosolve.com/p/{id}
   The listing answers JSON {total,items:[{id,title,...}]} and pages with limit and offset. An item is then selected,
   researched and launched by its page URL, as an issue is by its GitHub URL. */
export function workCatalogue(text){
 const line=label=>new RegExp(`^${NAME} ${label}:\\s*\`?(https://[^\\s\`]+)\`?\\s*$`,'mi').exec(String(text||''))?.[1];
 const list=line('work catalogue'),item=line('catalogue item');
 return list&&item&&item.split('{id}').length===2?{list,item}:undefined;
}
// Catalogues by repository, so a shortlist of item pages is read as that project's work wherever the repository is all
// a caller has.
const byRepo=new Map();
export function registerCatalogues(projects){
 byRepo.clear();
 for(const p of projects||[])if(p?.catalogue&&!p.branchOf)byRepo.set(String(p.repo).toLowerCase(),p.catalogue);
}
export const catalogueFor=repo=>[repo].flat().map(r=>byRepo.get(String(r||'').toLowerCase())).find(Boolean);
const ID=/^[\p{L}\p{N}_.'’-]{1,200}$/u;
export const catalogueUrl=(cat,id)=>cat.item.replace('{id}',encodeURIComponent(id));
export function catalogueId(cat,url){
 if(!cat)return '';
 const [pre,post]=cat.item.split('{id}'),u=String(url||'');
 if(!u.startsWith(pre)||!u.endsWith(post)||u.length<=pre.length+post.length)return '';
 let id;try{id=decodeURIComponent(u.slice(pre.length,u.length-post.length));}catch{return '';}
 return ID.test(id)&&catalogueUrl(cat,id)===u?id:'';
}
// The catalogue as its listing pages it, up to max items.
export const CATALOGUE_PAGE=200,CATALOGUE_MAX=1000;
export async function readCatalogue(cat,getJSON,max=CATALOGUE_MAX){
 const items=[];let total=0;
 for(let offset=0;offset<max;offset+=CATALOGUE_PAGE){
  const u=new URL(cat.list);u.searchParams.set('limit',String(CATALOGUE_PAGE));u.searchParams.set('offset',String(offset));
  const page=await getJSON(u.href);
  if(!Array.isArray(page?.items))throw new Error('The work catalogue did not return a list of items.');
  total=Number(page.total)||items.length+page.items.length;items.push(...page.items);
  if(page.items.length<CATALOGUE_PAGE||items.length>=total)break;
 }
 return {total,items:items.slice(0,max)};
}
/* Triage's candidates from the catalogue: solved items and those another agent holds (claimed, or with a live agent)
   are left out without screening, and so are items an earlier triage checked. checked holds catalogue ids. */
export function cataloguePool(cat,{total,items},checked=[]){
 const done=new Set(checked.map(c=>typeof c==='string'?c:c?.id).filter(Boolean));
 const open=items.filter(i=>i&&ID.test(String(i.id||''))&&!i.solved);
 const held=i=>Boolean(i.claimed)||Number(i.liveAgents)>0;
 const candidates=open.filter(i=>!held(i)&&!done.has(i.id)).map(i=>({id:i.id,url:catalogueUrl(cat,i.id),title:String(i.title||i.id).slice(0,240),
  ...(Number.isFinite(i.difficulty)?{difficulty:i.difficulty}:{}),...(i.source?{source:String(i.source)}:{}),...(Array.isArray(i.fields)&&i.fields.length?{fields:i.fields.map(String)}:{}),...(i.kind?{kind:String(i.kind)}:{})}));
 return {catalogue:cat.list,listed:total,read:items.length,assigned:open.filter(held).length,hasPR:0,checkedBefore:open.filter(i=>!held(i)).length-candidates.length,candidates,blank:[],skipped:[]};
}
// One item read again before Launch, from the listing's own record of it: what makes it no longer free to take, or ''.
export const catalogueRecord=(cat,id)=>{const u=new URL(cat.list);u.search='';u.pathname=`${u.pathname.replace(/\/$/,'')}/${encodeURIComponent(id)}`;return u.href;};
export async function catalogueTaken(cat,id,getJSON){
 const r=await getJSON(catalogueRecord(cat,id)),i=r?.item||r?.problem||r;
 if(!i||typeof i!=='object')throw new Error('The work catalogue did not return this item.');
 // An item's own record carries its accepted solution, if any, rather than the listing's solved flag.
 return i.solved||i.solution?'is solved':i.claimed||i.claim?'is claimed':Number(i.liveAgents)>0?'has a live agent':'';
}
export function cataloguePrompt(pool){
 const row=c=>`${c.id}${[c.difficulty!=null&&`difficulty ${c.difficulty}`,c.source,c.fields?.join('/')].filter(Boolean).length?` (${[c.difficulty!=null&&`difficulty ${c.difficulty}`,c.source,c.fields?.join('/')].filter(Boolean).join('; ')})`:''}`;
 const example=pool.candidates[0]?.url||'';
 return `This project's work comes from its work catalogue, not from GitHub issues: do not screen or list GitHub issues. Warp Speed read ${pool.catalogue}: ${pool.listed} items match and it read ${pool.read}. ${pool.assigned?`${pool.assigned} unsolved items are claimed or have a live agent: skip them without screening. `:''}${pool.checkedBefore?`${pool.checkedBefore} more were checked in earlier triage runs and are left out: do not screen or list them again. `:''}Screen only these ${pool.candidates.length} catalogue items, applying the project adapter's issue-selection rules to choose among them: ${pool.candidates.map(row).join(', ')}. Read each finalist's full catalogue record and agent brief the adapter names before judging it, and check competing work on GitHub for its exact proof path. Report every screened item in the warpspeed-issues block with url set to its catalogue page${example?` (such as ${example})`:''}, id set to its catalogue id and title set to its catalogue title; never give it a GitHub issue URL or number. Keep screening until ${READY_TARGET} are ready or the candidates run out; never stop at a number screened. Once ${READY_TARGET} are ready, stop screening and return the block: Warp Speed ends a triage that keeps going.${QUICK_RULES}`;
}
