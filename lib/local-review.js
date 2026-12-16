// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

/* The review gates a project runs after CI, run on this machine before the push instead. A repair commit is reviewed by
   a separate read-only agent against the rules the project checks in for those gates (its adapter names them), so a
   finding costs minutes and one more commit, not a push and the whole CI and review cycle after it. Only a commit the
   review clears, or one still flagged after LOCAL_PASSES reviews, is pushed. */
export const LOCAL_PASSES=2;
export const LOCAL_REVIEW_MS=25*60000;
export const LOCAL_TESTS_MS=20*60000;

// "Local review: `tools/x/*.md` on the base" in a project adapter: the rule files, as a git pathspec.
export const localReviewRules=text=>/^[-*]?\s*Local review:\s*`([^`]+)`/mi.exec(String(text||''))?.[1]?.trim()||'';

// "Local tests: `npx vitest run {files}`": the command that reruns the test files CI failed, on this machine.
export const localTestCommand=text=>/^[-*]?\s*Local tests:\s*`([^`]*\{files\}[^`]*)`/mi.exec(String(text||''))?.[1]?.trim()||'';
const TEST_FILE=/\.(?:test|spec)\.[cm]?[jt]sx?$|(?:^|\/)test_[\w-]+\.py$|_test\.(?:py|go)$/;
/* The test files a CI job log reports as failing: Vitest and Jest FAIL lines, the "❯ file:line:col" a Vitest failure
   points at under its GitHub Actions reporter, and pytest FAILED lines. */
export function failedTestFiles(log){
 const out=new Set(),text=String(log||'').replace(/\x1b\[[0-9;?]*[A-Za-z]/g,'');
 const found=[...text.matchAll(/\bFAIL(?:ED)?\s+(?:\|[^|\n]+\|\s+)?([\w./@-]+?)(?:::|\s|$)/g),...text.matchAll(/❯\s+([\w./@-]+?):\d+(?::\d+)?\s*$/gm)];
 for(const m of found)if(TEST_FILE.test(m[1])&&!m[1].includes('..'))out.add(m[1].replace(/^\.\//,''));
 return [...out].sort().slice(0,40);
}
// Output that shows tests ran and some failed; anything else (missing dependencies, a broken build) is not a test result.
export const testsFailed=output=>/(?:^|\s)(?:FAIL|FAILED)\s|\b\d+ failed\b/.test(String(output||''));

export function localTestsMessage({commit,command,output,pass}){
 return `Warp Speed reran the test files CI failed on the pushed head against your commit ${commit.slice(0,7)} merged with the base, as CI tests it, on this machine, and they still fail. It is not pushed. If they pass on your branch alone, the cause is in what the base changed: update from the base. Command: ${command}
Last lines of its output:
${String(output||'').trim().split('\n').slice(-60).join('\n')}
Fix what this PR causes, run the same command until it passes, and amend or add a signed commit. Then end with outcome local and next: wait-review again; do not push. ${pass>=LOCAL_PASSES?'This is the last local check: Warp Speed pushes the next commit.':'Warp Speed checks the new commit once more before pushing it.'}`;
}

export function pushFailedMessage({commit,output,stage}){
 if(stage)return output;
 return `Warp Speed's push of your commit ${commit.slice(0,7)} failed in the repository's hooks on this machine. Nothing was pushed. The hook output:
${String(output||'').trim()}
Fix the cause. If the hook could not run at all (a tool that will not execute here, a missing dependency), repair this worktree's environment for this machine, for example by reinstalling its dependencies on the host, instead of changing code. If the hook found a real problem, fix it and amend or add a signed commit. Run the same hook locally until it passes, then end with outcome local and next: wait-review; do not push. Warp Speed pushes it again.`;
}

const PROOF_REF_GATE=`The existing-PR publication gate above protects the actual PR branch. When this run's granted publication scope and current project policy allow a separate secretless validation ref in the contributor's own fork, do not mistake that proof ref for the PR branch. Follow the project's documented proof route after independent review of the candidate and trusted harness; use a unique create-only proof ref, reconcile an existing submission before any write, and never overwrite a ref or duplicate a workflow. Pin and verify the candidate SHA, base, harness and results. Keep untrusted execution secretless and isolated, preserve every required approval and hook boundary, and leave the PR/default branches untouched until the actual repair qualifies for guarded publication. This validation route does not authorize another contribution PR, merge, credentialed execution or any project-policy exception.`;

export const LOCAL_GATE=`Before pushing, keep each repair to the selected existing PR as a signed commit in its worktree and do not push it: report outcome local with next: wait-review. Warp Speed checks the commit on this machine (the project's preflight checks, the tests CI failed and its review-gate rules, whichever the project has), sends back any failure or finding in this conversation, and pushes the commit with the repository's hooks once it is clear. A separately authorized prerequisite PR needs its own first push, which this existing-PR gate does not prohibit: complete the project's validation, independent review and guarded publication with hooks enabled. If prepared but unpublished, report outcome upstream, next wait-upstream and prerequisite: {"commit":"<full signed SHA>"}, with the exact blocker in reason. Never report a separate prerequisite as a local repair to the selected PR.\n${PROOF_REF_GATE}`;

export function localReviewPrompt({repo,number,base,baseRef=`origin/${base}`,remote,commit,rules}){
 const dir=rules.replace(/[^/]*[*?[].*$/,'')||'.';
 return `You are a pre-push reviewer for ${repo} PR #${number}. Nothing you do may change files, commits, branches or GitHub. You are in the repair worktree at commit ${commit}. This is a local review: use local git and files only. Do not query GitHub, connectors or MCP integrations; the parent owns all remote reads and authority checks. If a required local input is missing, report that exact missing input rather than attempting a separate authentication path.
The project's review gate runs the rule files matching ${rules} after CI. Read them from ${baseRef}: list them with git ls-tree -r --name-only ${baseRef} -- ${dir} and read each with git show ${baseRef}:<path>.
Review the whole change the PR proposes, git diff ${baseRef}...${commit}, against every rule file, as each of those reviewers would on GitHub. The commits not yet pushed are git log ${remote}..${commit}; look hardest at them, but a finding anywhere in the change counts.
For every specialist, give an explicit disposition (clear, blocking or not-applicable) and evidence from the code, tests and owning guidance. Account for every rule file you read, including specialists with zero code findings. Do not claim clear when a required obligation remains unresolved.
Check documentation consistency against the parent and proposed behavior: trace changed commands, diagnostics, recovery, interfaces and ownership into the documentation and explanatory text that owns them. Cite the source and owning text, or explain why no update is required.
Record covered and unresolved required E2E obligations with evidence. A selector or a passing unrelated suite is not proof of coverage: identify the scenario and assertion covering the changed behavior. Preserve the hosted gate's semantics: an unresolved E2E obligation can block with zero code findings. Distinguish missing test coverage from live execution still required after publication; do not dispatch E2E or change the hosted gate's requirements.
Report what the gate would block on: a concrete defect, regression, missing required test, documentation drift or rule the change breaks, with the file and line when available. Leave out style preferences, praise and anything the rules call optional or advisory. Read the code before claiming a defect; if you are not sure, record the unresolved obligation instead of claiming clearance.
End with exactly one fenced block:
\`\`\`warpspeed-local-review
{"blocking":[{"rule":"<rule file>","file":"<path>","line":<n>,"finding":"<what is wrong>","fix":"<smallest change that clears it>"}],"specialists":[{"rule":"<rule file>","disposition":"clear|blocking|not-applicable","evidence":"<paths, assertions and reason>"}],"documentation":{"disposition":"consistent|blocking|not-applicable","evidence":"<behavior and owning text compared>"},"e2e":{"covered":[{"rule":"<rule file>","evidence":"<scenario, assertion and receipt>"}],"unresolved":[{"rule":"<rule file>","evidence":"<required coverage still missing>","fix":"<what clears it>"}]}}
\`\`\`
Local clearance requires an empty blocking list, no blocking specialist or documentation disposition, and no unresolved required E2E obligations. Hosted checks still decide readiness after publication.`;
}

// The findings in the reviewer's last message, or null when it gave none in the expected form.
export function parseLocalReview(text){
 const m=[...String(text||'').matchAll(/```warpspeed-local-review\s*\n([\s\S]*?)```/g)].at(-1);if(!m)return null;
 let v;try{v=JSON.parse(m[1]);}catch{return null;}
 if(!Array.isArray(v?.blocking))return null;
 const blocking=v.blocking.filter(f=>f&&String(f.finding||'').trim()).map(f=>({rule:String(f.rule||''),file:String(f.file||''),line:Number(f.line)||0,finding:String(f.finding).trim(),fix:String(f.fix||'').trim()}));
 // Old nonempty receipts still carry useful findings; an old empty code-only receipt cannot establish clearance.
 if(!v.specialists&&!v.documentation&&!v.e2e)return blocking.length?{blocking}:null;
 const hasText=s=>typeof s==='string'&&s.trim(),evidence=o=>o&&hasText(o.evidence),specialists=v.specialists,documentation=v.documentation,e2e=v.e2e;
 if(!Array.isArray(specialists)||!specialists.length||specialists.some(s=>!evidence(s)||!hasText(s.rule)||!['clear','blocking','not-applicable'].includes(s.disposition))||new Set(specialists.map(s=>s.rule)).size!==specialists.length)return null;
 if(!evidence(documentation)||!['consistent','blocking','not-applicable'].includes(documentation.disposition))return null;
 if(!Array.isArray(e2e?.covered)||!Array.isArray(e2e?.unresolved)||[...e2e.covered,...e2e.unresolved].some(o=>!evidence(o)||!hasText(o.rule)))return null;
 const obligation=(o,rule)=>({rule:o.rule||rule,file:String(o.file||''),line:Number(o.line)||0,finding:o.evidence.trim(),fix:String(o.fix||'').trim()});
 for(const s of specialists)if(s.disposition==='blocking'&&!blocking.some(f=>f.rule===s.rule))blocking.push(obligation(s,s.rule));
 if(documentation.disposition==='blocking')blocking.push(obligation(documentation,'documentation'));
 for(const o of e2e.unresolved)blocking.push(obligation(o,o.rule));
 return {blocking,specialists,documentation,e2e};
}

export function localFindingsMessage({commit,blocking,pass}){
 return `Warp Speed reviewed your commit ${commit.slice(0,7)} on this machine against the project's review-gate rules before pushing it. It is not pushed. The review would block on ${blocking.length===1?'this':`these ${blocking.length}`}:
${blocking.map(f=>`- ${f.file}${f.line?`:${f.line}`:''}${f.rule?` (${f.rule})`:''}: ${f.finding}${f.fix?` Fix: ${f.fix}`:''}`).join('\n')}
Check each against the code. Fix the valid ones, each finding's kind everywhere in the change, and amend or add a signed commit. A finding you judge wrong is left unchanged: say why in your report. Run the affected checks, then end with outcome local and next: wait-review again; do not push. ${pass>=LOCAL_PASSES?'This is the last local review: Warp Speed pushes the next commit.':'Warp Speed reviews the new commit once more before pushing it.'}`;
}
