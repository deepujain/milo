// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
const source=/const OB_STATIONS=[\s\S]*?\nfunction onboardingStations\(run\)\{[\s\S]*?\n\}/.exec(app)[0];
const onboardingStations=Function('icon','esc','stripStage',`${source};return onboardingStations;`)(name=>`[${name}]`,s=>String(s),s=>String(s).replace(/\[WARPSPEED_STAGE:[a-z-]+\]\s*/g,''));
const states=html=>[...html.matchAll(/class="jl-station ob-st ([a-z-]*)"/g)].map(m=>m[1]);

test('adding a project shows its stages as stations, the current one live with what the agent says', ()=>{
  const run={status:'running',progress:[{stage:'prepare',text:'Checkout ready'},{stage:'review',text:'[WARPSPEED_STAGE:review] Reading CONTRIBUTING.md and the CI workflows.'}]};
  const st=onboardingStations(run);
  assert.deepEqual(states(st.html),['done','active','','','']);
  assert.match(st.html,/Reading CONTRIBUTING\.md and the CI workflows\./);
  assert.doesNotMatch(st.html,/WARPSPEED_STAGE/);
  assert.equal(st.pct,30);
});

test('a finished add fills the bar and marks a skipped skills step as not needed; a failed one stops red where it failed', ()=>{
  const done=onboardingStations({status:'completed',progress:[{stage:'prepare'},{stage:'review'},{stage:'checks'},{stage:'result'}]});
  assert.equal(done.pct,100);
  assert.deepEqual(states(done.html),['done','done','done','done','done']);
  assert.match(done.html,/Write skills<\/strong><small>Not needed/);
  assert.match(done.html,/Checkout<\/strong><\/span>/,'a green station needs no "Done"');
  assert.doesNotMatch(done.html,/>Done</);
  const failed=onboardingStations({status:'failed',error:'GitHub access was denied.',progress:[{stage:'prepare'},{stage:'review'},{stage:'result',text:'GitHub access was denied.'},{stage:'result',text:'Cleanup: removed 1 folder'}]});
  assert.equal(failed.failed,true);
  assert.deepEqual(states(failed.html),['done','ahead-fail','','',''],'the failure and cleanup lines do not carry the stations to the end');
  assert.doesNotMatch(failed.html,/Not needed/,'stations a failed add never reached are not called skipped');
  assert.equal(failed.html.match(/GitHub access was denied\./g).length,1,'the reason shows once, under the stations');
  assert.match(failed.html,/<\/ol><p class="error-text ob-error">GitHub access was denied\.<\/p>/);
});

test('the dialog shows one thing: the add running or started here, else the form; earlier adds and the agent log stay on Activity', ()=>{
  const dialog=app.slice(app.indexOf('function onboardingDialog('),app.indexOf('/* ───────────────────────── Workspace'));
  assert.match(dialog,/const run=runs\.find\(r=>r\.status==='running'\)\|\|runs\.find\(r=>r\.id===ui\.onboardingRunId\);\n if\(run\)\{/);
  assert.equal(dialog.match(/<div class="onboarding-form">/g).length,1);
  assert.ok(dialog.indexOf('<div class="onboarding-form">')>dialog.indexOf('</section>`;\n }'),'the form renders only when no add is shown');
  assert.doesNotMatch(app,/onboarding-history|onboardingRun:/,'no picker of earlier adds');
  assert.match(dialog,/data-do="onboardingAnother"/);
  assert.match(dialog,/data-do="onboardingRetry" data-url=/,'a failed add can be tried again in place');
  assert.match(app,/'onboarding-form':form=>submitForm\(form,\(\)=>startOnboarding\(ui\.onboardingRepository,form\.dataset\.override==='true'\)\)/);
  assert.doesNotMatch(app,/onboardingLog|Show agent log'/,'no agent log toggle in the dialog');
  assert.match(app,/function followLogs\(root,was=new Map\(\)\)\{for\(const p of root\.querySelectorAll\('pre\[data-follow\]'\)\)\{const at=was\.get\(p\.dataset\.follow\);p\.scrollTop=at==null\?p\.scrollHeight:at;\}\}/);
  assert.match(app,/p\.scrollHeight-p\.scrollTop-p\.clientHeight<24\?null:p\.scrollTop/,'a log scrolled back keeps its place');
  assert.match(app,/Adding \$\{esc\(runScopeName\(r\)\)\}…<\/button>/,'the dashboard button says a project is being added');
});

test('full pool offers one explicit setup override and the ordinary form never opts in',async()=>{
 const source=app.slice(app.indexOf('function onboardingBlocker()'),app.indexOf('// Issue Launches each'))+
  app.slice(app.indexOf('function onboardingDialog('),app.indexOf('/* ───────────────────────── Workspace'));
 const state={runs:[]},ui={onboardingRepository:'https://github.com/apache/iceberg'};
 const dialog=Function('state','ui','activeRuns','reservedWorkers','maxAgents','esc','icon','AGENT_NAMES','selectedAgent',source+';return onboardingDialog;')(state,ui,()=>state.runs,()=>state.runs.length,()=>8,String,()=>'',{},()=>null);
 assert.match(dialog(),/data-override="false"/);assert.doesNotMatch(dialog(),/Add anyway/);
 state.runs=Array.from({length:8},()=>({action:'goal'}));
 const form=dialog();assert.match(form,/data-override="true"/);assert.match(form,/>Add anyway</);assert.doesNotMatch(form,/disabled|Agent is busy/);
 state.runs.push({action:'goal'});assert.match(dialog(),/disabled/);
 const calls=[];
 const start=Function('ui','api','load',app.slice(app.indexOf('async function startOnboarding('),app.indexOf('function openOnboarding('))+'return startOnboarding;')(ui,async(_,data)=>{calls.push(data);return {id:'ok'};},async()=>{});
 await start(ui.onboardingRepository);await start(ui.onboardingRepository,true);
 assert.deepEqual(calls.map(x=>x.overrideCapacity),[false,true]);
 assert.ok(calls.every(x=>x.command==='bootstrap'&&!x.publish&&!x.merge));
});

test('only interactive setup can take the extra slot and concurrent setup stays exclusive',async()=>{
 const {onboardingOverride}=await import('../lib/bootstrap-resume.js');
 const data={command:'bootstrap',origin:'page',overrideCapacity:true};
 assert.ok(onboardingOverride(data));
 for(const patch of [{command:'launch'},{origin:'auto'},{overrideCapacity:'true'},{publish:true},{fullAccess:true},{resumeRunId:'a'},{continueGoal:'b'}])
  assert.equal(onboardingOverride({...data,...patch}),false);
 const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
 const src=server.slice(server.indexOf('const assertOnboarding='),server.indexOf("if(spec.command==='bootstrap')assertOnboarding();"));
 const store={state:{runs:[]}},processes=new Set(['one','two']);
 const check=override=>Function('store','processes','override','workerCount','maxAgents','capacityError','busyError',src+'return assertOnboarding;')(store,processes,override,()=>processes.size,()=>2,()=>Error('full'),Error)();
 assert.throws(()=>check(false),/full/);check(true);
 store.state.runs.push({id:'two',action:'bootstrap'});
 assert.throws(()=>check(true),/being added/);
 store.state.runs=[];processes.add('three');assert.throws(()=>check(true),/full/);
});

test('new project builds are distinct from repairs to open PRs on dashboard cards',()=>{
 const helpers=app.slice(app.indexOf('const repairingCount='),app.indexOf('function prFlow('));
 const state={runs:[
  {issueTask:'implement',status:'running',issueUrls:['one','two','two']},
  {issueTask:'implement',status:'completed',issueUrls:['three']},
  {issueTask:'discover',status:'running',issueUrls:['four']}
 ]};
 const {projectBuilding,projectRepairing}=Function('state','runInProject','issuePR','openPRStates',
  helpers+';return {projectBuilding,projectRepairing}')(state,()=>true,u=>u==='one',()=>new Map([['a','repairing']]));
 assert.equal(projectBuilding({repo:'o/r'}),1);
 assert.equal(projectRepairing({},[]),0);
 assert.equal(projectRepairing({},[{id:'a'}]),1);
 assert.match(app,/\$\{building\}<\/b><small>building<\/small>/);
 assert.doesNotMatch(app,/No contributions start\./);
});
