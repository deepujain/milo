// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {PassThrough} from 'node:stream';
import {quotaSettings,quotaProtection,quotaPriority,quotaBlock,nextQuotaMonth,updateQuotaSettings,orderQuotaProjects,priorityWorkBlock} from '../public/quota-policy.js';
import {codexQuota,readCodexQuota} from '../lib/provider-quota.js';
import {agentHealth} from '../public/agent-health.js';
import {lookCap} from '../lib/monitor.js';

const now=new Date(2026,10,22,8).getTime(),at=new Date(now).toISOString();
const classic={id:'nvidia--nemoclaw',repo:'NVIDIA/NemoClaw'},v1={id:'nvidia--nemoclaw--v1',repo:'NVIDIA/NemoClaw'},rea={id:'morluto--rea',repo:'morluto/rea'};
const low=()=>({settings:{},quotaBudget:{codex:{observation:{at,remainingPercent:15}}},runs:[],monitor:{pausedProjects:['pytorch--pytorch']}});
test('Home + Hot focus uses live ranking without widening Home identity or new-work admission',()=>{
 const cold={id:'cold',repo:'example/cold'},state={settings:{priorityRepairOnly:true,priorityRepairScope:'hot'},projects:[classic,v1,rea,cold],prs:[{repo:rea.repo,state:'MERGED',mergedAt:at}]};
 const check=spec=>priorityWorkBlock(state.settings,spec,state,now);
 for(const command of ['goal','repair','chain','review','deep','fix'])assert.equal(check({command,scope:[classic,rea]}),null);
 assert.equal(quotaPriority(rea,state.settings),false,'Hot never becomes Home');
 for(const spec of [{command:'goal',scope:[cold]},{command:'repair',scope:[rea,cold]},{command:'repair',scope:[]},{command:'launch',scope:[rea]},{command:'train',scope:[rea]},{command:'status',scope:[rea],issueTask:'discover'}])assert.ok(check(spec),JSON.stringify(spec));
 assert.equal(check({command:'status',scope:[cold]}),null);
 assert.equal(check({command:'status',scope:[rea],reviewTask:'review'}),null);
 assert.ok(priorityWorkBlock(state.settings,{command:'goal',scope:[rea]},state,now+8*864e5),'activity expiry returns the project to Cold');
 state.settings.projectPriorities={[cold.id]:'hot',[rea.id]:'cold'};
 assert.equal(check({command:'goal',scope:[cold]}),null,'manual classification uses the same source');
 assert.ok(check({command:'goal',scope:[rea]}));
 assert.ok(priorityWorkBlock({...state.settings,priorityRepairScope:undefined},{command:'goal',scope:[cold]}),'legacy focus remains Home only');
});
test('repair focus admits both home lines, blocks new work and other projects independently of quota',()=>{
 const settings={priorityRepairOnly:true,quotaProtection:{enabled:false}};
 for(const p of [classic,v1])for(const command of ['goal','repair','chain','autopilot','review','deep','fix'])assert.equal(priorityWorkBlock(settings,{command,scope:[p]}),null);
 for(const spec of [
  {command:'goal',scope:[rea]}, {command:'repair',scope:[classic,rea]}, {command:'repair',scope:[]},
  {command:'launch',scope:[classic]}, {command:'train',scope:[v1]}, {command:'learn',scope:[classic]},
  {command:'bootstrap'}, ...['discover','assess','implement'].map(issueTask=>({command:issueTask==='implement'?'launch':'status',scope:[classic],issueTask}))
 ])assert.match(priorityWorkBlock(settings,spec).message,/Priority PR repair focus/);
 assert.equal(priorityWorkBlock(settings,{command:'status',scope:[rea]}),null,'lightweight GitHub refresh stays available');
 assert.equal(priorityWorkBlock(settings,{command:'status',scope:[classic],reviewTask:'review'}),null);
 assert.ok(priorityWorkBlock(settings,{command:'status',scope:[rea],reviewTask:'review'}));
 assert.equal(priorityWorkBlock({...settings,priorityRepairOnly:false},{command:'launch',scope:[rea]}),null);
 assert.ok(priorityWorkBlock({...settings,quotaProtection:{priorityProjects:[classic.id]}},{command:'goal',scope:[v1]}),'branch priority stays exact');
});
test('repair focus permits validated saved-work continuations in Active projects without admitting fresh issues',()=>{
 const state={settings:{priorityRepairOnly:true,priorityRepairScope:'hot',projectPriorities:{[rea.id]:'hot'}},projects:[rea],prs:[]};
 const spec={command:'launch',issueTask:'implement',scope:[rea]};
 assert.ok(priorityWorkBlock(state.settings,spec,state,now),'new issue selection stays paused');
 assert.equal(priorityWorkBlock(state.settings,{...spec,continuation:true},state,now),null);
 assert.ok(priorityWorkBlock(state.settings,{...spec,issueTask:'discover',continuation:true},state,now));
 state.settings.projectPriorities[rea.id]='cold';
 assert.ok(priorityWorkBlock(state.settings,{...spec,continuation:true},state,now),'a saved launch does not bypass project priority');
});
test('both NemoClaw lines receive default priority; a single-line override stays exact',()=>{
 assert.equal(quotaSettings().threshold,20);
 for(const p of [classic,v1])assert.equal(quotaPriority(p),true);
 assert.equal(quotaPriority(rea),false);
 assert.equal(quotaPriority(v1,{quotaProtection:{priorityProjects:[classic.id]}}),false);
 assert.deepEqual(orderQuotaProjects([rea,v1,classic]).map(p=>p.id),[v1.id,classic.id,rea.id]);
});
test('low allowance blocks every nonpriority scope, including mixed and unscoped work',()=>{
 const s=low();
 assert.equal(quotaBlock(s,[classic,v1],'codex',now),null);
 assert.match(quotaBlock(s,[rea],'codex',now).message,/only priority/);
 assert.ok(quotaBlock(s,[classic,rea],'codex',now));
 assert.ok(quotaBlock(s,[],'codex',now));
 assert.equal(quotaBlock(s,[rea],'cursor',now),null,'provider accounts are independent');
 assert.deepEqual(s.monitor.pausedProjects,['pytorch--pytorch']);
});
test('unknown, stale and reset provider windows are never interpreted as low quota',()=>{
 for(const observation of [{at,remainingPercent:null},{at:new Date(now-11*60000).toISOString(),remainingPercent:0},{at,remainingPercent:10,resetsAt:new Date(now-1).toISOString()}]){
  assert.equal(quotaProtection({settings:{},quotaBudget:{codex:{observation}}},'codex',now).active,false);
 }
});
test('persisted holds survive restart and expire at the calendar-month boundary',()=>{
 const until=nextQuotaMonth(now),s=low();s.quotaBudget.codex.hold={until,reason:'Low quota',source:'provider'};
 assert.equal(new Date(until).getDate(),1);assert.equal(new Date(until).getMonth(),11);
 const reopened=JSON.parse(JSON.stringify(s));
 assert.equal(quotaProtection(reopened,'codex',now+20*60000).active,true,'hold survives a stale reading');
 assert.equal(quotaProtection(reopened,'codex',Date.parse(until)).active,false);
 assert.deepEqual(reopened.monitor.pausedProjects,['pytorch--pytorch']);
 const december=new Date(2026,11,22).getTime();assert.equal(new Date(nextQuotaMonth(december)).getFullYear(),2027);
});
test('manual protection and settings validation preserve other providers and manual project pauses',()=>{
 const q=updateQuotaSettings({}, {conserve:true,priorityProjects:[v1.id],threshold:25},[classic.id,v1.id,rea.id],'codex',now);
 const state={settings:{quotaProtection:q},monitor:{pausedProjects:['pytorch--pytorch']}};
 assert.equal(quotaProtection(state,'codex',now).active,true);
 assert.equal(quotaProtection(state,'cursor',now).active,false);
 assert.deepEqual(q.priorityProjects,[v1.id]);
 assert.throws(()=>updateQuotaSettings({}, {threshold:0},[],'codex'),/1 to 99/);
 assert.throws(()=>updateQuotaSettings({}, {priorityProjects:['not-real']},[],'codex'),/existing/);
 assert.equal(quotaProtection({settings:{quotaProtection:{enabled:false}},quotaBudget:low().quotaBudget},'codex',now).active,false);
});
test('monthly exhaustion holds only its provider and stops counting after the next month',()=>{
 const run={agent:'cursor',finishedAt:at,error:"You've reached your monthly usage limit"},s={settings:{},runs:[run]};
 assert.equal(quotaProtection(s,'cursor',now).active,true);
 assert.equal(quotaProtection(s,'codex',now).active,false);
 run.model='gemini';run.agentModel='Gemini 4 Neon';
 assert.match(quotaProtection(s,'cursor',now).reason,/Gemini 4 Neon/);
 s.settings.model='composer-2.5';
 assert.match(quotaProtection(s,'cursor',now).reason,/Check composer-2.5/);
 const modelCheck={agent:'cursor',model:'composer-2.5',status:'completed',finishedAt:new Date(Date.parse(at)+1).toISOString()};
 s.quotaBudget={cursor:{modelCheck}};
 assert.equal(quotaProtection(s,'cursor',now+2).active,false);
 modelCheck.status='failed';modelCheck.error=run.error;
 assert.match(quotaProtection(s,'cursor',now+2).reason,/composer-2.5/);
 modelCheck.finishedAt=new Date(Date.parse(at)-1).toISOString();
 assert.match(quotaProtection(s,'cursor',now).reason,/Check composer-2.5/);
 const reset=Date.parse(nextQuotaMonth(now));
 assert.equal(quotaProtection(s,'cursor',reset).active,false);
 assert.equal(agentHealth([run],'cursor',reset),null);
 s.runs.push({agent:'cursor',status:'completed',finishedAt:new Date(Date.parse(at)+1).toISOString()});
 assert.equal(quotaProtection(s,'cursor',now+2).active,false,'a later successful run clears the historical error');
});
test('Codex normalizer uses the tightest live account window and preserves unknown',()=>{
 assert.equal(codexQuota({rateLimits:{primary:{usedPercent:80,windowDurationMins:300,resetsAt:now/1000+3600},secondary:{usedPercent:92,windowDurationMins:10080}}},now).remainingPercent,8);
 assert.equal(codexQuota({rateLimitsByLimitId:{codex:{primary:{usedPercent:25}}}},now).remainingPercent,75);
 assert.equal(codexQuota({rateLimits:{primary:{usedPercent:100,resetsAt:now/1000-1}}},now).remainingPercent,null);
 assert.equal(codexQuota({},now).remainingPercent,null);
});
test('quota RPC performs only initialization, rate-limit and usage reads, never a thread or turn',async()=>{
 const methods=[];
 const spawnProcess=(bin,args)=>{
  assert.equal(bin,'fixture-codex');assert.deepEqual(args,['app-server']);
  const child=new EventEmitter();child.stdin=new PassThrough();child.stdout=new PassThrough();child.stderr=new PassThrough();child.kill=()=>{child.emit('close',0);};
  child.stdin.on('data',raw=>{for(const line of raw.toString().trim().split('\n')){const m=JSON.parse(line);methods.push(m.method);
   if(m.method==='initialize')queueMicrotask(()=>child.stdout.write(JSON.stringify({id:0,result:{}})+'\n'));
   if(m.method==='account/usage/read')queueMicrotask(()=>child.stdout.write(JSON.stringify({id:2,result:{dailyUsageBuckets:[]}})+'\n'));
   if(m.method==='account/rateLimits/read')queueMicrotask(()=>child.stdout.write(JSON.stringify({id:1,result:{rateLimits:{primary:{usedPercent:82}}}})+'\n'));
  }});return child;
 };
 const r=await readCodexQuota({runtime:async()=>({binary:'fixture-codex',env:{}}),spawnProcess,timeout:1000});
 assert.equal(r.remainingPercent,18);
 assert.deepEqual(methods,['initialize','initialized','account/rateLimits/read','account/usage/read']);
});
test('the quota check lets Codex exit on end of input, so a sign-in refreshed during the check is saved',async()=>{
 const make=exits=>{const child=new EventEmitter();child.stdin=new PassThrough();child.stdout=new PassThrough();child.stderr=new PassThrough();child.kills=0;
  child.kill=()=>{child.kills++;child.emit('close',null);};
  child.stdin.on('finish',()=>{if(exits)setTimeout(()=>child.emit('close',0),20);});
  child.stdin.on('data',raw=>{for(const line of raw.toString().trim().split('\n')){const m=JSON.parse(line);
   if(m.method==='initialize')queueMicrotask(()=>child.stdout.write(JSON.stringify({id:0,result:{}})+'\n'));
   if(m.method==='account/rateLimits/read')queueMicrotask(()=>child.stdout.write(JSON.stringify({id:1,result:{rateLimits:{primary:{usedPercent:10}}}})+'\n'));
   if(m.method==='account/usage/read')queueMicrotask(()=>child.stdout.write(JSON.stringify({id:2,result:{}})+'\n'));
  }});return child;};
 const read=async(exits,exitMs)=>{let child;await readCodexQuota({runtime:async()=>({binary:'fixture-codex',env:{}}),spawnProcess:()=>child=make(exits),timeout:1000,exitMs});return child;};
 const polite=await read(true,60);await new Promise(r=>setTimeout(r,120));
 assert.equal(polite.kills,0,'a server that exits on end of input is never killed');
 const stuck=await read(false,40);
 assert.equal(stuck.kills,0,'it is not killed the moment the answer arrives');
 await new Promise(r=>setTimeout(r,80));
 assert.equal(stuck.kills,1,'a server that does not exit is stopped after the grace period');
});
test('Shepherd diagnosis limits are isolated by provider/model context',()=>{
 const looks=Array.from({length:8},()=>({at,head:'h',key:'k',context:'cursor:claude'}));
 assert.match(lookCap({looks},'h',now,'k','cursor:claude'),/8 times/);
 assert.equal(lookCap({looks},'h',now,'k','codex:gpt-6.2-sol'),'');
});

test('all-project repair focus also blocks resuming a build with no existing PR',()=>{
 const settings={priorityRepairOnly:true,priorityRepairScope:'all'};
 const check=spec=>priorityWorkBlock(settings,{scope:[rea],...spec},{settings},now);
 assert.ok(check({command:'launch',issueTask:'implement',continuation:true}));
 assert.equal(check({command:'goal'}),null);
});
