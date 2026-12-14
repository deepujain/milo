// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

/* Scheduled runs: a command that runs on a cadence for one project, such as a nightly status refresh, a Monday issue
   triage or a daily repair of open PRs, with its history and a pause switch. Times are the machine's local time. A
   schedule missed while Warp Speed was off runs once when it is back, not once per missed time. A trigger kind runs on
   an event instead of a time; see review-rule.js. */
import {checkReviewers} from './review-rule.js';
export const SCHEDULE_KINDS={
 status:{label:'Status refresh',data:()=>({command:'status'})},
 triage:{label:'Issue triage',data:()=>({command:'status',issueTask:'discover',issueUrls:[]})},
 repair:{label:'Repair open PRs',data:({publish})=>({command:'repair',publish:publish===true})},
 review:{label:'Launch next issue',trigger:true,data:({publish})=>({command:'launch',issueTask:'implement',publish:publish===true,merge:false})},
};
/* The live triage already screening one of these projects. Triage is read-only, so the writer slot check never sees it;
   lines that share a repository (a main line and its branch line) still triage independently. */
export function liveTriage(runs=[],live=new Set(),spec={}){
 if(spec.issueTask!=='discover')return null;
 // Main projects without a branch adapter store only the repository.
 return runs.find(r=>live.has(r.id)&&r.issueTask==='discover'&&(spec.scope||[]).some(p=>
  r.projectIds?.length?r.projectIds.includes(p.id):!p.branchOf&&r.scope?.includes(p.repo)))||null;
}
// Only a manual, read-only issue scan can request the temporary worker.
export function manualTriage(data){
 return data.origin==='page'&&data.command==='status'&&data.issueTask==='discover'&&
  !data.intent&&!data.reviewTask&&!data.publish&&!data.merge&&!data.fullAccess&&
  !data.resumeRunId&&!data.continueGoal&&!data.continueTest;
}
export const REVIEW_WHEN='When a PR is ready for review';
export const SCHEDULES_MAX=20,HISTORY_MAX=20;

const hm=s=>{const m=/^([01]\d|2[0-3]):([0-5]\d)$/.exec(String(s||''));return m?[Number(m[1]),Number(m[2])]:null;};
// The cadence a person picked, checked: every day or one weekday at a time, or every few hours.
export function checkCadence(c){
 if(!c||typeof c!=='object')throw new Error('Choose how often it runs.');
 if(c.every==='hours'){const n=Number(c.hours);if(!Number.isInteger(n)||n<1||n>168)throw new Error('Run every 1 to 168 hours.');return {every:'hours',hours:n};}
 if(!['day','week'].includes(c.every))throw new Error('Choose daily, weekly or every few hours.');
 if(!hm(c.at))throw new Error('Choose a time of day as HH:MM.');
 if(c.every==='week'){const d=Number(c.day);if(!Number.isInteger(d)||d<0||d>6)throw new Error('Choose a day of the week.');return {every:'week',day:d,at:c.at};}
 return {every:'day',at:c.at};
}

// The first time after `from` the cadence comes round.
export function nextAt(c,from=Date.now()){
 if(c.every==='hours')return from+c.hours*36e5;
 const [h,m]=hm(c.at),t=new Date(from);t.setHours(h,m,0,0);
 let at=t.getTime();if(at<=from)at=new Date(t.getFullYear(),t.getMonth(),t.getDate()+1,h,m).getTime();
 if(c.every==='week')while(new Date(at).getDay()!==c.day){const d=new Date(at);at=new Date(d.getFullYear(),d.getMonth(),d.getDate()+1,h,m).getTime();}
 return at;
}

const DAYS=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
export const cadenceText=c=>c.every==='hours'?(c.hours===1?'Every hour':`Every ${c.hours} hours`):c.every==='week'?`${DAYS[c.day]}s at ${c.at}`:`Daily at ${c.at}`;

/* A new or edited schedule from the page. The command comes from the fixed list, never from the request, so a schedule
   can only start what a person could start from the project page. */
export function checkSchedule(input,{projects=[],schedules=[],now=Date.now(),id=()=>Math.random().toString(36).slice(2,10),inReview=[]}={}){
 const kind=SCHEDULE_KINDS[input?.kind];if(!kind)throw new Error('Choose what the schedule runs.');
 const project=projects.find(p=>p.id===input.projectId);if(!project)throw new Error('Choose a project.');
 const old=input.id?schedules.find(s=>s.id===input.id):null;
 if(input.id&&!old)throw new Error('That schedule no longer exists.');
 if(!old&&schedules.length>=SCHEDULES_MAX)throw new Error(`Keep to ${SCHEDULES_MAX} schedules.`);
 if(kind.trigger){
  if(!old&&schedules.some(s=>s.projectId===project.id&&s.kind===input.kind))throw new Error('This project already has that rule. Edit or delete it.');
  // PRs already in review when the rule is made do not fire it; only PRs that reach review from now on do.
  // The point is to keep work moving to ready for review, so what it launches always pushes and opens its PR.
  return {id:old?.id||id(),projectId:project.id,kind:input.kind,label:kind.label,when:REVIEW_WHEN,reviewers:checkReviewers(input.reviewers),publish:true,paused:old?.paused||false,createdAt:old?.createdAt||new Date(now).toISOString(),history:old?.history||[],fired:old?.fired||[...inReview],nextAt:null};
 }
 const cadence=checkCadence(input.cadence);
 const publish=input.kind==='repair'&&input.publish===true;
 return {id:old?.id||id(),projectId:project.id,kind:input.kind,label:kind.label,cadence,when:cadenceText(cadence),publish,paused:old?.paused||false,createdAt:old?.createdAt||new Date(now).toISOString(),history:old?.history||[],nextAt:new Date(nextAt(cadence,now)).toISOString()};
}

export const scheduleData=s=>({...SCHEDULE_KINDS[s.kind].data({publish:s.publish}),target:s.projectId});
export const dueSchedules=(schedules=[],now=Date.now())=>schedules.filter(s=>!s.paused&&!SCHEDULE_KINDS[s.kind]?.trigger&&Date.parse(s.nextAt)<=now);

/* What happened when it came round: the run it started, or why none started. The next time counts from now, so a
   schedule that was due while Warp Speed was off runs once. A start refused for being busy tries again shortly. */
export function recordFire(s,{now=Date.now(),runId='',error='',busy=false}){
 if(busy){
  const last=s.history.at(-1);
  if(!last||last.runId||last.error!==error)s.history.push({at:new Date(now).toISOString(),error,waiting:true});
  s.nextAt=new Date(now+5*60000).toISOString();
 }else{
  const last=s.history.at(-1);if(last?.waiting)s.history.pop();
  s.history.push({at:new Date(now).toISOString(),...(runId?{runId}:{error})});
  s.nextAt=new Date(nextAt(s.cadence,now)).toISOString();
 }
 if(s.history.length>HISTORY_MAX)s.history.splice(0,s.history.length-HISTORY_MAX);
 return s;
}
export function setPaused(s,paused,now=Date.now()){
 s.paused=Boolean(paused);
 if(!s.paused&&s.cadence)s.nextAt=new Date(nextAt(s.cadence,now)).toISOString();
 return s;
}
