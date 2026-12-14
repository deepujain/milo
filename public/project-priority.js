// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import {quotaPriority} from './project-home.js';
import {inProject} from './project-lines.js';

const DAY=864e5;
export const PROJECT_ACTIVITY_DAYS={min:1,max:30,default:7};
export function projectActivityDays(settings={}){
 const n=settings.projectActivityDays;
 return Number.isInteger(n)&&n>=PROJECT_ACTIVITY_DAYS.min&&n<=PROJECT_ACTIVITY_DAYS.max?n:PROJECT_ACTIVITY_DAYS.default;
}
const bot=login=>/\[bot\]$|^(coderabbitai|copilot|github-actions|dependabot|greptile|codecov|vercel|netlify)/i.test(login);
const at=x=>Date.parse(x||'')||0;
const median=xs=>{const s=[...xs].sort((a,b)=>a-b);return s.length?s[Math.floor(s.length/2)]:null;};

// Only observed human interaction counts. Updated timestamps, our own replies and
// automation do not make a quiet repository look responsive. Branch lines stay distinct.
export function projectPriority(project,state={},now=Date.now()){
 const prs=(state.prs||[]).filter(p=>!p.watch&&inProject(p,project,state.projects||[],state.prs||[]));
 const days=projectActivityDays(state.settings),cutoff=now-days*DAY;
 const merged=prs.filter(p=>at(p.mergedAt)>cutoff);
 const humans=p=>[...(p.reviews||[]),...(p.comments||[])].filter(x=>{
  const who=x.author?.login;
  return who&&!bot(who)&&x.author?.type!=='Bot'&&x.author?.__typename!=='Bot'&&who.toLowerCase()!==String(p.author?.login||'').toLowerCase()&&!x.isMinimized&&
   ['OWNER','MEMBER','COLLABORATOR'].includes(x.authorAssociation);
 });
 const touches=prs.flatMap(p=>humans(p).map(x=>({time:at(x.submittedAt||x.createdAt),pr:p}))).filter(x=>x.time);
 const lastResponse=Math.max(0,...touches.map(x=>x.time)),lastMerge=Math.max(0,...merged.map(p=>at(p.mergedAt)));
 const reviewDays=median(prs.flatMap(p=>{const first=humans(p).map(x=>at(x.submittedAt||x.createdAt)).filter(t=>t>=at(p.createdAt)).sort((a,b)=>a-b)[0];return first&&at(p.createdAt)?[(first-at(p.createdAt))/DAY]:[];}));
 const open=prs.filter(p=>p.state==='OPEN');
 const known=!project.incomplete&&(project.historyFull===true&&!project.historyIncomplete||open.length>0&&at(project.observedAt)>=now-2*DAY&&open.every(p=>!p.error&&Array.isArray(p.reviews)&&Array.isArray(p.comments)));
 const override=state.settings?.projectPriorities?.[project.id];
 let tier='cold',reason=`No maintainer activity in ${days} days`,source='observed';
 if(quotaPriority(project,state.settings)){tier='home';reason='Core project';source='home';}
 else if(['hot','active','cold'].includes(override)){tier=override==='active'?'hot':override;reason='Your choice';source='manual';}
 else if(merged.length||lastResponse>cutoff){tier='hot';reason=merged.length?`${merged.length} merged in ${days} days`:'Recent maintainer response';}
 return {tier,rank:{home:0,hot:1,cold:2}[tier],reason,source,known,merged:merged.length,lastResponse:lastResponse||null,lastMerge:lastMerge||null,reviewDays,open:open.length};
}

export function orderProjects(projects,state={},now=Date.now()){
 const ranks=new Map(projects.map(p=>[p.id,projectPriority(p,state,now)]));
 return [...projects].sort((a,b)=>{
  const x=ranks.get(a.id),y=ranks.get(b.id);
  return x.rank-y.rank||y.merged-x.merged||(y.lastResponse||0)-(x.lastResponse||0);
 });
}

// The persisted autoCold switch also controls Active projects. Priority decides
// scheduling; only Core identity requires internal storage.
export const externalStorageEnabled=settings=>Boolean(settings?.externalStorage&&settings.externalStorage.autoCold!==false);
export function projectUsesExternalStorage(project,state={}){
 const repo=project?.repo?.toLowerCase();
 return Boolean(repo&&externalStorageEnabled(state.settings)&&!quotaPriority(project,state.settings)&&
  !(state.projects||[]).some(p=>p.repo?.toLowerCase()===repo&&quotaPriority(p,state.settings)));
}

export function externalStorageCandidates(state={},now=Date.now()){
 if(!externalStorageEnabled(state.settings))return [];
 const projects=state.projects||[];
 return orderProjects(projects,state,now).filter(p=>{
  const repo=p.repo?.toLowerCase(),last=state.storageMoves?.[repo];
  return repo&&!p.branchOf&&projectUsesExternalStorage(p,state)&&state.settings.workspaces?.[repo]&&
   state.settings.projectStorage?.[repo]?.location!=='external'&&
   !(last?.error&&now-at(last.failedAt||last.startedAt)<30*60000);
 });
}
export const coldStorageCandidates=externalStorageCandidates;

// Placement belongs to the repository, including its branch projects.
// A new checkout can start on the drive even when automatic moves are off.
export function coreRepository(project,state){
 const repo=project.repo.toLowerCase();
 return quotaPriority(project,state.settings)||(state.projects||[]).some(p=>p.repo?.toLowerCase()===repo&&quotaPriority(p,state.settings));
}
export function projectDisk(project,state){
 const repo=project.repo.toLowerCase(),s=state.settings||{};
 if(s.projectStorage?.[repo]?.location==='external')return 'external';
 if(s.workspaces?.[repo]||!s.externalStorage||coreRepository(project,state))return 'internal';
 return s.projectDisks?.[repo]||'external';
}
