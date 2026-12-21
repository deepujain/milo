// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import {repairCampaignHold} from './pr-status.js';
import {accountHealth} from './agent-health.js';
import {DEFAULT_PRIORITY_PROJECTS,quotaSettings,quotaPriority} from './project-home.js';
import {projectPriority} from './project-priority.js';
export {DEFAULT_PRIORITY_PROJECTS,quotaSettings,quotaPriority} from './project-home.js';

// Calendar months follow the computer running Milo, rather than UTC month boundaries.
export function nextQuotaMonth(now=Date.now()){const d=new Date(now);return new Date(d.getFullYear(),d.getMonth()+1,1).toISOString();}
export function orderQuotaProjects(projects,settings={}){
 return [...projects].sort((a,b)=>Number(quotaPriority(b,settings))-Number(quotaPriority(a,settings)));
}
// Resource focus is independent of provider quota and survives monthly resets.
// A plain status refresh is cheap; issue discovery and research are new work even
// though they use the status command. Only existing priority PR work is admitted.
export function repairFocusLabel(settings={}){return settings.priorityRepairScope==='all'?'All project PR repairs':settings.priorityRepairScope==='hot'?'Core + Active PR repairs':'Core PR repairs';}
function repairProjectEligible(state,project,now){
 return state.settings?.priorityRepairScope==='all'||quotaPriority(project,state.settings)||state.settings?.priorityRepairScope==='hot'&&projectPriority(project,state,now).tier==='hot';
}
export function priorityWorkBlock(settings={},spec={},state={settings},now=Date.now()){
 if(spec.selfImprove||spec.selfApply)return null;
 if(spec.command==='status'&&!spec.issueTask&&!spec.explain&&!spec.decide&&!spec.reviewTask)return null;
 const campaign=(spec.scope||[]).map(p=>repairCampaignHold(state,p)).find(Boolean);if(campaign)return campaign;
 if(!settings.priorityRepairOnly)return null;
 const priority=spec.scope?.length&&spec.scope.every(p=>repairProjectEligible(state,p,now));
 const existing=settings.priorityRepairScope!=='all'&&spec.continuation===true&&spec.command==='launch'&&spec.issueTask==='implement'||!spec.issueTask&&(['repair','goal','autopilot','chain','review','deep','fix'].includes(spec.command)||spec.command==='status'&&(spec.explain||spec.decide||spec.reviewTask));
 if(priority&&existing)return null;
 return {message:`Priority PR repair focus: ${repairFocusLabel(settings)} only. New contributions and other projects are paused. Change this in Settings when ready.`};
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
 // A subsequent successful run supersedes the historical error in both the UI and scheduling.
 const failure=accountHealth(state,agent,now);
 if(failure?.kind==='quota'){
  const reason=failure.unverified?failure.message:failure.model?`The provider reported exhausted quota while using ${failure.model}.`:'The provider reported exhausted quota.';
  return {active:true,agent,until:nextQuotaMonth(now),reason,source:'provider-error'};
 }
 return {active:false,agent};
}
export function quotaBlock(state,projects,agent,now=Date.now()){
 const protection=quotaProtection(state,agent,now);
 if(!protection.active||projects.length&&projects.every(p=>quotaPriority(p,state.settings)))return null;
 return {...protection,message:`Quota protection: only priority projects can run until ${new Date(protection.until).toLocaleDateString()}. Other work resumes after the monthly reset.`};
}
// Use the same eligibility and reason in dispatch and status views. A saved PR
// diagnosis predates a project pause or resource-focus change.
export function projectAutomationHold(state,project,agent=['cursor','claude'].includes(state.settings?.agent)?state.settings.agent:'codex'){
 if(project?.contributionPaused)return {kind:'paused',message:'This project is paused.'};
 if((state.monitor?.pausedProjects||[]).includes(project?.id))return {kind:'paused',message:'Shepherd is paused for this project.'};
 const campaign=repairCampaignHold(state,project);if(campaign)return campaign;
 if(state.settings?.priorityRepairOnly&&!repairProjectEligible(state,project,Date.now()))return {kind:'priority',message:`${repairFocusLabel(state.settings)}: other projects are paused.`};
 const quota=quotaBlock(state,[project],agent);
 return quota?{kind:'quota',message:quota.message}:null;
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
