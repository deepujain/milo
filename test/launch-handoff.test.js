import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {launchBranch,handoffPrompt,handoffBackPrompt,HANDOFF_BACKS,prTextProblems,parsePRText,prFileFor,prNumberFromUrl} from '../lib/launch-handoff.js';

test('a Cursor launch branch follows the fix/<issue>-<slug> names earlier launches used',()=>{
 assert.equal(launchBranch(14067,'[Ubuntu 24.04][Onboard] Hermes onboarding passes with a 32K-context model, then Hermes cannot start'),'fix/14067-hermes-onboarding-passes-with-a');
 assert.equal(launchBranch(7,''),'fix/7');
 assert.equal(prFileFor('/w/issue-7'),'/w/issue-7.pr.md');
 assert.equal(prNumberFromUrl('https://github.com/NVIDIA/NemoClaw/pull/14400\n'),14400);
});

test('the agent commits in the prepared worktree and leaves the push and the PR to Warp Speed',()=>{
 const h={number:7,path:'/w/issue-7',branch:'fix/7-x',base:'main',prFile:'/w/issue-7.pr.md'};
 const p=handoffPrompt([h],true);
 assert.match(p,/worktree \/w\/issue-7 on branch fix\/7-x, from origin\/main/);
 assert.match(p,/do not push or open the PR yourself/);
 assert.match(p,/never --no-verify/);
 assert.match(p,/write its PR text to \/w\/issue-7\.pr\.md: the PR title on the first line/);
 assert.match(p,/Keep temporary files, including any HOME or cache you point tools at, in \/w\/issue-7\.tmp, never inside a worktree/);
 assert.doesNotMatch(handoffPrompt([h],false),/PR text/,'a local-only launch is not told Warp Speed publishes');
 assert.equal(handoffPrompt([],true),'');
 assert.deepEqual(parsePRText('# fix(onboard): require 64K context\n\n## Summary\nBody\n'),{title:'fix(onboard): require 64K context',body:'## Summary\nBody'});
});

test('the server prepares Cursor launches before the prompt and publishes them before the Goal carries on',()=>{
 const s=readFileSync(new URL('../server.js',import.meta.url),'utf8');
 assert.match(s,/prompt\+=LAUNCH_GOAL;[\s\S]*?const policy=spec\.scope\[0\]\.checks\?\.openingReport;\n    const handoff=handoffPrompt\(await prepareLaunch\(run,spec,dirs\[0\],placed\),spec\.publish,policy\);/,'after the launch goal, so it overrides its push step');
 assert.match(s,/prompt:resumeLaunchPrompt\(resumed,run\.issueUrls\)\+[^\n]*\+resumeOpening/,'a saved conversation receives the current report requirements');
 assert.match(handoffPrompt([{path:'/w/issue-7',prFile:'/w/issue-7.pr.md'}],true,{}),/separate authoring-session opening report.*\/w\/issue-7\.opening-report\.md/);
 assert.match(s,/let sent=spec\.publish&&run\.handoff\?\.length\?await publishHandoff\(run,spec\):0;[\s\S]*?if\(!sent\)await noteSavedWork\(run\);/,'a published branch is not also saved work, which would stop the Goal');
 const pub=/async function publishHandoff[\s\S]*?\n}\n/.exec(s)[0];
 for(const gate of [/status','--porcelain','--untracked-files=no'/,/s!=='G'/,/'push',target\.remote,`HEAD:refs\/heads\/\$\{h\.branch\}`/,/'pr','list','-R',repo,'--head',h\.branch/,/'pr','create','-R',repo,\.\.\.\(draftDenied\(repo\)\?\[\]:\['--draft'\]\)/,/'ls-files','--others','--exclude-standard','--directory'/,/pr:\{number,action:open\.length\?'continued':'opened'\}/])assert.match(pub,gate);
 const prep=/async function prepareLaunch[\s\S]*?\n}\n/.exec(s)[0];
 assert.match(prep,/if\(existsSync\(path\)\)branch=await git\(path,\['branch','--show-current'\]\);/,'an existing issue worktree is reused');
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
 assert.match(back,/^Warp Speed could not publish your branch: body lines/);assert.match(back,/Do not push or open the PR\./);
 const who={login:'deepujain',name:'Deepak Jain',home:'/Users/dejain'};
 assert.deepEqual(prTextProblems('Fixes #1.\n\nSigned-off-by: Deepak Jain <d@x>',who),[],'the sign-off may carry the name');
 assert.equal(prTextProblems('Scope choice for @deepujain \u2014 see /Users/dejain/x. Deepak Jain decided.',who).length,4);
 const s=readFileSync(new URL('../server.js',import.meta.url),'utf8');
 assert.match(s,/for\(let back=0;!sent&&run\.handoffFailure&&run\.threadId&&back<HANDOFF_BACKS[\s\S]*?prompt:handoffBackPrompt\(run\.handoffFailure\)[\s\S]*?sent=await publishHandoff\(run,spec\);\}/);
 assert.match(s,/const wrong=prTextProblems\(`\$\{title\}\\n\$\{body\}`,\{login:you\.github,name:you\.name,home:homedir\(\)\}\)/);
 assert.doesNotMatch(/async function publishHandoff[\s\S]*?\n}\n/.exec(s)[0],/no PR text from the agent[^\n]*fail\(/,'a launch the agent stopped on purpose is not handed back');
});

test('a launch whose commit hooks cannot run in the sandbox hands Warp Speed a staged change and its message to commit', async ()=>{
  const {handoffPrompt,commitFileFor}=await import('../lib/launch-handoff.js');
  assert.equal(commitFileFor('/w/issue-1'),'/w/issue-1.commit.txt');
  const text=handoffPrompt([{number:1,path:'/w/issue-1',branch:'fix/1',base:'main',prFile:'/w/issue-1.pr.md'}],true);
  assert.match(text,/commit hooks cannot run in this sandbox[\s\S]*do not skip them and do not stop: stage the whole change[\s\S]*\/w\/issue-1\.commit\.txt/);
  const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
  assert.match(server,/await git\(h\.path,\['commit','-S','-F',msgFile\],30\*60000\);/,'Warp Speed commits signed, hooks running');
  assert.doesNotMatch(server,/'commit','-S','-F',msgFile,'--no-verify'/);
  assert.match(server,/fail\(`The commit hooks rejected the commit for #\$\{h\.number\}/,'a hook rejection goes back to the agent');
  assert.match(server,/fail\(`#\$\{h\.number\} has a staged change but no commit\. Do not commit it in the sandbox/,'a staged change left without a commit goes back to the agent');
  assert.match(handoffBackPrompt('x'),/stage it and write the commit message file/);
});

test('a Goal commits a repair the agent staged because the hooks cannot run in its sandbox, before it pushes', ()=>{
  const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
  const fn=server.slice(server.indexOf('async function publishSaved'),server.indexOf('/* CI tests a PR merged with its base'));
  assert.match(fn,/const msgFile=commitFileFor\(d\);\s*if\(!saved&&existsSync\(msgFile\)&&await git\(d,\['diff','--cached','--name-only'\]\)/);
  assert.match(fn,/publishGit\(d,\['commit','-S','-F',msgFile\]/,'signed, every hook running');
  assert.match(fn,/exec\('git',\['-C',d,\.\.\.args\],\{timeout,maxBuffer:[^,]+,env:hookToolEnv\(toolDirs\)\}/,'publication runs Git with the worktree hook tools');
  assert.match(fn,/return \{pushFailed:\{commit:before,output\}\};/,'a hook rejection goes back to the agent');
  assert.ok(fn.indexOf("'commit','-S','-F',msgFile")<fn.lastIndexOf("'merge-base','--is-ancestor',pr.headRefOid,head"),'it commits before the push checks verify ancestry');
});
