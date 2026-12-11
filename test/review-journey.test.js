// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import {test} from 'node:test';import assert from 'node:assert/strict';
import {rjAreas,rjChecks,rjCodeReview,rjCodeRows,rjGates,rjMatrix,rjProof,rjProofSteps,plainDashes,rjCoverage} from '../public/review-journey.js';
import {parseReviews} from '../lib/review-results.js';

const cmd=(at,text)=>({kind:'command',at:`2026-10-05T04:${at}Z`,text});
const run={scope:[{repo:'NVIDIA/NemoClaw'}],progress:[
 cmd('32:52.000',"/bin/zsh -lc \"git checkout --detach 93c87c6; git diff origin/main...HEAD --stat\"\n scripts/checks/extract-installer-pins.mts | 40 ++++\n package-lock.json | 12 +-\n test/install/installer-hash-check.test.ts | 30 +++\n 3 files changed\nExit: 0"),
 cmd('33:10.000',"/bin/zsh -lc \"sed -n '1,200p' NemoClaw/scripts/checks/extract-installer-pins.mts; cat ../gates.json\"\n...\nExit: 0"),
 cmd('33:20.000',"/bin/zsh -lc 'git diff origin/main...HEAD -- package-lock.json'\n...\nExit: 0"),
 cmd('37:55.000',"/bin/zsh -lc 'node_modules/.bin/vitest run test/install > ../tests.log 2>&1'\nExit: 1"),
 cmd('38:34.000',"/bin/zsh -lc 'npm run validate:pr > ../validate.log 2>&1'\nExit: 1"),
 cmd('38:40.000',"/bin/zsh -lc 'node_modules/.bin/vitest run test/install > ../base-tests.log 2>&1'\nExit: 1"),
 cmd('39:03.000',"/bin/zsh -lc 'npm run typecheck:cli > ../typecheck.log 2>&1'\nExit: 0"),
 cmd('43:09.000',"/bin/zsh -lc \"sed -n '20,105p' NemoClaw/scripts/checks/validate-pr.mts\"\n...\nExit: 0"),
 cmd('43:22.000',"/bin/zsh -lc \"python3 - <<'PY'\ns='''Validation: validate:pr passed.'''\nprint(s)\nPY\"\nExit: 0"),
 cmd('43:23.000',"/bin/zsh -lc \"python3 - <<'PY'\np.write_text('''p=subprocess.run(['node','--import','tsx','scripts/checks/validate-pr.mts'],cwd=repo)''')\nPY\npython3 run-validation.py\"\nExit: 0"),
]};
const result={summary:'Nine audit failures reproduce identically on base.',comment:'Ready to approve.\n\nEarlier findings:\n- Template provenance: fixed at 93c87c6.\n- Multiarch qualification: fixed at 93c87c6.\n\nNew findings: None.\n\nValidation: two reproduction tests: source acceptance passes on this head/fails on base.'};

test('validation counts wrapped validate:pr runs and sets base failures apart',()=>{
 const lanes=Object.fromEntries(rjChecks(run,result).map(l=>[l.name,l]));
 assert.deepEqual(Object.keys(lanes),['vitest','validate:pr','typecheck:cli']);
 assert.equal(lanes.vitest.state,'warn');assert.equal(lanes.vitest.word,'fails on base too');assert.ok(lanes.vitest.gate,'a base failure stays out of the PR tally');
 assert.equal(lanes['validate:pr'].state,'pass','the Python wrapper run is the last validate:pr run and it passed');
 assert.match(lanes['validate:pr'].reason,/Ran 2 times: 1 passed, 1 failed/,'reading the script or quoting its name is not a run');
 assert.equal(lanes['typecheck:cli'].state,'pass');
});

test('PR gates: reported results win, older reviews show only what they read',()=>{
 const older=Object.fromEntries(rjGates({progress:[cmd('42:32.000',"/bin/zsh -lc 'gh pr view 1 --json statusCheckRollup > s.json'\nExit: 0"),cmd('42:40.000',"/bin/zsh -lc 'gh run download 9 -n advisor-report'\nExit: 0")]},{}).map(g=>[g.name,g.word||g.state]));
 assert.deepEqual(older,{CI:'read, no result','PR Advisor':'read, no result'},'a bot the review never read and never reported is not shown as a lane');
 const text='```warpspeed-reviews\n'+JSON.stringify({error:null,summary:'',reviews:[{url:'https://github.com/o/r/pull/1',head:'a'.repeat(40),verdict:'ready-not-posted',gates:[{name:'CI',state:'passed',detail:'31 checks green'},{name:'CodeRabbit',state:'pending',detail:'review not finished'},{name:'Signatures',state:'failed',detail:'1 unsigned commit'},{name:'bogus',state:'great'}],proof:{kind:'bug',state:'reproduced-and-fixed',detail:'test fails on base, passes on head'}}]})+'\n```';
 const [rv]=parseReviews(text,'o/r').reviews;
 assert.equal(rv.gates.length,3,'a gate with an unknown state is dropped');
 const lanes=Object.fromEntries(rjGates({progress:[]},rv).map(g=>[g.name,g.state==='warn'?g.word:g.state]));
 assert.deepEqual(lanes,{CI:'pass',CodeRabbit:'pending',Signatures:'fail'},'only reported bots appear; applicability comes from the review');
 assert.equal(rjProof(rv).state,'pass');assert.equal(rjProof(rv).name,'bug reproduced, then fixed');
 assert.equal(rjProof({...rv,proof:{kind:'feature',state:'not-attempted',detail:''}}).word,'not attempted');
 assert.equal(rjProof(result).state,'pass','an older review that said it reproduced on base counts, quoted');
 assert.equal(rjProof({comment:'Ready to approve.'}).word,'not recorded');
});

test('code review reports the changed files the agent opened and what it found',()=>{
 const c=rjCodeReview(run,result);
 assert.equal(c.changed,3);
 assert.deepEqual(c.opened,['scripts/checks/extract-installer-pins.mts','package-lock.json']);
 assert.equal(c.diff,false,'the only diff was limited to package-lock.json');assert.equal(c.findings,0);assert.equal(c.earlier,2);assert.equal(c.fixed,2);
 assert.equal(rjCodeReview({progress:[]},null),null,'no recorded reading, no station claim');
});

test('readiness matrix lists every step, the checks under it, and steps never recorded', () => {
  const code = rjCodeReview(run);
  const rows = rjCodeRows(code);
  assert.equal(rows[0].name, 'Diff');
  assert.ok(rows.some(r => r.name === 'scripts/checks/extract-installer-pins.mts' && r.status === 'opened'));
  assert.ok(rows.some(r => r.name === 'test/install/installer-hash-check.test.ts' && r.status === 'not seen'));
  const stations = [['inbox', 'Requested'], ['book', 'Skills'], ['file', 'Code review'], ['terminal', 'Validate'], ['eye', 'Decision']];
  const entry = {frames: [[0, 'Asked', '', '@a'], [2, 'Read', '', '1/3 files'], [3, 'Ran', '', '1/2 passed', 'topaz']],
    subs: {2: rows}, islands: {3: rjChecks(run)}};
  const m = rjMatrix(entry, stations);
  assert.deepEqual(m.map(s => [s.label, s.state, s.status]), [
    ['Requested', 'pass', '@a'], ['Skills', 'skip', 'not recorded'], ['Code review', 'pass', '1/3 files'],
    ['Validate', 'warn', '1/2 passed'], ['Decision', 'pending', 'not reached']]);
  assert.equal(m[2].checks.length, rows.length);
  assert.ok(m[3].checks.length >= 1);
});

test('code review areas: each core area is a lane, unjudged ones say so, project areas follow', () => {
  assert.deepEqual(rjAreas(null), []);
  const old = rjAreas({comment: 'LGTM'});
  assert.equal(old.length, 9);
  assert.ok(old.every(l => l.state === 'warn' && l.word === 'not judged' && /before reviews reported/.test(l.reason)));
  const lanes = rjAreas({areas: [{area: 'design', verdict: 'pass', detail: 'src/a.ts:4 follows the adapter'}, {area: 'tests', verdict: 'concern', detail: 'no failure case'},
    {area: 'performance', verdict: 'n/a', detail: 'no hot path'}, {area: 'security: secrets', verdict: 'fail', detail: 'token logged'}]});
  const by = id => lanes.find(l => l.id === id);
  assert.equal(by('area-design').state, 'pass');
  assert.equal(by('area-tests').word, 'concern');
  assert.equal(by('area-performance').word, 'not applicable');
  assert.equal(by('area-intent').reason, 'The review gave no verdict on this area.');
  assert.deepEqual([lanes.at(-1).name, lanes.at(-1).state, lanes.at(-1).icon], ['Secrets', 'fail', 'shield'], 'a security rubric category drops its prefix; the shield marks it');
});

test("proof splits into ordered steps by the kind of change", () => {
  const st = (proof, extra = {}) => rjProofSteps({ proof, ...extra }).map(l => [l.name, l.state, l.word || ""]);
  assert.deepEqual(st({ kind: "bug", state: "reproduced-and-fixed", detail: "" }), [["Reproduced on base", "pass", ""], ["Fixed on head", "pass", ""]]);
  assert.deepEqual(st({ kind: "bug", state: "fixed-not-reproduced", detail: "" }), [["Reproduced on base", "warn", "not reproduced first"], ["Fixed on head", "pass", ""]]);
  assert.deepEqual(st({ kind: "bug", state: "not-reproducible", detail: "" }), [["Reproduced on base", "warn", "could not reproduce"], ["Fixed on head", "warn", "unverified"]]);
  assert.deepEqual(st({ kind: "feature", state: "not-attempted", detail: "" }).map(s => s[2]), ["not attempted", "not attempted"]);
  assert.deepEqual(st({ kind: "docs", state: "unchanged", detail: "" }), [["Behavior unchanged", "pass", ""]]);
  const reported = st({ kind: "bug", state: "fixed-not-reproduced", detail: "", steps: [{ step: "fixed", state: "passed", detail: "head" }, { step: "reproduce", state: "not-run", detail: "" }] });
  assert.deepEqual(reported, [["Reproduced on base", "warn", "not run"], ["Fixed on head", "pass", ""]], "reported steps keep the kind order");
  assert.deepEqual(rjProofSteps({ comment: "Ready to approve." }).map(l => l.word || ""), ["not recorded"]);
  assert.deepEqual(rjProofSteps(null), []);
});

test("review text loses em and en dashes", () => {
  assert.equal(plainDashes("- Template provenance \u2014 fixed at 93c87c6: ok."), "- Template provenance: fixed at 93c87c6: ok.");
  assert.equal(plainDashes("No blocker \u2014 checks pass."), "No blocker, checks pass.");
  assert.equal(plainDashes("Lines 10\u201312 changed."), "Lines 10-12 changed.");
  assert.equal(plainDashes(null), "");
});

test("coverage lists each earlier concern and whether the comment tells the author", () => {
  const result = {
    comment: "1. credentials-add.ts:418 creates the native provider without its ownership receipt, so registration then selection fails. 2. doctor-inference.ts:223 probes the shared route.",
    gates: [{ name: "Merge state", state: "pending", detail: "GitHub reports BLOCKED." }, { name: "CI", state: "passed" }],
    areas: [
      { area: "correctness", verdict: "fail", detail: "registration fails at credentials-add.ts:418" },
      { area: "operations", verdict: "fail", detail: "sandbox/doctor-inference.ts:223 probes the shared endpoint" },
      { area: "security", verdict: "concern", detail: "Real OpenShell enforcement and agent credential isolation remain unqualified." },
      { area: "docs", verdict: "pass", detail: "" },
    ],
    proof: { kind: "feature", state: "exercised", steps: [{ step: "acceptance", state: "failed", detail: "Provider registration then selection fails with missing ownership receipt on head." }, { step: "exercised", state: "passed" }] },
  };
  const cov = rjCoverage(result);
  assert.deepEqual(cov.map(c => [c.name, c.covered]), [["Correctness", true], ["Operations", true], ["Security", false], ["Acceptance criteria met", true]]);
  assert.equal(rjCoverage({ ...result, comment: result.comment + " Security: add live credential isolation evidence." }).every(c => c.covered), true);
  const stale = rjCoverage({ ...result, gates: [{ name: "Base freshness", state: "failed", detail: "Branch is behind v1." }, { name: "CodeRabbit", state: "not-applicable" }] });
  assert.deepEqual(stale.filter(c => c.station === "PR gates").map(c => [c.name, c.covered]), [["Base freshness", false]]);
  assert.deepEqual(rjCoverage(null), []);
});

test('code review coverage uses the PR file list, a git -C diff and clone-relative paths',()=>{
 const c=(t,x)=>({kind:'command',at:`2026-10-05T04:${t}Z`,text:x});
 const run={scope:['NVIDIA/NemoClaw'],progress:[
  c('10:00.000',"/bin/zsh -lc \"git -C repo diff 24a38a6...HEAD -- src/lib/actions/inference-set.ts > evidence/i.diff\"\nExit: 0"),
  c('11:00.000',"/bin/zsh -lc \"sed -n '1,80p' repo/src/lib/state/paths.ts; nl -ba repo/vitest.config.ts\"\nExit: 0"),
  c('12:00.000',"/bin/zsh -lc 'git -C repo diff 24a38a6...HEAD > evidence/all.diff'\nExit: 0")]};
 const partial=rjCodeReview({...run,progress:run.progress.slice(0,2)},null,{files:['src/lib/actions/inference-set.ts']});
 assert.equal(partial.diff,false,'a diff of one path is not the PR diff');
 assert.deepEqual(partial.opened,['src/lib/actions/inference-set.ts'],'but that file counts as seen');
 const files=['src/lib/state/paths.ts','src/lib/actions/inference-set.ts','docs/reference/commands.mdx'];
 assert.equal(rjCodeReview(run,null,{files}).diff,false,'a diff saved to a file nobody opened was not read');
 run.progress.push(c('13:00.000',"/bin/zsh -lc 'sed -n 1,400p evidence/all.diff'\nExit: 0"));
 const code=rjCodeReview(run,null,{files});
 assert.equal(code.diff,true,'git -C <dir> diff of the whole range is the PR diff once it is read');
 const two={scope:['NVIDIA/NemoClaw'],reviewUrls:['u/1','u/2'],status:'completed',progress:[c('14:00.000',"/bin/zsh -lc 'git -C repo diff main...HEAD --stat'\n a.ts | 2 +\n b.ts | 3 +\nExit: 0")]};
 assert.equal(rjCodeReview(two),null,'a run over several PRs does not guess one PR\'s files from its diff stats');
 assert.deepEqual(rjCodeReview({...two,progress:[]},null,{files:['a.ts']}).opened,[],'a finished review that opened nothing still shows 0 of N');
 assert.deepEqual(code.opened.sort(),['src/lib/actions/inference-set.ts','src/lib/state/paths.ts'],'repo/ is the clone folder, not part of the path');
 assert.equal(code.context,1,'vitest.config.ts was read for context, outside the change');
 const rows=Object.fromEntries(rjCodeRows(code).map(r=>[r.name,r]));
 assert.equal(rows['Changed files opened'].status,'2/3');
 assert.equal(rows['docs/reference/commands.mdx'].status,'diff only');
 assert.equal(rows['Other files read'].status,'1');
 const blind=rjCodeRows(rjCodeReview({scope:['NVIDIA/NemoClaw'],progress:[run.progress[1]]},null,{files:['docs/x.md','src/lib/state/paths.ts']}));
 assert.equal(blind.find(r=>r.name==='docs/x.md').status,'not seen','no diff and not opened is not seen');
});

test('a file only counted with wc in a compound command is not opened',async()=>{
  const {rjCodeReview}=await import('../public/review-journey.js');
  const run={scope:['o/r'],status:'completed',progress:[{kind:'command',at:'2026-10-05T04:10:00Z',text:"/bin/zsh -lc \"wc -l repo/docs/a.mdx; sed -n '1,9p' repo/src/b.ts\"\nExit: 0"}]};
  assert.deepEqual(rjCodeReview(run,null,{files:['docs/a.mdx','src/b.ts']}).opened,['src/b.ts']);
});
