import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {launchBranch,handoffPrompt,parsePRText,prFileFor,prNumberFromUrl} from '../lib/launch-handoff.js';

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
 assert.match(p,/write its PR text to \/w\/issue-7\.pr\.md: the PR title on the first line/);
 assert.doesNotMatch(handoffPrompt([h],false),/PR text/,'a local-only launch is not told Warp Speed publishes');
 assert.equal(handoffPrompt([],true),'');
 assert.deepEqual(parsePRText('# fix(onboard): require 64K context\n\n## Summary\nBody\n'),{title:'fix(onboard): require 64K context',body:'## Summary\nBody'});
});

test('the server prepares Cursor launches before the prompt and publishes them before the Goal carries on',()=>{
 const s=readFileSync(new URL('../server.js',import.meta.url),'utf8');
 assert.match(s,/if\(spec\.issueTask==='implement'&&spec\.publish\)prompt\+=LAUNCH_GOAL;\n   if\(spec\.issueTask==='implement'&&worker\.agent==='cursor'&&dirs\[0\]\)prompt\+=handoffPrompt\(await prepareLaunch\(run,spec,dirs\[0\],placed\),spec\.publish\);/,'after the launch goal, so it overrides its push step');
 assert.match(s,/const sent=spec\.publish&&run\.handoff\?\.length\?await publishHandoff\(run,spec\):0;if\(!sent\)await noteSavedWork\(run\);/,'a published branch is not also saved work, which would stop the Goal');
 const pub=/async function publishHandoff[\s\S]*?\n}\n/.exec(s)[0];
 for(const gate of [/status','--porcelain','--untracked-files=no'/,/s!=='G'/,/'push','origin',`HEAD:refs\/heads\/\$\{h\.branch\}`/,/'pr','list','-R',repo,'--head',h\.branch/,/'pr','create','-R',repo,'--draft'/,/pr:\{number,action:open\.length\?'continued':'opened'\}/])assert.match(pub,gate);
 const prep=/async function prepareLaunch[\s\S]*?\n}\n/.exec(s)[0];
 assert.match(prep,/if\(existsSync\(path\)\)branch=await git\(path,\['branch','--show-current'\]\);/,'an existing issue worktree is reused');
 assert.match(prep,/\['-b',branch,path,`origin\/\$\{base\}`\]/);
});
