// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import {pushTarget,ownFork,baseRemote} from '../lib/push-target.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import vm from 'node:vm';
import {hookMissingCommit,hookToolEnv,publicationAuthorityDenied} from '../lib/git-hooks.js';
import {localReviewRules,localReviewPrompt,parseLocalReview,localFindingsMessage,LOCAL_GATE,LOCAL_PASSES,localTestCommand,failedTestFiles,testsFailed,localTestsMessage,pushFailedMessage} from '../lib/local-review.js';
import {resumePrompt,agentRounds} from '../lib/goal.js';
import {evidenceFor} from '../lib/evidence.js';
import {savedRepairCommit} from '../public/live-journey.js';
import {SLOW_GIT_MS,gitTimeout,gitRunner,retryLookup} from '../lib/agent-preparation.js';
Object.assign(globalThis,{gitRunner,retryLookup,restoreHookTools:async()=>{}});
import {cleanDiagnostic} from '../lib/agent-runtime.js';

const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
const nemoclaw=readFileSync(new URL('../library/projects/nemoclaw/SKILL.md',import.meta.url),'utf8');

test('a project adapter names the review-gate rules Warp Speed checks a commit against before pushing it',()=>{
  assert.equal(localReviewRules('x\nLocal review: `tools/pr-review-advisor/specialists/*.md` on the base.\n'),'tools/pr-review-advisor/specialists/*.md');
  assert.equal(localReviewRules('Draft exit: manual'),'');
  assert.equal(localReviewRules(nemoclaw),'tools/pr-review-advisor/specialists/*.md','NemoClaw reviews against the PR Review Advisor specialists');
});

test('the reviewer reads the rules from the base and reviews the whole change, the unpushed commits hardest',()=>{
  const p=localReviewPrompt({repo:'NVIDIA/NemoClaw',number:7,base:'main',remote:'aaa',commit:'bbb',rules:'tools/pr-review-advisor/specialists/*.md'});
  assert.match(p,/git ls-tree -r --name-only origin\/main -- tools\/pr-review-advisor\/specialists\//,'ls-tree takes the folder, not the glob');
  assert.match(p,/git diff origin\/main\.\.\.bbb/);
  assert.match(p,/git log aaa\.\.bbb/);
  assert.match(p,/Nothing you do may change files/);
  assert.match(p,/```warpspeed-local-review/);
});

test('only well-formed findings count, and a missing or broken block is no result',()=>{
  const out=parseLocalReview('text\n```warpspeed-local-review\n{"blocking":[{"file":"src/a.ts","line":"12","finding":"leaks the token","fix":"redact it"},{"file":"b","finding":" "}]}\n```');
  assert.deepEqual(out,{blocking:[{rule:'',file:'src/a.ts',line:12,finding:'leaks the token',fix:'redact it'}]});
  assert.equal(parseLocalReview('```warpspeed-local-review\n{"blocking":[]}\n```'),null,'an old empty code-only result does not establish complete specialist review');
  assert.equal(parseLocalReview('no block'),null);
  assert.equal(parseLocalReview('```warpspeed-local-review\nnot json\n```'),null);
});

const receipt=()=>({blocking:[],specialists:[{rule:'documentation.md',disposition:'clear',evidence:'Compared recovery instructions with the changed caller and its tests.'}],
 documentation:{disposition:'consistent',evidence:'Owning instructions describe output before cleanup.'},e2e:{covered:[{rule:'delivery.md',evidence:'The Docker failure scenario checks stored diagnostics.'}],unresolved:[]}});
const parseReceipt=v=>parseLocalReview('```warpspeed-local-review\n'+JSON.stringify(v)+'\n```');

test('local review requires specialist dispositions and documentation consistency evidence',()=>{
 const v=receipt(),out=parseReceipt(v);
 assert.deepEqual(out,v);
 for(const change of [v=>delete v.documentation,v=>v.documentation.evidence='',v=>v.specialists=[],v=>v.specialists[0].disposition='maybe',v=>delete v.e2e]){
  const broken=receipt();change(broken);assert.equal(parseReceipt(broken),null);
 }
 const p=localReviewPrompt({repo:'o/r',number:7,base:'main',remote:'a',commit:'b',rules:'specialists/*.md'});
 assert.match(p,/every specialist.*disposition/i);assert.match(p,/documentation.*consistency/i);
 assert.match(p,/unresolved.*E2E/i);assert.match(p,/zero code findings/i);
});

test('required documentation and E2E obligations block even with zero code findings',()=>{
 const v=receipt();v.e2e.unresolved=[{rule:'delivery.md',evidence:'No real Docker scenario tests the retained warning.',fix:'Add the affected Docker scenario.'}];
 const out=parseReceipt(v);
 assert.equal(out.blocking.length,1);assert.deepEqual(out.e2e.unresolved,v.e2e.unresolved);
 assert.match(localFindingsMessage({commit:'abcdef123',blocking:out.blocking,pass:1}),/No real Docker scenario/);
 const docs=receipt();docs.documentation={disposition:'blocking',evidence:'Restart instructions omit the newly required failure output.'};
 assert.match(parseReceipt(docs).blocking[0].finding,/Restart instructions/);
 const specialist=receipt();specialist.specialists[0].disposition='blocking';
 assert.match(parseReceipt(specialist).blocking[0].finding,/Compared recovery instructions/);
});

test('a coverage-only local receipt returns to repair before the production push caller can publish',async()=>{
 const v=receipt();v.e2e.unresolved=[{rule:'delivery.md',evidence:'The real process failure scenario is missing.',fix:'Cover the changed failure path.'}];
 const run={permissions:{publish:true},prNext:{7:{outcome:'local'}},goal:{}},head='b'.repeat(40),remote='a'.repeat(40),calls=[];
 const exec=async(_cmd,args)=>{
  calls.push(args);
  if(args.includes('rev-parse'))return {stdout:head};
  if(args.includes('log'))return {stdout:'G'};
  if(args.includes('ls-tree'))return {stdout:'specialists/delivery.md'};
  if(args.includes('ls-remote'))return {stdout:remote+' refs/heads/feature'};
  if(args.at(-1)==='remote')return {stdout:'upstream'};
  if(args.includes('get-url'))return {stdout:'git@github.com:o/r.git'};
  return {stdout:''};
 };
 const src=server.slice(server.indexOf('async function publishSaved'),server.indexOf('/* CI tests a PR merged with its base'));
 const publish=new Function('prCheckouts','worktreeHome','worktreeBase','exec','parseWorktrees','savedRepairCommit','hookToolEnv','store','LOCAL_PASSES','addProgress','broadcast','quotaAssertRun','reviewLocally','localReviewPrompt','headRepoOf','pushTarget','baseRemote','ownFork','githubIdentity','commitFileFor','existsSync','evidenceFor','basename','linkedIssues','SLOW_GIT_MS','gitTimeout','hostCommits',src+'return publishSaved;')(
  async()=>[],()=>'/fixture',()=>'/fixture',exec,()=>[],savedRepairCommit,()=>({}),{state:{runs:[run]},save(){}},LOCAL_PASSES,()=>{},()=>{},()=>{},async()=>parseReceipt(v),localReviewPrompt,async()=>'o/r',pushTarget,baseRemote,ownFork,async()=>'me',p=>`${p}.commit.txt`,()=>false,evidenceFor,p=>String(p).split('/').pop(),()=>[],SLOW_GIT_MS,gitTimeout,new Set());
 const result=await publish(run,{number:7,repo:'o/r',headRefName:'feature',headRefOid:remote},['/repair'],{rules:'specialists/*.md',worker:{}});
 assert.match(result.findings[0].finding,/real process failure scenario/);
 assert.equal(calls.some(args=>args.includes('push')),false);
 assert.deepEqual(run.goal.localReviews[head].e2e.unresolved,v.e2e.unresolved,'the full specialist receipt survives for the evaluated local commit');
});

test('the publisher binds a reported rebase in a second PR worktree to its original head and preserves an authority refusal',async()=>{
 const head='a'.repeat(40),base='b'.repeat(40),commit='c'.repeat(40),moved='d'.repeat(40),path='/repo/pr-7-recovery';
 const pr={id:'p',repo:'o/r',number:7,headRefName:'fix',headRefOid:head,baseRefName:'main',baseRefOid:'e'.repeat(40)};
 const run={permissions:{publish:true},prNext:{7:{outcome:'local',localCommit:commit}},goal:{rounds:[]}};
 const calls=[];let currentHead=head,currentBase=base,mode='move',reviews=0;
 const {LEAN_SLIMS,localLeanPrompt,parseLean}=await import('../lib/lean.js');
 const {requiresCurrentBase,uncertainPush}=await import('../lib/push-target.js');
 const context={requiresCurrentBase,uncertainPush,LEAN_SLIMS,localLeanPrompt,parseLean,root:'/repo',readOnlyTurn:async()=>null,createHash,prCheckouts:async()=>[],worktreeHome:()=>'/repo',worktreeBase:()=>'/repo',parseWorktrees:()=>[{head:commit,branch:'worktree-recovery',path}],
  exec:async(_bin,args)=>{
   calls.push(args);
   if(args.includes('--is-ancestor')&&args.at(-2)===(mode==='stale'?base:head))throw Object.assign(Error('diverged'),{code:1});
   if(args.includes('rev-parse'))return {stdout:commit};
   if(args.includes('log'))return {stdout:'G'};
   if(args.includes('cat-file'))return {stdout:'commit'};
   if(args.includes('get-url'))return {stdout:'git@github.com:o/r.git'};
   if(args.at(-1)==='remote')return {stdout:'origin'};
   if(args.includes('ls-remote')&&args.includes('--refs')&&args.at(-1)==='refs/heads/fix')return {stdout:`${commit} refs/heads/fix`};
   if(args.includes('ls-remote'))return {stdout:`${args.at(-1)==='refs/heads/main'?base:currentHead} ${args.at(-1)}`};
   if(args.includes('push')&&mode==='disconnect')throw Error('remote end hung up');
   if(args.includes('push'))throw Object.assign(Error('GitHub denied write'),{stderr:'remote: Write access to repository not granted.'});
   return {stdout:''};
  },
  savedRepairCommit,publicationHookBlocker:()=>false,linkedIssues:()=>[],basename:d=>d.split('/').at(-1),commitFileFor:()=>'',existsSync:()=>false,
  store:{state:{runs:[run]},save(){},flush:()=>true},LOCAL_PASSES,addProgress(){},broadcast(){},quotaAssertRun(){},
  reviewLocally:async()=>{reviews++;if(mode==='move')pr.headRefOid=currentHead=moved;if(mode==='base-move')currentBase=moved;return {blocking:[]};},
  localReviewPrompt,headRepoOf:async(_pr,live)=>{Object.assign(live,{headRepo:'me/r',prState:'OPEN',headOid:currentHead,headBranch:'fix',baseOid:base,baseBranch:'main'});return 'me/r';},
  pushTarget,baseRemote,ownFork,githubIdentity:async()=> 'me',evidenceFor,hookToolEnv,hookMissingCommit,publicationAuthorityDenied,
  verifySavedCandidate:async({commit,path})=>({commit,path,rebase:{base:currentBase,needsRefresh:true}}),
  branchHead:async()=>currentHead,hookToolchainPins:async()=>[],
  gh:null,publicationBase:async snapshot=>{if(snapshot.headRefOid!==currentHead)throw Error('PR head changed');return currentBase;},
  prepareAgentBases:async({prs})=>({bases:[{sha:prs[0].publicationBase}]}),
  verifyHookToolchain:async()=>({pins:[],versions:{}}),SLOW_GIT_MS,gitTimeout,gitRunner,retryLookup,restoreHookTools:async()=>{},cleanDiagnostic,hostCommits:new Set()};
 vm.runInNewContext(server.slice(server.indexOf('async function publishSaved'),server.indexOf('/* CI tests a PR merged with its base'))+'\nglobalThis.publish=publishSaved;',context);
 const opts={rules:'read repository rules',worker:{}};
 mode='stale';
 const stale=await context.publish(run,{...pr,mergeStateStatus:'BEHIND'},[path],opts);
 assert.equal(stale.publication.rebase.needsRefresh,true);
 assert.equal(reviews,0,'refresh the base before reviewing an obsolete repair');
 assert.equal(calls.some(a=>a.includes('push')),false);
 mode='move';
 const raced=await context.publish(run,pr,[path],opts);
 assert.equal(raced.publication.code,'published-head');assert.equal(calls.some(a=>a.includes('push')),false);
 assert.ok(calls.some(a=>a.includes('--is-ancestor')&&a.at(-2)===head&&a.at(-1)===commit));
 pr.headRefOid=currentHead=head;mode='base-move';
 delete run.evidence[commit].publicationValidation;
 const baseRace=await context.publish(run,pr,[path],opts);
 assert.equal(baseRace.publication.base,moved);assert.equal(baseRace.publication.rebase.needsRefresh,true);assert.equal(calls.some(a=>a.includes('push')),false);
 // A restart between independent review and the next gate must reuse
 // the passed review but still run the missing check and the push hook.
 run.evidence[commit].publicationValidation.complete=false;
 run.evidence[commit].publicationValidation.receipts.lean={ran:false};
 let leanAttempts=0;
 context.readOnlyTurn=async()=>{leanAttempts++;return null;};
 currentBase=base;mode='deny';
 const denied=await context.publish(run,pr,[path],opts);
 assert.equal(denied.publication.code,'publication-authority');assert.equal(denied.publication.base,base);
 assert.equal(leanAttempts,1);
 assert.equal(reviews,2,'an unchanged candidate reuses its verified review and check receipts');
 assert.equal(run.evidence[commit].publicationValidation.complete,true);
 const push=calls.find(a=>a.includes('push'));
 assert.ok(push.includes(`--force-with-lease=refs/heads/fix:${head}`));
 assert.ok(push.includes('git@github.com:me/r.git'));
 assert.equal((await context.publish(run,pr,[path],opts)).publication.code,'publication-authority');
 assert.equal(calls.filter(a=>a.includes('push')).length,1);
 // A different run lost the final transport response after updating GitHub.
 mode='disconnect';
 const other={permissions:{publish:true},prNext:{7:{outcome:'local',localCommit:commit}},goal:{rounds:[]}};
 context.verifyPublishedRefs=async()=>({fork:commit,pull:commit,signatures:[commit]});
 context.fetchPR=async()=>({...pr,headRefOid:commit});context.updatePR=Object.assign;
 await context.publish(other,pr,[path],opts);
 assert.equal(other.prNext[7].outcome,'pushed');
 assert.equal(other.evidence[commit].publicationReadback.pull,commit);
 assert.equal(calls.filter(a=>a.includes('push')).length,2,'a readback never repeats the push');
});

test('findings go back to the same conversation with the commit unpushed, and the last pass says Warp Speed pushes next',()=>{
  const f=[{rule:'r.md',file:'a.ts',line:3,finding:'wrong',fix:'right'}];
  const first=localFindingsMessage({commit:'abcdef123',blocking:f,pass:1}),last=localFindingsMessage({commit:'abcdef123',blocking:f,pass:LOCAL_PASSES});
  assert.match(first,/commit abcdef1 .*It is not pushed/s);
  assert.match(first,/- a\.ts:3 \(r\.md\): wrong Fix: right/);
  assert.match(first,/do not push/);
  assert.match(first,/reviews the new commit once more/);
  assert.match(last,/Warp Speed pushes the next commit/);
});

test('with a local review the agent commits and leaves the push to Warp Speed, in round 1 and every resumed round',()=>{
  assert.match(LOCAL_GATE,/do not push it: report outcome local/);
  assert.match(LOCAL_GATE,/granted publication scope and current project policy/);
  assert.match(LOCAL_GATE,/unique create-only proof ref/);
  assert.match(LOCAL_GATE,/leave the PR\/default branches untouched/);
  assert.ok(resumePrompt({round:2,message:'m',local:true}).includes(LOCAL_GATE));
  assert.ok(!resumePrompt({round:2,message:'m'}).includes(LOCAL_GATE));
  assert.match(server,/if\(spec\.publish&&spec\.scope\.some\(p=>p\.localReview\|\|p\.localTests\|\|p\.checks\)\)prompt\+=`\\n\$\{LOCAL_GATE\}`;/);
  assert.match(server,/resumePrompt\(\{round:run\.goal\.round,max:cap,message:d\.message\+hints\+githubMessageGuidance\(\[pr\.repo\]\),local:!publication&&!d\.prerequisite&&Boolean\(\(rules\|\|tests\|\|checks\)&&run\.permissions\?\.publish\),prerequisite:Boolean\(d\.prerequisite\)\}\)/);
});

test('Warp Speed reviews a saved commit before pushing it, at most twice per pushed head, in the owning worker',()=>{
  assert.match(server,/if\(rules&&worker&&passes<LOCAL_PASSES&&needsValidation&&!receipts\.review\)\{/);
  assert.match(server,/run\.goal\.localPasses=\{\.\.\.run\.goal\.localPasses,\[passKey\]:\(run\.goal\.localPasses\?\.\[passKey\]\|\|0\)\+1\}/);
  // Every Goal on the PR counts toward the cap, so a relaunch does not review the same pushed head twice more.
  assert.match(server,/const passes=store\.state\.runs\.reduce\(\(n,r\)=>n\+\(r\.goal\?\.localPasses\?\.\[passKey\]\|\|0\),0\);/);
  // A new candidate commit (each fix) must not reset the count, or the review and fix turns alternate without a push.
  assert.match(server,/const passKey=`\$\{pr\.repo\}#\$\{pr\.number\}@\$\{pr\.headRefOid\}`;/);
  assert.match(server,/quotaAssertRun\(run\);\s+const found=await reviewLocally\(/);
  assert.match(server,/if\(found\?\.blocking\.length\)\{[^\n]*\n\s+return \{findings:found\.blocking,commit:head,pass:passes\+1\};\}/);
  assert.match(server,/agentCommand\(\{agent:worker\.agent,readOnly:true,cwd:dir,/,'the reviewer is read-only');
});

test('a review-fix turn resumes the same conversation without using a Goal round or the PR budget',()=>{
  const start=server.indexOf('if(local?.findings||local?.tests||local?.pushFailed||local?.preflight||local?.lean){');
  const block=server.slice(start,server.indexOf('await settleLocalClaim(run,pr);',start));
  assert.match(block,/local:true/);
  assert.doesNotMatch(block,/run\.goal\.round\+\+/);
  assert.match(block,/resumePrompt\(\{round:run\.goal\.round,max:cap,message:message\+githubMessageGuidance\(\[pr\.repo\]\),local:true\}\)/);
  assert.match(block,/continue;/);
  assert.deepEqual(agentRounds([{by:'warpspeed'},{retryKeys:['retry']},{local:true},{interrupted:true},{by:'agent'}]),[{by:'agent'}]);
});

test('the failing test files come from the CI log: Vitest GitHub Actions and FAIL lines, Jest and pytest',()=>{
  const vitestGH='2026-10-28T15:20:58.8140268Z ##[error]AssertionError: expected false to be true\n\n- true\n+ false\n\n \x1b[36m❯\x1b[39m test/security/mcporter-supply-chain.test.ts:212:7\n\n ❯ src/lib/run.ts:40:3\n';
  assert.deepEqual(failedTestFiles(vitestGH),['test/security/mcporter-supply-chain.test.ts'],'source frames are not test files');
  assert.deepEqual(failedTestFiles(' FAIL  |integration| test/a.test.ts > suite > case\nFAIL src/b.spec.js\nFAILED tests/test_c.py::test_x - assert\nFAIL ../escape.test.ts'),['src/b.spec.js','test/a.test.ts','tests/test_c.py']);
  assert.deepEqual(failedTestFiles('all good'),[]);
});

test('a local test run blocks the push only when tests ran and failed',()=>{
  assert.ok(testsFailed(' FAIL  |cli| test/a.test.ts > x\n Test Files  1 failed (1)'));
  assert.ok(!testsFailed('sh: vitest: command not found'),'a missing tool is no test result');
  const m=localTestsMessage({commit:'abcdef123',command:'npx vitest run a',output:'x\nTests  2 failed',pass:1});
  assert.match(m,/merged with the base, as CI tests it/);assert.match(m,/update from the base/);assert.match(m,/do not push/);
});

test('NemoClaw reruns failed tests with its CLI shard command, on the commit merged with the base',()=>{
  assert.equal(localTestCommand(nemoclaw),'npx vitest run --project cli --project integration --project e2e-support --coverage=false {files}');
  assert.equal(localTestCommand('Local tests: `npm test`'),'','a command must name where the files go');
  assert.match(server,/const files=pr\.goalFailures\?\.head===pr\.headRefOid\?/,'only failures on the head the commit replaces');
  const fn=server.slice(server.indexOf('const dropCheckout='),server.indexOf('async function reviewLocally'));
  assert.match(fn,/'merge','--quiet','--no-commit','--no-ff',baseSha/,'the merge is never committed, so no hook runs');
  assert.match(fn,/catch\{await dropCheckout\(d,tree\);return null;\}/,'a conflicted merge is no test tree');
  assert.match(server,/finally\{if\(tree\)await dropCheckout\(d,tree\);\}/,'the throwaway checkout is always removed');
});

test('failed job logs are read with their terminal escapes, so the CI cause is never silently lost',()=>{
  assert.match(readFileSync(new URL('../lib/goal.js',import.meta.url),'utf8'),/gh\(\['api','--allow-escape-sequences',`\$\{base\}\/actions\/jobs\/\$\{job\.id\}\/logs`\]\)/);
});

test('a push the hooks refuse goes back to the agent with the hook output, and Linux installs stay out of the worktree',()=>{
  assert.match(server,/return \{pushFailed:\{commit:head,output\}\};/);
  assert.match(server,/if\(local\?\.findings\|\|local\?\.tests\|\|local\?\.pushFailed\|\|local\?\.preflight\|\|local\?\.lean\)\{/);
  assert.match(server,/A Linux container gets its own dependency install, never the node_modules or virtualenv of the worktree/);
  const m=pushFailedMessage({commit:'4c247aa0499',output:'Publication validation....Failed\nError: spawnSync prek ENOEXEC'});
  assert.match(m,/push of your commit 4c247aa failed in the repository's hooks/);assert.match(m,/ENOEXEC/);
  assert.match(m,/reinstalling its dependencies on the host/);assert.match(m,/do not push/);
});
