// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,writeFile,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {createServer} from 'node:net';
import {setTimeout as sleep} from 'node:timers/promises';
import vm from 'node:vm';
import {automationHold,updateAutomation} from '../lib/automation.js';
import {ghWrite} from '../lib/gh-pace.js';

test('global switches narrow eligible work without resetting individual choices',()=>{
 const settings={};
 for(const patch of [null,{},[],{repairs:0},{monitorOnly:'false'},{unknown:true}])
  assert.throws(()=>updateAutomation(undefined,patch));
 for(const [key,commands] of Object.entries({contributions:['launch','train','topup'],repairs:['goal','repair','fix','autopilot','chain'],rsi:['learn'],shepherd:['nudge']})){
  settings.automation=updateAutomation(undefined,{[key]:false});
  for(const action of commands){
   assert.ok(automationHold(settings,{action}));
   assert.ok(automationHold(settings,{command:action}));
  }
  assert.equal(automationHold(settings,{command:'status'}),'');
  settings.automation=updateAutomation(settings.automation,{monitorOnly:true});
  assert.ok(automationHold(settings,{command:'status'}));
  settings.automation=updateAutomation(settings.automation,{monitorOnly:false});
  assert.equal(settings.automation[key],false);
 }
});

test('global automation distinguishes active switches from saved and blocked choices',async()=>{
 const source=await readFile(new URL('../public/app.js',import.meta.url),'utf8');
 const automation={monitorOnly:true,repairs:true,contributions:true,shepherd:false,rsi:false};
 const context={loaded:false,state:{settings:{automation}}};
 vm.runInNewContext(source.slice(source.indexOf('const automationLabels='),source.indexOf('function settingsPage()')),context);
 const panel=()=>context.automationPanel();
 assert.doesNotMatch(panel(),/role="switch"/);
 context.loaded=true;
 const status=key=>panel().split('id="automation-'+key+'-state">')[1].split('<')[0];
 assert.match(panel(),/All local agents are paused/);
 assert.deepEqual(Object.keys(automation).map(status),['On','Off','Off','Off','Off']);
 assert.equal(panel().match(/<input[^>]*disabled/g).length,4);
 assert.equal(panel().match(/<input[^>]*checked/g).length,1);
 const locked={value:'repairs',checked:true};
 context.changeAutomation(locked);
 assert.equal(locked.checked,false);
 assert.equal(automation.repairs,true);
 automation.monitorOnly=false;
 assert.doesNotMatch(panel(),/disabled/);
 assert.deepEqual(Object.keys(automation).map(status),['Off','On','On','Off','Off']);
 automation.repairs=false;
 automation.shepherd=true;
 assert.equal(status('shepherd'),'Needs Repairs');
 assert.equal(automation.shepherd,true);
});

test('the Settings switches wait for confirmation and save only the requested choice',async()=>{
 const source=await readFile(new URL('../public/app.js',import.meta.url),'utf8');
 const settings={automation:{monitorOnly:true,repairs:false}},calls=[];
 let confirm,description;
 const context={loaded:true,state:{settings},badge:()=>'',render(){},toast(){},
  confirmSetting:(_title,detail,_verb,save)=>{confirm=save;description=detail;},
  api:async(path,data)=>{calls.push([path,JSON.stringify(data)]);return {automation:{...settings.automation,...data.automation}};}};
 vm.runInNewContext(source.slice(source.indexOf('const automationLabels='),source.indexOf('function settingsPage()')),context);
 const html=context.automationPanel();
 assert.equal(html.match(/role="switch"/g).length,5);
 assert.match(html,/value="monitorOnly"[^>]*checked/);
 const input={value:'monitorOnly',checked:false};
 context.changeAutomation(input);
 assert.equal(input.checked,true);
 assert.equal(calls.length,0);
 assert.match(description,/New PRs and RSI will turn on/);
 assert.doesNotMatch(description,/Shepherd|Repairs/);
 await confirm();
 assert.deepEqual(calls,[['/api/settings','{"automation":{"monitorOnly":false}}']]);
 assert.equal(context.state.settings.automation.repairs,false);
});

test('Monitor Only survives a restart, observes GitHub and holds saved, manual and helper runs',async t=>{
 const data=await mkdtemp(join(tmpdir(),'ws-monitor-only-'));
 const file=join(data,'state.json'),calls=join(data,'calls'),project={id:'o--r',repo:'o/r',provider:'github',name:'Example'};
 const pr={repo:'o/r',id:'p',number:1,url:'https://github.com/o/r/pull/1',state:'OPEN',headRefOid:'a'.repeat(40),title:'Example',baseRefName:'main',author:{login:'me'}};
 const run={id:'saved',action:'goal',kind:'command',scope:['o/r'],prIds:['p'],permissions:{publish:true},status:'interrupted',resumeGoal:true,startedAt:new Date().toISOString()};
 await writeFile(file,JSON.stringify({projects:[project],assignments:{},prs:[pr],runs:[run],settings:{agent:'codex',automation:{monitorOnly:true}},monitor:{prs:{},pausedProjects:[project.id]}}));
 const tool=`#!/usr/bin/env node
const fs=require('node:fs'),args=process.argv.slice(2),name=require('node:path').basename(process.argv[1]);
fs.appendFileSync(process.env.CALL_LOG,JSON.stringify({name,args})+'\\n');
if(name==='gh'&&args.includes('graphql'))console.log(JSON.stringify({data:{rateLimit:{remaining:4000},p0:{pullRequest:{state:'OPEN',headRefOid:'b'.repeat(40),reviewDecision:'APPROVED',updatedAt:new Date().toISOString()}}}}));
else if(name==='gh'&&args.includes('gists?per_page=100'))console.log(JSON.stringify([{id:'g1',public:false,files:{'warpspeed-drivers.json':{}}}]));
else if(name==='gh'&&args.includes('gists/g1')){
 const path=process.env.CALL_LOG+'.assignments';
 if(args[2]==='PATCH')fs.writeFileSync(path,args.at(-1).slice('files[warpspeed-drivers.json][content]='.length));
 const content=fs.existsSync(path)?fs.readFileSync(path,'utf8'):'{"machines":{},"assignments":{}}';
 console.log(JSON.stringify({files:{'warpspeed-drivers.json':{content}}}));
}
else console.log(JSON.stringify({login:'me'}));
`;
 for(const name of ['gh','codex','git'])await writeFile(join(data,name),tool,{mode:0o755});
 const listener=createServer();await new Promise(r=>listener.listen(0,'127.0.0.1',r));
 const port=listener.address().port;await new Promise(r=>listener.close(r));
 let child,output='';
 const stop=async()=>{if(child&&child.exitCode===null&&child.signalCode===null){const end=once(child,'close');child.kill('SIGTERM');await end;}};
 t.after(async()=>{await stop();await rm(data,{recursive:true,force:true});});
 async function start(){
  output='';
  child=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:String(port),WARPSPEED_SETUP:'off',WARPSPEED_DATA_DIR:data,HOME:data,CALL_LOG:calls,WARPSPEED_CODEX_BIN:join(data,'codex'),PATH:data+':'+process.env.PATH}});
  child.stdout.on('data',b=>output+=b);child.stderr.on('data',b=>output+=b);
  for(let i=0;i<150&&!output.includes('Warp Speed is ready');i++)await sleep(25);
  assert.match(output,/Warp Speed is ready/);
 }
 async function call(path,body){
  const response=await fetch('http://127.0.0.1:'+port+'/api/'+path,body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{});
  return {status:response.status,data:await response.json()};
 }
 await start();
 assert.equal((await call('settings',{automation:{monitorOnly:'no'}})).status,400);
 assert.equal((await call('settings',{automation:{repairs:false}})).data.automation.monitorOnly,true);
 await stop();await start();
 for(const command of ['status','repair','goal','launch','learn','bootstrap'])
  assert.equal((await call('commands',{command,target:project.id})).status,409,command);
 assert.equal((await call('monitor',{restart:true})).status,409);
 assert.equal((await call('text/tidy',{text:'My draft'})).status,409);
 await call('execution/reconcile',{});
 // Exercise the real startup resume timer, with a project whose local pause has been lifted.
 await call('monitor',{pause:project.id,paused:false});
 await sleep(8300);
 const {data:state}=await call('state');
 assert.equal(state.monitor.on,false);
 assert.equal(state.settings.automation.monitorOnly,true);
 assert.equal(state.prs[0].headRefOid,'b'.repeat(40),output);
 assert.equal(state.runs.length,1);
 assert.equal(state.runs[0].resumeGoal,true);
 const log=(await readFile(calls,'utf8')).trim().split('\n').map(JSON.parse);
 assert.ok(!log.some(c=>c.name==='codex'||c.name==='gh'&&ghWrite(c.args)),JSON.stringify(log));
 const choice={driver:'cloud-example',tester:'cloud-example'};
 const saved=await call('projects/'+project.id+'/runs-on',choice);
 assert.equal(saved.status,200,JSON.stringify(saved.data));
 assert.equal(saved.data.driver,choice.driver);
 assert.equal(saved.data.tester,choice.tester);
 const after=(await call('state')).data;
 assert.equal(after.settings.automation.monitorOnly,true);
 assert.equal(after.runsOn[project.id],choice.driver);
 assert.equal(after.prs[0].watch.runsOn,choice.driver);
 assert.equal((await call('commands',{command:'repair',target:project.id})).status,409);
 const record=JSON.parse(await readFile(calls+'.assignments','utf8'));
 assert.deepEqual(record.machines,{},'saving settings must not advertise an active worker');
 assert.deepEqual(record.assignments[project.id],saved.data);
 const next=(await readFile(calls,'utf8')).trim().split('\n').map(JSON.parse);
 assert.ok(!next.some(c=>c.name==='codex'));
 assert.deepEqual(next.filter(c=>c.name==='gh'&&ghWrite(c.args)).map(c=>c.args.slice(0,5)),[['api','-X','PATCH','gists/g1','-f']]);
});
