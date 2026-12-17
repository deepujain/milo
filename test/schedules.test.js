// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import {projectPriority} from '../public/project-priority.js';
import test from 'node:test';
import {PR_WORKFLOW} from '../public/pr-status.js';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {checkCadence,nextAt,cadenceText,checkSchedule,scheduleData,dueSchedules,recordFire,setPaused,SCHEDULES_MAX,HISTORY_MAX,liveTriage} from '../lib/schedules.js';
import {commandSpec} from '../lib/commands.js';

test('one triage runs per project; a branch line sharing the repository triages on its own',()=>{
 const classic={id:'nvidia--nemoclaw',repo:'NVIDIA/NemoClaw'},v1={id:'nvidia--nemoclaw--v1',repo:'NVIDIA/NemoClaw',branchOf:'nvidia--nemoclaw'};
 const runs=[{id:'t1',issueTask:'discover',readOnly:true,projectIds:[classic.id]},{id:'t0',issueTask:'discover',projectIds:[v1.id]}];
 const live=new Set(['t1']);
 assert.equal(liveTriage(runs,live,{issueTask:'discover',scope:[classic]})?.id,'t1','a schedule adopts the triage already screening the project');
 assert.equal(liveTriage(runs,live,{issueTask:'discover',scope:[v1]}),null,'a finished triage and the other line do not hold it');
 assert.equal(liveTriage(runs,live,{command:'repair',scope:[classic]}),null,'only triage is held');
 const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
 assert.match(server,/const twin=liveTriage\(store\.state\.runs,processes,spec\);if\(twin\)throw busyError/,'read-only starts check for a live triage');
 assert.match(server,/const t=liveTriage\(store\.state\.runs,processes,\{issueTask:'discover',scope:\[first\]\}\)\|\|await startCommand/,'the launch rule waits on the live triage instead of starting another');
});

const local=(y,mo,d,h=0,mi=0)=>new Date(y,mo-1,d,h,mi).getTime();
const projects=[{id:'NVIDIA--NemoClaw',name:'NemoClaw',repo:'NVIDIA/NemoClaw',adapter:'/a'}];

test('a cadence is daily, weekly or every few hours, and nothing else',()=>{
 assert.deepEqual(checkCadence({every:'day',at:'09:30',day:3}),{every:'day',at:'09:30'});
 assert.deepEqual(checkCadence({every:'week',day:'1',at:'07:00'}),{every:'week',day:1,at:'07:00'});
 assert.deepEqual(checkCadence({every:'hours',hours:'6',at:'x'}),{every:'hours',hours:6});
 for(const [c,err] of [[null,/how often/],[{every:'month'},/daily, weekly/],[{every:'day',at:'25:00'}],[{every:'day',at:'9:30'}],[{every:'week',at:'09:00',day:7},/day of the week/],[{every:'hours',hours:0},/1 to 168/],[{every:'hours',hours:1.5},/1 to 168/]])
  assert.throws(()=>checkCadence(c),err||/HH:MM/);
 assert.equal(cadenceText({every:'week',day:1,at:'07:00'}),'Mondays at 07:00');assert.equal(cadenceText({every:'hours',hours:1}),'Every hour');assert.equal(cadenceText({every:'day',at:'21:15'}),'Daily at 21:15');
});

test('the next time is the first one after now, in local time',()=>{
 const tue8=local(2026,11,10,8,0);
 assert.equal(nextAt({every:'day',at:'09:00'},tue8),local(2026,11,10,9,0),'later today');
 assert.equal(nextAt({every:'day',at:'08:00'},tue8),local(2026,11,11,8,0),'exactly now counts as passed');
 assert.equal(nextAt({every:'week',day:1,at:'07:00'},tue8),local(2026,11,16,7,0),'next Monday');
 assert.equal(nextAt({every:'week',day:2,at:'09:00'},tue8),local(2026,11,10,9,0),'later this Tuesday');
 assert.equal(nextAt({every:'week',day:2,at:'07:00'},tue8),local(2026,11,17,7,0),'this Tuesday has passed');
 assert.equal(nextAt({every:'day',at:'00:30'},local(2026,12,31,23,0)),local(2027,1,1,0,30),'across the year');
 assert.equal(nextAt({every:'hours',hours:6},tue8),tue8+6*36e5);
});

test('a schedule can only start one of a few commands, the same way the project page starts them',()=>{
 const now=local(2026,11,10,8,0);let n=0;const id=()=>`s${n++}`;
 const s=checkSchedule({kind:'triage',projectId:'NVIDIA--NemoClaw',cadence:{every:'week',day:1,at:'09:00'},command:'launch',publish:true},{projects,now,id});
 assert.deepEqual(s,{id:'s0',projectId:'NVIDIA--NemoClaw',kind:'triage',label:'Issue triage',cadence:{every:'week',day:1,at:'09:00'},when:'Mondays at 09:00',publish:false,paused:false,createdAt:new Date(now).toISOString(),history:[],nextAt:new Date(local(2026,11,16,9,0)).toISOString()});
 assert.deepEqual(scheduleData(s),{command:'status',issueTask:'discover',issueUrls:[],target:'NVIDIA--NemoClaw'},'the request cannot choose the command');
 assert.throws(()=>checkSchedule({kind:'merge',projectId:'NVIDIA--NemoClaw',cadence:{every:'day',at:'09:00'}},{projects}),/what the schedule runs/);
 assert.throws(()=>checkSchedule({kind:'status',projectId:'nope',cadence:{every:'day',at:'09:00'}},{projects}),/Choose a project/);
 assert.throws(()=>checkSchedule({kind:'status',projectId:'NVIDIA--NemoClaw',cadence:{every:'day',at:'09:00'}},{projects,schedules:Array(SCHEDULES_MAX).fill({})}),/Keep to 20/);
 const repair=checkSchedule({kind:'repair',projectId:'NVIDIA--NemoClaw',cadence:{every:'day',at:'02:00'},publish:true},{projects,now,id});
 assert.equal(repair.publish,true);assert.deepEqual(scheduleData(repair),{command:'repair',publish:true,target:'NVIDIA--NemoClaw'});
 for(const kind of ['status','triage','repair']){const spec=commandSpec(scheduleData({kind,projectId:'NVIDIA--NemoClaw',publish:false}),projects,'',[]);assert.equal(spec.scope[0].id,'NVIDIA--NemoClaw',kind);}
 assert.equal(commandSpec(scheduleData({kind:'triage',projectId:'NVIDIA--NemoClaw'}),projects,'',[]).issueTask,'discover');
 const edited=checkSchedule({id:'s0',kind:'status',projectId:'NVIDIA--NemoClaw',cadence:{every:'hours',hours:4}},{projects,schedules:[{...s,paused:true,history:[{at:'x',runId:'r'}]}],now,id});
 assert.deepEqual([edited.id,edited.paused,edited.history.length,edited.createdAt,edited.when],['s0',true,1,s.createdAt,'Every 4 hours'],'an edit keeps its history and pause');
 assert.throws(()=>checkSchedule({id:'gone',kind:'status',projectId:'NVIDIA--NemoClaw',cadence:{every:'day',at:'09:00'}},{projects}),/no longer exists/);
});

test('a time missed while off runs once; a busy start tries again in five minutes; history stays short',()=>{
 const cadence={every:'day',at:'09:00'},s={id:'a',cadence,paused:false,history:[],nextAt:new Date(local(2026,11,7,9,0)).toISOString()};
 const now=local(2026,11,10,8,0),paused={...s,id:'b',paused:true};
 assert.deepEqual(dueSchedules([s,paused,{...s,id:'c',nextAt:new Date(now+60000).toISOString()}],now).map(x=>x.id),['a'],'three days missed is one run due; paused never is');
 recordFire(s,{now,busy:true,error:'2 agents are already running.'});recordFire(s,{now:now+300000,busy:true,error:'2 agents are already running.'});
 assert.equal(s.history.length,1,'waiting is noted once');assert.equal(s.nextAt,new Date(now+600000).toISOString());
 recordFire(s,{now:now+600000,runId:'r1'});
 assert.deepEqual(s.history,[{at:new Date(now+600000).toISOString(),runId:'r1'}],'the start replaces the wait');
 assert.equal(s.nextAt,new Date(local(2026,11,10,9,0)).toISOString(),'and the next time counts from now');
 recordFire(s,{now:local(2026,11,10,9,0),error:'Contributions are paused for this project.'});
 assert.equal(s.history.at(-1).error,'Contributions are paused for this project.');assert.equal(s.nextAt,new Date(local(2026,11,11,9,0)).toISOString(),'a refusal waits for the next time');
 for(let i=0;i<30;i++)recordFire(s,{now:now+i,runId:`x${i}`});assert.equal(s.history.length,HISTORY_MAX);
 setPaused(s,true);assert.equal(s.paused,true);setPaused(s,false,now);assert.equal(s.nextAt,new Date(local(2026,11,10,9,0)).toISOString(),'resuming does not run the times it was paused for');
});

const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
test('the one-minute check starts what is due and records what happened',async()=>{
 const i=server.indexOf('\nasync function scheduleTick(')+1,src=server.slice(i,server.indexOf('\n}\n',i)+3);
 const now=local(2026,11,10,9,0),due=new Date(now-1).toISOString(),started=[];
 const store={state:{projects:[],schedules:[{id:'a',kind:'status',projectId:'P',cadence:{every:'day',at:'09:00'},history:[],nextAt:due},{id:'b',kind:'repair',projectId:'P',publish:false,cadence:{every:'day',at:'09:00'},history:[],nextAt:due},{id:'c',kind:'triage',projectId:'P',cadence:{every:'day',at:'09:00'},history:[],nextAt:due}]},save(){}};
 const startCommand=async d=>{started.push(d);if(d.command==='repair')throw Object.assign(new Error('An agent is already working on NVIDIA/NemoClaw.'),{busy:true});if(d.issueTask)throw new Error('This project is untracked.');return {id:'run-1'};};
 let draining=true;
 const {scheduleTick}=new Function('monitorOnly','store','startCommand','scheduleData','dueSchedules','recordFire','shuttingDown','broadcast','devDraining','projectPriority',src+'return {scheduleTick};')(()=>false,store,startCommand,scheduleData,dueSchedules,recordFire,false,()=>{},()=>draining,projectPriority);
 await scheduleTick(now);
 assert.equal(started.length,0);
 assert.ok(store.state.schedules.every(s=>s.nextAt===due&&s.history.length===0),'a reload preserves work that is due');
 draining=false;
 await scheduleTick(now);
 assert.deepEqual(started.map(d=>d.command+(d.issueTask?`/${d.issueTask}`:'')),['status','repair','status/discover']);
 const [a,b,c]=store.state.schedules;
 assert.deepEqual(a.history,[{at:new Date(now).toISOString(),runId:'run-1'}]);
 assert.equal(b.history[0].waiting,true);assert.equal(Date.parse(b.nextAt),now+300000);
 assert.equal(c.history[0].error,'This project is untracked.');assert.ok(Date.parse(c.nextAt)>now+864e5-60000);
 assert.match(server,/setInterval\(\(\)=>\{void reviewRulesTick\(\)\.catch/);
 assert.doesNotMatch(server,/setInterval\(\(\)=>\{void scheduleTick\(/,'scheduled runs are retired in favor of Shepherd');
 const check=server.slice(server.indexOf('const assertReadSlot='),server.indexOf('if(triageRequest)assertReadSlot();'));
 const scheduled=Function('workerCount','store','processes','liveTriage','spec','maxAgents','triageRequest','extraTriage','capacityError',check+'return assertReadSlot;')(
  ()=>1,{state:{runs:[]}},new Set(['occupied']),liveTriage,{issueTask:'discover',scope:[]},()=>1,false,false,()=>Error('full'));
 assert.throws(scheduled,/full/,'a read-only run at the agent limit is busy, so a schedule waits');
});

test('the Schedules tab is removed from the project workspace UI in favor of Shepherd',()=>{
 const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
 assert.doesNotMatch(app,/tabs\.push\(\['schedules','clock','Schedules'/);
 assert.doesNotMatch(app,/function fxSchedules\(/);
});

test('manual triage and a scope-only running scan respect project boundaries',async()=>{
 const {manualTriage}=await import('../lib/schedules.js');
 const request={origin:'page',command:'status',issueTask:'discover',target:'ice',issueUrls:[]};
 assert.ok(manualTriage(request));assert.ok(manualTriage({...request,continueRunId:'prior'}));
 for(const patch of [{origin:'auto'},{command:'launch'},{issueTask:'assess'},{intent:'testing'},{publish:true},{fullAccess:true},{resumeRunId:'old'}])
  assert.equal(manualTriage({...request,...patch}),false);
 const run={id:'triage',issueTask:'discover',scope:['apache/iceberg']},live=new Set([run.id]);
 const find=project=>liveTriage([run],live,{issueTask:'discover',scope:[project]});
 assert.equal(find({id:'ice',repo:'apache/iceberg'}),run);
 assert.equal(find({id:'branch',branchOf:'ice',repo:'apache/iceberg'}),null);
 assert.equal(find({id:'other',repo:'apache/other'}),null);
});
