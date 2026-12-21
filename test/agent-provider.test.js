// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {CODEX_RECOMMENDED,codexChoices,updateCodexModels,cursorChoice,updateCursorModels} from '../lib/agent-models.js';
import {agentHealth,accountHealth,providerFailure,failureModel} from '../public/agent-health.js';
import {readAgentReply} from '../lib/read-only-agent.js';
import {agentCommand,agentResumeCommand} from '../lib/agent-runtime.js';
import {readFileSync} from 'node:fs';

test('provider warnings render on every page, including their own settings tab',()=>{
 const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
 const source=/function agentFailureBanner\(\)\{[\s\S]*?\n\}/.exec(app)[0];
 const ui={page:'projects',settingsTab:'agents'},state={runs:[]},connections={};let selected='cursor';
 const banner=new Function('state','connections','selectedAgent','accountHealth','modelLabel','ui','AGENT_NAMES','icon','esc',source+'return agentFailureBanner;')(state,connections,()=>selected,accountHealth,id=>id==='composer-2.5'?'Composer 2.5':id,ui,{cursor:'Grok Build',codex:'Codex'},()=>'',s=>String(s));
 for(const agent of ['cursor','codex'])for(const error of ['Monthly usage limit reached','Authentication required']){
  selected=agent;state.runs=[{id:'failed',agent,status:'failed',finishedAt:new Date().toISOString(),error}];
  for(const page of ['projects','workspace','activity','settings']){
   ui.page=page;const html=banner();
   assert.match(html,/account needs attention/);
   if(error.startsWith('Monthly')){assert.match(html,/Usage limit reported on/);assert.match(html,/Check sign-in/);}
   else assert.match(html,/Check again/);
   assert.equal(html.includes('Open Connections'),page!=='settings');
  }
 }
 selected='cursor';state.settings={model:'composer-2.5'};
 state.runs=[{agent:'cursor',error:'Monthly usage limit reached',model:'gemini-4-neon-xhigh',agentModel:'Gemini 4 Neon',finishedAt:new Date().toISOString()}];
 assert.match(banner(),/Composer 2.5 is selected/);
 assert.match(banner(),/Check Composer 2.5/);
 assert.doesNotMatch(banner(),/Gemini|Check sign-in/);
 state.settings.model='gemini-4-neon-xhigh';
 assert.match(banner(),/while using Gemini 4 Neon/);
 state.runs[0].error='Authentication required';
 assert.match(banner(),/sign-in needs attention .*Gemini 4 Neon/);
 state.runs=[];assert.equal(banner(),'');
});

test('show one warning, preferring storage and then an account failure over its priority hold',()=>{
 const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
 const source=/function systemBanner\(\)\{[\s\S]*?\n\}/.exec(app)[0];
 const state={settings:{automation:{}}};
 let storage='',failure='account';
 const banner=new Function('state','storageBanner','agentFailureBanner','quotaBanner',source+'return systemBanner;')(state,()=>storage,()=>failure,()=>'priority');
 assert.equal(banner(),'account');
 storage='disk';assert.equal(banner(),'disk');
 storage=failure='';assert.equal(banner(),'priority');
 state.settings.automation.monitorOnly=true;assert.equal(banner(),'');
});

const quota="ActionRequiredError: You've reached your monthly usage limit Request higher limits to continue using Cursor";
test('Codex stage choices stay separate from saved Cursor choices',()=>{
 const settings={agent:'cursor',model:'claude-sonnet-5-5-high',codexModels:{...CODEX_RECOMMENDED}};
 assert.equal(codexChoices(settings,'repair'),'gpt-6.3-astra');
 assert.equal(codexChoices(settings,'shepherd'),'gpt-6.3-astra');
 const models=updateCodexModels(settings,{repair:'gpt-6.3-astra'});
 assert.equal(codexChoices({...settings,agent:'codex',codexModels:models},'repair'),'gpt-6.3-astra');
 assert.equal(settings.model,'claude-sonnet-5-5-high');
 assert.equal(settings.codexModels.repair,'gpt-6.3-astra');
 assert.throws(()=>updateCodexModels(settings,{repair:settings.model}),/supported Codex model/);
 assert.throws(()=>updateCodexModels(settings,{unknown:'gpt-6.3-astra'}),/supported Codex model/);
 for(const stage of Object.keys(CODEX_RECOMMENDED)){
  const model=codexChoices(settings,stage);
  for(const cmd of [agentCommand({cwd:'/tmp',model,readOnly:true,prompt:'x'}),agentResumeCommand({cwd:'/tmp',threadId:'t',model,prompt:'x'})])assert.equal(cmd.args[cmd.args.indexOf('--model')+1],model);
 }
});
test('quota is an account failure, distinct from project budgets and transient capacity',()=>{
 assert.equal(providerFailure(quota),'quota');
 assert.equal(providerFailure('credit_balance_exhausted'),'quota');
 assert.equal(providerFailure('This run spent about $25, its limit is $25.'),null);
 assert.equal(providerFailure('429 too many requests; try again later'),null);
 const failed={id:'f',agent:'cursor',status:'failed',finishedAt:'2026-11-22T15:40:00Z',error:quota};
 const now=Date.parse('2026-11-22T15:42:00Z');
 assert.equal(agentHealth([failed],'cursor',now).kind,'quota');
 assert.equal(agentHealth([failed],'codex',now),null,'switching providers removes the unrelated account warning');
 assert.equal(agentHealth([failed,{agent:'cursor',status:'completed',finishedAt:'2026-11-22T15:41:00Z'}],'cursor',now),null,'a successful later turn proves recovery');
 assert.equal(agentHealth([failed,{agent:'cursor',status:'completed',finishedAt:'2026-11-22T15:39:00Z'}],'cursor',now).kind,'quota','an earlier success does not clear the failure');
 assert.equal(agentHealth([failed],'cursor',Date.parse('2026-12-01T12:00:00Z')),null,'last month’s exhausted quota does not block the reset month');
 const signedOut={id:'s',agent:'cursor',status:'failed',finishedAt:'2026-12-01T18:29:00Z',error:"Error: Authentication required. Please run 'agent login' first"},then=Date.parse('2026-12-01T19:00:00Z');
 assert.equal(agentHealth([signedOut],'cursor',then).kind,'authentication');
 assert.equal(agentHealth([signedOut],'cursor',then,{verifiedAt:'2026-12-01T18:59:45Z'}),null,'a sign-in verified after the failure clears it');
 assert.equal(agentHealth([signedOut],'cursor',then,{verifiedAt:'2026-12-01T18:20:00Z'}).kind,'authentication','a sign-in verified before the failure does not');
 assert.equal(agentHealth([{...failed,finishedAt:'2026-12-01T18:29:00Z'}],'cursor',then,{verifiedAt:'2026-12-01T18:59:45Z'}).kind,'quota','a verified sign-in does not restore an exhausted allowance');
 const ghAuth={id:'gh',agent:'cursor',status:'failed',finishedAt:'2026-12-13T22:42:23Z',error:'GitHub connection failed: gh is not signed in. Sign in to GitHub in Settings, then retry.'};
 assert.equal(providerFailure(ghAuth.error),null,'a GitHub CLI auth error is not a Cursor/Codex provider sign-in failure');
 assert.equal(agentHealth([ghAuth],'cursor',Date.parse('2026-12-13T22:45:00Z')),null,'a transient gh sign-in error does not flag Cursor as signed out');
});
test('a refresh token the provider already spent is a sign-in failure that only a newer saved sign-in clears',()=>{
 const spent='Error: Your access token could not be refreshed because your refresh token was already used. Please log out and sign in again.';
 assert.equal(providerFailure(spent),'authentication');
 for(const s of ['refresh token has expired','Your refresh token was revoked','Please log out and sign in again.'])assert.equal(providerFailure(s),'authentication',s);
 assert.equal(providerFailure('the refresh button test failed'),null);
 const run={id:'t',agent:'codex',intent:'testing',status:'failed',finishedAt:'2026-12-11T18:34:24Z',error:spent},now=Date.parse('2026-12-11T18:40:00Z');
 assert.equal(agentHealth([run],'codex',now,{verifiedAt:'2026-12-01T10:11:04Z'}).kind,'authentication','a sign-in saved before the failure does not clear it');
 assert.equal(agentHealth([run],'codex',now,{verifiedAt:'2026-12-11T18:39:00Z'}),null,'signing in again clears it');
});
const reply=(script,agent='cursor')=>readAgentReply({binary:process.execPath,args:['-e',script],cwd:process.cwd(),env:process.env,agent,timeout:3000});
test('read-only agent preserves the real quota failure from stderr and nonzero exit',async()=>{
 await assert.rejects(reply(`process.stderr.write(${JSON.stringify(quota)});process.exitCode=1`),/monthly usage limit/);
});
test('read-only agent rejects provider error events even when the CLI exits zero',async()=>{
 await assert.rejects(reply(`process.stdout.write(JSON.stringify({type:'error',message:${JSON.stringify(quota)}}))`),/monthly usage limit/);
 await assert.rejects(reply(`process.stdout.write(JSON.stringify({type:'turn.failed',error:{message:'credit_balance_exhausted'}}))`,'codex'),/credit_balance_exhausted/);
});
test('read-only agent flushes the final response without a newline and tolerates stderr notices',async()=>{
 const event={type:'item.completed',item:{type:'agent_message',text:'grounded direction'}};
 assert.equal(await reply(`process.stderr.write('informational notice');process.stdout.write(${JSON.stringify(JSON.stringify(event))})`,'codex'),'grounded direction');
 await assert.rejects(reply('process.exitCode=1'),/exited with code 1/);
});

test('Cursor stages without a factory route keep their own model and fall back to the default', ()=>{
 const settings={model:'gemini-4-neon-high'};
 assert.equal(cursorChoice(settings,'testing'),'gemini-4-neon-high');
 settings.cursorModels=updateCursorModels(settings,{research:'claude-sonnet-5-5-medium'});
 assert.equal(cursorChoice(settings,'research'),'claude-sonnet-5-5-medium');
 assert.equal(cursorChoice(settings,'learn'),'gemini-4-neon-high');
 assert.deepEqual(updateCursorModels(settings,{research:''}),{});
 assert.throws(()=>updateCursorModels(settings,{build:'gemini-4-neon-high'}),/Research, Shepherd, Learn or Testing/);
 assert.throws(()=>updateCursorModels(settings,{learn:'bad model; rm'}),/Research, Shepherd, Learn or Testing/);
 assert.throws(()=>updateCursorModels(settings,['learn']),/by stage/);
});

test('every Codex stage defaults to 6.3 and saved 6.2 choices cannot execute',async()=>{
 const {codexModel}=await import('../lib/agent-models.js');
 const {routedWorker}=await import('../lib/factory.js');
 assert.deepEqual(new Set(Object.values(CODEX_RECOMMENDED)),new Set(['gpt-6.3-astra']));
 for(const old of ['gpt-6.2-sol','gpt-6.2-astra']){
  assert.equal(codexModel(old),false);
  assert.throws(()=>updateCodexModels({},{repair:old}),/supported Codex model/);
  assert.equal(codexChoices({codexModels:{default:old,repair:old}},'repair'),'gpt-6.3-astra');
  const worker=routedWorker({agent:'codex',model:old},{routes:{ci:{model:old}}},'ci',{resumed:{model:old}});
  assert.equal(worker.model,'gpt-6.3-astra');
  for(const command of [agentCommand({agent:'codex',cwd:'/tmp',model:old,prompt:'continue'}),agentResumeCommand({agent:'codex',cwd:'/tmp',model:old,threadId:'saved',prompt:'continue'})])
   assert.equal(command.args[command.args.indexOf('--model')+1],'gpt-6.3-astra');
 }
});

test('delayed account alerts follow the incoming provider, overrides and active runs',()=>{
 const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
 const alerts=new Function('providerFailure','failureModel',/const PROVIDERS=[^\n]+/.exec(app)[0]+'\n'+/function errorKeys\(next\)\{[\s\S]*?\n\}/.exec(app)[0]+'return errorKeys;')(providerFailure,failureModel);
 const old={id:'old',agent:'cursor',model:'composer-2.5',agentModel:'Composer 2.5',status:'failed',error:'Cursor usage limit reached.'};
 const state={settings:{agent:'codex'},runs:[old,{id:'github',agent:'cursor',error:'GitHub connection failed: authentication required'},{id:'codex',agent:'codex',error:'Authentication required'}],
  batches:[{id:'b',projects:[{runId:old.id,projectId:'p',status:'failed',reason:old.error}]}]};
 assert.deepEqual(alerts(state).map(a=>a[1]),[state.runs[1].error,state.runs[2].error]);
 state.settings.projectProviders={p:'grok'};assert.equal(alerts(state).length,4);
 state.settings.projectProviders={};state.runs.push({status:'running',agent:'cursor'});assert.equal(alerts(state).length,4);
 state.runs.pop();state.settings.agent='cursor';assert.equal(alerts(state).length,3);
 for(const [,text] of alerts(state).slice(0,2))assert.match(text,/Composer 2.5 · Cursor usage limit/);
 old.error='Composer 2.5 usage limit reached.';
 assert.equal(alerts(state)[1][1],old.error);
});

test('a recovered Goal or test keeps saved work but never inherits another provider’s thread or quota',async()=>{
 const {bindContinuation}=await import('../lib/resume-request.js');
 const worker={agent:'codex',model:'gpt-6.3-astra',effort:'high'};
 const run={id:'run',agent:'cursor',model:'old',agentModel:'old',threadId:'cursor',conversationFrom:'prev',stageManifest:{},remote:{host:'worker'},diagnostics:'Cursor usage limit reached.',goal:{round:2},savedWork:{commit:'fix'}};
 bindContinuation(run,worker);
 assert.equal(run.agent,'codex');assert.equal(run.model,worker.model);
 for(const key of ['threadId','stageManifest','remote','agentModel','conversationFrom'])assert.equal(run[key],undefined);
 assert.equal(run.savedWork.commit,'fix');assert.equal(run.goal.round,2);
 assert.equal(agentHealth([{...run,finishedAt:new Date().toISOString()}],'codex'),null);
 run.threadId='astra';bindContinuation(run,worker);assert.equal(run.threadId,'astra');
 const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
 assert.match(server,/quotaAssert\(spec.scope,worker.agent\)/);
 assert.match(server,/if\(waited\)bindContinuation\(run,worker\)/);
});

test('a server failure is shown once without being logged again as a UI failure',()=>{
 const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
 const source=app.slice(app.indexOf('const notified=new Set()'),app.indexOf('const seenPRState='))+
  app.slice(app.indexOf('function toast('),app.indexOf('function celebrate('));
 const logs=[],shown=[];
 const el={classList:{toggle(){},add(){}},setAttribute(){},querySelector:()=>({}),set innerHTML(value){shown.push(value);}};
 const {notifyErrors,toast}=new Function('failureModel','providerFailure','document','serverLog','console','setTimeout','clearTimeout','icon','esc',
  'let toastTimer;const ui={};'+source+'return {notifyErrors,toast};')(failureModel,providerFailure,{querySelector:()=>el},(...args)=>logs.push(args),{error(){}},()=>0,()=>{},()=>'',s=>s);
 const failed={runs:[{id:'run',error:'The local check timed out.'}]};
 notifyErrors({});notifyErrors(failed);notifyErrors(failed);
 assert.equal(shown.length,1);assert.match(shown[0],/local check timed out/);
 assert.deepEqual(logs,[]);
 toast('Could not render the page.','error');
 assert.deepEqual(logs,[['error','ui','Could not render the page.']]);
});

test('Iceberg PRs only shows errors from its own work, never a controller timeout transcript',async()=>{
 const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
 const source=app.slice(app.indexOf('const notified=new Set()'),app.indexOf('const seenPRState='));
 const ui={page:'workspace',projectId:'ice'},shown=[];
 const notify=new Function('failureModel','providerFailure','ui','projectLines','toast',source+'return notifyErrors;')(failureModel,providerFailure,ui,await import('../public/project-lines.js'),text=>shown.push(text));
 const projects=[{id:'ice',repo:'apache/iceberg'},{id:'super',repo:'apache/superset'}];
 const runs=[{id:'a',scope:['apache/superset'],error:'prek /private/file',boundStop:{kind:'timeout'}},
  {id:'b',scope:['apache/airflow'],error:'zsh -c ...',boundStop:{kind:'timeout'}},
  {id:'c',scope:['apache/iceberg'],error:'private log',boundStop:{kind:'timeout'}},
  {id:'d',scope:['apache/superset'],error:'Other error'},
  {id:'e',projectIds:['super'],error:'Other failure'},
  {id:'f',prIds:['other'],error:'Other PR'}];
 const next={runs,projects,prs:[{id:'other',repo:'apache/superset'}],batches:[{id:'b',projects:[{projectId:'ice',runId:'c',status:'failed',reason:'private log'}]}]};
 notify({projects});notify(next);assert.deepEqual(shown,[]);
 runs.push({id:'g',scope:['apache/iceberg'],error:'Checkout missing'});
 notify(next);assert.deepEqual(shown,['Checkout missing']);
});
test('the PR tab sends a project with four builds and no open PRs to Journey',()=>{
 const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
 const empty=new Function('ui','liveTargets','emptyState','plural','icon',app.match(/function prListEmpty\(p\)\{[\s\S]*?\n\}/)[0]+'return prListEmpty;');
 const builds=[...Array.from({length:4},(_,i)=>({url:'issue/'+i,running:true})),{url:'stopped',running:false},{running:true}];
 const render=empty({prFilter:'open'},()=>builds,(...args)=>args.join(' '),(n,w)=>n+' '+w+'s',()=>''),project={observedAt:'today'};
 assert.match(render(project),/Building 4 pull requests.*data-value="live"/);
 assert.doesNotMatch(render(project),/Find new issues/);
 builds.length=0;assert.match(render(project),/Find new issues/);
});
test('a read-only turn limit counts silence from the claim, and a turn still working ends at twice the limit',async()=>{
 const q=JSON.stringify({type:'system',subtype:'queued'}),msg=JSON.stringify({type:'assistant',message:{content:[{type:'text',text:'working'}]}}),done=JSON.stringify({type:'result',subtype:'success',result:'ok'});
 const lines=(first,n,every)=>`let i=0;const t=setInterval(()=>{if(++i<${n})console.log(${JSON.stringify(first)});else{clearInterval(t);console.log(${JSON.stringify(done)});}},${every})`;
 const run=(script,timeout)=>readAgentReply({binary:process.execPath,args:['-e',script],cwd:process.cwd(),env:process.env,agent:'perplexity',timeout});
 assert.equal(await run(lines(q,6,100),250),'ok','queue time does not count');
 assert.equal(await run(lines(msg,4,100),250),'ok','progress past the limit keeps a turn going');
 await assert.rejects(run(lines(msg,20,100),250),/timed out/,'a turn still talking ends at twice the limit');
 await assert.rejects(run('setTimeout(()=>{},2000)',200),/timed out/,'a silent turn ends at the limit');
});

test('provider messages identify the failed model and omit placeholders',()=>{
 for(const agent of ['cursor','codex','claude','perplexity']){
  const run={agent,finishedAt:new Date().toISOString(),error:'Authentication required',agentModel:'Auto',model:'requested-model'};
  assert.match(agentHealth([run],agent).message,/requested-model/);
  run.agentModel='Reported Model';
  assert.match(agentHealth([run],agent).message,/Reported Model/);
  run.agentModel='unknown';run.model='default';
  assert.doesNotMatch(agentHealth([run],agent).message,/model|unknown|default/);
 }
});
