// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import {gatedVerdict as gated} from '../public/review-journey.js';
import {catalogueFor,catalogueId} from './catalogue.js';
// Sources an adapter no longer ranks by, such as the Slack QA post NemoClaw replaced with GitHub labels.
const RETIRED_SOURCES=new Set(['Daily NemoClaw SWQA status post in Slack']);
// Clears gaps for a retired source from saved triages.
export function dropStaleSourceGaps(state){
 for(const run of state.runs||[]){const l=run.issueShortlist;
  if(l?.accessGaps?.length)l.accessGaps=l.accessGaps.filter(g=>!RETIRED_SOURCES.has(g.what));}
}
// repo is the project's repository, or a list of its names when GitHub redirects a renamed one.
export function parseShortlist(text,repo){
 const names=new Set([repo].flat().filter(Boolean).map(r=>String(r).toLowerCase()));
 const blocks=[...String(text).matchAll(/```warpspeed-issues\s*\n([\s\S]*?)```/g)];
 if(!blocks.length)return null;
 let data;try{data=JSON.parse(blocks.at(-1)[1]);}catch(err){
  // A report cut by a broken string still has the issues the agent reported one by one as it screened.
  if(/\[WARPSPEED_ISSUE\]\s*\{/.test(String(text))&&!/```warpspeed-issues/.test(String(text).replace(blocks.at(-1)[0],''))){const live=liveShortlist(String(text).replace(blocks.at(-1)[0],''),repo,'The final report was not valid JSON; kept the issues reported while screening.');if(live.issues.length)return live;}
  throw err;}
 // A resumed turn that lost the first turn's format can report a bare list of {issue, decision, reason}; it is the same
 // result, so it is read rather than failing a run that finished its screening.
 if(Array.isArray(data))data={issues:data};
 if(Array.isArray(data?.issues))data={...data,issues:data.issues.map(i=>i&&typeof i==='object'&&!i.url&&typeof i.issue==='string'?{...i,url:i.issue,
  status:i.status||({skip:'blocked',skipped:'blocked',blocked:'blocked',implement:'ready',ready:'ready'})[String(i.decision||'').toLowerCase()]||'needs-assessment',
  reason:i.reason}:i)};
 if(!Array.isArray(data?.issues)||data.issues.length>2000)throw Error('Invalid issue shortlist.');
 const seen=new Set(),cat=catalogueFor(repo);
 // Only a run that checked nothing can be an access failure; "blocked before implementation" on a checked issue is a result.
 const accessFailure=!data.issues.length&&/blocked before|authentication failed|authenticated GitHub access failed|token is invalid|zero issues were checked/i.test(data.summary||'');
 const accessGaps=(Array.isArray(data.accessGaps)?data.accessGaps:[]).slice(0,6).map(g=>({what:String(g?.what||'').slice(0,160),reason:String(g?.reason||'').slice(0,400),fix:String(g?.fix||'').slice(0,300)})).filter(g=>g.what||g.reason);
 const sources=(Array.isArray(data.sources)?data.sources:[]).slice(0,6).map(s=>({what:String(s?.what||'').slice(0,160),read:String(s?.read||'').slice(0,160)})).filter(s=>s.what);
 return {error:data.error?String(data.error).slice(0,600):accessFailure?String(data.summary).slice(0,600):null,summary:String(data.summary||'').slice(0,600),accessGaps,sources,skills:(Array.isArray(data.skills)?data.skills:[]).slice(0,20).map(x=>String(x).slice(0,80)).filter(x=>/^[\w.-]+$/.test(x)),issues:data.issues.flatMap(i=>{
  // An entry that is not an issue of this repository, or has no known readiness, is dropped, not launched.
  // A project with a work catalogue lists catalogue items by their page, never its GitHub issues.
  let u;try{u=new URL(i?.url);}catch{return [];}const parts=u.pathname.split('/'),id=catalogueId(cat,u.href);
  if(cat?!id||seen.has(u.href):u.origin!=='https://github.com'||!names.has(`${parts[1]}/${parts[2]}`.toLowerCase())||parts[3]!=='issues'||!/^\d+$/.test(parts[4])||parts.length!==5||u.search||u.hash||seen.has(u.href.toLowerCase()))return [];
  seen.add(cat?u.href:u.href.toLowerCase());
  if(!['ready','blocked','needs-assessment'].includes(i.status))return [];
  const list=(v,n)=>(Array.isArray(v)?v:[]).map(x=>String(x||'').trim().replace(/^(?:\d+[.)]|[-*•])\s+/,'').slice(0,300)).filter(Boolean).slice(0,n);
  const b=i.brief&&typeof i.brief==='object'?{explain:String(i.brief.explain||'').slice(0,1500),checklist:list(i.brief.checklist,12),questions:list(i.brief.questions,8)}:null;
  const g=gated(i.gates,i.status),num=v=>Number.isInteger(Number(v))&&Number(v)>0?Number(v):0;
  const prior=(Array.isArray(i.prior)?i.prior:[]).filter(x=>num(x?.number)&&['open','merged','closed'].includes(x.state)).slice(0,10).map(x=>({number:num(x.number),state:x.state,fixed:String(x.fixed||'').slice(0,300)}));
  const pr=num(i.pr?.number)&&['opened','continued'].includes(i.pr.action)?{number:num(i.pr.number),action:i.pr.action}:null;
  const quick=g.status==='ready'&&[1,2].includes(Number(i.quick?.rounds))?{rounds:Number(i.quick.rounds),why:String(i.quick.why||'').slice(0,300)}:null;
  const handover=i.handover?.kind==='commit-message'&&/^\/[^\0\n]{1,500}$/.test(String(i.handover.path||''))?{kind:'commit-message',path:String(i.handover.path)}:null;
  return [{url:u.href,...(id?{id}:{number:Number(parts[4])}),title:String(i.title||(id||`Issue #${parts[4]}`)).slice(0,240),status:g.status,...(g.gates?{gates:g.gates}:{}),...(typeof i.lane==='string'&&i.lane.trim()?{lane:i.lane.trim().slice(0,40)}:{}),reason:String(i.reason||'').slice(0,1000),...(b&&(b.explain||b.checklist.length)?{brief:b}:{}),...(prior.length?{prior}:{}),...(pr?{pr}:{}),...(quick?{quick}:{}),...(handover?{handover}:{})}];
 })};
}
// The shortlist a triage stopped early would have returned: each issue as it last reported it live.
export function liveShortlist(text,repo,summary=''){
 const homes=[repo].flat().filter(Boolean).map(r=>`https://github.com/${String(r).toLowerCase()}/issues/`),by=new Map(),cat=catalogueFor(repo);
 for(const m of String(text||'').matchAll(/\[WARPSPEED_ISSUE\]\s*(\{[^\n]*\})/g)){
  let i;try{i=JSON.parse(m[1]);}catch{continue;}
  const url=String(i?.url||''),key=cat?url:url.toLowerCase();
  const home=homes.find(h=>key.startsWith(h));
  if((cat?catalogueId(cat,url):home&&/^\d+$/.test(key.slice(home.length)))&&['ready','blocked','needs-assessment'].includes(i.status))by.set(key,{...i,url});
 }
 return parseShortlist('```warpspeed-issues\n'+JSON.stringify({summary,issues:[...by.values()]})+'\n```',repo);
}
export const liveReady=(text,repo)=>liveShortlist(text,repo).issues.filter(i=>i.status==='ready');
// A triage cut off by a restart keeps the issues it reported live, as a finished triage of those issues.
export function keepScreened(run){
 if(run.issueTask!=='discover'||run.status!=='interrupted'||run.issueShortlist||!run.scope?.[0])return;
 const s=liveShortlist(run.output,run.scope[0]),ready=s.issues.filter(i=>i.status==='ready'),quick=ready.filter(i=>i.quick).length;
 if(!s.issues.length)return;
 run.issueShortlist={...s,summary:`Warp Speed restarted while screening; kept the ${s.issues.length} ${s.issues.length===1?'issue':'issues'} checked: ${ready.length} ready${quick?`, ${quick} of them quick wins`:''}.`};
 run.status='completed';run.error=undefined;run.finishedAt||=run.lastActivityAt||run.startedAt;
}
