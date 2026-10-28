import test from 'node:test';import {readFileSync} from 'node:fs';import assert from 'node:assert/strict';import {commandSpec,commandPrompt,commandNames} from '../lib/commands.js';
const projects=[{id:'a',name:'A',repo:'owner/a'},{id:'b',name:'B',repo:'owner/b',repairOnly:true},{id:'c',name:'C',repo:'owner/c'}],registry='| C | owner/c | Untracked | ignored |';
test('command scopes preserve untracked and repair-only restrictions',()=>{
 assert.deepEqual(commandSpec({command:'repair',target:'all'},projects,registry).scope.map(p=>p.id),['a','b']);
 assert.deepEqual(commandSpec({command:'launch',target:'all'},projects,registry).scope.map(p=>p.id),['a']);
 assert.throws(()=>commandSpec({command:'launch',target:'b'},projects,registry),/does not allow/);
 assert.throws(()=>commandSpec({command:'status',target:'c'},projects,registry),/untracked/);
 assert.throws(()=>commandSpec({command:'fill',target:'a'},projects),/supported/);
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
test('selected-PR runs ask for a per-PR kokoro-prs result with a next step; project-wide runs do not',()=>{
 const pr={id:'x',repo:'owner/a',url:'https://github.com/owner/a/pull/5',state:'OPEN'};
 const repair=commandPrompt(commandSpec({command:'repair',target:'a',prIds:['x']},projects,'',[pr]),'/root');
 assert.match(repair,/fenced kokoro-prs JSON array[\s\S]*nothing-to-fix\|local\|blocked\|tooling\|upstream/);assert.match(repair,/retry-repair\|comment\|close\|wait-upstream/);assert.match(repair,/close when this PR is superseded[\s\S]*never close the PR yourself/);
 const status=commandPrompt(commandSpec({command:'status',target:'a',prIds:['x']},projects,'',[pr]),'/root');
 assert.match(status,/kokoro-prs[\s\S]*"next"/);assert.doesNotMatch(status,/"outcome"/);
 assert.doesNotMatch(commandPrompt(commandSpec({command:'repair',target:'a'},projects),'/root'),/kokoro-prs/);
});
test('draft exit is opt-in, needs push, and only for projects whose guidance allows it',()=>{
 const list=[{id:'m',name:'M',repo:'owner/m',draftExitOptIn:true},{id:'n',name:'N',repo:'owner/n'}];
 const pr=repo=>({id:repo,repo,url:`https://github.com/${repo}/pull/7`,state:'OPEN'}),known=[pr('owner/m'),pr('owner/n')];
 const spec=(target,data)=>commandSpec({command:'repair',target,prIds:[`owner/${target}`],...data},list,'',known);
 const ready=spec('m',{publish:true,markReady:true});
 assert.equal(ready.markReady,true);assert.match(commandPrompt(ready,'/root'),/gh pr ready <number>/);
 assert.equal(spec('m',{publish:false,markReady:true}).markReady,false);
 const plain=spec('m',{publish:true});assert.equal(plain.markReady,false);assert.doesNotMatch(commandPrompt(plain,'/root'),/gh pr ready/);assert.match(commandPrompt(plain,'/root'),/Do not change draft state/);
 assert.throws(()=>spec('n',{publish:true,markReady:true}),/does not allow Kokoro to mark drafts ready/);
 // A Goal with draft exit leaves it to Kokoro, which marks the PR ready once everything a draft runs is green.
 const goal=commandSpec({command:'goal',target:'m',prIds:['owner/m'],publish:true,markReady:true},list,'',known);
 assert.equal(goal.markReady,true);assert.match(commandPrompt(goal,'/root'),/Kokoro itself marks the PR ready for review.*Do not change draft state yourself/s);
 assert.equal(commandSpec({command:'goal',target:'m',prIds:['owner/m'],publish:false,markReady:true},list,'',known).markReady,false);
 // Leaving draft is part of a Goal wherever the project allows it, with no separate switch.
 assert.equal(commandSpec({command:'goal',target:'m',prIds:['owner/m'],publish:true},list,'',known).markReady,true);
 assert.equal(commandSpec({command:'goal',target:'n',prIds:['owner/n'],publish:true},list,'',known).markReady,false,'a project that keeps draft exit for people');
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
test('Explain PR always loads the explain-product-impact skill from the Kokoro library',async()=>{
 const {commandPrompt,explainSkillPath}=await import('../lib/commands.js');
 const {readFile}=await import('node:fs/promises');
 const skill=await readFile(new URL('../'+explainSkillPath,import.meta.url),'utf8');
 assert.match(skill,/name: explain-product-impact/);
 const projects=[{id:'p',name:'P',repo:'owner/repo'}],prs=[{id:'one',repo:'owner/repo',url:'https://github.com/owner/repo/pull/1',state:'OPEN'}];
 const spec=commandSpec({command:'status',intent:'explain',target:'p',prIds:['one']},projects,'',prs);
 const prompt=commandPrompt(spec,'/kokoro',{explainSkill:skill});
 assert.match(prompt,/\/kokoro\/library\/skills\/explain-product-impact\/SKILL\.md/);
 assert.ok(prompt.includes('# Explain product impact'));
 assert.match(commandPrompt(spec,'/kokoro'),/Read that file before writing/);
});

test('gather evidence takes one open PR, never merges or marks ready, and never edits code',()=>{
  const known=[{id:'p1',repo:'owner/a',state:'OPEN',url:'https://github.com/owner/a/pull/7'},{id:'p2',repo:'owner/a',state:'OPEN',url:'https://github.com/owner/a/pull/8'}];
  assert.throws(()=>commandSpec({command:'repair',intent:'evidence',target:'a',prIds:['p1','p2']},projects,'',known),/one PR/);
  const spec=commandSpec({command:'repair',intent:'evidence',target:'a',prIds:['p1'],publish:true,merge:true,markReady:true},projects,'',known);
  assert.equal(spec.evidence,true);assert.equal(spec.merge,false);assert.equal(spec.markReady,false);assert.match(spec.display,/^Kokoro evidence /);
  const p=commandPrompt(spec,'/lib',{author:'me',maintainer:'maintain'});
  assert.match(p,/never edits, commits or pushes the PR's code/);assert.match(p,/dispatch that workflow once at the exact head SHA/);assert.match(p,/Post exactly one PR comment as @me/);
  assert.doesNotMatch(commandPrompt(spec,'/lib',{author:'me'}),/dispatch that workflow once/,'only maintainers dispatch');
});

test('user direction reaches the prompt for PR runs and is refused for read-only ones',()=>{
  const known=[{id:'p1',repo:'owner/a',state:'OPEN',url:'https://github.com/owner/a/pull/7'}];
  const spec=commandSpec({command:'goal',target:'a',prIds:['p1'],publish:true,direction:'Port the fix to the initial prompt only.'},projects,'',known);
  const p=commandPrompt(spec,'/lib');
  assert.match(p,/USER DIRECTION[\s\S]*Port the fix to the initial prompt only\./);assert.match(p,/does not authorize anything/);
  assert.throws(()=>commandSpec({command:'status',target:'a',prIds:['p1'],direction:'x'},projects,'',known),/Direction applies/);
  assert.doesNotMatch(commandPrompt(commandSpec({command:'goal',target:'a',prIds:['p1']},projects,'',known),'/lib'),/USER DIRECTION/);
});

test('standing instructions default per project, can be turned off, and stay within run permissions',()=>{
  const ps=[...projects,{id:'n',name:'NemoClaw',repo:'NVIDIA/NemoClaw'}];
  const known=[{id:'p1',repo:'owner/a',state:'OPEN',url:'https://github.com/owner/a/pull/7'},{id:'p2',repo:'NVIDIA/NemoClaw',state:'OPEN',url:'https://github.com/NVIDIA/NemoClaw/pull/9'}];
  const other=commandSpec({command:'repair',target:'a',prIds:['p1'],publish:true},ps,'',known);
  assert.equal(other.standing.id,'pr-lifecycle');
  const p=commandPrompt(other,'/lib');
  assert.match(p,/STANDING INSTRUCTIONS \(Repair to merge\)[\s\S]*Autonomously take PR #7 from issue assessment[\s\S]*until GitHub confirms the merge/);assert.doesNotMatch(p,/\{target\}|ISSUE_URL/);assert.match(p,/Authorization means this run's permissions/);
  const nemo=commandSpec({command:'autopilot',target:'n',prIds:['p2']},ps,'',known);
  assert.equal(nemo.standing.id,'nemoclaw-classic');assert.match(commandPrompt(nemo,'/lib'),/STANDING INSTRUCTIONS \(NemoClaw classic\)[\s\S]*the NemoClaw skill the adapter routes each stage to/);assert.doesNotMatch(commandPrompt(nemo,'/lib'),/blocked-audit/);
  for(const s of [other,nemo])assert.match(commandPrompt(s,'/lib'),/Lock each PR to its accepted outcome[\s\S]*Only a maintainer can change the lock/,'every lifecycle set carries the scope lock');
  assert.equal(commandSpec({command:'goal',target:'n',prIds:['p2'],standing:'pr-lifecycle'},ps,'',known).standing.id,'pr-lifecycle');
  const off=commandSpec({command:'goal',target:'a',prIds:['p1'],standing:'none'},ps,'',known);
  assert.equal(off.standing,null);assert.doesNotMatch(commandPrompt(off,'/lib'),/STANDING INSTRUCTIONS|Lock each PR/);
  assert.throws(()=>commandSpec({command:'goal',target:'a',prIds:['p1'],standing:'nemoclaw-classic'},ps,'',known),/do not apply to this project/);
  const two=[...known,{id:'p3',repo:'owner/a',state:'OPEN',url:'https://github.com/owner/a/pull/8'}];
  assert.equal(commandSpec({command:'chain',target:'a',prIds:['p1','p3']},ps,'',two).standing,null,'only Repair, Goal and Autopilot');
  assert.throws(()=>commandSpec({command:'repair',target:'a',prIds:['p1'],standing:'status-report'},ps,'',known),/do not apply to this project/,'the status report is for Reload only');
});

test('every Reload carries the read-only status report, for one PR, a project or all projects',()=>{
  const known=[{id:'p1',repo:'owner/a',state:'OPEN',url:'https://github.com/owner/a/pull/7'}];
  for(const data of [{command:'status',target:'a',prIds:['p1']},{command:'status',target:'a'},{command:'status',target:'all'}]){
    const spec=commandSpec(data,projects,'',known);
    assert.equal(spec.standing?.id,'status-report',JSON.stringify(data));
    const p=commandPrompt(spec,'/lib');
    assert.match(p,/STANDING INSTRUCTIONS \(Status report\)[\s\S]*stalled-work diagnosis/);
    assert.match(p,/each open PR in this run's scope/);assert.match(p,/This run is read-only/);
    assert.doesNotMatch(p,/Authorization means this run's permissions/);
  }
  assert.equal(commandSpec({command:'status',target:'a',standing:'none'},projects,'',known).standing,null);
  assert.equal(commandSpec({command:'status',target:'a',issueTask:'discover',issueUrls:[]},projects,'',known).standing,null,'triage keeps its own prompt');
  assert.equal(commandSpec({command:'status',target:'a',prIds:['p1'],intent:'explain'},projects,'',known).standing,null);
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
 assert.throws(()=>commandSpec({command:'repair',prUrls:'https://github.com/x/y/pull/1'},projects,'',[]),/x\/y is not a Kokoro project yet\. Add it with Add project/);
});
test('goal is the command; loop is not',()=>{
 assert.equal(commandSpec({command:'goal',target:'a'},projects,registry).display,'Kokoro goal A');
 assert.throws(()=>commandSpec({command:'loop',target:'a'},projects,registry),/supported/);
});

test('a publishing run leaves a push the sandbox breaks to Kokoro, and Kokoro pushes only a signed fast-forward',()=>{
 const spec={...commandSpec({command:'repair',target:'a',publish:true},projects,registry),prs:[{url:'https://github.com/owner/a/pull/1'}]};
 assert.match(commandPrompt(spec,'/root'),/When a push fails only because this environment breaks the repository's hooks[^.]*\), do not work around the sandbox or retry: leave the signed, tested commit checked out/);
 assert.doesNotMatch(commandPrompt({...spec,publish:false},'/root'),/Kokoro pushes it with every hook/);
 const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
 assert.match(server,/const local=await publishSaved\(run,pr,dirs,\{rules,tests,worker,stopped\}\);/);
 assert.match(server,/\n  await settleLocalClaim\(run,pr\);\n  const waitingOn=/);
 const fn=server.slice(server.indexOf('async function publishSaved'),server.indexOf('const dropCheckout='));
 for(const guard of [/run\.permissions\?\.publish/,/'status','--porcelain','--untracked-files=no'/,/'merge-base','--is-ancestor',pr\.headRefOid,'HEAD'/,/'--format=%G\?'\]\)!=='G'/,/'ls-remote','origin',`refs\/heads\/\$\{pr\.headRefName\}`\]\)\)\.split\(\/\\s\/\)\[0\]!==pr\.headRefOid/,/run\.goal\.published\?\.\[head\]/])assert.match(fn,guard);
 assert.doesNotMatch(fn,/--no-verify|--force/,'hooks always run and nothing is force-pushed');
});
