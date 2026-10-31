import {gatedVerdict as gated} from '../public/review-journey.js';
// Priority sources a project's adapter ranks triage by that live outside GitHub, so no GitHub label can stand in for them.
// NemoClaw ranks by its GitHub QA labels, so it has none.
export const PRIORITY_SOURCES={};
// Sources an adapter no longer ranks by; a saved triage's gap for one is stale.
const RETIRED_SOURCES=new Set(['Daily NemoClaw SWQA status post in Slack']);
/* A triage of such a project names the source it read or reports why it could not. One that does neither ranked by
   labels alone, so it carries the gap for the user to see. The sources rank the default branch's work, so a branch
   project of the same repository, such as a release line, needs none. */
export function requirePrioritySource(list,project,sources=PRIORITY_SOURCES){
 const src=typeof project==='object'&&project?.branchOf?null:sources[String(project?.repo??project??'').toLowerCase()];
 if(!list||list.error||!src||list.sources?.length||list.accessGaps?.length)return list;
 return {...list,accessGaps:[{what:src.what,reason:'This triage neither read it nor reported why, so its lanes come from labels rather than the post.',fix:src.fix}]};
}
// Clears the gap requirePrioritySource added to saved triages for a source that is retired or that a branch project never reads.
export function dropStaleSourceGaps(state){
 const branch=new Set((state.projects||[]).filter(p=>p.branchOf).map(p=>p.id)),what=new Set(Object.values(PRIORITY_SOURCES).map(s=>s.what));
 for(const run of state.runs||[]){const l=run.issueShortlist;
  if(l?.accessGaps?.length)l.accessGaps=l.accessGaps.filter(g=>!RETIRED_SOURCES.has(g.what)&&!(branch.has(run.projectIds?.[0])&&what.has(g.what)));}
}
export function parseShortlist(text,repo){
 const blocks=[...String(text).matchAll(/```kokoro-issues\s*\n([\s\S]*?)```/g)];
 if(!blocks.length)return null;
 const data=JSON.parse(blocks.at(-1)[1]);
 if(!Array.isArray(data.issues)||data.issues.length>2000)throw Error('Invalid issue shortlist.');
 const seen=new Set();
 // Only a run that checked nothing can be an access failure; "blocked before implementation" on a checked issue is a result.
 const accessFailure=!data.issues.length&&/blocked before|authentication failed|authenticated GitHub access failed|token is invalid|zero issues were checked/i.test(data.summary||'');
 const accessGaps=(Array.isArray(data.accessGaps)?data.accessGaps:[]).slice(0,6).map(g=>({what:String(g?.what||'').slice(0,160),reason:String(g?.reason||'').slice(0,400),fix:String(g?.fix||'').slice(0,300)})).filter(g=>g.what||g.reason);
 const sources=(Array.isArray(data.sources)?data.sources:[]).slice(0,6).map(s=>({what:String(s?.what||'').slice(0,160),read:String(s?.read||'').slice(0,160)})).filter(s=>s.what);
 return {error:data.error?String(data.error).slice(0,600):accessFailure?String(data.summary).slice(0,600):null,summary:String(data.summary||'').slice(0,600),accessGaps,sources,skills:(Array.isArray(data.skills)?data.skills:[]).slice(0,20).map(x=>String(x).slice(0,80)).filter(x=>/^[\w.-]+$/.test(x)),issues:data.issues.map(i=>{
  const u=new URL(i.url);const parts=u.pathname.split('/');
  if(u.origin!=='https://github.com'||`${parts[1]}/${parts[2]}`.toLowerCase()!==repo.toLowerCase()||parts[3]!=='issues'||!/^\d+$/.test(parts[4])||parts.length!==5||u.search||u.hash||seen.has(i.url))throw Error('Invalid shortlisted issue URL.');
  seen.add(i.url);
  if(!['ready','blocked','needs-assessment'].includes(i.status))throw Error('Invalid issue readiness.');
  const list=(v,n)=>(Array.isArray(v)?v:[]).map(x=>String(x||'').trim().replace(/^(?:\d+[.)]|[-*•])\s+/,'').slice(0,300)).filter(Boolean).slice(0,n);
  const b=i.brief&&typeof i.brief==='object'?{explain:String(i.brief.explain||'').slice(0,1500),checklist:list(i.brief.checklist,12),questions:list(i.brief.questions,8)}:null;
  const g=gated(i.gates,i.status),num=v=>Number.isInteger(Number(v))&&Number(v)>0?Number(v):0;
  const prior=(Array.isArray(i.prior)?i.prior:[]).filter(x=>num(x?.number)&&['open','merged','closed'].includes(x.state)).slice(0,10).map(x=>({number:num(x.number),state:x.state,fixed:String(x.fixed||'').slice(0,300)}));
  const pr=num(i.pr?.number)&&['opened','continued'].includes(i.pr.action)?{number:num(i.pr.number),action:i.pr.action}:null;
  return {url:u.href,number:Number(parts[4]),title:String(i.title||`Issue #${parts[4]}`).slice(0,240),status:g.status,...(g.gates?{gates:g.gates}:{}),...(typeof i.lane==='string'&&i.lane.trim()?{lane:i.lane.trim().slice(0,40)}:{}),reason:String(i.reason||'').slice(0,1000),...(b&&(b.explain||b.checklist.length)?{brief:b}:{}),...(prior.length?{prior}:{}),...(pr?{pr}:{})};
 })};
}
