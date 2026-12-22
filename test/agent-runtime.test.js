// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import {test} from 'node:test';
import assert from 'node:assert/strict';
import {agentRuntime,codexRuntime,cleanDiagnostic,cursorWriteBlocked,CURSOR_WRITE_BLOCKED,agentEvent,agentCommand,agentResumeCommand,configureCursor,agentInfo,agentAccess,agentLabels,githubAgentRuntime,NO_SLACK_MESSAGES} from '../lib/agent-runtime.js';
import {readFileSync} from 'node:fs';
test('local verification keeps the selected provider without obtaining a GitHub token',async()=>{
 const previous=process.env.MILO_CURSOR_BIN,token=process.env.GH_TOKEN;
 try{
  process.env.MILO_CURSOR_BIN=process.execPath;
  process.env.GH_TOKEN='test-only';
  const runtime=await agentRuntime('cursor',async()=>assert.fail('unexpected credential lookup'),{},{localOnly:true});
  assert.equal(runtime.binary,process.execPath);
  assert.equal(runtime.env.GH_TOKEN,undefined);
 }finally{
  if(previous===undefined)delete process.env.MILO_CURSOR_BIN;else process.env.MILO_CURSOR_BIN=previous;
  if(token===undefined)delete process.env.GH_TOKEN;else process.env.GH_TOKEN=token;
 }
});
test('Cursor cannot report connected when model discovery rejects its cached login',async()=>{
 const {cursorConnection}=await import('../lib/agent-runtime.js');
 const result=await cursorConnection(async(_binary,args)=>{
  if(args[0]==='status')return {stdout:'Login successful!\nLogged in (unable to fetch user details)',stderr:''};
  throw Object.assign(new Error('Authentication required'),{stderr:'Please run agent login first.'});
 },async()=>({binary:'/bin/cursor-agent',env:{PATH:'/bin'}}));
 assert.equal(result.connected,false);assert.equal(result.state,'signed-out');
});
test('new and resumed workers retain the user restriction against Slack messages',()=>{
 for(const readOnly of [true,false])for(const fullAccess of [true,false]){
  const start=agentCommand({cwd:'/w',readOnly,fullAccess,prompt:'Continue the repair.'});
  const policy=start.args.find(a=>a.startsWith('developer_instructions='));
  assert.equal(JSON.parse(policy.split('=').slice(1).join('=')),NO_SLACK_MESSAGES);
  const resume=agentResumeCommand({cwd:'/w',threadId:'existing',fullAccess,prompt:'Continue the repair.'});
  assert.ok(resume.args.includes(policy),'resuming never drops the developer-level communication restriction');
 }
 for(const make of [agentCommand,agentResumeCommand]){
  const c=make({agent:'cursor',cwd:'/w',threadId:'existing',readOnly:false,prompt:'Continue the repair.'});
  assert.ok(c.args.at(-1).startsWith(NO_SLACK_MESSAGES));
  assert.ok(c.args.at(-1).endsWith('Continue the repair.'));
 }
});
test('local pre-push reviewers keep connector tools and network out of the local review boundary',()=>{
 const maintenance=agentCommand({readOnly:false,localOnly:true,cwd:'/w',prompt:'Repair the engine.'});
 assert.ok(maintenance.args.includes('apps._default.enabled=false'));
 assert.equal(maintenance.args.filter(a=>a.startsWith('sandbox_workspace_write.network_access=')).at(-1),'sandbox_workspace_write.network_access=false');
 const local=agentCommand({readOnly:true,localOnly:true,cwd:'/w',prompt:'Review the local candidate.'});
 assert.ok(local.args.includes('apps._default.enabled=false'));
 assert.equal(local.args.filter(a=>a.startsWith('permissions.milo-read.network.enabled=')).at(-1),'permissions.milo-read.network.enabled=false');
 const online=agentCommand({readOnly:true,cwd:'/w',prompt:'Read GitHub with gh.'});
 assert.ok(!online.args.includes('apps._default.enabled=false'));
 assert.ok(online.args.includes('permissions.milo-read.network.enabled=true'));
});
test('a Cursor team policy that disables Run Everything is recognised and explained',()=>{
 assert.ok(cursorWriteBlocked("Error: Your team administrator has disabled the 'Run Everything' option. Please run without '--force' to approve commands individually, or contact your administrator to enable this feature."));
 assert.ok(cursorWriteBlocked('disabled the Run Everything option'));
 assert.equal(cursorWriteBlocked('Cursor exited with code 1.'),false);
 assert.match(CURSOR_WRITE_BLOCKED,/sandbox/);assert.doesNotMatch(CURSOR_WRITE_BLOCKED,/—/);
 const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
 assert.match(server,/configureCursor\(\{runEverything:\(\)=>!store\.state\.settings\.cursorWriteBlocked\}\);/,'the command builder reads the stored policy');
 assert.doesNotMatch(server,/assertCanWrite/,'a known policy no longer refuses Cursor write runs');
 assert.match(server,/agentFailure\(worker,spec\.readOnly,e\.message\)/,'the raw Cursor error is replaced with the explanation');
});
test('with Run Everything off, Cursor write runs drop --force and stay in its sandbox, even when full access was asked for',()=>{
 let on=true;configureCursor({runEverything:()=>on});
 const write=o=>agentCommand({agent:'cursor',readOnly:false,cwd:'/w',prompt:'p',...o}).args,resume=o=>agentResumeCommand({agent:'cursor',threadId:'t',cwd:'/w',prompt:'p',...o}).args;
 const sandbox=a=>a[a.indexOf('--sandbox')+1];
 assert.ok(write().includes('--force'));assert.equal(sandbox(write({fullAccess:true})),'disabled');
 on=false;
 for(const a of [write(),write({fullAccess:true}),resume(),resume({fullAccess:true})]){assert.ok(!a.includes('--force'),a.join(' '));assert.equal(sandbox(a),'enabled');}
 const ro=agentCommand({agent:'cursor',readOnly:true,cwd:'/w',prompt:'p'}).args;assert.ok(ro.includes('--mode')&&!ro.includes('--force'));
 const box=agentCommand({agent:'cursor',readOnly:true,cwd:'/w',prompt:'p',readDir:'/d/reads/1'}).args;
 assert.ok(!box.includes('--mode')&&!box.includes('--force')&&box[box.indexOf('--workspace')+1]==='/d/reads/1','commands run, but the sandbox writes only to the empty folder');
 assert.match(agentAccess('cursor',box,true),/^Read only: Grok Build sandbox writes only to an empty scratch folder/);
 assert.ok(agentCommand({agent:'codex',readOnly:true,cwd:'/w',prompt:'p',readDir:'/d'}).args.includes('-C'),'Codex keeps its own read-only sandbox');
 assert.ok(agentCommand({agent:'codex',readOnly:false,cwd:'/w',prompt:'p'}).args.includes('exec'),'Codex is unaffected');
 configureCursor({runEverything:()=>true});
});
import {mkdtemp,writeFile,chmod,rm} from 'node:fs/promises';
import {join} from 'node:path';import {tmpdir} from 'node:os';
test('resolves explicit executable even when service PATH excludes it',async()=>{const dir=await mkdtemp(join(tmpdir(),'milo-runtime-'));try{const binary=join(dir,'codex');await writeFile(binary,'#!/bin/sh\nexit 0\n');await chmod(binary,0o755);const result=await codexRuntime({PATH:'/usr/bin',MILO_CODEX_BIN:binary});assert.equal(result.binary,binary);assert.ok(result.env.PATH.startsWith(dir));}finally{await rm(dir,{recursive:true,force:true});}});
test('diagnostics strip terminal colors and credentials',()=>{assert.equal(cleanDiagnostic('\x1b[31merror sk-secret Bearer token'),'error [redacted] Bearer [redacted]');});
test('a long command output keeps the command line',()=>{
 const out=cleanDiagnostic(`/bin/zsh -lc 'cat evidence/12764.diff'\n${'+ line\n'.repeat(4000)}Exit: 0`);
 assert.ok(out.length<=12000);
 assert.equal(out.split('\n')[0],`/bin/zsh -lc 'cat evidence/12764.diff'`);
 assert.equal(out.split('\n')[1],'…');
 assert.ok(out.endsWith('Exit: 0'));
});

test('connection check uses runtime path and ChatGPT login status, including stderr',async()=>{
 const {codexConnection}=await import('../lib/agent-runtime.js');
 const result=await codexConnection(async(binary,args)=>{assert.equal(binary,'/app/codex');assert.deepEqual(args,['login','status']);return {stderr:'Logged in using ChatGPT'};},async()=>({binary:'/app/codex',env:{}}));
 assert.equal(result.connected,true);assert.equal(result.method,'ChatGPT account');
});
test('a Codex sign-in counts from when it was saved, since login status cannot see a spent refresh token',async t=>{
 const {codexConnection}=await import('../lib/agent-runtime.js');
 const {mkdtemp,writeFile,utimes,rm}=await import('node:fs/promises'),{tmpdir}=await import('node:os'),{join}=await import('node:path');
 const home=await mkdtemp(join(tmpdir(),'milo-codex-home-'));t.after(()=>rm(home,{recursive:true,force:true}));
 const ok=async()=>({stdout:'Logged in using ChatGPT'}),runtime=async()=>({binary:'/app/codex',env:{CODEX_HOME:home}});
 assert.equal((await codexConnection(ok,runtime)).credentialAt,undefined,'no saved file, no credential time');
 const saved=new Date('2026-12-01T10:11:04Z');await writeFile(join(home,'auth.json'),'{}');await utimes(join(home,'auth.json'),saved,saved);
 const c=await codexConnection(ok,runtime);
 assert.equal(c.credentialAt,saved.toISOString());assert.ok(Date.parse(c.verifiedAt)>saved.getTime());
 const server=(await import('node:fs')).readFileSync(new URL('../server.js',import.meta.url),'utf8');
 assert.match(server,/signIns\[agent\] = c\.credentialAt \|\| c\.verifiedAt/);
});
test('connection distinguishes missing executable from signed out',async()=>{
 const {codexConnection}=await import('../lib/agent-runtime.js');
 assert.equal((await codexConnection(()=>{},async()=>{throw Error();})).state,'missing');
 assert.equal((await codexConnection(async()=>{throw {stderr:'Not logged in'};},async()=>({binary:'/app/codex',env:{}}))).state,'signed-out');
});

test('forwards verified GitHub login in environment without token in arguments',async()=>{
 const {githubAgentRuntime,githubAgentArgs}=await import('../lib/agent-runtime.js');let calls=0;
 const runtime=await githubAgentRuntime({binary:'codex',env:{PATH:'/bin'}},async(bin,args,opts)=>{calls++;assert.equal(bin,'gh');if(args[0]==='auth')return {stdout:'gho_testsecret\n'};assert.equal(opts.env.GH_TOKEN,'gho_testsecret');return {stdout:'user'};});
 assert.equal(calls,2);assert.equal(runtime.env.GH_TOKEN,'gho_testsecret');assert.ok(!githubAgentArgs(true).join(' ').includes('gho_testsecret'));assert.ok(githubAgentArgs(true).includes('permissions.milo-read.filesystem={"/"="read"}'));
 assert.equal(cleanDiagnostic('gho_testsecret github_pat_testsecret'),'[redacted] [redacted]');
 await assert.rejects(githubAgentRuntime({env:{}},async()=>{throw Error('secret');},{sleep:async()=>{}}),e=>/^GitHub connection failed after 3 tries \(unknown\)/.test(e.message)&&!e.message.includes('secret'));
});
test('agent selection defaults to Codex and its explicit model reaches the CLI',async()=>{
 const {selectedAgent,agentCommand,agentResumeCommand,githubAgentArgs}=await import('../lib/agent-runtime.js');
 assert.equal(selectedAgent({}),'codex');assert.equal(selectedAgent({agent:'unknown'}),'codex');assert.equal(selectedAgent({agent:'cursor'}),'cursor');
 const codex=agentCommand({readOnly:false,cwd:'/root',dirs:['/a','/b'],model:'gpt-6.2-sol',prompt:'task'});
 assert.deepEqual(codex.args,['exec','--ignore-user-config','--json','--model','gpt-6.3-astra',...githubAgentArgs(false),'-c','model_reasoning_effort="xhigh"','-C','/root','--add-dir','/a','--add-dir','/b','-']);assert.equal(codex.input,'task');
 assert.deepEqual(agentCommand({readOnly:true,cwd:'/w',prompt:'p',ephemeral:true}).args.slice(0,4),['exec','--ignore-user-config','--ephemeral','--json']);
 assert.ok(!agentCommand({readOnly:true,cwd:'/w',prompt:'p'}).args.some(a=>a.startsWith('model_reasoning_effort')));
 assert.ok(agentResumeCommand({threadId:'t',cwd:'/w',prompt:'p'}).args.includes('model_reasoning_effort="xhigh"'));
 assert.ok(agentCommand({readOnly:false,cwd:'/w',prompt:'p',effort:'max'}).args.includes('model_reasoning_effort="max"'),'the chosen effort reaches Codex');
 assert.ok(agentResumeCommand({threadId:'t',cwd:'/w',prompt:'p',effort:'bogus'}).args.includes('model_reasoning_effort="xhigh"'),'an unknown effort falls back to the default');
 assert.ok(agentCommand({readOnly:false,cwd:'/root',dirs:['/a'],gitDirs:['/a/.git'],prompt:'t'}).args.includes('sandbox_workspace_write.writable_roots=["/a/.git"]'));
 assert.ok(!agentCommand({readOnly:true,cwd:'/root',gitDirs:['/a/.git'],prompt:'t'}).args.some(a=>a.includes('writable_roots')));
});
test('Cursor runs in print mode: read-only uses ask mode without force; writes stay sandboxed',async()=>{
 const {agentCommand}=await import('../lib/agent-runtime.js');
 const read=agentCommand({agent:'cursor',readOnly:true,cwd:'/w',model:'claude-opus-5.5',prompt:'task'});
 assert.deepEqual(read.args,['-p','--output-format','stream-json','--trust','--sandbox','enabled','--mode','ask','--model','claude-opus-5.5','--workspace','/w',`${NO_SLACK_MESSAGES}\n\ntask`]);assert.equal(read.input,'');
 const write=agentCommand({agent:'cursor',readOnly:false,cwd:'/w',prompt:'task'});
 assert.ok(write.args.includes('--force'));assert.ok(!write.args.includes('--mode'));assert.ok(!write.args.includes('--model'));assert.equal(write.args[write.args.indexOf('--sandbox')+1],'enabled');
});
test('agents run one per PR, up to three at once; runs without PRs hold the repository; read-only runs hold nothing',()=>{
 const server=readFileSync(new URL('../server.js',import.meta.url),'utf8'),app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
 assert.match(server,/const AGENT_LIMITS=\{min:1,max:50,default:10\};/);assert.match(server,/const maxAgents=\(\)=>effectivePoolCap\(store\.state\.settings,new Date\(\),AGENT_LIMITS\.default\);/);
 assert.match(app,/const maxAgents=\(\)=>\{const p=workerPool\(\);if\(p\.schedule\)return poolIsNight\(p\)\?p\.nightAgents:p\.dayAgents;return Number\.isInteger\(state\.settings\?\.maxAgents\)\?state\.settings\.maxAgents:10;\};/,'the UI reads the same Settings value, with the same default');
 assert.match(app,/data-change="maxAgents"/,'Settings sets it');assert.match(app,/max="50" step="1" data-change="maxAgents"/,'the shared Settings UI allows 50');assert.match(server,/n<AGENT_LIMITS\.min\|\|n>AGENT_LIMITS\.max/,'the server refuses a value outside 1 to 25');
 assert.match(server,/if\(!spec\.readOnly\)assertAgentSlot\(spec\.scope\.map\(p=>p\.repo\),specPRIds\.length===spec\.prs\.length\?specPRIds:\[\],spec\.issueTask\?spec\.issueUrls\|\|\[\]:\[\],spec\.issueTask\|\|'',rsiWorker\)/,'unresolved PRs fall back to a repository lock; issue work holds its issues');
 assert.match(server,/const clash=store\.state\.runs\.find\(r=>processes\.has\(r\.id\)&&!r\.readOnly&&\(r\.scope\|\|\[\]\)\.some\(s=>want\.has\(s\.toLowerCase\(\)\)\)&&runHolds\(r,prIds,issueUrls,issueTask\)\);/,'only running write runs hold work, by the shared rule');
 assert.match(app,/return runHolds\(r,prIds\|\|\[\],issueUrls\|\|\[\],issueTask\|\|''\);/,'the UI uses the same rule');
 assert.match(server,/assertAgentSlot\(\[pr\.repo\],\[pr\.id\]\);\n  const worker=runAgent\(/,'local PR runs recheck after the GitHub fetch');
 assert.match(server,/Parallel agents: other Milo agents may be working on other PRs/,'parallel PR agents are told to stay in their own worktrees');
 assert.doesNotMatch(server,/if \(processes\.size\) throw/,'no global one-agent lock remains');
});
test('full access drops the sandbox only for write runs the user opted into',async()=>{
 const {agentCommand}=await import('../lib/agent-runtime.js');
 const full=agentCommand({agent:'codex',readOnly:false,fullAccess:true,cwd:'/r',gitDirs:['/r/.git'],prompt:'p'}).args;
 assert.equal(full[full.indexOf('-s')+1],'danger-full-access');assert.ok(!full.join(' ').includes('writable_roots'));
 const boxed=agentCommand({agent:'codex',readOnly:false,cwd:'/r',gitDirs:['/r/.git'],prompt:'p'}).args;
 assert.equal(boxed[boxed.indexOf('-s')+1],'workspace-write');
 const read=agentCommand({agent:'codex',readOnly:true,fullAccess:true,cwd:'/r',prompt:'p'}).args;
 assert.ok(!read.includes('danger-full-access'),'read-only runs never lose their sandbox');
 const cursor=agentCommand({agent:'cursor',readOnly:false,fullAccess:true,cwd:'/w',prompt:'p'}).args;
 assert.equal(cursor[cursor.indexOf('--sandbox')+1],'disabled');
});
test('Cursor environment keeps only the allowlist plus the GitHub credential',async()=>{
 const {cursorEnv}=await import('../lib/agent-runtime.js');
 assert.deepEqual(cursorEnv({PATH:'/bin',HOME:'/h',GH_TOKEN:'t',AWS_SECRET_ACCESS_KEY:'x',OPENAI_API_KEY:'y'}),{PATH:'/bin',HOME:'/h',GH_TOKEN:'t'});
});
test('stream events normalize for Codex and Cursor',async()=>{
 const {agentEvent}=await import('../lib/agent-runtime.js');
 assert.deepEqual(agentEvent('cursor',{type:'system',subtype:'init',session_id:'s',model:'Claude Opus 5.5'}),{kind:'start',threadId:'s',model:'Claude Opus 5.5'});
 assert.deepEqual(agentEvent('cursor',{type:'assistant',message:{content:[{type:'text',text:'Hi'}]}}),{kind:'message',text:'Hi'});
 assert.match(agentEvent('cursor',{type:'tool_call',subtype:'completed',tool_call:{shellToolCall:{args:{command:'npm test'},result:{success:{stdout:'ok',exitCode:0}}}}}).text,/npm test\nok\nExit: 0/);
 assert.equal(agentEvent('cursor',{type:'tool_call',subtype:'completed',tool_call:{readToolCall:{args:{path:'a'}}}}),null);
 assert.equal(agentEvent('cursor',{type:'result',subtype:'success',is_error:false}),null);
 assert.deepEqual(agentEvent('cursor',{type:'result',subtype:'success',is_error:false,result:'Final'}),{kind:'final',text:'Final'});
 assert.equal(agentEvent('cursor',{type:'result',is_error:true,result:'Invalid model'}).kind,'error');
 assert.deepEqual(agentEvent('codex',{type:'item.completed',item:{type:'agent_message',text:'Done'}}),{kind:'message',text:'Done'});
 assert.equal(agentEvent('codex',{type:'thread.started',thread_id:'t'}).threadId,'t');
});
test('Cursor connection reports missing, signed out, and signed in with CLI models',async()=>{
 const {cursorConnection,parseCursorModels}=await import('../lib/agent-runtime.js');
 const missing=await cursorConnection(()=>{},async()=>{throw Error();});assert.equal(missing.state,'missing');assert.equal(missing.installed,false);assert.match(missing.installCommand,/cursor\.com\/install/);assert.equal(missing.modelSource,'fallback');
 const out=await cursorConnection(async()=>{throw {stdout:'Not logged in'};},async()=>({binary:'/bin/cursor-agent',env:{}}));assert.equal(out.state,'signed-out');assert.match(out.loginCommand,/cursor-agent' login$/);
 const seen=[];
 const ok=await cursorConnection(async(bin,args)=>{seen.push(args.join(' '));if(args[0]==='status')return {stdout:'\x1b[32m✓\x1b[0m Logged in as dev@example.com'};return {stdout:'Available models\n\nauto - Auto\nclaude-opus-5.5 - Claude Opus 5.5 (current)\ngpt-5.6 - GPT-5.6\n'};},async()=>({binary:'/bin/cursor-agent',env:{}}));
 assert.equal(ok.connected,true);assert.equal(ok.account,'dev@example.com');assert.equal(ok.modelSource,'cli');assert.deepEqual(seen,['status','models']);
 assert.deepEqual(ok.models.map(m=>m.id),['auto','claude-opus-5.5','gpt-5.6']);assert.equal(ok.models[1].label,'Claude Opus 5.5');assert.equal(ok.models[1].default,true);
 assert.deepEqual(parseCursorModels('No models'),[]);
 const fallback=await cursorConnection(async(bin,args)=>{if(args[0]==='status')return {stdout:'Logged in as a@b.co'};throw Error('unsupported');},async()=>({binary:'/c',env:{}}));assert.equal(fallback.modelSource,'fallback');assert.ok(fallback.models.length>1);
});
test('Cursor executable is found by name, preferring cursor-agent over agent',async()=>{
 const {cursorRuntime}=await import('../lib/agent-runtime.js');const dir=await mkdtemp(join(tmpdir(),'milo-cursor-'));
 try{for(const n of ['agent','cursor-agent']){await writeFile(join(dir,n),'#!/bin/sh\n');await chmod(join(dir,n),0o755);}assert.equal((await cursorRuntime({PATH:dir})).binary,join(dir,'cursor-agent'));
  await rm(join(dir,'cursor-agent'));assert.equal((await cursorRuntime({PATH:dir})).binary,join(dir,'agent'));}
 finally{await rm(dir,{recursive:true,force:true});}
});
test('timeout preserves the review blocker and distinguishes saved work from completion',async()=>{
 const {commandTimeoutMessage}=await import('../lib/agent-runtime.js');const message=commandTimeoutMessage({diagnostics:'collab spawn failed: no thread with id x; Rejected(command)',progress:[{stage:'checks',at:'2026-09-29T07:19:44Z'}]});assert.match(message,/reviewer could not start/);assert.match(message,/command was rejected/);assert.match(message,/publication are not verified/);
});

test('a Launch and a PR repair in one repository run side by side: each has its own worktree',async()=>{
 const {runHolds}=await import('../public/run-progress.js');
 const launch={issueTask:'implement',issueUrls:['u/13465']},repair={prIds:['pr13444']},project={command:'repair'};
 assert.equal(runHolds(launch,['pr13444']),false,'a Launch does not block a PR repair');
 assert.equal(runHolds(repair,[],['u/13470']),false,'a PR repair does not block a Launch');
 assert.equal(runHolds(launch,[],['u/13470']),false,'Launches on different issues run together');
 assert.equal(runHolds(launch,[],['u/13465']),true,'two Launches on one issue clash');
 assert.equal(runHolds(repair,['pr13444']),true,'one agent per PR');
 assert.equal(runHolds(repair,['pr1']),false);
 assert.equal(runHolds(project,['pr13444']),true,'a run scoped to no PR or issue holds the repository');
 assert.equal(runHolds(project,[],['u/1']),true);
 assert.equal(runHolds(launch),true,'a repository-wide action waits for every write run');
 assert.equal(runHolds({...launch,prIds:['pr13481']},['pr13481']),true,'a Launch carrying its PR on as a Goal holds that PR');
 const goal={action:'goal',prIds:['pr13444']},triage={issueTask:'discover'},research={issueTask:'assess',issueUrls:['u/13470']};
 assert.equal(runHolds(goal,[],[],'discover'),false,'a Goal on a PR does not block Triage');
 assert.equal(runHolds(goal,[],['u/13470'],'assess'),false,'a Goal on a PR does not block Research');
 assert.equal(runHolds(triage,['pr13444']),false,'Triage does not block a PR repair');
 assert.equal(runHolds(research,['pr13444']),false,'Research does not block a PR repair');
 assert.equal(runHolds(research,[],['u/13470']),true,'Research and a Launch on one issue clash');
 assert.equal(runHolds(triage,[],[],'discover'),true,'one Triage per repository at a time');
 assert.equal(runHolds(project,[],[],'discover'),true,'a repository-wide run still holds issue work');
});

test('adding a project does not read dropped issues, which need a scoped project',()=>{
 const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
 assert.match(server,/const dropped=spec\.issueTask==='discover'&&Object\.values\(store\.state\.droppedIssues/);
});

test('a Launch that published one PR carries it on as a Goal that may leave draft',()=>{
 const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
 assert.match(server,/if\(spec\.issueTask!=='implement'\|\|!spec\.publish\|\|run\.savedWork\)return null;/);
 assert.match(server,/if\(!launchOwnsPR\(run,pr,me\)\)continue;/,'an earlier PR the launch only named is not carried on');
 assert.match(server,/if\(own\.length!==1\)return null;/);
 assert.match(server,/markReady:spec\.scope\.every\(p=>p\.draftExitOptIn\)/);
 assert.match(server,/spec:launched\?\.spec\|\|spec,worker,once,fresh:launched\?null:fresh,refreshScoped:launched\?\.refresh\|\|refreshScoped/);
});

test('the PR a Launch opened keeps that Launch, so its timeline starts with the local work',async()=>{
 const {runCoversPR}=await import('../public/run-progress.js');
 const launch={issueTask:'implement',issueUrls:['u/13465'],scope:['NVIDIA/NemoClaw'],openedPRs:[13481],status:'completed'};
 assert.equal(runCoversPR(launch,{id:'a',number:13481,repo:'NVIDIA/NemoClaw',state:'OPEN'}),true);
 assert.equal(runCoversPR(launch,{id:'b',number:13481,repo:'other/repo',state:'OPEN'}),false,'same number in another repository');
 assert.equal(runCoversPR({...launch,status:'running'},{id:'c',number:13444,repo:'NVIDIA/NemoClaw',state:'OPEN'}),false,'a running Launch is not on every open PR');
 const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
 assert.match(app,/if\(r\.issueTask==='implement'\)return tlStages\(r,now\);/,'drawn by its stages on the PR timeline');
});

test('Settings sets one worktree folder for every project, not one project checkout',async()=>{
 const {readFileSync}=await import('node:fs');
 const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8'),server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
 assert.match(app,/Worktree folder<\/label>/);assert.doesNotMatch(app,/Local checkout\$\{p\?/,'no per-project checkout field in Settings');
 assert.match(app,/api\('\/api\/settings',\{worktreeRoot:data\.get\('worktreeRoot'\)/);
 assert.match(server,/store\.state\.settings\.worktreeRoot\|\|=worktreeBase\(\);/);
 assert.equal((server.match(/dataDir,worktrees:worktreeBase\(\),/g)||[]).length,3,'every checkout lookup clones under the worktree folder');
});

test('a Codex stream retry is progress, not the run error; a real error still is',()=>{
  assert.equal(agentEvent('codex',{type:'error',message:'Reconnecting... 1/5 (stream disconnected before completion: An error occurred)'}).kind,'retry');
  assert.equal(agentEvent('codex',{type:'error',message:'stream disconnected before completion'}).kind,'error');
  assert.equal(agentEvent('codex',{type:'turn.failed',error:{message:'Reconnecting... 5/5'}}).kind,'error');
});

test('Codex runs unattended under a managed policy that forbids approval "never": its own reviewer approves, on fresh and resumed rounds', async ()=>{
 const {githubAgentArgs,agentCommand,agentResumeCommand}=await import('../lib/agent-runtime.js');
 for(const args of [githubAgentArgs(false),githubAgentArgs(true),agentCommand({cwd:'/w',prompt:'p'}).args,agentResumeCommand({threadId:'t',cwd:'/w',prompt:'p'}).args]){
  const s=args.join(' ');
  assert.match(s,/approval_policy="on-request"/);assert.match(s,/approvals_reviewer="auto_review"/);assert.doesNotMatch(s,/approval_policy="never"/);
 }
});

test('testing can still use the previous Keychain service only when the new item is missing',async()=>{
 const {testSecrets,TEST_SECRETS}=await import('../lib/agent-runtime.js');
 const {BRAND}=await import('../lib/brand.js');
 const seen=[];
 const result=await testSecrets(async(_,args)=>{
  const service=args[2],key=args[4];
  seen.push([service,key]);
  if(service===BRAND.slug)throw Object.assign(new Error(),{code:key===TEST_SECRETS[0]?44:51});
  return {stdout:'existing'};
 });
 assert.deepEqual(result,{[TEST_SECRETS[0]]:'existing'});
 assert.deepEqual(seen,[[BRAND.slug,TEST_SECRETS[0]],[BRAND.former.at(-1).slug,TEST_SECRETS[0]],[BRAND.slug,TEST_SECRETS[1]]]);
});

test('inference keys come from the Keychain only for a testing run and never leak into arguments or output',async()=>{
 const {testSecrets,TEST_SECRETS,githubAgentArgs,cleanDiagnostic}=await import('../lib/agent-runtime.js');
 const seen=[];const got=await testSecrets(async(bin,args)=>{seen.push([bin,...args].join(' '));if(args.includes('NVIDIA_API_KEY'))throw Error('not found');return {stdout:'nvapi-abc123\n'};});
 assert.deepEqual(got,{NVIDIA_INFERENCE_API_KEY:'nvapi-abc123'});
 assert.ok(seen.every(c=>c.startsWith('security find-generic-password -s milo -a ')&&c.endsWith(' -w')));
 const args=githubAgentArgs(false).join(' ');for(const k of TEST_SECRETS)assert.ok(args.includes(`"${k}"`),k);
 assert.ok(!args.includes('nvapi-abc123'));assert.equal(cleanDiagnostic('key nvapi-abc123 used'),'key [redacted] used');
 const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
 assert.match(server,/const keys=run\.intent==='testing'\?await testSecrets\(exec,\{source:testKeySource\(store\.state\.settings\)\}\):\{\}/);
 assert.match(server,/let secrets=keys,keysNote='';[\s\S]{0,1200}const r=await agentRuntime\(agent,exec,secrets,\{localOnly:automaticFix\}\)/);
 const rt=readFileSync(new URL('../lib/agent-runtime.js',import.meta.url),'utf8');
 assert.match(rt,/for\(const k of \[\.\.\.TEST_SECRETS,\.\.\.PROXY_ENV\]\)delete env\[k\];/,'other runs get no key even when Milo has one');
});

test('where there is no Keychain, or Settings says so, testing keys come from the environment Milo started with',async()=>{
 const {testSecrets,testKeySource}=await import('../lib/agent-runtime.js');
 assert.equal(testKeySource({},'darwin'),'keychain');assert.equal(testKeySource({},'linux'),'environment');
 assert.equal(testKeySource({testKeys:'environment'},'darwin'),'environment');assert.equal(testKeySource({testKeys:'bogus'},'linux'),'environment');
 const calls=[];const got=await testSecrets(async()=>{calls.push(1);return {stdout:'x'};},{source:'environment',env:{NVIDIA_API_KEY:'nvapi-env',OTHER:'y'}});
 assert.deepEqual(got,{NVIDIA_API_KEY:'nvapi-env'});assert.equal(calls.length,0,'the environment source never runs security');
});

test('asking Cursor again reads the Run Everything setting from Cursor itself, with the flags write runs use',async()=>{
 const {cursorWriteProbe}=await import('../lib/agent-runtime.js');
 const rt=async()=>({binary:'/bin/cursor-agent',env:{}}),calls=[];
 const refuse=async(bin,args)=>{calls.push(args);const e=new Error('Command failed');e.stderr="Error: Your team administrator has disabled the 'Run Everything' option.";throw e;};
 assert.deepEqual(await cursorWriteProbe(refuse,rt),{blocked:true});
 assert.ok(calls[0].includes('--force')&&calls[0].includes('--sandbox')&&calls[0][calls[0].indexOf('--sandbox')+1]==='enabled','it asks the way a write run does, sandboxed');
 assert.deepEqual(await cursorWriteProbe(async()=>({stdout:'OK\n',stderr:''}),rt),{blocked:false});
 const other=await cursorWriteProbe(async()=>{const e=new Error('x');e.stderr='network down';throw e;},rt);
 assert.equal(other.blocked,null,'any other failure leaves the setting unknown, not cleared');assert.match(other.message,/network down/);
 assert.equal((await cursorWriteProbe(refuse,async()=>{throw new Error('Cursor CLI could not be found.');})).blocked,null);
});

test('the log header names the access each agent was really started with',()=>{
 const access=(agent,o)=>agentInfo({agent,label:agentLabels[agent],args:agentCommand({agent,cwd:'/w',prompt:'p',...o}).args}).access;
 assert.match(access('codex',{readOnly:true}),/^Read only/);
 assert.match(access('codex',{readOnly:false}),/workspace-write/);
 assert.match(access('codex',{readOnly:false,fullAccess:true}),/^Full access/);
 assert.match(access('codex',{readOnly:true,fullAccess:true}),/^Read only/,'full access never reaches a read-only run');
 assert.match(access('cursor',{readOnly:true}),/^Read only/);
 assert.match(access('cursor',{readOnly:false}),/^Grok Build sandbox: edits/);
 configureCursor({runEverything:()=>false});
 try{assert.match(access('cursor',{readOnly:false,fullAccess:true}),/Run Everything is off/);}finally{configureCursor({runEverything:()=>true});}
 const info=agentInfo({agent:'codex',label:'Codex',args:[],version:'codex-cli 1.2.3',signIn:'ChatGPT account',model:'gpt-5.5',effort:'xhigh'});
 assert.deepEqual(Object.keys(info),['agent','name','version','signIn','model','effort','access']);
});

test('the GitHub check retries a dropped connection with backoff and gives up at once when gh is signed out',async()=>{
 const waits=[];let calls=0;
 const flaky=async(bin,args)=>{calls++;if(calls<2)throw Object.assign(Error('Command failed: gh api user'),{stderr:'dial tcp: ECONNRESET'});return {stdout:args[0]==='auth'?'tok\n':'me\n'};};
 const r=await githubAgentRuntime({env:{}},flaky,{sleep:async ms=>{waits.push(ms);}});
 assert.equal(r.env.GH_TOKEN,'tok');assert.deepEqual(waits,[3000]);
 waits.length=0;calls=0;
 await assert.rejects(githubAgentRuntime({env:{}},async()=>{calls++;throw Object.assign(Error('x'),{stderr:'connect ETIMEDOUT'});},{sleep:async ms=>{waits.push(ms);}}),/after 3 tries \(timed out\)\. Milo retries the run on its own\./);
 assert.deepEqual(waits,[3000,10000]);assert.equal(calls,3);
 calls=0;
 await assert.rejects(githubAgentRuntime({env:{}},async()=>{calls++;return {stdout:''};},{sleep:async()=>{throw Error('no wait when signed out');}}),/gh is not signed in/);
 assert.equal(calls,1);
});

test('Claude Code runs in print mode within NVIDIA managed rules: read-only is sandboxed with no edit tools, writes accept edits and Bash',async()=>{
 const {claudeConnection,claudeEnv,PROVIDER_AGENTS}=await import('../lib/agent-runtime.js');
 const {turnUsage}=await import('../lib/budget.js');
 const dir='/var',read=agentCommand({agent:'claude',readOnly:true,cwd:dir,dirs:[dir],readDir:'/tmp',model:'claude-sonnet-5-5',effort:'medium',prompt:'P'});
 assert.equal(read.input,'P');assert.equal(read.cwd,'/private/tmp');
 for(const a of ['-p','--verbose','--model','claude-sonnet-5-5','--effort','medium','dontAsk','Edit','Write'])assert.ok(read.args.includes(a),a);
 assert.equal(read.args[read.args.indexOf('--output-format')+1],'stream-json');
 const box=JSON.parse(read.args[read.args.indexOf('--settings')+1]).sandbox;
 assert.equal(box.enabled,true);assert.equal(box.enableWeakerNetworkIsolation,true,'gh verifies TLS through trustd');
 assert.ok(!read.args.includes('bypassPermissions')&&!read.args.includes('--dangerously-skip-permissions'));
 assert.equal(read.args[read.args.indexOf('--append-system-prompt')+1],NO_SLACK_MESSAGES);
 const write=agentCommand({agent:'claude',readOnly:false,cwd:dir,dirs:[dir],model:'claude-opus-5-5',effort:'xhigh',prompt:'W'});
 assert.equal(write.args[write.args.indexOf('--permission-mode')+1],'acceptEdits');
 assert.equal(write.args[write.args.indexOf('--allowedTools')+1],'Bash');
 assert.equal(write.args[write.args.indexOf('--effort')+1],'xhigh');
 assert.ok(!write.args.includes('--settings'));
 const resumed=agentResumeCommand({agent:'claude',threadId:'sess',cwd:dir,model:'claude-opus-5-5',effort:'xhigh',prompt:'R'});
 assert.deepEqual(resumed.args.slice(-2),['--resume','sess']);assert.equal(resumed.input,'R');
 assert.match(agentAccess('claude',read.args,true),/^Read only/);assert.match(agentAccess('claude',write.args),/NVIDIA's managed rules/);
 assert.equal(agentLabels.claude,'Claude Code');assert.equal(agentLabels.cursor,'Grok Build');assert.equal(PROVIDER_AGENTS.anthropic,'claude');
 assert.deepEqual(agentEvent('claude',{type:'system',subtype:'init',session_id:'s',model:'claude-opus-5-5'}),{kind:'start',threadId:'s',model:'claude-opus-5-5'});
 assert.deepEqual(agentEvent('claude',{type:'assistant',message:{content:[{type:'text',text:'Hi'}]}}),{kind:'message',text:'Hi'});
 assert.deepEqual(agentEvent('claude',{type:'assistant',message:{content:[{type:'tool_use',name:'Bash',input:{command:'git status'}}]}}),{kind:'command',text:'git status'});
 assert.deepEqual(agentEvent('claude',{type:'user',message:{content:[{type:'tool_result',is_error:true,content:'denied'}]}}),{kind:'command',text:'Failed: denied'});
 assert.deepEqual(agentEvent('claude',{type:'result',subtype:'success',result:'Done'}),{kind:'final',text:'Done'});
 assert.equal(agentEvent('claude',{type:'result',subtype:'error_max_turns',is_error:true,result:'x'}).kind,'error');
 assert.deepEqual(turnUsage('claude',{type:'result',usage:{input_tokens:2,cache_read_input_tokens:10,cache_creation_input_tokens:5,output_tokens:4}}),{input:17,cached:10,output:4});
 assert.equal(turnUsage('claude',{type:'assistant',message:{usage:{input_tokens:2}}}),null);
 assert.deepEqual(Object.keys(claudeEnv({PATH:'/bin',HOME:'/h',OPENAI_API_KEY:'k',CURSOR_API_KEY:'c'})).sort(),['HOME','PATH']);
 const runtime=async()=>({binary:'/bin/claude',env:{PATH:'/bin'}});
 const ok=await claudeConnection(async()=>({stdout:JSON.stringify({loggedIn:true,authMethod:'claude.ai',email:'me@example.com',orgName:'Org'})}),runtime);
 assert.equal(ok.connected,true);assert.equal(ok.account,'me@example.com');assert.equal(ok.method,'Org');
 const out=await claudeConnection(async()=>{throw Object.assign(new Error('x'),{stdout:JSON.stringify({loggedIn:false})});},runtime);
 assert.equal(out.state,'signed-out');assert.match(out.loginCommand,/auth login$/);
 assert.equal((await claudeConnection(async()=>({stdout:''}),async()=>{throw new Error('none');})).state,'missing');
});

test('GitHub login guidance on a network error does not imply sign-out',async()=>{
 let attempts=0;
 const exec=async(_bin,args)=>{
  if(++attempts===1)throw Error('ETIMEDOUT for request 4012. Run gh auth login.');
  return {stdout:args[0]==='auth'?'token':'login'};
 };
 assert.equal((await githubAgentRuntime({env:{}},exec,{sleep:async()=>{}})).env.GH_TOKEN,'token');
 assert.equal(attempts,3);
});

test('self-improvement uses Codex only when it is signed in, otherwise the chosen agent',async()=>{
 const {rsiAgent}=await import('../lib/agent-runtime.js');
 assert.equal(await rsiAgent(async()=>({connected:true})),'codex');
 assert.equal(await rsiAgent(async()=>({connected:false})),undefined);
 assert.equal(await rsiAgent(async()=>{throw new Error('missing');}),undefined);
 const src=(await import('node:fs')).readFileSync(new URL('../server.js',import.meta.url),'utf8');
 assert.ok(!/command:'learn'[^}]*agent:'codex'/.test(src),'no learn run is pinned to Codex');
});
