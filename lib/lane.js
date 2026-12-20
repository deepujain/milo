// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

/* Two lanes, both launching on their own. A repository the signed-in account owns, or maintains, is the own lane: nobody
   else reviews there, so Warp Speed launches any ready issue, quick wins first, until the day's ready-for-review target
   or its open PR cap. Every other repository is upstream: its maintainers set the pace, so it launches only the quick
   wins triage found (ready in one or two rounds), keeps the project's contribution limit and triages less often. Owners
   or repositories explicitly listed in lane.upstream.exclude are excluded from automatic triage and launch. */
export const LANE_DEFAULT={own:{auto:true,rfrPerDay:20,open:10},upstream:{auto:true,rfrPerDay:5,quickOnly:true,exclude:[]}};
export const LANE_PASSING=/\btls:|x509|certificate|ECONNRESET|ETIMEDOUT|ENOTFOUND|EAI_AGAIN|connection (?:reset|refused)|timed out/i;
export const LANE_TRIAGE_MS={own:2*36e5,upstream:6*36e5},LANE_SHORTLIST_MS=12*36e5,LANE_EVERY_MS=10*60000,LANE_FAILED_MS=24*36e5;

export const laneOf=({repo,login,role})=>String(repo||'').split('/')[0].toLowerCase()===String(login||'').toLowerCase()||['admin','maintain'].includes(role)?'own':'upstream';
export const laneConfig=f=>({own:{...LANE_DEFAULT.own,...f?.lane?.own},upstream:{...LANE_DEFAULT.upstream,...f?.lane?.upstream}});

const same=(a,b)=>String(a||'').toLowerCase()===String(b||'').toLowerCase();
// PRs of the repository whose Goal reached ready for review since the start of the day, each counted once.
export function readyToday(runs,repo,since){
 const ids=new Set();
 for(const r of runs)if(r.goal?.end?.kind==='rfr'&&Date.parse(r.finishedAt||0)>=since&&(r.scope||[]).some(s=>same(s,repo)))for(const id of r.prIds||[])ids.add(id);
 return ids.size;
}
// A lane cannot raise a repository's configured or upstream cap.
export const laneCap=(lane,cfg,project)=>Math.min(project.upstreamCap??Infinity,
 lane==='own'?Math.min(cfg.open,project.contributionLimit??cfg.open):project.contributionLimit||1);
const hours=ms=>`${Math.round(ms/36e5)} hours`;

/* What a lane does next for one project: launch an issue from a recent triage, triage again when the last one is used up
   or old, or wait, with why. */
/* repoOpen is the open PR count across the whole repository: a branch project shares its repository's per-author limit.
   shared, when other lines share that repository, is this line's fair part of the cap and the sibling waiting for a slot:
   a line at its share leaves the next free slot to a sibling below its own that has work to launch. */
export function laneNext({project,lane='own',cfg,runs,prs,dropped={},now=Date.now(),since,free,repoOpen,shared,onePR=false}){
 const repo=project.repo,mine=runs.filter(r=>(r.scope||[]).some(s=>same(s,repo)));
 if(!cfg.auto)return {wait:'Auto launch is off'};
 if(lane==='upstream'&&(cfg.exclude||[]).some(o=>same(o,repo.split('/')[0])||same(o,repo)))return {wait:'Excluded from automatic contributions by lane settings'};
 if(project.contributionPaused)return {wait:'Contributions paused'};
 if(project.repairOnly)return {wait:'Repair only'};
 const capacityWait={wait:'Waiting for an agent slot for new work'};
 if(mine.some(r=>r.status==='running'&&r.issueTask==='discover'))return {wait:'A triage or launch is running'};
 if(onePR&&mine.some(r=>r.status==='running'&&['assess','implement'].includes(r.issueTask)))return {wait:'A triage or launch is running'};
 const launching=mine.filter(r=>r.status==='running'&&['assess','implement'].includes(r.issueTask)&&!(r.prIds?.length)).length;
 const open=Math.max(prs.filter(p=>p.state==='OPEN'&&same(p.repo,repo)).length,repoOpen||0),cap=laneCap(lane,cfg,project);
 if(open+launching>=cap)return {wait:`${open} open PRs${launching?` and ${launching} launching`:''}, the lane's cap of ${cap}`};
 const line=prs.filter(p=>p.state==='OPEN'&&same(p.repo,repo)).length+launching;
 if(shared?.waiting&&line>=shared.share)return {wait:`${line} open PRs, this line's share of the ${cap} it shares; the next free slot goes to ${shared.waiting}`};
 const ready=readyToday(runs,repo,since);
 if(ready>=cfg.rfrPerDay)return {wait:`${ready} ready for review today, the day's target`};
 const taken=new Set(runs.flatMap(r=>['assess','implement'].includes(r.issueTask)?r.issueUrls||[]:[]));
 const closing=new Set(prs.filter(p=>same(p.repo,repo)).flatMap(p=>(p.closingIssuesReferences||[]).map(i=>i.number)));
 const triage=mine.filter(r=>r.issueTask==='discover'&&r.status==='completed').sort((a,b)=>String(b.finishedAt).localeCompare(String(a.finishedAt)))[0];
 const fresh=triage&&now-Date.parse(triage.finishedAt||0)<LANE_SHORTLIST_MS;
 const quick=lane==='upstream'&&cfg.quickOnly;
 const issue=fresh&&(triage.issueShortlist?.issues||[]).filter(i=>i.status==='ready'&&(!quick||i.quick)&&!taken.has(i.url)&&!dropped[i.url]&&!closing.has(Number(String(i.url).split('/').pop())))
  .sort((a,b)=>(a.quick?.rounds||9)-(b.quick?.rounds||9))[0];
 if(issue)return free<1?capacityWait:{launch:issue.url,...(issue.quick?{quick:issue.quick.rounds}:{})};
 // A triage that failed (issues kept off GitHub, a tracker the agent cannot reach) fails the same way again soon. A
 // network or certificate failure is passing, so it tries again on the usual triage schedule.
 const lastRun=mine.filter(r=>r.issueTask==='discover').sort((a,b)=>String(b.startedAt).localeCompare(String(a.startedAt)))[0];
 if(lastRun?.status==='failed'&&!LANE_PASSING.test(lastRun.error||'')&&now-Date.parse(lastRun.startedAt||0)<LANE_FAILED_MS)return {wait:`The last triage failed, so it tries again within ${hours(LANE_FAILED_MS)}: ${String(lastRun.error||'').slice(0,160)}`};
 const last=Date.parse(lastRun?.startedAt||0)||0,every=LANE_TRIAGE_MS[lane];
 if(now-last<every)return {wait:`The last triage found no ${quick?'quick win':'ready issue'}; it triages again within ${hours(every)}`};
 return free<1?capacityWait:{triage:true};
}

export function checkLane(l,bad){
 const known=(o,keys,path)=>{for(const k of Object.keys(o||{}))if(!keys.includes(k))bad(`${path}.${k}`,'unknown key');};
 const whole=(v,min,max)=>Number.isInteger(v)&&v>=min&&v<=max,bool=(v,path)=>{if(v!==undefined&&typeof v!=='boolean')bad(path,'true or false');};
 if(l===null||typeof l!=='object'||Array.isArray(l))return bad('lane','an object');
 known(l,['own','upstream'],'lane');
 if(l.own!==undefined){known(l.own,['auto','rfrPerDay','open'],'lane.own');bool(l.own.auto,'lane.own.auto');if(l.own.rfrPerDay!==undefined&&!whole(l.own.rfrPerDay,1,500))bad('lane.own.rfrPerDay','a whole number from 1 to 500');if(l.own.open!==undefined&&!whole(l.own.open,1,100))bad('lane.own.open','a whole number from 1 to 100');}
 if(l.upstream!==undefined){
  known(l.upstream,['auto','rfrPerDay','quickOnly','exclude'],'lane.upstream');bool(l.upstream.auto,'lane.upstream.auto');bool(l.upstream.quickOnly,'lane.upstream.quickOnly');
  if(l.upstream.rfrPerDay!==undefined&&!whole(l.upstream.rfrPerDay,1,500))bad('lane.upstream.rfrPerDay','a whole number from 1 to 500');
  if(l.upstream.exclude!==undefined&&!(Array.isArray(l.upstream.exclude)&&l.upstream.exclude.every(x=>typeof x==='string'&&/^[\w.-]+(?:\/[\w.-]+)?$/.test(x))))bad('lane.upstream.exclude','a list of owners or owner/repo names');
 }
}
