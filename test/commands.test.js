// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';import {readFileSync} from 'node:fs';import assert from 'node:assert/strict';import {commandSpec,commandPrompt,commandNames} from '../lib/commands.js';
const projects=[{id:'a',name:'A',repo:'owner/a'},{id:'b',name:'B',repo:'owner/b',repairOnly:true},{id:'c',name:'C',repo:'owner/c'}],registry='| C | owner/c | Untracked | ignored |';
test('command scopes preserve untracked and repair-only restrictions',()=>{
 assert.deepEqual(commandSpec({command:'repair',target:'all'},projects,registry).scope.map(p=>p.id),['a','b']);
 assert.deepEqual(commandSpec({command:'launch',target:'all'},projects,registry).scope.map(p=>p.id),['a']);
 assert.throws(()=>commandSpec({command:'launch',target:'b'},projects,registry),/does not allow/);
 assert.throws(()=>commandSpec({command:'status',target:'c'},projects,registry),/untracked/);
 assert.throws(()=>commandSpec({command:'fill',target:'a'},projects),/supported/);
});
test('a paused project still runs a before and after test when this machine tests it, and nothing else',()=>{
 const paused=[{id:'p',name:'P',repo:'owner/p',contributionPaused:true}],prs=[{id:'x',repo:'owner/p',number:1,url:'https://github.com/owner/p/pull/1',state:'OPEN'}];
 const test={command:'repair',intent:'testing',target:'p',prIds:['x']};
 assert.deepEqual(commandSpec(test,paused,'',prs,{testsHere:['p']}).scope.map(p=>p.id),['p']);
 assert.throws(()=>commandSpec(test,paused,'',prs,{testsHere:[]}),/does not allow/,'a machine that does not test the project here is refused');
 assert.throws(()=>commandSpec({command:'repair',target:'p',prIds:['x']},paused,'',prs,{testsHere:['p']}),/does not allow/,'a repair on a paused project is still refused');
 const listed='| P | owner/p | untracked | Unknown | Dashboard visible. Contributions paused by the user. |';
 assert.deepEqual(commandSpec(test,paused,listed,prs,{testsHere:['p']}).scope.map(p=>p.id),['p'],'pausing lists the project as untracked, which does not stop its test');
 assert.throws(()=>commandSpec({command:'repair',target:'p',prIds:['x']},paused,listed,prs,{testsHere:['p']}),/untracked/);
});
test('full access is an explicit per-run choice and never applies to status',()=>{
 assert.equal(commandSpec({command:'repair',target:'a'},projects,registry).fullAccess,false);
 const full=commandSpec({command:'repair',target:'a',fullAccess:true},projects,registry);
 assert.equal(full.fullAccess,true);assert.match(commandPrompt(full,'/root'),/without the local sandbox/);
 assert.equal(commandSpec({command:'status',target:'a',fullAccess:true},projects,registry).fullAccess,false);
 assert.doesNotMatch(commandPrompt(commandSpec({command:'repair',target:'a'},projects,registry),'/root'),/without the local sandbox/);
});
test('status cannot grant writes; landing requires explicit publication and mode',()=>{
 const s=commandSpec({command:'status',target:'a',publish:true,merge:true},projects);assert.equal(s.publish,false);assert.equal(s.merge,false);assert.match(commandPrompt(s,'/root'),/Read-only status/);
 assert.equal(commandSpec({command:'goal',target:'a',publish:true,merge:true},projects).merge,false);
 assert.equal(commandSpec({command:'autopilot',target:'a',publish:true,merge:true},projects).merge,true);
 assert.match(commandPrompt(commandSpec({command:'repair',target:'a'},projects),'/root'),/no pushes/);
});
test('selected-PR runs ask for a per-PR warpspeed-prs result with a next step; project-wide runs do not',()=>{
 const pr={id:'x',repo:'owner/a',url:'https://github.com/owner/a/pull/5',state:'OPEN'};
 const repair=commandPrompt(commandSpec({command:'repair',target:'a',prIds:['x']},projects,'',[pr]),'/root');
 assert.match(repair,/fenced warpspeed-prs JSON array[\s\S]*nothing-to-fix\|local\|blocked\|tooling\|upstream/);assert.match(repair,/retry-repair\|comment\|close\|wait-upstream/);assert.match(repair,/close when this PR is superseded[\s\S]*never close the PR yourself/);
 const status=commandPrompt(commandSpec({command:'status',target:'a',prIds:['x']},projects,'',[pr]),'/root');
 assert.match(status,/warpspeed-prs[\s\S]*"next"/);assert.doesNotMatch(status,/"outcome"/);
 assert.doesNotMatch(commandPrompt(commandSpec({command:'repair',target:'a'},projects),'/root'),/warpspeed-prs/);
});
test('draft exit is opt-in, needs push, and only for projects whose guidance allows it',()=>{
 const list=[{id:'m',name:'M',repo:'owner/m',draftExitOptIn:true},{id:'n',name:'N',repo:'owner/n'}];
 const pr=repo=>({id:repo,repo,url:`https://github.com/${repo}/pull/7`,state:'OPEN'}),known=[pr('owner/m'),pr('owner/n')];
 const spec=(target,data)=>commandSpec({command:'repair',target,prIds:[`owner/${target}`],...data},list,'',known);
 const ready=spec('m',{publish:true,markReady:true});
 assert.equal(ready.markReady,true);assert.match(commandPrompt(ready,'/root'),/gh pr ready <number>/);
 assert.equal(spec('m',{publish:false,markReady:true}).markReady,false);
 const plain=spec('m',{publish:true});assert.equal(plain.markReady,false);assert.doesNotMatch(commandPrompt(plain,'/root'),/gh pr ready/);assert.match(commandPrompt(plain,'/root'),/Do not change draft state/);
 assert.throws(()=>spec('n',{publish:true,markReady:true}),/does not allow Warp Speed to mark drafts ready/);
 // A Goal with draft exit leaves it to Warp Speed, which marks the PR ready once everything a draft runs is green.
 const goal=commandSpec({command:'goal',target:'m',prIds:['owner/m'],publish:true,markReady:true},list,'',known);
 assert.equal(goal.markReady,true);assert.match(commandPrompt(goal,'/root'),/Warp Speed itself marks the PR ready for review.*Do not change draft state yourself/s);
 const asked=commandSpec({command:'goal',target:'m',prIds:['owner/m'],publish:false},list,'',known);
 assert.equal(asked.publish,true,'a Goal always pushes: its one aim is ready for review');assert.equal(asked.markReady,true);
 // Leaving draft is part of a Goal wherever the project allows it, with no separate switch.
 assert.equal(commandSpec({command:'goal',target:'m',prIds:['owner/m'],publish:true},list,'',known).markReady,true);
 assert.equal(commandSpec({command:'goal',target:'n',prIds:['owner/n'],publish:true},list,'',known).markReady,false,'a project that keeps draft exit for people');
});
test('draft-exit authority preserves review replies without letting an agent declare human readiness',()=>{
 const scope=[{id:'rea',name:'REA',repo:'morluto/rea',draftExitOptIn:true}];
 const prs=[{id:'p',repo:'morluto/rea',url:'https://github.com/morluto/rea/pull/7',state:'OPEN'}];
 for(const command of ['goal','repair']){
  const spec=commandSpec({command,target:'rea',prIds:['p'],publish:true,markReady:true},scope,'',prs);
  const prompt=commandPrompt(spec,'/warpspeed');
  assert.match(prompt,/review-thread replies are authorized/);
  assert.doesNotMatch(prompt,/Do not request reviewers, comment, or merge|do not request reviewers, comment, or merge|Do not send AI-generated community replies/);
  assert.match(prompt,/human-only readiness declaration/);
 }
 const repair=commandPrompt(commandSpec({command:'repair',target:'rea',prIds:['p'],publish:true,markReady:false},scope,'',prs),'/warpspeed');
 assert.match(repair,/review-thread replies are authorized/);
 assert.doesNotMatch(repair,/Do not send AI-generated community replies/);
 const status=commandPrompt(commandSpec({command:'status',target:'rea'},scope),'/warpspeed');
 assert.match(status,/Read-only status: no file edits, pushes, comments/);
 assert.doesNotMatch(status,/review-thread replies are authorized/);
});
test('chain and bootstrap validate explicit repository inputs; all modes route',()=>{
 assert.throws(()=>commandSpec({command:'chain',prUrls:'https://github.com/owner/a/pull/1'},projects),/two ordered/);
 assert.throws(()=>commandSpec({command:'bootstrap',repository:'file:///tmp'},projects),/GitHub/);
 for(const command of commandNames){const data={command,target:'a',repository:'https://github.com/owner/a',prUrls:command==='chain'?'https://github.com/owner/a/pull/1 https://github.com/owner/a/pull/2':''};assert.equal(commandSpec(data,projects).command,command);}
});

test('bootstrap scope comes only from the repository URL, not a stale selection',()=>{const spec=commandSpec({command:'bootstrap',target:'a',repository:'https://github.com/new/project'},projects);assert.deepEqual(spec.scope,[]);assert.match(commandPrompt(spec,'/root'),/EXACTLY these repositories: https:\/\/github.com\/new\/project/);});
test('adding a project the user hid before makes it dashboard visible again, with contributions still paused',()=>{
 const prompt=commandPrompt(commandSpec({command:'bootstrap',target:'',repository:'https://github.com/new/project'},projects),'/root');
 assert.match(prompt,/replaces any earlier decision to hide it: if its registry row is untracked or hidden, keep it untracked when contributions are not authorized but put "Dashboard visible" in that row's notes/);
});
test('selected PRs constrain Repair and Learn and reject cross-project or closed repairs',()=>{
 const prs=[{id:'one',repo:'owner/a',number:1,url:'https://github.com/owner/a/pull/1',state:'OPEN'},{id:'two',repo:'owner/a',number:2,url:'https://github.com/owner/a/pull/2',state:'CLOSED'},{id:'other',repo:'owner/b',url:'https://github.com/owner/b/pull/3',state:'OPEN'}];
 const repair=commandSpec({command:'repair',target:'a',prIds:['one']},projects,'',prs);
 assert.equal(repair.prs.length,1);assert.match(commandPrompt(repair,'/root'),/Only operate on these selected PRs/);
 const learn=commandSpec({command:'learn',target:'a',prIds:['one','two']},projects,'',prs);assert.equal(learn.prs.length,2);
 assert.throws(()=>commandSpec({command:'repair',target:'a',prIds:['two']},projects,'',prs),/open PRs/);
 assert.throws(()=>commandSpec({command:'repair',target:'a',prIds:['other']},projects,'',prs),/current project/);
 assert.throws(()=>commandSpec({command:'repair',target:'a',prIds:['missing']},projects,'',prs),/no longer available/);
 assert.throws(()=>commandSpec({command:'repair',target:'a',prIds:['one','one']},projects,'',prs),/only be selected once/);
});
test('Chain preserves explicit order and a dashboard-visible paused project permits only Status',()=>{
 const prs=[{id:'one',repo:'owner/a',url:'https://github.com/owner/a/pull/1',state:'OPEN'},{id:'two',repo:'owner/a',url:'https://github.com/owner/a/pull/2',state:'OPEN'}];
 assert.deepEqual(commandSpec({command:'chain',target:'a',prIds:['two','one']},projects,'',prs).prs.map(p=>p.number),[2,1]);
 const registry='| A | owner/a | Untracked | N/A | Dashboard visible |';
 assert.equal(commandSpec({command:'status',target:'a'},projects,registry).command,'status');
 assert.throws(()=>commandSpec({command:'repair',target:'a',prIds:['one']},projects,registry,prs),/untracked/);
});

test('Explain PR is scoped and read-only even when write flags are supplied',()=>{
 const projects=[{id:'p',name:'P',repo:'owner/repo'}],prs=[{id:'one',repo:'owner/repo',url:'https://github.com/owner/repo/pull/1',state:'OPEN'}];
 const spec=commandSpec({command:'status',intent:'explain',target:'p',prIds:['one'],publish:true,merge:true},projects,'',prs);
 assert.equal(spec.explain,true);assert.equal(spec.publish,false);assert.equal(spec.merge,false);assert.equal(spec.readOnly,true);
 assert.throws(()=>commandSpec({command:'status',intent:'explain',target:'p'},projects),/Select PRs/);
});
test('Explain PR always loads the explain-product-impact skill from the Warp Speed library',async()=>{
 const {commandPrompt,explainSkillPath}=await import('../lib/commands.js');
 const {readFile}=await import('node:fs/promises');
 const skill=await readFile(new URL('../'+explainSkillPath,import.meta.url),'utf8');
 assert.match(skill,/name: explain-product-impact/);
 const projects=[{id:'p',name:'P',repo:'owner/repo'}],prs=[{id:'one',repo:'owner/repo',url:'https://github.com/owner/repo/pull/1',state:'OPEN'}];
 const spec=commandSpec({command:'status',intent:'explain',target:'p',prIds:['one']},projects,'',prs);
 const prompt=commandPrompt(spec,'/warpspeed',{explainSkill:skill});
 assert.match(prompt,/\/warpspeed\/library\/skills\/explain-product-impact\/SKILL\.md/);
 assert.ok(prompt.includes('# Explain product impact'));
 assert.match(commandPrompt(spec,'/warpspeed'),/Read that file before writing/);
 for(const part of [/the issue it fixes, as a link/,/The problem in simple words/,/What the PR does: three to five bullets/,/How big it is: changed files, lines added and removed/,/takes precedence over any layout in the skill/,/Leave out check, CI, E2E, review and readiness status/])assert.match(prompt,part);
 assert.doesNotMatch(prompt,/validation and remaining risks/);
});
test('selected PRs offer Repair, Test and Explain, and Test starts the before-and-after run',()=>{
 const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
 assert.match(app,/const PR_ACTIONS=\['repair','testing','explain'\];\nconst DOCK_LABEL=\{testing:'Test'\};/);
 assert.match(app,/openAction:t=>t\.dataset\.action==='testing'\?testSelected\(\):actionDialog\(t\.dataset\.action\)/);
 assert.match(app,/async function testSelected\(\)\{[^\n]*\n[^\n]*!evidenceRun\(pr\)\)\)await startTesting\(pr\);\}/);
});
test('runs that write the library are told to name no person in it',()=>{
 const src=readFileSync(new URL('../lib/commands.js',import.meta.url),'utf8');
 assert.match(src,/\$\{\['bootstrap','learn'\]\.includes\(spec\.command\)\?LIBRARY_PEOPLE:''\}/);
 assert.match(src,/LIBRARY_PEOPLE=' Files you write under the library never name the user: write "the contributor account"/);
 assert.match(src,/\$\{\['launch','train'\]\.includes\(spec\.command\)\?REGISTRY_DECIDES:''\}/);
 assert.match(src,/REGISTRY_DECIDES=' The project\\'s row in library\/references\/project-contribution-limits\.md is the user\\'s current decision/);
});
test('Reload and Gather evidence are not offered as actions',()=>{
 const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
 for(const list of ['PR_ACTIONS','HOME_BATCH'])assert.doesNotMatch(app.match(new RegExp(`const ${list}=\\[[^\\]]*\\]`))[0],/'status'|'evidence'/);
 assert.doesNotMatch(app.match(/const BATCH_ACTIONS=\{prs:\[[^\]]*\]/)[0],/'status'/);
});
test('a read-only run never puts a PR to work in its journey',()=>{
 const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
 assert.match(app,/function prRun\(pr\)\{return runsForPR\(pr\)\.find\(r=>r\.kind==='command'&&!sideRun\(r\)&&/);
 assert.match(app,/const prWork=r=>!sideRun\(r\)&&/);
 assert.doesNotMatch(app,/status==='running'&&r\.prIds\?\.includes/,'every running-run lookup for a PR skips read-only runs');
});

test('gather evidence takes one open PR, never merges or marks ready, and never edits code',()=>{
  const known=[{id:'p1',repo:'owner/a',state:'OPEN',url:'https://github.com/owner/a/pull/7'},{id:'p2',repo:'owner/a',state:'OPEN',url:'https://github.com/owner/a/pull/8'}];
  assert.throws(()=>commandSpec({command:'repair',intent:'evidence',target:'a',prIds:['p1','p2']},projects,'',known),/one PR/);
  const spec=commandSpec({command:'repair',intent:'evidence',target:'a',prIds:['p1'],publish:true,merge:true,markReady:true},projects,'',known);
  assert.equal(spec.evidence,true);assert.equal(spec.merge,false);assert.equal(spec.markReady,false);assert.match(spec.display,/^Warp Speed evidence /);
  const p=commandPrompt(spec,'/lib',{author:'me',maintainer:'maintain'});
  assert.match(p,/never edits, commits or pushes the PR's code/);assert.match(p,/dispatch that workflow once at the exact head SHA/);assert.match(p,/Post exactly one PR comment as @me/);
  assert.doesNotMatch(commandPrompt(spec,'/lib',{author:'me'}),/dispatch that workflow once/,'only maintainers dispatch');
});

test('before and after testing takes one open PR, never posts, merges or marks ready, and saves into the PR testing folder',()=>{
  const known=[{id:'p1',repo:'owner/a',state:'OPEN',url:'https://github.com/owner/a/pull/7'},{id:'p2',repo:'owner/a',state:'OPEN',url:'https://github.com/owner/a/pull/8'}];
  assert.throws(()=>commandSpec({command:'repair',intent:'testing',target:'a',prIds:['p1','p2']},projects,'',known),/one open PR/);
  const spec=commandSpec({command:'repair',intent:'testing',target:'a',prIds:['p1'],publish:true,merge:true,markReady:true,fullAccess:true},projects,'',known);
  assert.equal(spec.testing,true);assert.equal(spec.publish,false,'it never posts, even when asked');assert.equal(spec.merge,false);assert.equal(spec.markReady,false);assert.match(spec.display,/^Warp Speed testing /);
  const p=commandPrompt(spec,'/lib',{testingDir:'/data/archive/a/7/testing'});
  assert.match(p,/attached testing guidance/);
  assert.doesNotMatch(p,/Read \/lib\/SKILL\.md|project adapter first/);
  assert.match(p,/trusted default branch.*AGENTS\.md, contributor, testing and E2E docs/);
  assert.match(p,/save the result in \/data\/archive\/a\/7\/testing/);assert.match(p,/7-before\.png and 7-after\.png/);assert.match(p,/problem\.md/);assert.match(p,/comment\.md/);
  assert.match(p,/never posts, comments, reviews, edits, commits or pushes anything/);assert.match(p,/merge base of the PR with its base branch/);
  assert.match(p,/A documentation change is a user-visible difference[^\n]*build the docs the way the repository does on both sides and screenshot the page section/,'a docs PR gets the rendered page, before and after');
  assert.doesNotMatch(p,/a pure refactor, docs or CI change/);
  assert.match(p,/When the PR fixes a reported bug, the scenario is that bug: reproduce the failure the linked issue reports/,'a bug fix is tested by its reported failure');
  assert.match(p,/Docs, guides, generated references or unit tests the PR also edits are never the scenario for a code fix/);
  assert.match(p,/Only when the PR exists to change docs \(its linked issue reports a documentation problem and it changes no runtime behavior\)/);
  const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
  assert.match(app,/const prReady=pr=>pr\?\.state==='OPEN'&&!pr\.isDraft&&pr\.readiness\?\.head===pr\.headRefOid&&pr\.readiness\?\.state==='handoff'/);
  assert.match(app,/if\(pr\.watch\)return[^\n]*\n[^\n]*\n if\(agentOnPR\(pr\)\)return null;/,'no Request review or Start testing while a launch or Repair is still on the PR');
  assert.match(app,/if\(prReady\(pr\)&&state\.capabilities\?\.beforeAfter&&!testingSettled\(pr\)\)return \{kind:'testing'/,'a ready PR that already has a reviewer still gets Start testing, until a test has settled it');
  assert.match(app,/const noVisibleChange=\(pr,t\)=>Boolean\(t\?\.problem&&!t\.images\?\.length&&!t\.comment&&lastTesting\(pr\)\?\.prNext\?\.\[pr\.number\]\?\.outcome==='nothing-to-fix'\);/,'only problem.md from a nothing-to-fix run means no visible change');
  assert.match(app,/noVisibleChange\(pr,t\)\)return \[\{\.\.\.plainLane\('q-testing','Testing','camera','skip','no visible change'/,'a CI or test-only PR is not shown as a failed test');
  assert.match(app,/const main=a\.kind==='testing'\?testBtn:/);
  assert.match(app,/data-do="openTesting" data-id="\$\{id\}">\$\{icon\('file'\)\}<span>View test result<\/span>/,'the action bar opens a saved test result next to Test again');
  assert.match(app,/function livePick\(e,on,attrs\)\{const s=isReadyNow\(e\.pr\)&&!e\.frame\.roundBox\?'Passed':chipStatus/,'the chip uses current handoff readiness, including human-owned holds');
  assert.match(app,/key=f=>f\.name\.replace\(\/-\(before\|after\)\(\?=\[-\.\]\)\/,''\)/,'the Testing window pairs each before picture with its after picture');
  assert.match(app,/<b class="testing-side">Before <small>merge base<\/small><\/b><b class="testing-side">After <small>this PR<\/small><\/b>\$\{rows\.map\(r=>fig\(r\.before\)\+fig\(r\.after\)\)/,'side by side, each side named once');
  assert.match(app,/const sideRun=r=>Boolean\(r\.readOnly\)\|\|\['testing','testing-proof','evidence'\]\.includes\(r\.intent\)/);
  assert.match(app,/const prWork=r=>!sideRun\(r\)/,'a before and after test is not a repair round');
  assert.match(app,/function prRun\(pr\)\{return runsForPR\(pr\)\.find\(r=>r\.kind==='command'&&!sideRun\(r\)/,'it does not move the PR journey');
  assert.doesNotMatch(app,/r\.status==='running'&&!r\.readOnly&&r\.prIds/,'no running-run lookup treats it as work on the PR');
  assert.doesNotMatch(app.slice(app.indexOf('function testingLane'),app.indexOf('function testingLane')+2000),/act:'runEvidence'/,'the Testing lane only reports');
  assert.match(app,/intent:'testing',target:p\.id,prIds:\[pr\.id\],prUrls:'',publish:false/,'one tap starts it with posting off');
  assert.match(app,/data-do="openRequestReview"[^\n]*\$\{testBtn\}`[\s\S]*const testBtn=[^\n]*data-do="runEvidence"[^\n]*Start testing|const testBtn=[^\n]*data-do="runEvidence"[^\n]*Start testing[\s\S]*data-do="openRequestReview"[^\n]*\$\{testBtn\}/,'the ready-for-review action bar offers Start testing after Request review');
});
test('testing checks the machine first, proposes a priced Brev box instead of a substitute run, and uses only the approved type',()=>{
  const known=[{id:'p1',repo:'owner/a',state:'OPEN',url:'https://github.com/owner/a/pull/7'}];
  const spec=commandSpec({command:'repair',intent:'testing',target:'a',prIds:['p1']},projects,'',known);
  assert.equal(spec.gpu,null);
  const p=commandPrompt(spec,'/lib',{testingDir:'/t'});
  assert.match(p,/docker context show/,'the active Docker context, such as Colima, not the default socket');
  assert.match(p,/try every other context in docker context ls/,'a stopped active context does not hide a running Colima');
  assert.match(p,/request that exact command again with escalated permissions[^.]*\)?, and continue the test when it is approved/,'a sandbox refusal asks for approval instead of ending the test');
  assert.doesNotMatch(p,/open Docker Desktop/);
  assert.match(p,/do not run a substitute here/);assert.match(p,/create nothing/);assert.match(p,/next approve-gpu/);
  assert.match(p,/not a nearby signal such as a health probe/,'it tests the promise the issue is about');
  assert.match(p,/fails because of this machine \([^)]*\) is not: [^.]*save no pictures and no comment/,'an environment failure on both sides is not evidence');
  assert.match(p,/every line that shows the problem or the fix must carry one/);
  assert.match(p,/"next":"none\|wait-maintainer\|approve-gpu"[^\n]*"gpu":\{"type"/);
  assert.doesNotMatch(p,/brev create/,'nothing is created without approval');
  const listed=commandPrompt({...spec,brevCatalog:['massedcompute_RTXPro6000: 1x RTXPro6000, 96 GB each, compute 12.0, x86_64, $2.63/hr']},'/lib',{testingDir:'/t'});
  assert.match(listed,/Warp Speed read Brev's GPU catalog for you[^\n]*\n- massedcompute_RTXPro6000: 1x RTXPro6000, 96 GB/,'the sandbox cannot reach Brev, so the catalog comes in the prompt');
  assert.match(listed,/Do not run brev commands\. Create nothing,/);assert.doesNotMatch(listed,/brev search with the filters/);
  const ok=commandSpec({command:'repair',intent:'testing',target:'a',prIds:['p1'],gpu:'g2-standard-4:nvidia-l4:1'},projects,'',known);
  assert.equal(ok.gpu,'g2-standard-4:nvidia-l4:1');
  const q=commandPrompt({...ok,brevHost:'ws-1-test-x'},'/lib',{testingDir:'/t'});
  assert.match(q,/Warp Speed created one Brev instance of type g2-standard-4:nvidia-l4:1 for this run, named ws-1-test-x, and deletes it when the run ends/);
  assert.match(q,/ssh ws-1-test-x /);assert.match(q,/Do not run brev commands/,'the sandbox cannot write brev sign-in, so the agent only uses ssh');assert.match(q,/Never create another instance or touch any other one/);
  assert.throws(()=>commandSpec({command:'repair',intent:'testing',target:'a',prIds:['p1'],gpu:'l4; rm -rf /'},projects,'',known),/Approve a Brev instance type/);
  assert.throws(()=>commandSpec({command:'repair',target:'a',prIds:['p1'],gpu:'g2-standard-4:nvidia-l4:1'},projects,'',known),/Approve a Brev instance type/,'only Testing takes a box');
  const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8'),server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
  assert.match(app,/e\?\.next==='approve-gpu'&&e\.gpu&&/);
  assert.match(app,/approveGpu:t=>[^\n]*\n  if\(g\)startTesting\(pr,g\.type\);\},/,'the proposed box starts at once; the price is in the lane and the toast');
  assert.match(app,/\.\.\.\(gpu&&\{gpu\}\)/);
  assert.match(server,/function recordAgentNext\(run,pr\)\{\n  if\(SIDE_RUNS\.has\(run\.intent\)\)return;/,'a Testing proposal never becomes the PR next step');
});

test('user direction reaches the prompt for PR runs and is refused for read-only ones',()=>{
  const known=[{id:'p1',repo:'owner/a',state:'OPEN',url:'https://github.com/owner/a/pull/7'}];
  const spec=commandSpec({command:'goal',target:'a',prIds:['p1'],publish:true,direction:'Port the fix to the initial prompt only.'},projects,'',known);
  const p=commandPrompt(spec,'/lib');
  assert.match(p,/USER DIRECTION[\s\S]*Port the fix to the initial prompt only\./);assert.match(p,/does not authorize anything/);
  assert.match(p,/dispatching or rerunning E2E now[\s\S]*Warp Speed's defaults, not repository policy/,'a direction to dispatch E2E outranks the Goal\'s wait-for-green default');
  assert.throws(()=>commandSpec({command:'status',target:'a',prIds:['p1'],direction:'x'},projects,'',known),/Direction applies/);
  assert.doesNotMatch(commandPrompt(commandSpec({command:'goal',target:'a',prIds:['p1']},projects,'',known),'/lib'),/USER DIRECTION/);
});

test('repairs, Goals, Autopilot, Launch and status runs carry no standing instructions; the NemoClaw adapter holds the repair rules',()=>{
  const ps=[...projects,{id:'n',name:'NemoClaw',repo:'NVIDIA/NemoClaw'}];
  const known=[{id:'p1',repo:'owner/a',state:'OPEN',url:'https://github.com/owner/a/pull/7'},{id:'p2',repo:'NVIDIA/NemoClaw',state:'OPEN',url:'https://github.com/NVIDIA/NemoClaw/pull/9'}];
  for(const data of [{command:'repair',target:'a',prIds:['p1'],publish:true},{command:'goal',target:'n',prIds:['p2']},{command:'autopilot',target:'n',prIds:['p2']},{command:'status',target:'a',prIds:['p1']},{command:'status',target:'all'},{command:'launch',target:'n',issueTask:'implement',issueUrls:['https://github.com/NVIDIA/NemoClaw/issues/1'],publish:true}]){
    const spec=commandSpec(data,ps,'',known);
    assert.equal(spec.standing,null,JSON.stringify(data));assert.doesNotMatch(commandPrompt(spec,'/lib'),/STANDING INSTRUCTIONS/);
  }
  const adapter=readFileSync(new URL('../library/projects/nemoclaw/SKILL.md',import.meta.url),'utf8');
  for(const rule of [/\*\*Scope lock\.\*\* Freeze the accepted outcome and source in the first\s+publication receipt/,/\*\*Stable candidate\.\*\* Keep the pushed head stable/,/\*\*Workflow approval\.\*\*/,/\*\*No weakened checks\.\*\* Never weaken tests, raise budgets/])assert.match(adapter,rule);
  const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
  assert.doesNotMatch(app,/function standingSection|function bulkStanding/,'no standing picker in the Repair or batch dialogs');
});

test('standing instructions name the run by PR number',async()=>{
  const {standingTarget}=await import('../lib/standing.js');
  assert.equal(standingTarget([{url:'https://github.com/o/a/pull/7'}]),'PR #7');
  assert.equal(standingTarget([{number:7},{number:8},{number:9}]),'PRs #7, #8 and #9');
  assert.equal(standingTarget([]),"this run's PR");
});

test('a PR from a renamed repository runs under its project, and an unknown repository says to add it',()=>{
 const projects=[{id:'o--old',name:'Old',repo:'o/old'}];
 const pr={id:'p1',number:7,repo:'o/old',state:'OPEN',url:'https://github.com/o/new-name/pull/7'};
 const spec=commandSpec({command:'goal',target:'o--old',prIds:['p1']},projects,'',[pr]);
 assert.deepEqual(spec.scope.map(p=>p.id),['o--old'],'GitHub reports the new name; the PR still belongs to its project');
 assert.throws(()=>commandSpec({command:'repair',prUrls:'https://github.com/x/y/pull/1'},projects,'',[]),/x\/y is not a Warp Speed project yet\. Add it with Add project/);
});
test('goal is the command; loop is not',()=>{
 assert.equal(commandSpec({command:'goal',target:'a'},projects,registry).display,'Warp Speed goal A');
 assert.throws(()=>commandSpec({command:'loop',target:'a'},projects,registry),/supported/);
});

test('a publishing run leaves a push the sandbox breaks to Warp Speed, and Warp Speed pushes only a signed fast-forward',()=>{
 const spec={...commandSpec({command:'repair',target:'a',publish:true},projects,registry),prs:[{url:'https://github.com/owner/a/pull/1'}]};
 assert.match(commandPrompt(spec,'/root'),/When a push fails only because this environment breaks the repository's hooks[^.]*\), do not work around the sandbox or retry: leave the signed, tested commit checked out/);
 assert.doesNotMatch(commandPrompt({...spec,publish:false},'/root'),/Warp Speed pushes it with every hook/);
 const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
 assert.match(server,/const local=prerequisite\?null:heldCommit\?\{publication:\{commit:heldCommit,base:holdBase\}\}:await publishSaved\(run,pr,dirs,\{rules,tests,checks,worker,stopped,userAuthority:repairAuthorityPrompt\(store\.state\.settings,spec\)\}\);/);
 assert.match(server,/\n  if\(!publication&&!prerequisite\)await settleLocalClaim\(run,pr\);\n  const waitingOn=/);
 const fn=server.slice(server.indexOf('async function publishSaved'),server.indexOf('const dropCheckout='));
 for(const guard of [/run\.permissions\?\.publish/,/'status','--porcelain','--untracked-files=no'/,/'merge-base','--is-ancestor',pr\.headRefOid,head/,/'--format=%G\?',head\]\)!=='G'/,/'ls-remote',remote,`refs\/heads\/\$\{pr\.headRefName\}`\]\)\)\.split\(\/\\s\/\)\[0\]!==pr\.headRefOid/,/run\.goal\.published\?\.\[head\]/])assert.match(fn,guard);
 assert.doesNotMatch(fn,/--no-verify|--force(?!-with-lease=refs\/heads\/\$\{pr\.headRefName\}:\$\{pr\.headRefOid\})/,'hooks always run, and the only forced push is a lease on the PR head');
 assert.match(fn,/const work=dirty\?await cleanCheckout\(d,head\)/,'stray edits in the worktree do not strand a signed commit');
 for(const use of [/runPreflight\(\{dir:work,/,/reviewLocally\(\{run,worker,dir:work,/,/publishGit\(work,\['push',/,/finally\{if\(work!==d\)await dropCheckout\(d,work\);\}/])assert.match(fn,use);
});

test('testing rebuilds an expired pinned tool from the job that produces it instead of giving up or swapping versions',async()=>{
 const src=readFileSync(new URL('../lib/commands.js',import.meta.url),'utf8');
 assert.match(src,/When a pinned tool the setup downloads is gone[^\n]*following the CI job that produces it[^\n]*never swap in a different version/);
});

test('Research receives current Contribute slots without gaining permission to implement or publish',()=>{
 const scope=[{id:'photo',repo:'owner/photo',contributionLimit:5,contributionPaused:false,repairOnly:false}];
 const spec=commandSpec({command:'status',target:'photo',issueTask:'assess',issueUrls:['https://github.com/owner/photo/issues/1'],publish:true},scope);
 const prompt=commandPrompt(spec,'/root');
 assert.match(prompt,/"repo":"owner\/photo","mode":"Contribute","openPRTarget":5/);
 assert.match(prompt,/supersede stale local bootstrap text/);assert.equal(spec.readOnly,true);assert.equal(spec.publish,false);
});

test('excluded project error and automatic repair continuation name the project in both UI error and log',()=>{
 const paused=[{id:'n',name:'NemoClaw',repo:'NVIDIA/NemoClaw',contributionPaused:true}];
 assert.throws(()=>commandSpec({command:'goal',target:'n'},paused,''),/NemoClaw is untracked or does not allow new contributions\./);
 const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
 assert.match(server,/Repair could not carry on automatically \(\$\{projName\}\): \$\{e\.message\}/);
 assert.match(server,/logError\('goal', run\.error\)/);
});
