// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';

const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
const icon=()=>'',esc=String;
const url='https://github.com/org/example/pull/27',head='b'.repeat(40);
const base={repo:'org/example',url,number:27,author:{login:'me'},headRefOid:head,state:'OPEN',watch:{runsOn:'cloud'}};
const report=' Before (base of this PR): failed\n\n After (this PR): passed';
const comment=(body,id=1,login='me')=>({url:url+'#issuecomment-'+id,body,author:{login}});
const cell=vm.runInNewContext(app.slice(app.indexOf('const PICTURE='),app.indexOf('/* One set of columns for every open PR.'))+'\ntestCell',
 {icon,esc,testingFor:pr=>pr.local});

test('read-only PR rows link to cloud test reports without local data or a test action',()=>{
 const image='![comparison](https://raw.githubusercontent.com/me/tracker/pr-evidence/org/example/27/'+head+'-'+'c'.repeat(64)+'.png)';
 const comments=[comment(report+'\n'+image),comment('Unrelated '+image,2),comment(report,3,'bot')];
 const {html}=cell({...base,comments});
 assert.match(html,/No Image/);
 assert.match(html,/Current test with image/);
 assert.match(html,/<a class="mc-posted" href="https:\/\/github.com/);
 assert.match(html,/#issuecomment-1"/);
 assert.doesNotMatch(html,/runEvidence|openTesting|issuecomment-2|issuecomment-3/);
 assert.match(cell({...base,headRefOid:'a'.repeat(40),comments}).html,/Earlier test/);
 assert.match(cell({...base,comments:comments.slice(1)}).html,/No Image/);
});

test('only images saved here open the viewer, independently of the GitHub comment',()=>{
 for(const watch of [null,base.watch])for(const posted of [false,true]){
  const pr={...base,watch,id:'27',comments:posted?[comment(report)]:[]};
  const view=cell({...pr,local:{images:['result.png']}}).html;
  assert.match(view,/data-do="openTesting" data-id="27">View<\/button>/);
  assert.equal(view.includes('#issuecomment-1'),posted);
  for(const local of [null,{comment:'Text only',images:[]},{problem:'Missing'}]){
   const empty=cell({...pr,local}).html;
   assert.match(empty,/>No Image</);
   assert.doesNotMatch(empty,/openTesting|runEvidence|<button/);
   assert.equal(empty.includes('#issuecomment-1'),posted);
  }
 }
});

test('legacy text and paired images remain accessible without claiming a test of a newer head',()=>{
 const img='<img src="https://github.com/user-attachments/assets/example">';
 const c=comment(report+'\n'+img+'\n'+img);
 const pr={...base,comments:[c],testingPosted:{url:c.url,head:'d'.repeat(40)}};
 assert.match(cell(pr).html,/Earlier test on dddddddd with image/);
 assert.match(cell({...pr,comments:[comment(report)]}).html,/without image/);
 assert.match(cell({...pr,testingPosted:null}).html,/revision unconfirmed/);
});

test('global settings explain why a repair-only project cannot run local repairs',()=>{
 const state={settings:{automation:{monitorOnly:true}}};
 const ctx={icon,esc,state,runsThere:p=>p.remote,placeText:String,shepherdPaused:()=>false,repairsOn:()=>true,setInterval(){}};
 const hold=app.slice(app.indexOf('function localRepairHold('),app.indexOf('function actionAvailability('));
 vm.runInNewContext(hold+app.slice(app.indexOf('let noticeState='),app.indexOf('function projectWorkspace(p)')),ctx);
 const p={id:'p',repairOnly:true};
 const html=ctx.projectNotices(p);
 assert.match(html,/Monitor Only is on.*repairs.*paused.*New contributions are paused/);
 assert.match(html,/data-do="nav" data-page="settings" data-settings-tab="projects".*Global settings/);
 assert.doesNotMatch(html,/Repair only|noticeStep/);
 assert.doesNotMatch(ctx.projectNotices({...p,remote:'cloud'}),/Monitor Only/);
 state.settings.automation={repairs:false};
 assert.match(ctx.projectNotices({...p,error:'offline'}),/Repairs are paused in global settings[\s\S]*Refresh failed/);
 state.settings.automation={repairs:true,shepherd:false};
 assert.match(ctx.projectNotices(p),/Repair only/);
 assert.doesNotMatch(ctx.projectNotices(p),/Global settings/);
});

test('one project notice rotates at a time and stops on focus or reduced motion',()=>{
 let tick,focused=false;
 const items=[{},{},{}],count={},toggle={setAttribute(){}};
 const el={dataset:{notices:'example'},querySelectorAll:()=>items,querySelector:s=>s.includes('count')?count:toggle,matches:()=>focused};
 const ctx={icon,esc,state:{},runsThere:()=> 'cloud',placeText:String,shepherdPaused:()=>true,repairsOn:()=>false,
  reducedMotion:()=>false,setInterval:fn=>{tick=fn;},document:{querySelector:()=>el},ui:{page:'workspace'}};
 vm.runInNewContext(app.slice(app.indexOf('let noticeState='),app.indexOf('function projectWorkspace(p)')),ctx);
 const html=ctx.projectNotices({id:'example',contributionPaused:true});
 assert.equal((html.match(/class="ws-notice" hidden/g)||[]).length,2);
 assert.match(html,/resumeContributions/);assert.match(html,/shepherdPause/);
 ctx.showNotice(el);tick();assert.equal(count.textContent,'2 / 3');
 assert.equal(items.filter(item=>!item.hidden).length,1);
 focused=true;tick();assert.equal(count.textContent,'2 / 3');
 focused=false;ctx.reducedMotion=()=>true;el.dataset.notices='other';ctx.showNotice(el);tick();
 assert.equal(count.textContent,'1 / 3');
 ctx.showNotice(el,-1);assert.equal(count.textContent,'3 / 3');
});

test('Resume repairs clears a full project pause using the repair-only dashboard action',async()=>{
 const calls=[],messages=[];
 const state={projects:[{id:'p',name:'Example',contributionPaused:true}],monitor:{pausedProjects:[]},settings:{automation:{monitorOnly:true}}};
 const ctx={state,ACTIONS:{},api:async(path,data)=>{calls.push([path,JSON.stringify(data)]);return {skipped:[]};},
  load:async()=>{state.projects=[{...state.projects[0],contributionPaused:false,repairOnly:true}];},
  toast:msg=>messages.push(msg),render(){},maxAgents:()=>1,reservedWorkers:()=>0};
 const defs=['projectMode','repairsOn','shepherdPaused'].map(name=>app.split('\n').find(line=>line.startsWith('const '+name+'='))).join('\n');
 const controls=app.slice(app.indexOf('function localRepairHold('),app.indexOf('function actionDock('));
 const resume=app.slice(app.indexOf(' shepherdPause:async'),app.indexOf(' shepherdResume:async'));
 vm.runInNewContext(defs+'\n'+controls+app.slice(app.indexOf('function shepherdOff('),app.indexOf('function shepherdPause('))+'globalThis.resume=({'+resume+'}).shepherdPause;',ctx);
 const reason=()=>ctx.actionAvailability('repair',[base],state.projects[0]);
 assert.match(reason(),/Monitor Only/);
 await ctx.resume({dataset:{id:'p',paused:''}});
 assert.deepEqual(calls,[['/api/projects/group','{"projectIds":["p"],"act":"start"}']]);
 assert.match(messages[0],/Monitor Only/);
 assert.match(reason(),/Monitor Only/);
 state.settings.automation={repairs:false};
 assert.match(reason(),/global settings/);
 state.settings.automation={repairs:true,contributions:false,shepherd:false};
 assert.equal(ctx.actionAvailability('repair',[{...base,watch:null}],state.projects[0]),'');
 assert.match(reason(),/watched/);
 state.projects[0].contributionPaused=true;
 assert.match(reason(),/Resume repairs/);
});
