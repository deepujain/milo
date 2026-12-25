// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {launchBranch,launchBase,launchResumes,handoffPrompt,handoffBackPrompt,HANDOFF_BACKS,prTextProblems,parsePRText,prFileFor,prNumberFromUrl} from '../lib/launch-handoff.js';

test('a launch branches from the project branch, else the repository default, so a master repository finds its base',()=>{
 assert.equal(launchBase({repo:'kubernetes/kubernetes',defaultBranch:'master'}),'master');
 assert.equal(launchBase({repo:'NVIDIA/NemoClaw',branch:'v1',defaultBranch:'main'}),'v1');
 assert.equal(launchBase({repo:'a/b'}),'main');
});

test('a Cursor launch branch follows the fix/<issue>-<slug> names earlier launches used',()=>{
 assert.equal(launchBranch(14067,'[Ubuntu 24.04][Onboard] Hermes onboarding passes with a 32K-context model, then Hermes cannot start'),'fix/14067-hermes-onboarding-passes-with-a');
 assert.equal(launchBranch(7,''),'fix/7');
 assert.equal(prFileFor('/w/issue-7'),'/w/issue-7.pr.md');
 assert.equal(prNumberFromUrl('https://github.com/NVIDIA/NemoClaw/pull/14400\n'),14400);
});

test('the agent commits in the prepared worktree and leaves the push and the PR to Milo',()=>{
 const h={number:7,path:'/w/issue-7',branch:'fix/7-x',base:'main',prFile:'/w/issue-7.pr.md'};
 const p=handoffPrompt([h],true);
 assert.match(p,/worktree \/w\/issue-7 on branch fix\/7-x, from origin\/main/);
 assert.match(p,/do not push or open the PR yourself/);
 assert.match(p,/never --no-verify/);
 assert.match(p,/write its PR text to \/w\/issue-7\.pr\.md: the PR title on the first line/);
 assert.match(p,/Keep temporary files, including any HOME or cache you point tools at, in \/w\/issue-7\.tmp, never inside a worktree/);
 assert.doesNotMatch(handoffPrompt([h],false),/PR text/,'a local-only launch is not told Milo publishes');
 assert.equal(handoffPrompt([],true),'');
 assert.deepEqual(parsePRText('# fix(onboard): require 64K context\n\n## Summary\nBody\n'),{title:'fix(onboard): require 64K context',body:'## Summary\nBody'});
});

test('the server prepares Cursor launches before the prompt and publishes them before the Goal carries on',()=>{
 const s=readFileSync(new URL('../server.js',import.meta.url),'utf8');
 assert.match(s,/prompt\+=LAUNCH_GOAL;[\s\S]*?const policy=spec\.scope\[0\]\.checks\?\.openingReport;\n    const handoff=handoffPrompt\(await prepareLaunch\(run,spec,dirs\[0\],placed\),spec\.publish,policy\);/,'after the launch goal, so it overrides its push step');
 assert.match(s,/prompt:withYou\(resumeLaunchPrompt\(resumed,run\.issueUrls\)\)\+[^\n]*\+resumeOpening/,'a saved conversation receives the current report requirements');
 assert.match(handoffPrompt([{path:'/w/issue-7',prFile:'/w/issue-7.pr.md'}],true,{}),/separate authoring-session opening report.*\/w\/issue-7\.opening-report\.md/);
 assert.match(s,/let sent=spec\.publish&&run\.handoff\?\.length&&!run\.abandonedAt\?await publishHandoff\(run,spec\):0;[\s\S]*?if\(!sent\)await noteSavedWork\(run\);/,'a published branch is not also saved work, which would stop the Goal');
 const pub=/async function publishHandoff[\s\S]*?\n}\n/.exec(s)[0];
 for(const gate of [/status','--porcelain','--untracked-files=no'/,/s!=='G'/,/'push',target\.remote,`HEAD:refs\/heads\/\$\{h\.branch\}`/,/'pr','list','-R',repo,'--head',h\.branch/,/'pr','create','-R',repo,'--draft'/,/'ls-files','--others','--exclude-standard','--directory'/,/pr:\{number,action:open\.length\?'continued':'opened'\}/])assert.match(pub,gate);
 const prep=/async function prepareLaunch[\s\S]*?\n}\n/.exec(s)[0];
 assert.match(prep,/if\(existsSync\(path\)&&existsSync\(join\(path,'\.git'\)\)\)branch=await git\(path,\['branch','--show-current'\]\)\.catch\(\(\)=>''\);/,'an existing valid issue worktree is reused and a broken .git-less directory is recreated');
 assert.match(prep,/\['-b',branch,path,`origin\/\$\{base\}`\]/);
});

test('a launch worktree gets the checkout\'s installed packages, and a push missing one copies it and retries once',()=>{
 const s=readFileSync(new URL('../server.js',import.meta.url),'utf8');
 const missing=new Function(/const missingModules=[^\n]*/.exec(s)[0]+';return missingModules;')();
 assert.deepEqual(missing("x.mts(1,2): error TS2307: Cannot find module '@nvidia/openshell-sdk/raw' or its types\nCannot find module 'p-retry'"),['@nvidia/openshell-sdk','p-retry']);
 assert.match(s,/if\(existsSync\(join\(checkout,'node_modules'\)\)&&existsSync\(join\(path,'package\.json'\)\)\)await cloneModules\(checkout,path\)/);
 assert.match(s,/exec\('cp',\['-cR',a,b\]/,'copy-on-write first');
 assert.match(s,/if\(copied\)\{say\([\s\S]*?try\{await push\(\);failed='';\}/,'one retry, only after copying');
 assert.match(s,/url\.pathname\.match\(\/\^\\\/api\\\/runs\\\/\(\[\\w-\]\+\)\\\/publish\$\/\)/);
 assert.match(s,/launchGoals:true\}\);\n      store\.save\(\);broadcast\(\);void carryOnGoals\(\);/,'the PR then gets its own Goal');
});

test('a failed publish goes back to the agent, up to twice, and PR text that names the user is refused',()=>{
 assert.equal(HANDOFF_BACKS,2);
 const back=handoffBackPrompt('body lines must not be longer than 100 characters');
 assert.match(back,/^Milo could not publish your branch: body lines/);assert.match(back,/Do not push or open the PR\./);
 const who={login:'monalisa',name:'Octo Cat',home:'/home/mona'};
 assert.deepEqual(prTextProblems('Fixes #1.\n\nSigned-off-by: Octo Cat <d@x>',who),[],'the sign-off may carry the name');
 assert.equal(prTextProblems('Scope choice for @monalisa \u2014 see /home/mona/x. Octo Cat decided.',who).length,4);
 const s=readFileSync(new URL('../server.js',import.meta.url),'utf8');
 assert.match(s,/for\(let back=0;!run\.abandonedAt&&!sent&&run\.handoffFailure&&run\.threadId&&back<HANDOFF_BACKS[\s\S]*?prompt:handoffBackPrompt\(run\.handoffFailure\)[\s\S]*?await screenProjectLaunch\(run,spec\.scope\[0\]\);\s*if\(!run\.abandonedAt&&run\.status!=='stopped'\)sent=await publishHandoff\(run,spec\);\}/);
 assert.match(s,/const wrong=prTextProblems\(`\$\{title\}\\n\$\{body\}`,\{login:you\.github,name:you\.name,home:homedir\(\),description:true\}\)/);
 assert.doesNotMatch(/async function publishHandoff[\s\S]*?\n}\n/.exec(s)[0],/no PR text from the agent[^\n]*fail\(/,'a launch the agent stopped on purpose is not handed back');
});

test('a launch whose commit hooks cannot run in the sandbox hands Milo a staged change and its message to commit', async ()=>{
  const {handoffPrompt,commitFileFor}=await import('../lib/launch-handoff.js');
  assert.equal(commitFileFor('/w/issue-1'),'/w/issue-1.commit.txt');
  const text=handoffPrompt([{number:1,path:'/w/issue-1',branch:'fix/1',base:'main',prFile:'/w/issue-1.pr.md'}],true);
  assert.match(text,/commit hooks cannot run in this sandbox[\s\S]*do not skip them and do not stop: stage the whole change[\s\S]*\/w\/issue-1\.commit\.txt/);
  const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
  assert.match(server,/await git\(h\.path,\['commit','-S','-F',msgFile\],30\*60000\);/,'Milo commits signed, hooks running');
  assert.doesNotMatch(server,/'commit','-S','-F',msgFile,'--no-verify'/);
  assert.match(server,/fail\(`The commit hooks rejected the commit for #\$\{h\.number\}/,'a hook rejection goes back to the agent');
  assert.match(server,/fail\(`#\$\{h\.number\} has a staged change but no commit\. Do not commit it in the sandbox/,'a staged change left without a commit goes back to the agent');
  assert.match(handoffBackPrompt('x'),/stage it and write the commit message file/);
});

test('a Goal commits a repair the agent staged because the hooks cannot run in its sandbox, before it pushes', ()=>{
  const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
  const fn=server.slice(server.indexOf('async function publishSaved'),server.indexOf('/* CI tests a PR merged with its base'));
  assert.match(fn,/const msgFile=commitFileFor\(d\);[\s\S]*?if\(!saved&&existsSync\(msgFile\)&&await git\(d,\['diff','--cached','--name-only'\]\)/);
  assert.match(fn,/publishGit\(d,\['commit','-S','-F',msgFile\]/,'signed, every hook running');
  assert.match(fn,/exec\('git',\['-C',d,\.\.\.args\],\{timeout,maxBuffer:[^,]+,env:hookToolEnv\(toolDirs\)\}/,'publication runs Git with the worktree hook tools');
  assert.match(fn,/return \{pushFailed:\{commit:before,output\}\};/,'a hook rejection goes back to the agent');
  assert.ok(fn.indexOf("'commit','-S','-F',msgFile")<fn.lastIndexOf("'merge-base','--is-ancestor',pr.headRefOid,head"),'it commits before the push checks verify ancestry');
});

test('a published launch PR that no Goal covers is owned by the launch, retried after a failed read and handed to a Goal',async()=>{
  const {launchHandoffOwed,reconcileLaunchHandoffs,goalCovers}=await import('../lib/launch-handoff.js');
  const now=Date.parse('2026-12-01T00:00:00Z');
  const launch=(extra={})=>({id:'l1',kind:'command',action:'launch',issueTask:'implement',status:'completed',permissions:{publish:true},scope:['o/r'],openedPRs:[7],startedAt:'2026-11-30T20:00:00Z',finishedAt:'2026-11-30T21:00:00Z',...extra});
  const pr={id:'p7',number:7,state:'OPEN'};
  assert.equal(launchHandoffOwed(launch(),now),true);
  for(const [why,run] of [['a Goal already carried it in the same run',launch({goal:{state:'done'}})],['a launch that cannot publish',launch({permissions:{publish:false}})],['work saved but not published',launch({savedWork:true})],['no PR named',launch({openedPRs:[]})],['already settled',launch({launchHandoff:{state:'done'}})],['a launch still running',launch({status:'running'})],['too old to matter',launch({finishedAt:'2026-10-01T00:00:00Z'})]])
    assert.equal(launchHandoffOwed(run,now),false,why);

  const notes=[],failing=launch(),runs=[failing];
  let read=0;const resolve=async()=>{if(!read++)throw new Error('GitHub connection failed.\nstack');return [pr];};
  assert.equal(await reconcileLaunchHandoffs({runs,resolve,note:(r,t)=>notes.push(t),now}),true);
  assert.deepEqual({...failing.launchHandoff,at:undefined},{state:'pending',error:'GitHub connection failed.',at:undefined,tries:1,nextAt:'2026-12-01T00:02:00.000Z'},'the attach error stays on the run, with its first retry in two minutes');
  assert.match(notes[0],/could not be handed to a Goal yet \(GitHub connection failed\.\)/);
  assert.equal(failing.launchGoals,undefined);

  // A failed read backs off, so it is not read again at once; the same error later changes nothing to save or tell,
  // and the next read that succeeds gives the PR its Goal.
  let calls=0;const again=async()=>{calls++;if(calls<2)throw new Error('GitHub connection failed.');return [pr];};
  assert.equal(await reconcileLaunchHandoffs({runs,resolve:again,note:(r,t)=>notes.push(t),now:now+60000}),false);
  assert.equal(calls,0,'inside the backoff nothing is read');
  assert.equal(await reconcileLaunchHandoffs({runs,resolve:again,note:(r,t)=>notes.push(t),now:now+3*60000}),false);
  assert.equal(failing.launchHandoff.tries,2);assert.equal(notes.length,1);
  assert.equal(await reconcileLaunchHandoffs({runs,resolve:again,note:(r,t)=>notes.push(t),now:now+10*60000}),true);
  assert.deepEqual(failing.prIds,['p7']);assert.equal(failing.launchGoals,true);assert.equal(failing.launchHandoff.state,'owned');
  assert.match(notes.at(-1),/#7 still needs its Goal/);

  // Ownership survives a restart (it is on the run); once a Goal run covers the PR the launch is settled.
  const goal={id:'g1',kind:'command',action:'goal',prIds:['p7'],status:'running'};
  assert.equal(goalCovers([failing,goal],failing,pr),true);
  assert.equal(await reconcileLaunchHandoffs({runs:[failing,goal],resolve:async()=>[pr],now:now+30*60000}),true);
  assert.equal(failing.launchHandoff.state,'done');
  const later=launch({id:'l3'}),carried={id:'l4',kind:'command',action:'launch',goal:{state:'done'},prIds:['p7']};
  assert.equal(goalCovers([later,carried],later,pr),true,'a later launch that carried the PR as a Goal in its own run covers it');
  const closed=launch({id:'l2'});await reconcileLaunchHandoffs({runs:[closed],resolve:async()=>[{...pr,state:'MERGED'}],now});
  assert.equal(closed.launchHandoff.state,'done','a PR that closed needs no Goal');
  const watched=launch({id:'l5'});await reconcileLaunchHandoffs({runs:[watched],resolve:async()=>[{...pr,watch:true}],now});
  assert.equal(watched.launchHandoff.state,'done','a PR Milo only watches is not started');

  // A bounded number of launches is read per tick, and one that was read waits for its recheck, so later launches get their turn.
  const many=Array.from({length:8},(_,i)=>launch({id:`m${i}`})),seen=[];
  const stuck=async run=>{seen.push(run.id);throw new Error('not found');};
  await reconcileLaunchHandoffs({runs:many,resolve:stuck,now});
  assert.equal(seen.length,5);
  await reconcileLaunchHandoffs({runs:many,resolve:stuck,now:now+60000});
  assert.deepEqual(seen.slice(5),['m5','m6','m7'],'the stuck launches read first are deferred, not read again ahead of the rest');
});

test('a launch that cannot attach its PR records why and is reconciled at startup and on a timer',()=>{
  const s=readFileSync(new URL('../server.js',import.meta.url),'utf8');
  assert.match(s,/await launchedGoal\(run,spec\)\.catch\(error=>launchHandoffFailed\(run,error\)\)/,'an attach failure is kept, not swallowed');
  assert.doesNotMatch(s,/launchedGoal\(run,spec\)\.catch\(\(\)=>null\)/);
  assert.match(s,/run\.launchHandoff=\{state:'pending',error:message/);
  assert.match(s,/const own=await launchOwnedPRs\(run,spec\.scope\[0\]\.repo\);/,'launch and reconcile resolve PRs the same way');
  assert.match(s,/reconcileLaunchHandoffs\(\{runs:store\.state\.runs,resolve:run=>launchOwnedPRs\(run,run\.scope\[0\]\)/);
  const tick=/async function launchHandoffTick[\s\S]*?\n}\n/.exec(s)[0];
  assert.doesNotMatch(tick,/carryOnGoals\(/,'carryOnGoals starts the Goal on its own round, so one PR never gets two starts');
  assert.match(tick,/if\(changed\)\{store\.save\(\);broadcast\(\);\}/);
  assert.match(s,/\$\{last\.prIds\.length>1\?`that opened \$\{last\.prIds\.length\} PRs at once`:'that never handed it to a Goal'\}/,'a single PR is not described as one of many');
  assert.match(s,/setTimeout\(\(\) => \{ void launchHandoffTick\(\)[\s\S]*?\}, 12000\)\.unref\(\);\nsetInterval\(\(\) => \{ void launchHandoffTick\(\)[\s\S]*?\}, 120000\)\.unref\(\);/,'after a restart and every two minutes');
});

test('a Milo restart does not use up a launch\'s automatic resumes',()=>{
 assert.equal(launchResumes({autoResumes:2,error:'Local service stopped.'}),2);
 assert.equal(launchResumes({autoResumes:1,error:'Run timed out after 4h.'}),2);
 assert.equal(launchResumes({}),1);
});

test('manual validation resume finds the signed candidate only through the same issue and repo',async()=>{
 const {validationSource}=await import('../lib/launch-handoff.js');
 const start={id:'start',scope:['o/r'],issueTask:'implement',issueUrls:['https://github.com/o/r/issues/7'],validationCommit:'b'.repeat(40)};
 const retry={...start,id:'retry',resumeRunId:'start',validationCommit:undefined,validationRecovery:true};
 const latest={...retry,id:'latest',resumeRunId:'retry'};
 assert.equal(validationSource(latest,[latest,retry,start]),start);
 for(const patch of [{scope:['a/b']},{issueUrls:['https://github.com/o/r/issues/8']},{issueTask:'discover'}])
  assert.equal(validationSource(latest,[latest,retry,{...start,...patch}]),null);
 assert.equal(validationSource(latest,[latest,{...retry,resumeRunId:'latest'}]),null);
});

test('interrupted validation follows an amended commit only on the original issue branch and checkout',async()=>{
 const {validationSource}=await import('../lib/launch-handoff.js');
 const url='https://github.com/o/r/issues/7';
 const original={repo:'o/r',name:'issue-7',label:'issue #7',branch:'fix/seven',head:'1'.repeat(40)};
 const start={id:'start',scope:['o/r'],issueTask:'implement',issueUrls:[url],issueShortlist:{issues:[{number:7,url}]},
  checkpoint:{workspaces:[original]},validationCommit:original.head};
 const amended={...original,head:'2'.repeat(40)};
 const retry={id:'retry',scope:start.scope,issueTask:'implement',issueUrls:[url],resumeRunId:start.id,
  validationRecovery:true,status:'interrupted',checkpoint:{workspaces:[amended]}};
 assert.equal(validationSource(retry,[retry,start]).validationCommit,amended.head);
 assert.equal(start.validationCommit,original.head);
 for(const change of [{branch:'main'},{name:'issue-7-2'},{repo:'other/r'},{label:'issue #8'},{head:'bad'}]){
  const changed={...retry,checkpoint:{workspaces:[{...amended,...change}]}};
  assert.equal(validationSource(changed,[changed,start]),start);
 }
});
