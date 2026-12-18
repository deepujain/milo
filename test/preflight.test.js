// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {checkoutBase,PREFLIGHT_TRIES,bodyProblem,couldNotRun,loadChecks,parseChecks,preflightKey,preflightMessage,preflightPlan,preflightPrompt,runPreflight,stationCommand,stationFor,stationHints,titlePlan,titleProblem} from '../lib/preflight.js';
import {execFileSync} from 'node:child_process';
import {autoFixes} from '../lib/improve.js';
import {selfApplyPrompt,selfImprovePrompt} from '../lib/run-archive.js';
import {discoverProjects} from '../lib/projects.js';

const read=p=>readFileSync(new URL(`../${p}`,import.meta.url),'utf8');
const server=read('server.js');

test('checks.json declares preflight commands and a title rule; anything malformed is dropped, not guessed',()=>{
 assert.equal(parseChecks('not json'),null);
 assert.equal(parseChecks('{}'),null);
 const c=parseChecks(JSON.stringify({preflight:[{name:'Lint',run:'npx eslint {files}',files:'\\.js$'},{name:'no run'},{name:'Bad',run:'x',files:'('}],title:{pattern:'^fix: ',hint:'h'}}));
 assert.deepEqual(c.preflight.map(x=>x.name),['Lint']);
 assert.deepEqual(c.title,{pattern:'^fix: ',hint:'h'});
 assert.deepEqual(c.stations,[]);
});

test('a check runs only when files it watches change, with {files} and {base} filled in and quoted',()=>{
 const checks={preflight:[{name:'All',run:'npm run validate'},{name:'TS',run:'tsc {files}',files:'\\.ts$'},{name:'Range',run:'prek --from-ref {base}'}]};
 assert.deepEqual(preflightPlan(checks,['README.md'],{base:'v1'}),[{name:'All',command:'npm run validate'},{name:'Range',command:"prek --from-ref 'origin/v1'"}]);
 assert.equal(preflightPlan(checks,['a.ts',"it's.ts"])[1].command,`tsc 'a.ts' 'it'\\''s.ts'`);
 assert.equal(preflightPlan(checks,['README.md'],{base:'v1',baseRef:'a'.repeat(40)})[1].command,`prek --from-ref '${'a'.repeat(40)}'`);
 assert.deepEqual(preflightPlan(null,['a.ts']),[]);
});

test('a failing check holds the commit; one that cannot start here is left to CI',async()=>{
 const exec=async(cmd,args)=>{const c=args[1];if(c==='ok')return {stdout:''};const e=new Error('x');if(c==='missing'){e.code=127;e.stderr='sh: oxlint: command not found';}else{e.code=1;e.stdout='\x1b[31merror\x1b[0m: bad thing';e.stderr='';}throw e;};
 const {failed,skipped}=await runPreflight({dir:'/w',exec,plan:[{name:'A',command:'ok'},{name:'B',command:'missing'},{name:'C',command:'bad'}]});
 assert.deepEqual(failed.map(f=>[f.name,f.output]),[['C','error: bad thing']]);
 assert.deepEqual(skipped.map(f=>f.name),['B']);
 assert.ok(couldNotRun({killed:true},''));
 assert.ok(!couldNotRun({code:1},'1 problem'));
 assert.ok(couldNotRun({code:134},'FATAL ERROR: Reached heap limit Allocation failed - JavaScript heap out of memory'),'running out of heap is this machine, not the commit');
});

test('a heap crash whose stack trace runs past the kept output is still skipped, not failed',async()=>{
 const stack=Array.from({length:200},(_,i)=>`${i}: 0x12614f6ec`).join('\n');
 const exec=async()=>{throw Object.assign(new Error('exit 134'),{code:134,stdout:'',stderr:`FATAL ERROR: Reached heap limit Allocation failed - JavaScript heap out of memory\n${stack}`});};
 const {failed,skipped}=await runPreflight({dir:'/x',plan:[{name:'CLI type check',command:'npm run -s typecheck:cli'}],exec});
 assert.equal(failed.length,0);assert.equal(skipped.length,1);
});

test('titles meet the repository\'s own rule before a PR opens',()=>{
 const checks={preflight:[],title:{pattern:'^(feat|fix)(\\(.+\\))?: \\S',hint:'Conventional Commits',run:'commitlint'}};
 assert.equal(titleProblem(checks,'fix(cli): stop the crash'),'');
 assert.match(titleProblem(checks,'Fix the crash'),/does not match .*Conventional Commits/);
 assert.deepEqual(titlePlan(checks),[{name:'PR title',command:'commitlint'}]);
 assert.equal(titleProblem(null,'anything'),'');
});

test('the agent is told the checks and that a failing commit is not pushed; the last try says the Goal stops',()=>{
 const p=preflightPrompt([{repo:'o/r',checks:{preflight:[{name:'Hooks',run:'npm run validate:pr'}],title:{pattern:'^fix: '}}},{repo:'o/none'}]);
 assert.match(p,/does not push a commit that fails them/);
 assert.match(p,/o\/r: Hooks: `npm run validate:pr`\. PR titles must pass the pattern \^fix: /);
 assert.ok(!p.includes('o/none'));
 assert.equal(preflightPrompt([{repo:'o/none'}]),'');
 const failed=[{name:'B',command:'b',output:'out'},{name:'A',command:'a',output:'o2'}];
 assert.equal(preflightKey(failed),'A|B');
 assert.match(preflightMessage({commit:'abcdef123',failed,tries:0}),/abcdef1.*not pushed[\s\S]*B: b\nLast lines of its output:\nout[\s\S]*runs them again/);
 assert.match(preflightMessage({commit:'abcdef123',failed,tries:PREFLIGHT_TRIES-1}),/last try/);
});

test('every push Warp Speed makes runs the preflight first: Goal repairs and new PRs alike',()=>{
 assert.match(server,/async function publishSaved\(run,pr,dirs,\{rules='',tests='',checks=null,worker,stopped=\(\)=>false,userAuthority=''\}=\{\}\)/);
 assert.match(server,/const \{failed,skipped\}=await runPreflight\(\{dir:work,plan,exec,env:\{\.\.\.env,PR_TITLE:pr\.title\|\|''\}\}\);/);
 assert.match(server,/return tries\+1>=PREFLIGHT_TRIES\?\{preflightStuck:\{commit:head,failed\}\}:\{preflight:\{failed,tries\},commit:head\};/);
 assert.match(server,/if\(local\?\.preflightStuck\)\{[\s\S]{0,300}kind:'blocked'/);
 assert.match(server,/const \{failed,skipped\}=await runPreflight\(\{dir:h\.path,plan,exec,env:\{PR_TITLE:title,PR_BODY:body\}\}\);/);
 assert.match(server,/fail\(`The preflight failed for #\$\{h\.number\}, so nothing was pushed/);
 assert.match(server,/if\(!spec\.readOnly&&!spec\.selfApply\)prompt\+=preflightPrompt\(spec\.scope,WS_CHECK\);/);
 const push=server.indexOf("const push=()=>git(h.path,['push'");
 assert.ok(server.indexOf('runPreflight({dir:h.path')<push,'the preflight runs before the push');
});

test('NemoClaw\'s checks are the commands its own CI and hooks run, and branch projects bring their own',async()=>{
 const projects=await discoverProjects(new URL('../library',import.meta.url).pathname);
 const main=projects.find(p=>p.id==='nvidia--nemoclaw'),v1=projects.find(p=>p.id==='nvidia--nemoclaw--v1');
 assert.ok(main.checks.preflight.some(c=>c.run.includes('validate:pr')));
 assert.match(main.checks.title.run,/commitlint/);
 assert.ok(v1.checks.preflight.every(c=>c.run.startsWith('cargo ci')),'v1 is the Rust workspace');
 assert.equal(loadChecks(''),null);
});

test('Learn turns a mechanical correction into a check before it writes guidance',()=>{
 const pr={url:'https://github.com/o/r/pull/1',number:1,state:'MERGED',repo:'o/r'};
 const p=selfImprovePrompt('/d',pr,'/root');
 assert.match(p,/check \(a mechanical correction a command can catch before the push/);
 assert.match(p,/"fix":"check\|library\|project\|engine\|none"/);
 assert.deepEqual(autoFixes([{fix:'check',problem:'p',proposal:'add the lint',savesMins:30}]).map(f=>f.fix),['check']);
 assert.match(selfApplyPrompt(pr,'/root',[{fix:'check',problem:'p',proposal:'x'}]),/A check fix adds an entry to the project's checks\.json/);
 assert.match(read('library/playbooks/continuous-learning.md'),/A correction a command can catch becomes\n   a check in the project's `checks\.json`/);
});

test('stations map each CI check to the command that reproduces it, with the failing tests filled in',()=>{
 const checks=parseChecks(JSON.stringify({stations:[{check:'cli-test',run:'vitest run {tests}'},{check:'static-checks',run:'npm run validate'},{check:'no run'}]}));
 assert.equal(checks.stations.length,2);
 assert.equal(stationFor(checks,'cli-test-shards (3)').check,'cli-test');
 assert.equal(stationFor(checks,'CLI-TESTS').check,'cli-test');
 assert.equal(stationFor(checks,'e2e'),null);
 assert.equal(stationCommand(checks.stations[0],{tests:['a.test.ts']}),"vitest run 'a.test.ts'");
 assert.equal(stationCommand(checks.stations[0]),'vitest run');
 const h=stationHints(checks,[{name:'cli-test-shards (1)'},{name:'cli-test-shards (1)'},{name:'static-checks'},{name:'CodeRabbit'}],{tool:'/ws/scripts/ws-check.mjs',project:'p',tests:['b.test.ts']});
 assert.match(h,/- cli-test-shards \(1\): `vitest run 'b\.test\.ts'`\n- static-checks: `npm run validate`/);
 assert.ok(!h.includes('CodeRabbit'));
 assert.match(h,/node \/ws\/scripts\/ws-check\.mjs p station "<check name>"/);
 assert.equal(stationHints(checks,[{name:'CodeRabbit'}]),'');
});

test('a PR description rule holds new PRs to the repository\'s DCO line',()=>{
 const checks=parseChecks(JSON.stringify({body:{pattern:'^Signed-off-by:\\s+.+\\s+<[^<>]+>$',hint:'DCO'}}));
 assert.equal(bodyProblem(checks,'Summary\r\n\r\nSigned-off-by: A B <a@b.c>\r\n'),'');
 assert.match(bodyProblem(checks,'Summary'),/description does not match.*DCO/);
 assert.match(bodyProblem(null,'## Handwritten 1-3 sentence description\n\n[insert handwritten description here]\n'),/template placeholder \[insert handwritten description here\]/,'a leftover template placeholder is never published');
 assert.equal(bodyProblem(null,'## Handwritten 1-3 sentence description\n\nKeys with bad durations now get a 400.\n'),'');
});

test('every Goal round names the local command for each failed check, and the agent gets ws-check',()=>{
 assert.match(server,/const hints=stationHints\(checks,failedChecks\(pr\),\{tool:WS_CHECK,/);
 assert.match(server,/message:d\.message\+hints\+githubMessageGuidance\(\[pr\.repo\]\),local:!publication&&!d\.prerequisite&&Boolean\(\(rules\|\|tests\|\|checks\)&&run\.permissions\?\.publish\)/);
 assert.match(server,/preflightPrompt\(spec\.scope,WS_CHECK\)/);
 assert.match(preflightPrompt([{repo:'o/r',checks:{preflight:[],stations:[{check:'lint',run:'npm run lint'}]}}],'/t.mjs'),/Local commands for its CI checks: lint: `npm run lint`[\s\S]*node \/t\.mjs <project> station/);
});

test('ws-check lists a project\'s checks and runs one station by CI check name',()=>{
 const tool=new URL('../scripts/ws-check.mjs',import.meta.url).pathname;
 const list=execFileSync('node',[tool,'nemoclaw','list'],{encoding:'utf8'});
 assert.match(list,/station +cli-test: npx vitest run/);
 assert.match(list,/station +dco-check: /);
 const run=(body)=>{try{return execFileSync('node',[tool,'nvidia--nemoclaw','station','dco-check','--body-file',body],{encoding:'utf8'});}catch(e){return `exit ${e.status}: ${e.stdout}`;}};
 const dir=new URL('../artifacts/',import.meta.url).pathname;
 execFileSync('mkdir',['-p',dir]);
 execFileSync('sh',['-c',`printf 'x\\n\\nSigned-off-by: A B <a@b.c>\\n' > ${dir}dco-ok.md; printf 'x\\n' > ${dir}dco-bad.md`]);
 assert.match(run(`${dir}dco-ok.md`),/dco-check: passed/);
 assert.match(run(`${dir}dco-bad.md`),/^exit 1: [\s\S]*dco-check: failed/);
 assert.throws(()=>execFileSync('node',[tool,'nope','list'],{stdio:'pipe'}),e=>e.status===2);
});

test('the checkout default branch is the preflight base when the project names none',async()=>{
 const run=(cmd,args)=>{assert.deepEqual([cmd,...args],['git','symbolic-ref','--short','refs/remotes/origin/HEAD']);return {stdout:'origin/master\n'};};
 assert.equal(await checkoutBase(run),'master');
 assert.equal(await checkoutBase(()=>{throw Error('no origin/HEAD');}),'','a checkout without origin/HEAD falls back to the caller default');
});
