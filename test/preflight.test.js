import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PREFLIGHT_TRIES,couldNotRun,loadChecks,parseChecks,preflightKey,preflightMessage,preflightPlan,preflightPrompt,runPreflight,titlePlan,titleProblem} from '../lib/preflight.js';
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
});

test('a check runs only when files it watches change, with {files} and {base} filled in and quoted',()=>{
 const checks={preflight:[{name:'All',run:'npm run validate'},{name:'TS',run:'tsc {files}',files:'\\.ts$'},{name:'Range',run:'prek --from-ref {base}'}]};
 assert.deepEqual(preflightPlan(checks,['README.md'],{base:'v1'}),[{name:'All',command:'npm run validate'},{name:'Range',command:"prek --from-ref 'origin/v1'"}]);
 assert.equal(preflightPlan(checks,['a.ts',"it's.ts"])[1].command,`tsc 'a.ts' 'it'\\''s.ts'`);
 assert.deepEqual(preflightPlan(null,['a.ts']),[]);
});

test('a failing check holds the commit; one that cannot start here is left to CI',async()=>{
 const exec=async(cmd,args)=>{const c=args[1];if(c==='ok')return {stdout:''};const e=new Error('x');if(c==='missing'){e.code=127;e.stderr='sh: oxlint: command not found';}else{e.code=1;e.stdout='\x1b[31merror\x1b[0m: bad thing';e.stderr='';}throw e;};
 const {failed,skipped}=await runPreflight({dir:'/w',exec,plan:[{name:'A',command:'ok'},{name:'B',command:'missing'},{name:'C',command:'bad'}]});
 assert.deepEqual(failed.map(f=>[f.name,f.output]),[['C','error: bad thing']]);
 assert.deepEqual(skipped.map(f=>f.name),['B']);
 assert.ok(couldNotRun({killed:true},''));
 assert.ok(!couldNotRun({code:1},'1 problem'));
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
 assert.match(server,/async function publishSaved\(run,pr,dirs,\{rules='',tests='',checks=null,worker,stopped=\(\)=>false\}=\{\}\)/);
 assert.match(server,/const \{failed,skipped\}=await runPreflight\(\{dir:d,plan,exec,env:\{PR_TITLE:pr\.title\|\|''\}\}\);/);
 assert.match(server,/return tries\+1>=PREFLIGHT_TRIES\?\{preflightStuck:\{commit:head,failed\}\}:\{preflight:\{failed,tries\},commit:head\};/);
 assert.match(server,/if\(local\?\.preflightStuck\)\{[\s\S]{0,300}kind:'blocked'/);
 assert.match(server,/const \{failed,skipped\}=await runPreflight\(\{dir:h\.path,plan,exec,env:\{PR_TITLE:title\}\}\);/);
 assert.match(server,/fail\(`The preflight failed for #\$\{h\.number\}, so nothing was pushed/);
 assert.match(server,/if\(!spec\.readOnly\)prompt\+=preflightPrompt\(spec\.scope\);/);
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
