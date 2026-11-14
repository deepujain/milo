/* Two lanes. A repository the signed-in account owns, or maintains, is the own lane: nobody else reviews there, so Warp
   Speed may keep launching on it, one issue after another, until the day's ready-for-review target or its open PR cap.
   Every other repository is upstream: its maintainers set the pace, so it keeps the project's contribution limit and
   only Nudge carries its open PRs. Both lanes count what reached ready for review today against a target. */
export const LANE_DEFAULT={own:{auto:false,rfrPerDay:20,open:10},upstream:{rfrPerDay:5}};
export const LANE_TRIAGE_MS=2*36e5,LANE_SHORTLIST_MS=12*36e5,LANE_EVERY_MS=10*60000;

export const laneOf=({repo,login,role})=>String(repo||'').split('/')[0].toLowerCase()===String(login||'').toLowerCase()||['admin','maintain'].includes(role)?'own':'upstream';
export const laneConfig=f=>({own:{...LANE_DEFAULT.own,...f?.lane?.own},upstream:{...LANE_DEFAULT.upstream,...f?.lane?.upstream}});

const same=(a,b)=>String(a||'').toLowerCase()===String(b||'').toLowerCase();
// PRs of the repository whose Goal reached ready for review since the start of the day, each counted once.
export function readyToday(runs,repo,since){
 const ids=new Set();
 for(const r of runs)if(r.goal?.end?.kind==='rfr'&&Date.parse(r.finishedAt||0)>=since&&(r.scope||[]).some(s=>same(s,repo)))for(const id of r.prIds||[])ids.add(id);
 return ids.size;
}

/* What the own lane does next for one project: launch a ready issue from a recent triage, triage again when the last one
   is used up or old, or wait, with why. */
export function laneNext({project,cfg,runs,prs,dropped={},now=Date.now(),since,free}){
 const repo=project.repo,mine=runs.filter(r=>(r.scope||[]).some(s=>same(s,repo)));
 if(!cfg.auto)return {wait:'Auto launch is off'};
 if(project.contributionPaused)return {wait:'Contributions paused'};
 if(project.repairOnly)return {wait:'Repair only'};
 if(free<1)return {wait:'Every agent slot but the one kept for repairs is busy'};
 if(mine.some(r=>r.status==='running'&&['discover','assess','implement'].includes(r.issueTask)))return {wait:'A triage or launch is running'};
 const open=prs.filter(p=>p.state==='OPEN'&&same(p.repo,repo)).length;
 if(open>=cfg.open)return {wait:`${open} open PRs, the lane's cap`};
 const ready=readyToday(runs,repo,since);
 if(ready>=cfg.rfrPerDay)return {wait:`${ready} ready for review today, the day's target`};
 const taken=new Set(runs.flatMap(r=>['assess','implement'].includes(r.issueTask)?r.issueUrls||[]:[]));
 const closing=new Set(prs.filter(p=>same(p.repo,repo)).flatMap(p=>(p.closingIssuesReferences||[]).map(i=>i.number)));
 const triage=mine.filter(r=>r.issueTask==='discover'&&r.status==='completed').sort((a,b)=>String(b.finishedAt).localeCompare(String(a.finishedAt)))[0];
 const fresh=triage&&now-Date.parse(triage.finishedAt||0)<LANE_SHORTLIST_MS;
 const issue=fresh&&(triage.issueShortlist?.issues||[]).find(i=>i.status==='ready'&&!taken.has(i.url)&&!dropped[i.url]&&!closing.has(Number(String(i.url).split('/').pop())));
 if(issue)return {launch:issue.url};
 const last=mine.filter(r=>r.issueTask==='discover').map(r=>Date.parse(r.startedAt||0)).sort((a,b)=>b-a)[0]||0;
 if(now-last<LANE_TRIAGE_MS)return {wait:'The last triage found nothing ready; it triages again in two hours'};
 return {triage:true};
}

export function checkLane(l,bad){
 const known=(o,keys,path)=>{for(const k of Object.keys(o||{}))if(!keys.includes(k))bad(`${path}.${k}`,'unknown key');};
 const whole=(v,min,max)=>Number.isInteger(v)&&v>=min&&v<=max;
 if(l===null||typeof l!=='object'||Array.isArray(l))return bad('lane','an object');
 known(l,['own','upstream'],'lane');
 if(l.own!==undefined){known(l.own,['auto','rfrPerDay','open'],'lane.own');if(l.own.auto!==undefined&&typeof l.own.auto!=='boolean')bad('lane.own.auto','true or false');if(l.own.rfrPerDay!==undefined&&!whole(l.own.rfrPerDay,1,500))bad('lane.own.rfrPerDay','a whole number from 1 to 500');if(l.own.open!==undefined&&!whole(l.own.open,1,100))bad('lane.own.open','a whole number from 1 to 100');}
 if(l.upstream!==undefined){known(l.upstream,['rfrPerDay'],'lane.upstream');if(l.upstream.rfrPerDay!==undefined&&!whole(l.upstream.rfrPerDay,1,500))bad('lane.upstream.rfrPerDay','a whole number from 1 to 500');}
}
