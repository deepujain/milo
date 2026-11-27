import {providerFailure} from './agent-health.js';

export const DEFAULT_PRIORITY_PROJECTS=['nvidia--nemoclaw','nvidia--nemoclaw--v1'];
export function quotaSettings(settings={}){
 const q=settings.quotaProtection||{};
 return {enabled:q.enabled!==false,threshold:q.threshold??20,priorityProjects:q.priorityProjects||DEFAULT_PRIORITY_PROJECTS,manual:q.manual||{}};
}
// Calendar months follow the computer running Warp Speed, rather than UTC month boundaries.
export function nextQuotaMonth(now=Date.now()){const d=new Date(now);return new Date(d.getFullYear(),d.getMonth()+1,1).toISOString();}
export function quotaPriority(project,settings={}){
 const ids=quotaSettings(settings).priorityProjects;
 return project?.id?ids.includes(project.id):ids.includes(project?.repo?.toLowerCase().replaceAll('/','--'));
}
export function orderQuotaProjects(projects,settings={}){
 return [...projects].sort((a,b)=>Number(quotaPriority(b,settings))-Number(quotaPriority(a,settings)));
}
// Resource focus is independent of provider quota and survives monthly resets.
// A plain status refresh is cheap; issue discovery and research are new work even
// though they use the status command. Only existing priority PR work is admitted.
export function priorityWorkBlock(settings={},spec={}){
 if(!settings.priorityRepairOnly)return null;
 if(spec.command==='status'&&!spec.issueTask&&!spec.explain&&!spec.decide&&!spec.reviewTask)return null;
 const priority=spec.scope?.length&&spec.scope.every(p=>quotaPriority(p,settings));
 const existing=!spec.issueTask&&(['repair','goal','autopilot','chain','review','deep','fix'].includes(spec.command)||spec.command==='status'&&(spec.explain||spec.decide||spec.reviewTask));
 if(priority&&existing)return null;
 return {message:'Priority PR repair focus: only existing PR work in priority projects can run. New contributions and other projects are paused. Change this in Settings when ready.'};
}
export function quotaProtection(state,agent,now=Date.now()){
 const q=quotaSettings(state.settings),saved=state.quotaBudget?.[agent]||{};
 if(!q.enabled)return {active:false,agent};
 const month=new Date(now);month.setDate(1);month.setHours(0,0,0,0);
 const manual=q.manual[agent];
 if(manual?.until&&Date.parse(manual.until)>now)return {active:true,agent,until:manual.until,reason:'Priority-only mode is on.',source:'manual'};
 const hold=saved.hold;
 if(hold&&Date.parse(hold.until)>now)return {active:true,agent,...hold};
 const observation=saved.observation;
 // A quota reading expires at its actual reset or after ten minutes; unknown is never treated as zero.
 if(observation&&Date.parse(observation.at)>=month.getTime()&&now-Date.parse(observation.at)<10*60000&&(!observation.resetsAt||Date.parse(observation.resetsAt)>now)&&Number.isFinite(observation.remainingPercent)&&observation.remainingPercent<=q.threshold){
  return {active:true,agent,until:nextQuotaMonth(now),reason:`${observation.remainingPercent}% of the reported allowance remains.`,source:'provider'};
 }
 const failure=(state.runs||[]).filter(r=>r.agent===agent&&Date.parse(r.finishedAt)>=month.getTime()&&providerFailure(r.error||r.diagnostics)==='quota').sort((a,b)=>String(b.finishedAt).localeCompare(String(a.finishedAt)))[0];
 if(failure)return {active:true,agent,until:nextQuotaMonth(Date.parse(failure.finishedAt)),reason:'The provider reported exhausted quota.',source:'provider-error'};
 return {active:false,agent};
}
export function quotaBlock(state,projects,agent,now=Date.now()){
 const protection=quotaProtection(state,agent,now);
 if(!protection.active||projects.length&&projects.every(p=>quotaPriority(p,state.settings)))return null;
 return {...protection,message:`Quota protection: only priority projects can run until ${new Date(protection.until).toLocaleDateString()}. Other work resumes after the monthly reset.`};
}
export function updateQuotaSettings(settings,patch,projectIds,agent,now=Date.now()){
 if(!patch||typeof patch!=='object'||Array.isArray(patch))throw Error('Choose quota protection settings.');
 const q=quotaSettings(settings),next={...q,manual:{...q.manual}};
 for(const key of Object.keys(patch))if(!['enabled','threshold','priorityProjects','conserve'].includes(key))throw Error('Unknown quota protection setting.');
 if(patch.enabled!==undefined){if(typeof patch.enabled!=='boolean')throw Error('Choose whether quota protection is enabled.');next.enabled=patch.enabled;}
 if(patch.threshold!==undefined){if(!Number.isInteger(patch.threshold)||patch.threshold<1||patch.threshold>99)throw Error('Choose a remaining allowance from 1 to 99 percent.');next.threshold=patch.threshold;}
 if(patch.priorityProjects!==undefined){if(!Array.isArray(patch.priorityProjects)||patch.priorityProjects.some(id=>!projectIds.includes(id)&&!DEFAULT_PRIORITY_PROJECTS.includes(id)))throw Error('Choose existing priority projects.');next.priorityProjects=[...new Set(patch.priorityProjects)];}
 if(patch.conserve!==undefined){if(typeof patch.conserve!=='boolean')throw Error('Choose priority-only mode on or off.');if(patch.conserve){next.enabled=true;next.manual[agent]={until:nextQuotaMonth(now)};}else delete next.manual[agent];}
 return next;
}
