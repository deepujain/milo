// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pollSignature} from '../lib/goal.js';

test('a Goal poll re-reads workflow runs only when a check, the head or the review decision moved', ()=>{
  const pr={headRefOid:'a',reviewDecision:'REVIEW_REQUIRED',mergeable:'MERGEABLE',statusCheckRollup:[{name:'unit',status:'IN_PROGRESS',conclusion:''},{context:'lint',state:'SUCCESS'}]};
  const same={...pr,statusCheckRollup:[...pr.statusCheckRollup].reverse()};
  assert.equal(pollSignature(pr),pollSignature(same),'order does not matter');
  assert.notEqual(pollSignature(pr),pollSignature({...pr,statusCheckRollup:[{name:'unit',status:'COMPLETED',conclusion:'SUCCESS'},pr.statusCheckRollup[1]]}));
  assert.notEqual(pollSignature(pr),pollSignature({...pr,headRefOid:'b'}));
});

test('the page leaves the REST hour to agents: chips read no push history and nothing refreshes on a timer', ()=>{
  const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
  assert.match(app,/const pageReads=\(\)=>\{const b=state\.rateLimit\?\.buckets\?\.find\(x=>x\.id==='core'\);return !b\|\|b\.remaining>=b\.limit\/2;\};/);
  assert.doesNotMatch(app,/function roundBox\(pr\)\{[^\n]*\n[^\n]*lapsFor\(pr\)/,'a status chip does not pull the push history');
  assert.doesNotMatch(app,/c\.at>300000/,'no five-minute re-read of the timeline or findings');
});

test('a PR chip marks a saved test and its hover menu opens the result or the PR on GitHub', ()=>{
  const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
  assert.match(app,/\$\{pickTest\(e\.pr\)\}<\/button>\$\{pickMenu\(e\.pr\)\}<\/span>`;\}/);
  assert.match(app,/class="jl-test done" title="Test result saved:/);
  assert.match(app,/data-do="openTesting" data-id="\$\{esc\(pr\.id\)\}">\$\{icon\('camera'\)\}View test result<\/button>/);
  assert.match(app,/href="\$\{esc\(pr\.url\)\}" target="_blank" rel="noopener noreferrer">\$\{icon\('github'\)\}Open on GitHub<\/a>/);
});

test('a before and after test runs the product with the environment its CI E2E sets, notice acceptance included', ()=>{
  const src=readFileSync(new URL('../lib/commands.js',import.meta.url),'utf8');
  assert.match(src,/run it with the environment its own CI E2E jobs set: a non-interactive flag or a notice acceptance those jobs pass/);
});

test('a PR with no code work left gets its before and after test once per head, two at a time, on its own', ()=>{
  const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
  assert.match(server,/const AUTO_TESTS_AT_ONCE = 2;/);
  assert.match(server,/if \(pr\.autoTest\?\.head === pr\.headRefOid\) continue;/,'once per head');
  assert.match(server,/if \(!autoTestIdle\(pr, \{ entry: m\[pr\.id\], approval: maintainerApprovalRequired\(pr\),/,'waiting only on people');
  assert.match(readFileSync(new URL('../lib/testing.js',import.meta.url),'utf8'),/entry\?\.state==='waiting'&&\['reviewers','maintainer'\]\.includes\(entry\.owner\)/);
  assert.match(server,/setInterval\(\(\) => \{ void autoTest\(\); \}, 5 \* 60000\)/);
});

test('the Testing column marks a PR whose before and after pictures are posted on it', ()=>{
  const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
  assert.match(app,/const testPosted=pr=>/);
  assert.match(app,/const half=!c\.pictures/,'a test comment without a picture is marked as half posted; one joined picture is the before and after');
  assert.match(app,/class="mc-posted\$\{half\?' half':''\}"/);
});

test('a test installs a missing pinned tool and blames its own sandbox, not the machine, for a refused socket', ()=>{
  const cmd=readFileSync(new URL('../lib/commands.js',import.meta.url),'utf8'),app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
  assert.match(cmd,/Only the operating system, the CPU architecture or a GPU make a machine unable\./);
  assert.match(cmd,/your own sandbox is blocking it, not the machine/);
  assert.doesNotMatch(app,/cursorWriteBlocked&&\{agent:'codex'\}/,'Testing follows the selected agent even when Grok Build is sandboxed');
});

test('the open-PR sync rereads comments only for PRs GitHub updated since their comments were read', ()=>{
  const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
  assert.match(server,/export const commentsStale=\(pr,row\)=>!pr\.commentsAt\|\|/);
  assert.match(server,/talked\.slice\(0,COMMENT_READS_PER_SYNC\)/);
  assert.match(server,/commentsAt:\s*result\.updatedAt/,'a full reload records when its comments were read');
});

test('one refused ssh holds Brev tests back for three days, not for good', ()=>{
  const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
  assert.match(server,/Date\.now\(\)-Date\.parse\(r\.brev\.readyAt\)<SSH_REFUSED_MS/);
});

test('a Goal commits and pushes only its own PR worktrees and stops after three identical local rounds', ()=>{
  const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
  assert.match(server,/if\(!reportedTree&&!await mine\(d\)\)continue;/);
  assert.match(server,/reportedTree=\/\^\[0-9a-f\]\{40\}\$\/.test\(saved\|\|''\)&&basename\(d\).startsWith\(`pr-\$\{pr.number\}-`\)/);
  assert.match(server,/names=new Set\(\[`pr-\$\{pr\.number\}`,\.\.\.linkedIssues\(pr\)/);
  assert.match(server,/sameLocalRounds\(run\.goal\.rounds,sig\)>=LOCAL_REPEAT_MAX\|\|onHead>=LOCAL_HEAD_MAX/);
});

test('local steps that take turns on one head stop after a total limit, not only identical repeats', ()=>{
  const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
  const src=/const headLocalRounds=[^\n]+/.exec(server)[0].replace(/^const headLocalRounds=/,'');
  const count=eval(src);
  const r=(signature,head='h',local=true)=>({signature,head,local});
  const turns=[r('local push of h'),r('local preflight of h'),r('local push of h'),r('local preflight of h'),r('agent round','h',false),r('local push of x','x')];
  assert.equal(count(turns,'h'),4);
  assert.match(server,/LOCAL_HEAD_MAX=8/);
});

test('a before and after test never installs git hooks in its worktrees', ()=>{
  const cmd=readFileSync(new URL('../lib/commands.js',import.meta.url),'utf8');
  assert.match(cmd,/A worktree shares its checkout's git hooks, so never install hooks there/);
});

test('a long source build is done once and the other side rebuilds incrementally in the same tree', ()=>{
  const cmd=readFileSync(new URL('../lib/commands.js',import.meta.url),'utf8');
  assert.match(cmd,/build only one side in full, never two at once/);
});

test('a before and after test a restart cuts off resumes in the same agent conversation, keeping what it built', ()=>{
  const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
  assert.match(server,/if \(run\.intent === 'testing' && run\.threadId && !run\.brev && !run\.gpu\) \{ run\.resumeTest = true;/);
  assert.match(server,/data\.continueTest\?store\.state\.runs\.find\(r=>r\.id===data\.continueTest&&r\.resumeTest/);
  assert.match(server,/const continued=data\.continueTest&&run\.threadId\?agentResumeCommand\(/);
  assert.match(server,/setTimeout\(\(\) => \{ adoptCutTests\(\); void resumeTests\(\); \}, 9000\)/);
});

test('a test the turn time limit cut off carries on once in its conversation', ()=>{
  const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
  assert.match(server,/\^\(Local service stopped\|The agent turn ran for\)/);
  assert.match(server,/setInterval\(\(\) => \{ adoptCutTests\(\); void resumeTests\(\); \}, GOAL_POLL_MS\)/);
});

test('sandboxed testing keeps the selected agent and model, while Milo still pushes repairs', async()=>{
  const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
  const stage=Function(server.match(/const agentStage=[^\n]+/)[0]+'return agentStage;')();
  for(const kind of ['testing','evidence'])assert.equal(stage({command:'repair',[kind]:true,fullAccess:true}),'testing');
  assert.match(server,/const worker=runAgent\(data\.agent,agentStage\(spec\),spec\.scope\[0\]\?\.id\)/);
  assert.doesNotMatch(server,/hostRun\(spec\)/);
  assert.match(server,/commandPrompt\(spec,root,\{hostPush:hostPushes\(spec,worker\),/);
  const {commandSpec,commandPrompt}=await import('../lib/commands.js');
  const projects=[{id:'a',name:'A',repo:'owner/a'}],pr={id:'x',repo:'owner/a',url:'https://github.com/owner/a/pull/5',state:'OPEN'};
  const spec=commandSpec({command:'goal',target:'a',prIds:['x'],publish:true},projects,'',[pr]);
  assert.match(commandPrompt(spec,'/root',{hostPush:true}),/MILO PUSHES FOR THIS SANDBOX: you cannot push[\s\S]*report outcome local[\s\S]*\.commit\.txt/);
  assert.doesNotMatch(commandPrompt(spec,'/root'),/MILO PUSHES FOR THIS SANDBOX/);
});

test('while Cursor cannot write, Milo validates and pushes a saved commit itself, even from a detached worktree or a moved base', ()=>{
  const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
  assert.match(server,/const hostPush=!isolated&&run\.agent==='cursor'&&Boolean\(store\.state\.settings\.cursorWriteBlocked\);/);
  assert.match(server,/if\(candidate&&!hostPush\)\{/);
  assert.match(server,/const hostTree=tree=>tree\.branch\|\|hostPush&&prWorktree\(tree,pr\);/);
  assert.match(server,/const paths=saved\?byCommit\.filter\(hostTree\)/);
  assert.match(server,/if\(verifiedBase&&!hostPush&&await readBase\(\)!==verifiedBase\)/);
  assert.match(server,/if\(finalBase!==verifiedBase&&\(!hostPush\|\|requiresCurrentBase\(pr\)\)\)return verify\(d,head\);/);
});

test('before pushing, Milo lists the base\'s review-gate rule files itself and skips the review when there are none', ()=>{
  const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
  assert.ok(server.includes(`/[*?]/.test(rules)?await git(work,['ls-tree','-r','--name-only',verifiedBase||`));
  assert.match(server,/if\(rules&&needsValidation&&Array\.isArray\(ruleFiles\)&&!ruleFiles\.length&&!receipts\.review\)\{\s*pack\.review=receipts\.review=\{ran:false,noRules:true/);
  assert.match(server,/const reviewed=Boolean\(receipts\.review\?\.ran\|\|receipts\.review\?\.limit\|\|receipts\.review\?\.noRules\);/);
});

test('a Goal that stopped on what this machine could not run is carried on once per head, since CI decides now', ()=>{
  const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
  assert.match(server,/const toolingStop = r => r\?\.goal\?\.end\?\.kind === 'blocked' && r\.prNext\?\.\[pr\.number\]\?\.outcome === 'tooling' && !signerMissing\.test\(r\.goal\.end\.reason \|\| ''\);/);
  assert.match(server,/const atTooling = toolingStop\(last\) && last\.permissions\?\.publish && last\.goal\.end\.head === pr\.headRefOid/);
  assert.match(server,/atSandbox \|\| atTooling \|\| atReview/);
});
