// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {mkdtemp,mkdir,realpath,rm,symlink} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {activeThreadWriter,missingAgentSession,transientAgentError,AGENT_RETRY_MINUTES} from '../lib/agent-runtime.js';
import {savedHandover} from '../lib/resume-request.js';

test('a launch resumed after a restart keeps the PR description and commit message the user handed over',()=>{
  assert.deepEqual(savedHandover({userPRBody:'My words.'}),{prBody:'My words.'});
  assert.deepEqual(savedHandover({userCommitMessage:'fix: x',commitIssueUrl:'u',commitPath:'p',commitOverride:true}),{commitMessage:'fix: x',commitIssueUrl:'u',commitPath:'p',commitOverride:true});
  assert.deepEqual(savedHandover({commitIssueUrl:'u'}),{},'commit targeting means nothing without the message');
  assert.deepEqual(savedHandover({}),{});
});

test('a model service outage is worth another try; a failure of the work is not', () => {
  assert.equal(transientAgentError('Selected model is at capacity. Please try a different model.'),true);
  for(const t of ['Overloaded','429 Too Many Requests','HTTP 503 Service Unavailable','stream disconnected before completion','read ECONNRESET','RetriableError: Connection stalled repeatedly'])assert.equal(transientAgentError(t),true,t);
  for(const t of ['Run timed out after 60 minutes.','The agent did not return a decision.','HTTP 403 listing repository runners',''])assert.equal(transientAgentError(t),false,t);
  assert.ok(AGENT_RETRY_MINUTES.reduce((a,b)=>a+b,0)>=90,'tries span well over an hour');
});

test('a model interruption resumes write turns and retains the original read-only profile for read turns', () => {
  const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
  assert.match(server,/if\(code===0\|\|run\.screenEnough\|\|run\.status==='stopped'\|\|shuttingDown\|\|!transientAgentError\(why\)\|\|n>=AGENT_RETRY_MINUTES\.length\)return code;/);
  assert.match(server,/if\(run\.threadId\)c=spec\.readOnly\?command\(`[\s\S]*?\):agentResumeCommand\(/);
});

test('every non-error carry-on reason gets its own direction instead of an empty "ended on an error"', () => {
  const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
  const reasons=server.match(/last\.status === 'failed' \|\| (atDraft[^)]*)\)/)[1].split(' || ');
  assert.ok(reasons.includes('atReview')&&reasons.includes('atTooling'));
  for(const r of reasons)assert.match(server,new RegExp('\\b'+r+" \\? [`']"),r);
});

test('a Goal or Launch that ended on an error is carried on by Milo, a few times a day at most', () => {
  const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
  assert.match(server,/const CARRY_MAX = 3, CARRY_DAY = 864e5;/);
  assert.match(server,/if \(!atSaved && !atHost && !atPaths && !atPreparation && !atGate && !atDependency && !atLaunch && \(!last \|\| !\(last\.status === 'failed' \|\| atDraft \|\| atCap \|\| atBudget \|\| atSandbox \|\| atTooling \|\| atReview \|\| atRabbit\) \|\| last\.carriedOn \|\| last\.resumeGoal/,'an error, a draft stop or the round limit, once per run');
  assert.match(server,/const atCap = last\?\.goal\?\.end\?\.kind === 'cap';/,'a Goal that used all its rounds carries on');
  assert.match(server,/atCap \? `The previous Repair on this PR used all its rounds without finishing\./,'and the new Goal is told where the last one stopped');
  assert.match(server,/const sandboxBlocked = r => r\?\.goal\?\.end\?\.kind === 'blocked' && SANDBOX_BLOCK\.test[\s\S]*const atSandbox = sandboxBlocked\(last\)/,'a Goal blocked by milo\'s sandbox carries on');
  assert.match(server,/atSandbox \? `The previous Repair could not write the PR worktree's git metadata/,'and is told its repair is still uncommitted');
  assert.match(server,/!dirs\.some\(x=>w===x\|\|w\.startsWith\(x\+'\/'\)\)/,'a worktree inside a writable checkout is not listed as its own root');
  assert.match(server,/const atDraft = last\?\.goal\?\.end\?\.kind === 'draft' && pr\.isDraft && exits && last\.permissions\?\.publish;/,'a Goal that stopped at draft carries on once the project lets Milo take the PR out');
  assert.match(server,/setInterval\(\(\) => \{ void carryOnGoals\(\); \}, 120000\)/);
});

test('a green draft in a project that lets Milo leave draft is promoted by Milo after a live gate check', () => {
  const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
  assert.match(server,/const autoDraftExit = \(pr, me\) => Boolean\(pr\.state === 'OPEN' && pr\.isDraft && !pr\.watch && !pr\.snooze && prProject\(pr\)\?\.draftExitOptIn/,'only open drafts of opted-in projects, never watched or snoozed ones');
  assert.match(server,/if \(!before\.readiness\.canMarkReady\) \{ latest\.draftExitTried = /,'gates read live on GitHub decide, and a blocked draft is not retried every pass');
  assert.match(server,/await gh\(\['pr', 'ready', String\(pr\.number\), '-R', pr\.repo\]\);/);
  assert.match(server,/setInterval\(\(\) => \{ void promoteGreenDrafts\(\); \}, 120000\)/);
});

test('an E2E setup failure says what to do in one short sentence', () => {
  const src=readFileSync(new URL('../public/pr-status.js',import.meta.url),'utf8');
  assert.match(src,/label:'E2E setup failed',detail:'Its setup failed before its tests started; rerun it or fix the setup\.'/);
});

test('capacity recovery executes the saved-session retry and reconciles completed publication',async()=>{
 const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
 const body='const allowRouting=false;\n'+server.slice(server.indexOf('   const once=async(c,label)=>{'),server.indexOf('   const turn=async(c,label)=>{'));
 const {agentResumeCommand}=await import('../lib/agent-runtime.js');const {providerRefusal}=await import('../lib/provider-refusal.js');
 for(const agent of ['codex','cursor']){
  const run={threadId:'published-session',status:'running'},calls=[];
  let clock=0;
  const turn=async c=>{calls.push(c);if(calls.length===1){run.error='Selected model is at capacity.';return 1;}return 0;};
  // Execute the server's retry closure, advancing its wait without wall-clock delay.
  const once=new Function('turn','run','shuttingDown','transientAgentError','AGENT_RETRY_MINUTES','addProgress','worker','store','broadcast','Date','setTimeout','agentResumeCommand','spec','dirs','root','saved','homes','gitDirs','pendingNotes','steerResume','cursorHome','outs','providerRefusal','activeThreadWriter','automaticRSI',body+'return once;')(
   turn,run,false,transientAgentError,[1],()=>{},{agent,label:agent},{save(){}},()=>{},class extends Date{static now(){return clock;}},cb=>{clock+=60000;cb();},agentResumeCommand,{},[],'/p',[],[],[],()=>[],()=>'','/p',[],providerRefusal,activeThreadWriter,false);
  assert.equal(await once({args:['first'],input:'initial'},'start'),0);
  assert.equal(calls.length,2);
  assert.ok(calls[1].args.includes('published-session'));
  const prompt=agent==='codex'?calls[1].input:calls[1].args.at(-1);
  assert.match(prompt,/git status, the PR head, what already ran and was pushed/);
  assert.match(prompt,/do not repeat a step that already completed/);
  assert.equal(run.error,undefined);
  if(agent==='codex'){
   calls.length=0;
   run.diagnostics='Error: thread/resume failed: thread published-session already has an active writer';
   assert.equal(missingAgentSession(run.diagnostics),false);
   const original={args:['exec','resume','published-session'],input:'Complete the original repair'};
   assert.equal(await once(original,'resume'),0);
   assert.deepEqual(calls,[original,original]);
  }
 }
});

test('active commands refresh the idle clock but never extend the hard turn limit',async()=>{
  const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
  const {TURN_IDLE_MS,TURN_MAX_MS,turnTimeout,commandTimeoutMessage}=await import('../lib/agent-runtime.js');
  assert.equal(TURN_IDLE_MS,3600000);assert.equal(TURN_MAX_MS,4*3600000);
  assert.doesNotMatch(server,/child\.kill\('SIGTERM'\);\},60\*60000\);/,'no fixed one-hour turn');
  assert.match(server,/const timeout=turnTimeout\(\{now:Date\.now\(\),began,lastActivity:.*validation\}\)/);
  const hour=TURN_IDLE_MS;
  const expiry=(now,lastActivity,lastBuild=0)=>turnTimeout({now,began:0,lastActivity,validation:{lastBuild}});
  assert.equal(expiry(hour,0),'idle');
  assert.equal(expiry(2*hour,0,2*hour),null);
  assert.equal(expiry(3*hour,0,2*hour),'idle');
  assert.equal(expiry(4*hour,4*hour,4*hour),'max');
  // A reconnect notice is not work: it never refreshes the silence timer, and a reconnect that brings nothing back
  // restarts the turn as a model error, which Milo retries on the same conversation.
  const {RECONNECT_STALL_MS,transientAgentError,cleanDiagnostic}=await import('../lib/agent-runtime.js');
  assert.equal(RECONNECT_STALL_MS,10*60000);
  assert.match(server,/if\(e\?\.kind==='retry'\)\{reconnectAt\|\|=Date\.now\(\);run\.reconnectNotice=e\.text;\}else\{reconnectAt=0;run\.lastActivityAt=new Date\(\)\.toISOString\(\);\}/);
  assert.match(server,/if\(reconnectAt&&Date\.now\(\)-Math\.max\(reconnectAt,validation\.lastBuild\)>RECONNECT_STALL_MS\)\{clearInterval\(timer\);run\.error=/);
  assert.ok(transientAgentError(`${cleanDiagnostic('Reconnecting... 2/5 (stream disconnected before completion: Transport error)')}. No reply came for 10 minutes after it.`));
  assert.match(commandTimeoutMessage({timedOut:'idle'}),/^The agent was silent for 60 minutes, so Milo stopped it\./);
  assert.match(commandTimeoutMessage({timedOut:'max'}),/^The agent turn ran for 4 hours, so Milo stopped it\./);
});

test('a launch cut off by the turn limit, a restart or an outage resumes in its own conversation, unless a later run took its issues',()=>{
  const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
  const fn=server.slice(server.indexOf('async function carryOnLaunches'),server.indexOf('async function carryOnGoals'));
  assert.match(fn,/\['failed', 'interrupted'\]\.includes\(r\.status\)/,'a launch the user stopped stays stopped');
  assert.match(fn,/!r\.abandonedAt && !r\.carriedOn/);
  assert.match(fn,/launchResumes\(r\) <= LAUNCH_RESUMES/);
  assert.match(fn,/String\(x\.startedAt\) > String\(r\.startedAt\)/,'a later launch of the same issue took it over');
  assert.match(fn,/startCommand\(\{ command: 'launch', target, resumeRunId: r\.id, resumeConversation: Boolean\(r\.threadId\), \.\.\.savedHandover\(r\) \},null,\{validationPath\}\)/,'a launch cut off before its agent started begins its issues again');
  assert.doesNotMatch(fn,/r\.threadId && r\.agent/,'a launch with no agent conversation yet is still carried on');
  assert.match(server,/const LAUNCH_RESUMES = 2, LAUNCH_WINDOW = 3 \* CARRY_DAY;/);
  assert.match(fn,/< LAUNCH_WINDOW\)\)/,'busy slots for a day do not drop a cut-off launch');
  assert.match(server,/setInterval\(\(\) => \{ void carryOnLaunches\(\); \}, 120000\)/);
});

test('a launch that opened several PRs gives each its own Goal once it ends, not none',()=>{
  const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
  assert.match(server,/if\(own\.length>1\)\{run\.prIds=\[\.\.\.new Set\(\[\.\.\.\(run\.prIds\|\|\[\]\),\.\.\.own\.map\(p=>p\.id\)\]\)\];run\.launchGoals=true;\}/);
  assert.match(server,/const atLaunch = last\?\.action === 'launch' && last\.launchGoals && last\.status === 'completed' && !\(last\.carriedPRs \|\| \[\]\)\.includes\(pr\.id\)/);
  assert.match(server,/if \(atLaunch\) last\.carriedPRs = \[\.\.\.\(last\.carriedPRs \|\| \[\]\), pr\.id\]; else last\.carriedOn=true;/,'one PR carried on does not stop the others');
});

test('trimming a long run keeps where its turns started and paused, and a Goal\'s lost rounds come back from its log',async()=>{
  const {trimProgress,addProgress}=await import('../public/run-progress.js');
  const run={progress:[{text:'Round 2 of 12: resumed Codex in the same conversation.',at:'1'},{text:'The agent is paused; Milo checks GitHub',at:'2'},...Array.from({length:300},(_,i)=>({text:`step ${i}`,at:String(3+i)}))]};
  addProgress(run,'repair','one more');
  assert.equal(run.progress.length,250);
  assert.match(run.progress[0].text,/^Round 2 of 12: resumed/);assert.match(run.progress[1].text,/agent is paused/);
  const {goalTurns}=await import('../lib/run-log.js');
  const log='[2026-10-28T07:49:47Z] prompt\nMILO USER: placeholders\n\n[2026-10-28T08:40:00Z] message\nPushed 7235d6d.\n\n[2026-10-28T08:41:00Z] command\ngit status\n\n[2026-10-28T09:44:53Z] prompt\nMILO GOAL, round 2 of 12. Same PR.\n\n[2026-10-28T09:44:54Z] prompt\nSTAGE GUIDANCE v1\n\n[2026-10-28T10:10:00Z] message\nDone.\n\n[2026-10-28T10:17:50Z] prompt\nMILO GOAL, round 3 of 12. Same PR.\n';
  const log2=log+'CI and review results since your last round:\n- Checks that failed on 8c915f1: lint (https://x/1); Advisor after CI: 2 blocking findings (docs);\n- Comment from @coderabbitai[bot] on a.ts:3: x\n\n[2026-10-28T10:30:00Z] prompt\nMILO GOAL, round 3 of 12. Same PR.\nMilo reviewed your commit 02e4d5b on this machine.\n- a.ts:180 (rules.md): wrong\n';
  assert.deepEqual(goalTurns(log2),[{round:2,max:12,at:'2026-10-28T09:44:53Z',pausedAt:'2026-10-28T08:40:00Z',prev:undefined,asks:[]},{round:3,max:12,at:'2026-10-28T10:17:50Z',pausedAt:'2026-10-28T10:10:00Z',prev:2,asks:['CI: lint','PR Advisor: 2 blocking findings (docs)','CodeRabbit: 1 comment']},{round:3,max:12,at:'2026-10-28T10:30:00Z',pausedAt:null,prev:3,asks:['local review: 1 finding']}],'a second prompt of the same round is the local review sending the fix back, not a new round');
  const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
  assert.match(server,/text: `Round \$\{t\.round\} of \$\{t\.max\}: \$\{t\.round === t\.prev \? 'Codex fixes what the local review found, before anything is pushed' : 'resumed'\} \(restored from the agent log\)\.\$\{t\.asks\.length \? ` Fixing: \$\{t\.asks\.join\('; '\)\}\.` : ''\}`/);
  assert.match(server,/text: 'The agent is paused \(restored from the agent log\)\.'/);
});

test('an unstarted launch waits for verified GitHub access, then resumes once with the original issue',async()=>{
 const {launchResumes}=await import('../lib/launch-handoff.js');
 const source=readFileSync(new URL('../server.js',import.meta.url),'utf8');
 const block=source.slice(source.indexOf('const LAUNCH_RESUMES ='),source.indexOf('setInterval(() => { void carryOnLaunches();'));
 const run={id:'before',agent:'codex',issueTask:'implement',issueUrls:['https://github.com/o/r/issues/23453'],scope:['o/r'],permissions:{publish:true},status:'failed',startedAt:new Date().toISOString(),error:'GitHub connection failed: gh is not signed in. Sign in to GitHub in Settings, then retry.'};
 const state={settings:{},prs:[],runs:[run],projects:[{id:'o--r',repo:'o/r'}]};
 const calls=[],child={};let connected=false,full=true;
 const deps={enabled:()=>true,store:{state,save(){}},shuttingDown:false,devDraining:()=>false,CARRY_DAY:864e5,goalTurn:()=>false,launchResumes,transientAgentError,githubSetupFailure:r=>/^GitHub connection failed/.test(r.error),linkedIssues:p=>p.links,
  githubAgentRuntime:async()=>{if(!connected)throw Error('auth');},exec:null,projectAutomationHeld:()=>false,processes:new Map(),savedHandover,
  startCommand:async data=>{if(full)throw Object.assign(Error('No capacity'),{busy:true});calls.push(data);return child;},broadcast(){},event(){},cleanDiagnostic:x=>x};
 const tick=new Function(...Object.keys(deps),block+'return carryOnLaunches;')(...Object.values(deps));
 await tick();assert.match(run.launchRetry.reason,/GitHub/);assert.equal(calls.length,0);
 connected=true;
 state.settings.projectStorage={'o/r':{location:'external'}};
 state.runs.push({status:'running',scope:['o/r'],issueTask:'implement',issueUrls:['other']});
 await tick();assert.match(run.launchRetry.reason,/current project build/);assert.equal(calls.length,0);
 state.runs.pop();state.settings={};
 await tick();assert.equal(run.launchRetry.reason,'No capacity');
 full=false;await tick();await tick();
 assert.deepEqual(calls,[{command:'launch',target:'o--r',resumeRunId:'before',resumeConversation:false}]);
 assert.equal(child.autoResumes,1);assert.equal(run.launchRetry,undefined);
 for(const patch of [{status:'stopped'},{autoResumes:2},{abandonedAt:'now'},{openedPRs:[9]},{permissions:{publish:false}}]){
  state.runs=[{...run,carriedOn:false,...patch}];await tick();
 }
 state.runs=[{...run,carriedOn:false}];state.prs=[{repo:'o/r',state:'OPEN',links:[{url:run.issueUrls[0]}]}];await tick();
 state.prs=[];state.runs=[{...run,carriedOn:false},{...run,startedAt:new Date(Date.now()+1000).toISOString()}];await tick();
 assert.equal(calls.length,1);
});

test('a zero-exit launch with a saved validation timeout recovers once, after the same checkout is verified',async t=>{
 const base=await realpath(await mkdtemp(join(tmpdir(),'ws-validation-')));
 t.after(()=>rm(base,{recursive:true,force:true}));
 const home=join(base,'o','r'),primary=join(home,'issue-23453'),retry=primary+'-3';
 for(const path of [primary,retry,primary+'-2',primary+'0',primary+'-before'])await mkdir(join(path,'.git'),{recursive:true});
 await symlink(primary,primary+'-4');
 const {recordLaunchBlock,validationHead,launchResumes}=await import('../lib/launch-handoff.js');
 const source=readFileSync(new URL('../server.js',import.meta.url),'utf8');
 const block=source.slice(source.indexOf('const LAUNCH_RESUMES ='),source.indexOf('setInterval(() => { void carryOnLaunches();'));
 const url='https://github.com/o/r/issues/23453',head='0577bc82'.repeat(5);
 const issue={url,number:23453,status:'blocked',prior:[{number:7,state:'merged'}],reason:'The workspace regression and lint each exceeded their 30-minute limit during dependency preparation. Signed commit '+head+' is preserved in /untrusted/path.'};
 const launch={id:'first',scope:['o/r'],agent:'codex',issueTask:'implement',issueUrls:[url],permissions:{publish:true},threadId:'thread',autoResumes:1,startedAt:new Date().toISOString(),status:'completed',issueShortlist:{issues:[issue]}};
 const run={...launch,savedWork:{commit:head}};
 assert.ok(recordLaunchBlock(run));assert.equal(run.status,'blocked');assert.equal(run.validationCommit,head);assert.equal(run.savedWork,undefined);
 const state={settings:{},prs:[],runs:[run],projects:[{id:'o--r',repo:'o/r'}]};
 const calls=[],child={};let actual='1'.repeat(40),capacity=0;
 const deps={enabled:()=>true,store:{state,save(){}},shuttingDown:false,devDraining:()=>false,CARRY_DAY:864e5,goalTurn:()=>false,launchResumes,transientAgentError,githubSetupFailure:()=>false,linkedIssues:p=>p.links,
  validationHead,workerCount:()=>0,maxAgents:()=>capacity,worktreeBase:()=>base,exec:async(cmd,args)=>{
   const path=args[1];
   if(args[2]==='remote')return {stdout:path===primary+'-2'?'https://github.com/foreign/r':'https://github.com/o/r.git'};
   return {stdout:'\n'+(path===primary?'2'.repeat(40):path===retry?actual:head)+'\n'};
  },projectAutomationHeld:()=>false,processes:new Map(),savedHandover,
  startCommand:async(data,_,options)=>{assert.equal(options.validationPath,retry);calls.push(data);return child;},broadcast(){},event(){},cleanDiagnostic:x=>x};
 const tick=new Function(...Object.keys(deps),block+'return carryOnLaunches;')(...Object.values(deps));
 await tick();assert.equal(run.launchRetry.reason,'Waiting for a worker');assert.equal(calls.length,0);
 assert.equal(await validationHead({...run,validationCommit:'2'.repeat(40)},state.projects[0],base,deps.exec),primary);
 const blocked=reason=>{
  const result={...launch,status:'blocked',issueShortlist:{issues:[{...issue,reason}]}};
  recordLaunchBlock(result);return result;
 };
 assert.equal(blocked('Validation timed out. Signed candidate '+head+' preserved.').validationCommit,head);
 assert.equal(blocked('make validate reached the 30-minute limit. Signed commit '+head+'. The maintainer requested publication before December 29.').validationCommit,head);
 const reason='Required tests timed out. The patch is staged in tree '+head+'.';
 assert.equal(blocked(reason+' Maintainer approval required.').validationTree,undefined);
 const staged=blocked(reason);
 assert.equal(staged.validationTree,head);assert.equal(staged.validationCommit,undefined);
 let matches=false;
 const checkIndex=async(cmd,args)=>{
  if(args[2]==='cat-file')return {stdout:'tree'};
  if(args[2]==='diff-index'){
   assert.deepEqual(args.slice(3),['--cached','--quiet',head,'--']);
   if(!matches||args[1]!==retry)throw Error('different index');
   return {stdout:''};
  }
  return deps.exec(cmd,args);
 };
 assert.equal(await validationHead(staged,state.projects[0],base,checkIndex),false);
 matches=true;
 assert.equal(await validationHead(staged,state.projects[0],base,checkIndex),retry);
 capacity=1;
 state.settings.projectStorage={'o/r':{location:'external'}};
 state.runs.push({status:'running',scope:['o/r'],issueTask:'implement',issueUrls:[url+'1']});
 await tick();assert.match(run.launchRetry.reason,/current project build/);assert.equal(calls.length,0);
 state.settings.projectStorage={};
 state.runs.at(-1).validationRecovery=true;
 await tick();assert.match(run.launchRetry.reason,/current project build/);assert.equal(calls.length,0);
 state.settings.projectPriorities={'o--r':'hot'};
 state.storageMoves={'o/r':{phase:'queued'}};
 await tick();assert.match(run.launchRetry.reason,/storage/);assert.equal(calls.length,0);
 state.storageMoves['o/r'].phase='completed';
 await tick();assert.match(run.launchRetry.reason,/verify/);assert.equal(calls.length,0);
 actual=head;state.prs=[{repo:'o/r',state:'OPEN',links:[{url}]}];await tick();assert.equal(calls.length,0);
 state.prs=[];await Promise.all([tick(),tick()]);await tick();
 assert.deepEqual(calls,[{command:'launch',target:'o--r',resumeRunId:'first',resumeConversation:true}]);assert.equal(child.autoResumes,2);
 assert.equal(run.launchRetry,undefined);
 const prompt=Function(source.match(/function resumeLaunchPrompt[\s\S]*?\n}\n/)[0]+'return resumeLaunchPrompt;')()(run);
 assert.match(prompt,/Do not repeat timed-out commands/);assert.match(prompt,/Never publish without/);
 assert.match(prompt,/bounded focused check first/);
 assert.match(prompt,/run the required presubmit once under the existing limits/);
 assert.doesNotMatch(prompt,/or run a full build|commands, run a full build/);
 const old={...launch,status:'blocked'};
 assert.ok(recordLaunchBlock(old));assert.equal(old.validationCommit,head);
 assert.equal(recordLaunchBlock(old),false);
 assert.equal(recordLaunchBlock({...launch,status:'blocked',carriedOn:true}),false);
 const recover=(reason,sha=head)=>{
  const candidate={...launch,checkpoint:{workspaces:[{label:'issue #23453',repo:'o/r',head:sha}]},evidence:{[head]:{}},issueShortlist:{issues:[{...issue,reason}]}};
  recordLaunchBlock(candidate);return candidate.validationCommit;
 };
 const timeout='Mandatory validation timed out. The runner prohibits retrying timed-out commands in this run.';
 const exited='Required make check exited 124 after 30 minutes during integration linting. The isolated lint passed, but the full presubmit remains incomplete.';
 assert.equal(recover(exited),head);
 assert.equal(recover(exited+' Do not retry it in this run.'),head);
 assert.equal(recover(exited+' Do not retry it.'),undefined);
 assert.equal(recover('The required presubmit exited with status 124.'),head);
 assert.equal(recover('The required presubmit exited 1240.'),undefined);
 const denied='Required make check timed out after 30 minutes during lint, and the runner prohibits retrying it.';
 const existing={...launch,status:'blocked',validationTimeout:true,phase:'Validation timed out',checkpoint:{workspaces:[{label:'issue #23453',repo:'o/r',head}]},evidence:{[head]:{}},issueShortlist:{issues:[{...issue,reason:denied}]}};
 assert.ok(recordLaunchBlock(existing));assert.equal(existing.validationCommit,head);
 assert.equal(recordLaunchBlock(existing),false);
 assert.equal(recover(denied+' Maintainer approval is required.'),undefined);
 assert.equal(recover(denied+' Do not retry.'),undefined);
 assert.equal(recover(denied.replace('the runner','the repository')),undefined);
 assert.equal(recover(denied.replace('it.','it on this project.')),undefined);
 assert.equal(recover(denied,'e'.repeat(40)),undefined);
 assert.equal(recover(timeout),head);
 assert.equal(recover('The 30-minute limit stopped make check during SDK tests.'),head);
 assert.equal(recover('The runner stopped validation after two timeouts.'),head);
 assert.equal(recover('Validation failed inside the 30-minute limit.'),undefined);
 assert.equal(recover('Mandatory make check timed out during SDK vetting.'),head);
 assert.equal(recover(timeout,'f'.repeat(40)),undefined);
 assert.equal(recover(timeout+' Policy prohibits retry.'),undefined);
 assert.equal(recover(timeout+' Do not retry.'),undefined);
 for(const patch of [{validationRecovery:true},{status:'stopped'},{prIds:['pr']},{openedPRs:[5]},{handovers:[{}]},{permissions:{publish:false}},{issueUrls:[url,url+'1']},{issueUrls:[url+'1']},{handoffFailure:'hooks failed'}]){
  const copy={...launch,...patch};recordLaunchBlock(copy);assert.equal(copy.validationCommit,undefined);
 }
 for(const extra of [' Approval required',' Duplicate',' Another open PR #5',' Maintainer action required']){
  const copy={...launch,issueShortlist:{issues:[{...issue,reason:issue.reason+extra}]}};
  recordLaunchBlock(copy);assert.equal(copy.status,'blocked');assert.equal(copy.validationCommit,undefined);
 }
});

test('a wrapper stop resumes once with focused validation, while user stops stay stopped',async()=>{
 const {launchResumes}=await import('../lib/launch-handoff.js');
 const source=readFileSync(new URL('../server.js',import.meta.url),'utf8');
 const block=source.slice(source.indexOf('const LAUNCH_RESUMES ='),source.indexOf('setInterval(() => { void carryOnLaunches();'));
 const run={id:'stopped',agent:'codex',issueTask:'implement',issueUrls:['https://github.com/o/r/issues/9'],scope:['o/r'],permissions:{publish:true},
  startedAt:new Date().toISOString(),status:'stopped',autoResumes:1,threadId:'old',boundStop:{kind:'timeout',cmd:'npm run knip:production',minutes:30},error:'npm run knip:production hit its 30-minute local limit and was stopped.'};
 const state={settings:{},prs:[],runs:[],projects:[{id:'project',repo:'o/r',contributionLimit:1}]};
 const calls=[],child={};
 const deps={enabled:()=>true,store:{state,save(){}},shuttingDown:false,devDraining:()=>false,CARRY_DAY:864e5,goalTurn:()=>false,launchResumes,transientAgentError,githubSetupFailure:()=>false,linkedIssues:()=>[],
  workerCount:()=>0,maxAgents:()=>3,projectAutomationHeld:()=>false,processes:new Map(),savedHandover,startCommand:async data=>{calls.push(data);return child;},broadcast(){},event(){},cleanDiagnostic:x=>x};
 const tick=new Function(...Object.keys(deps),block+'return carryOnLaunches;')(...Object.values(deps));
 for(const patch of [{boundStop:undefined},{boundStop:{kind:'heavy'}},{validationRecovery:true},{abandonedAt:'now'},{autoResumes:2},{permissions:{publish:false}},{prIds:['pr']},{openedPRs:[9]},{goal:{}}]){
  state.runs=[{...run,...patch}];await tick();
 }
 assert.equal(calls.length,0);
 state.runs=[run];state.prs=[{repo:'o/r',state:'OPEN'}];await tick();
 assert.match(run.launchRetry?.reason||'',/PR slot/);
 state.prs=[];await tick();await tick();
 assert.deepEqual(calls,[{command:'launch',target:'project',resumeRunId:run.id,resumeConversation:true}]);
 assert.equal(child.autoResumes,2);
 const prompt=Function(source.match(/function resumeLaunchPrompt[\s\S]*?\n}\n/)[0]+'return resumeLaunchPrompt;')()(run);
 assert.match(prompt,/knip:production/);assert.match(prompt,/Do not repeat timed-out commands/);assert.match(prompt,/Never publish without/);
 assert.doesNotMatch(source.slice(source.indexOf('async function openRunManifest'),source.indexOf('function manifestEnv')),/kill\('SIGTERM'\)/);
});
