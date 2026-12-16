// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {stageGuidance} from '../lib/stage-guidance.js';
import {commandPrompt,commandSpec} from '../lib/commands.js';

const setup=()=>{
 const texts=new Map([
  ['/p/SKILL.md','entry policy'],['/p/library/references/commands.md','command policy'],
  ['/p/library/skills/pr-review/SKILL.md','review policy'],
  ['/p/library/references/execution-guardrails.md','repair policy'],
  ['/p/library/references/contribution-quality.md','checks policy'],
  ['/p/library/projects/demo/SKILL.md','adapter policy'],['/repo/AGENTS.md','upstream policy'],
 ]);
 return {texts,options:{root:'/p',scope:[{adapter:'library/projects/demo/SKILL.md'}],dirs:['/repo'],read:async p=>{if(!texts.has(p))throw Object.assign(new Error('missing'),{code:'ENOENT'});return texts.get(p);}}};
};

test('a saved versioned manifest supplies only new stage guidance and changed policy',async()=>{
 const {texts,options}=setup();
 const first=await stageGuidance(options);
 assert.equal(first.manifest.version,1);
 assert.match(first.prompt,/review policy/);assert.doesNotMatch(first.prompt,/repair policy|checks policy/);
 // Simulate persistence across a server restart.
 const previous=JSON.parse(JSON.stringify(first.manifest));
 const same=await stageGuidance({...options,previous});
 assert.match(same.prompt,/No policy changed/);assert.doesNotMatch(same.prompt,/entry policy|adapter policy/);
 texts.set('/repo/AGENTS.md','changed upstream policy');
 const repair=await stageGuidance({...options,previous,stage:'repair'});
 assert.match(repair.prompt,/changed upstream policy/);assert.match(repair.prompt,/repair policy/);
 assert.doesNotMatch(repair.prompt,/entry policy|adapter policy|review policy|checks policy/);
 const checks=await stageGuidance({...options,previous:repair.manifest,stage:'checks'});
 assert.match(checks.prompt,/checks policy/);assert.doesNotMatch(checks.prompt,/repair policy/);
});

test('testing keeps policy and local validation without loading review or publication instructions',async()=>{
 const {texts,options}=setup(),adapter='/p/library/projects/demo/SKILL.md';
 texts.set(adapter,[
  'project policy','## 2. Issue selection (new contributions only)','pick a ticket',
  '## 4.1 Build and test locally (before push or PR)','run the harness',
  '```sh','## Review','keep this example','```',
  '## 5. Commit (sign-off required)  - the agent runs commit directly','sign the commit',
  '## 6. Push and open PR','publish the branch','## PR review','assign reviewers',
  '## Security and authority','never expose secrets',
  '## Contribution loop','1. **Pick and claim the issue.**','   claim a ticket',
  '2. **Validate the feature specifically.**','   verify both sides','3. **Commit and push.**','   create a commit',
 ].join('\n'));
 const testing={...options,stage:'testing'};
 const first=await stageGuidance(testing);
 assert.equal(first.manifest.stage,'testing');
 assert.match(first.prompt,/Testing excerpt/);
 for(const rule of ['entry policy','project policy','run the harness','keep this example','never expose secrets','verify both sides','upstream policy'])assert.ok(first.prompt.includes(rule),rule);
 assert.doesNotMatch(first.prompt,/review policy|pr-review|pick a ticket|publish the branch|assign reviewers|sign the commit|claim a ticket|create a commit/);
 const previous=JSON.parse(JSON.stringify(first.manifest));
 texts.set(adapter,texts.get(adapter).replace('pick a ticket','find a ticket'));
 const same=await stageGuidance({...testing,previous});
 assert.match(same.prompt,/No policy changed/);
 assert.doesNotMatch(same.prompt,/run the harness|upstream policy/);
 const review=await stageGuidance({...options,previous});
 assert.match(review.prompt,/review policy/);
 assert.match(review.prompt,/publish the branch/,'an excerpt cannot stand in for the full adapter');
 texts.set(adapter,texts.get(adapter).replace('run the harness','run the new harness'));
 const refresh=await stageGuidance({...testing,previous});
 assert.match(refresh.prompt,/run the new harness/);
 assert.doesNotMatch(refresh.prompt,/publish the branch|upstream policy/);
});

test('testing preserves mixed sections, repository rules and recovery after a missing adapter',async()=>{
 const {texts,options}=setup(),adapter='/p/library/projects/demo/SKILL.md';
 const testing={...options,stage:'testing'};
 texts.set('/repo/AGENTS.md','## Publication\nDo not publish test logs.');
 texts.delete(adapter);
 const missing=await stageGuidance(testing);
 assert.match(missing.prompt,/Policy unavailable or removed/);
 assert.match(missing.prompt,/Do not publish test logs/);
 texts.set(adapter,'## Review and validation\nCheck prerequisites.\n1. **Commit and push.**\n   Skip me.\n2. Run tests offline.');
 const recovered=await stageGuidance({...testing,previous:missing.manifest});
 assert.match(recovered.prompt,/Check prerequisites/);
 assert.match(recovered.prompt,/Run tests offline/);
 assert.doesNotMatch(recovered.prompt,/Skip me|Do not publish test logs/);
});

test('manifest versions invalidate old content; removed policy and read failures are explicit',async()=>{
 const {texts,options}=setup();
 const {manifest}=await stageGuidance(options);
 assert.match((await stageGuidance({...options,previous:{...manifest,version:0}})).prompt,/entry policy/);
 texts.delete('/repo/AGENTS.md');
 assert.match((await stageGuidance({...options,previous:manifest})).prompt,/Policy unavailable or removed: \/repo\/AGENTS.md/);
 await assert.rejects(stageGuidance({...options,read:async()=>{throw Object.assign(new Error('denied'),{code:'EACCES'});}}),/denied/);
});

test('only delivery includes the command table even when a saved manifest includes it',async()=>{
 const {options}=setup();
 const commands='/p/library/references/commands.md';
 const delivery=await stageGuidance({...options,stage:'delivery'});
 assert.match(delivery.prompt,/command policy/);
 const previous={...delivery.manifest,files:{...delivery.manifest.files,[commands]:'old hash'}};
 for(const stage of ['testing','review','repair','checks']){
  for(const saved of [undefined,previous]){
   const {manifest,prompt}=await stageGuidance({...options,stage,previous:saved});
   assert.equal(Object.hasOwn(manifest.files,commands),false,stage);
   assert.doesNotMatch(prompt,/command policy/,stage);
  }
 }
});

test('routed Launch keeps the selected contract and shared policy without sending chat routing',async()=>{
 const {texts,options}=setup();
 for(const path of ['SKILL.md','library/references/commands.md']){
  texts.set('/p/'+path,readFileSync(new URL('../'+path,import.meta.url),'utf8'));
 }
 const project={id:'demo',name:'Demo',repo:'owner/demo',adapter:'library/projects/demo/SKILL.md'};
 const launch=data=>commandSpec({command:'launch',target:'demo',...data},[project]);
 const issue=launch({issueTask:'implement',issueUrls:['https://github.com/owner/demo/issues/1']});
 const first=await stageGuidance({...options,spec:issue});
 const prompt=commandPrompt(issue,options.root)+first.prompt;
 assert.ok(!prompt.includes('Primary chat commands'),'the host already routed this request');
 assert.doesNotMatch(prompt,/Read \/p\/SKILL\.md|references\/commands\.md|delivery-commands\.md/);
 assert.match(prompt,/Only these selected issues/);
 assert.match(prompt,/issue-launch\/SKILL\.md/);
 assert.match(prompt,/Local implementation only/);
 assert.match(prompt,/engineering guidance/);
 assert.match(prompt,/explicit per-run publication/);
 assert.match(prompt,/adapter policy/);
 assert.match(prompt,/upstream policy/);
 const previous=JSON.parse(JSON.stringify(first.manifest));
 const same=await stageGuidance({...options,spec:issue,previous});
 assert.match(same.prompt,/No policy changed/);
 const delivery={...options,stage:'delivery',previous};
 for(const spec of [issue,launch({next:true}),launch({next:false})]){
  if(!spec.issueTask){
   const start=commandPrompt(spec,options.root)+(await stageGuidance({...options,spec})).prompt;
   assert.ok(!/Bootstrap may update|Primary chat commands|references\/commands\.md/.test(start),'queue launches should also skip unrelated commands');
   assert.match(start,/Repair existing PRs first/);
   assert.match(start,/Local preparation only/);
  }
  const turn=await stageGuidance({...delivery,spec});
  assert.ok(!/Warp Speed (autopilot|chain|bootstrap|train)|Command aliases|delivery-commands\.md|auto pilot/.test(turn.prompt),'delivery must not restart routing');
  assert.match(turn.prompt,/exact-content approval gates/);
  assert.match(turn.prompt,/Other paused or untracked projects/);
  if(spec.issueTask)assert.doesNotMatch(turn.prompt,/Repair existing PRs first|actively picks|complete Repair/);
  else{
   assert.match(turn.prompt,spec.next?/Stop after one new PR/:/until the live target/);
   assert.match(turn.prompt,/Recount authored open PRs/);
   assert.match(turn.prompt,/complete Repair/);
  }
  const resume=await stageGuidance({...delivery,spec,previous:turn.manifest});
  assert.match(resume.prompt,/No policy changed/);
 }
 const saved=await stageGuidance({...delivery,spec:issue});
 const goal=await stageGuidance({...delivery,spec:{command:'goal'},previous:saved.manifest});
 assert.match(goal.prompt,/Primary chat commands/);
 assert.match(goal.prompt,/Warp Speed goal/);
 const path='/p/library/references/commands.md';
 texts.set(path,texts.get(path).replace('Configure or refresh','Configure'));
 assert.match((await stageGuidance({...delivery,spec:issue,previous:saved.manifest})).prompt,/No policy changed/);
 texts.set(path,texts.get(path).replace('exact-content approval gates','updated approval gates'));
 const refresh=await stageGuidance({...delivery,spec:issue,previous:saved.manifest});
 assert.match(refresh.prompt,/updated approval gates/);
 assert.doesNotMatch(refresh.prompt,/adapter policy|Warp Speed bootstrap/);
});

test('server attaches refreshes to every actual turn, preserving both agent transports and saved state',()=>{
 const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
 const turn=server.slice(server.indexOf('   const turn=async(c,label)=>{'),server.indexOf('   const kept=waited?'));
 assert.match(turn,/await stageGuidance\(\{root,spec:run\.goal\?undefined:spec/,'a Goal following a Launch gets its own guidance');
 assert.match(turn,/stage:spec\.testing\?'testing':run\.guidanceStage/);
 assert.match(turn,/previous:spec\.testing&&!run\.threadId\?undefined:run\.stageManifest/);
 assert.match(server,/if\(!spec\.testing&&[^\n]*prompt\+=exemplarPrompt/);
 assert.match(turn,/c\.args\[c\.args\.length-1\]\+='\\n'\+guidance.prompt;else c.input\+='\\n'\+guidance.prompt/);
 assert.match(turn,/if\(code===0\)\{run.stageManifest=await loadedGuidance\(\{manifest:guidance.manifest,commands:policyReads\}\);store.save\(\);\}/);
});

test('linked references actually read in the conversation survive resume and refresh only when changed',async()=>{
 const {loadedGuidance}=await import('../lib/stage-guidance.js');
 const {texts,options}=setup();
 texts.set('/p/library/projects/demo/SKILL.md','adapter policy [Recovery](references/recovery.md)');
 texts.set('/p/library/projects/demo/references/recovery.md','recovery policy');
 const first=await stageGuidance(options);
 const loaded=await loadedGuidance({manifest:first.manifest,read:options.read,commands:['cat references/recovery.md\nrecovery policy\nExit: 0']});
 assert.ok(loaded.files['/p/library/projects/demo/references/recovery.md']);
 const resumed=await stageGuidance({...options,previous:JSON.parse(JSON.stringify(loaded))});
 assert.match(resumed.prompt,/No policy changed/);assert.doesNotMatch(resumed.prompt,/recovery policy/);
 texts.set('/p/library/projects/demo/references/recovery.md','changed recovery policy');
 const refreshed=await stageGuidance({...options,previous:loaded});
 assert.match(refreshed.prompt,/changed recovery policy/);assert.doesNotMatch(refreshed.prompt,/adapter policy/);
 const partial=await loadedGuidance({manifest:first.manifest,read:options.read,commands:['sed references/recovery.md\nchanged\nExit: 0']});
 assert.equal(partial.files['/p/library/projects/demo/references/recovery.md'],undefined);
 const failed=await loadedGuidance({manifest:first.manifest,read:options.read,commands:['cat references/recovery.md\nchanged recovery policy\nExit: 1']});
 assert.equal(failed.files['/p/library/projects/demo/references/recovery.md'],undefined);
});

test('inapplicable stage owners retain hashes and refresh upon entering that stage',async()=>{
 const {texts,options}=setup();
 const review=await stageGuidance(options),repair=await stageGuidance({...options,stage:'repair',previous:review.manifest});
 texts.set('/p/library/references/execution-guardrails.md','updated repair policy');
 const back=await stageGuidance({...options,stage:'review',previous:repair.manifest});
 assert.doesNotMatch(back.prompt,/updated repair policy|review policy/);
 assert.ok(back.manifest.files['/p/library/references/execution-guardrails.md']);
 const again=await stageGuidance({...options,stage:'repair',previous:back.manifest});
 assert.match(again.prompt,/updated repair policy/);
});

test('conversation reuse keeps selected scope, authority, direction, policy line and transport compatible',async()=>{
 const {compatibleConversation}=await import('../lib/stage-guidance.js');
 const worker={agent:'codex',model:'chosen'},spec={scope:[{repo:'o/r'}],publish:false,standing:{id:'maintainer'},direction:'Only this PR'};
 const run={threadId:'t',status:'completed',agent:'codex',model:'chosen',prIds:['p'],scope:['o/r'],permissions:{publish:false},standing:'maintainer',direction:'Only this PR',stageManifest:{version:1,files:{}}};
 const opts={spec,worker,prIds:['p']};
 assert.equal(compatibleConversation(run,opts),true);
 assert.equal(compatibleConversation({...run,projectIds:['main-project']},{...opts,projectIds:['main-project']}),true,'a default project with a registered sibling line keeps its explicit identity');
 assert.equal(compatibleConversation(run,{...opts,prIds:['q']}),false);
 assert.equal(compatibleConversation(run,{...opts,spec:{...spec,publish:true}}),false);
 assert.equal(compatibleConversation(run,{...opts,spec:{...spec,direction:'Another task'}}),false);
 assert.equal(compatibleConversation(run,{...opts,spec:{...spec,scope:[{repo:'o/r',id:'v1',branch:'v1'}]}}),false);
 assert.equal(compatibleConversation(run,{...opts,worker:{agent:'cursor',model:'chosen'}}),false);
 assert.equal(compatibleConversation({...run,status:'running'},opts),false);
});

test('queue settings are refreshed even when paused bootstrap policy files are unchanged',async()=>{
 const {texts,options}=setup();texts.set('/p/library/projects/demo/SKILL.md','Bootstrap: contributions paused.');
 const p={repo:'owner/demo',adapter:'library/projects/demo/SKILL.md',contributionPaused:false,repairOnly:false,contributionLimit:5};
 const first=await stageGuidance({...options,scope:[p]});
 assert.match(first.prompt,/Bootstrap: contributions paused/);assert.match(first.prompt,/"mode":"Contribute","openPRTarget":5/);
 assert.ok(first.prompt.indexOf('CURRENT WARP SPEED QUEUE SETTINGS')>first.prompt.indexOf('Bootstrap: contributions paused'));
 const resumed=await stageGuidance({...options,scope:[{...p,contributionPaused:true}],previous:first.manifest});
 assert.match(resumed.prompt,/No policy changed/);assert.match(resumed.prompt,/"mode":"Paused"/);assert.doesNotMatch(resumed.prompt,/"mode":"Contribute"/);
});
