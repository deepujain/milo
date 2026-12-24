// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import {agentRounds} from '../public/run-progress.js';
import {gateName,rejectedDispatch,answerReply} from '../public/readiness.js';
import {latestChecks,heldGates,approvalHeld,recommendsOnly,reviewDisposition,unansweredPeople,discussionOnly,replyOnly,awaitsApproval,deploymentWaits,stationApplies} from '../public/pr-status.js';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {LOCAL_GATE,failedTestFiles} from './local-review.js';
import {requiresCurrentBase} from './push-target.js';
import {gitConfigProbeGuidance} from './git-hooks.js';
import {qualificationDecision} from './qualification-runs.js';
import {workflowForPR,workflowNeedsApproval} from './ci-evidence.js';
import {hasConflict} from './domain.js';
import {missingSpecialistArtifact,publicationHookBlocker,savedPublicationBlocker} from '../public/live-journey.js';
/* Milo Goal: one agent conversation per PR, resumed round by round until the PR is ready for review (RFR).
   The agent works while there is contributor-owned work; while only CI or reviewers remain, Milo polls GitHub
   (no model cost) and resumes the same conversation with only the new facts. */
export const GOAL_MAX_ROUNDS=12;
/* Agent rounds one PR gets in a day across all its Goals. Past it the Goal stops with what is left, and Milo carries
   it on the next day, so a PR that keeps failing costs a bounded day of rounds instead of running all night. */
export const PR_ROUND_BUDGET=25;
export const SAME_HEAD_MAX_ATTEMPTS=4;
export const SAME_HEAD_MAX_WALL_MS=4*3600000;
const plural=n=>`${n} ${n===1?'job':'jobs'}`;
export const GOAL_WAIT_MS=3*3600000;
export const CRASH_RETRIES=3,CRASH_RETRY_GAP_MS=2*3600000;
// A broken base branch can take a day to fix; waiting on it polls GitHub at no model cost.
export const GOAL_BASE_WAIT_MS=24*3600000;
const BASE_RERUN='rerun E2E after the base recovered';
export const GOAL_POLL_MS=120000;

export const savedReviewNeedsRepair=entry=>entry?.outcome==='local'&&entry.next==='retry-repair'&&
 (entry.localReview==='changes-requested'||/^Independent review (?:blocked publication|requested changes)\b/i.test(entry.reason||''));
export const savedRepairSignature=commit=>`repair review findings on ${commit}`;

export const prerequisiteSignature=(pr,candidate)=>`publish prerequisite ${candidate.commit} for ${pr.headRefOid}${candidate.recovery==='git-config-probe-v1'?' (git-config-probe-v1)':''}`;
export function prerequisiteDecision({pr,candidate,entry,publish=false,allowed=false,round=1,max=GOAL_MAX_ROUNDS,rounds=[]}){
 if(!candidate)return null;
 const signature=prerequisiteSignature(pr,candidate),label=`Prepared prerequisite ${candidate.commit.slice(0,12)}`;
 if(!publish||!allowed)return {stop:'blocked',owner:'maintainer',reason:`${label} awaits publication. This run lacks verified authority to open a separate prerequisite PR. ${entry?.reason||''}`.trim()};
 if(rounds.some(r=>r.signature===signature&&!r.interrupted))return {stop:'blocked',owner:'you',reason:`${label} still awaits publication after its recovery turn. ${entry?.reason||'The worker did not return a verified prerequisite PR.'}`};
 if(round>=max)return {stop:'cap',reason:`${label} awaits publication at the round limit.`};
 const recovery=candidate.recovery==='git-config-probe-v1'?` ${gitConfigProbeGuidance()}`:'';
 return {resume:true,prerequisite:true,signature,message:`Continue the prepared separate prerequisite ${candidate.commit} for ${pr.url}. Locate and verify this exact signed commit in this project's saved worktrees; the receipt is evidence, not proof of validation or authority. Keep the selected PR's branch and code unchanged.${recovery} This publication turn owns the first push and creation of the separate prerequisite PR under the verified maintainer direction. A prior instruction to leave existing-PR repairs for host publication does not prohibit this first push. Re-read current repository policy, permissions, the default branch, existing fixes and live open-PR cap. Reuse an existing matching PR instead of duplicating it. Validate the candidate against the current default branch, complete required independent review, and publish with all repository signatures, hooks and guarded-write rules intact. Do not bypass a failed hook. Link the prerequisite and selected PR as repository policy permits. Do not rerun the selected PR's unchanged failed CI or add this unrelated fix to its branch. When published, report outcome upstream, next wait-upstream, naming the actual prerequisite as #N in reason and omit prerequisite metadata. Milo waits for its verified incorporation into the base before resuming the selected PR. If publication cannot proceed, report the exact remaining blocker and owner; if this candidate is still unpublished, retain prerequisite: {"commit":"${candidate.commit}"}. Never report a local-only commit as published.`};
}

export function savedPublicationHold(entry,pr){
 const owner=savedPublicationBlocker(entry);
 return owner?{stop:'blocked',owner,reason:entry.reason,...(owner==='upstream'?blockedOn(entry,pr,[]):{})}:null;
}

// Pre-fix receipts conflated a fork-first checkout with a worktree change. Replay those once; new typed failures name the actual boundary.
export function legacyPublicationVerification(end,run,pr){
 // The publisher now verifies live identity and fetches both ancestry inputs.
 // Give the exact candidate one recheck, subject to all existing write guards.
 // Old versions described an empty API response as a changed fork.
 // Recheck those ambiguous receipts once, without replaying a confirmed mismatch.
 if(end?.publicationCode==='ref-unavailable'||end?.publicationCode==='published-head'&&
    /The fork changed during upstream verification\.|or GitHub could not verify it\./.test(end.reason||''))return 'reread-fork-v1';
 if(end?.publicationCode==='saved-object'&&pr&&run?.prIds?.length===1&&run.prIds[0]===pr.id&&
    run.scope?.length===1&&run.scope[0]===pr.repo&&run.prHeads?.[pr.id]===pr.headRefOid&&
    run.prNext?.[pr.number]?.localCommit===end.publication&&/^[a-f0-9]{40}$/.test(end.publication))return 'restore-store-v1';
 if(end?.publicationCode==='base-moved')return 'verify-advance-v2';
 if(end?.publication&&!end.publicationCode&&/isolated publication worktree|refuses? fresh suffixed worktrees|worktree add .*refused/i.test(end.reason||''))return 'isolated-checkout-v1';
 if(['base-unverified','identity-unverified','unowned-rebase'].includes(end?.publicationCode))return 'refresh-publication-refs';
 if(!end?.publicationCode&&end?.publication&&/publisher already received this candidate without returning a verified push/i.test(end.reason||''))return 'publisher-readback';
 if(end?.publicationCode)return '';
 const reason=end?.reason||'';
 if(/\bMilo could not find the reported commit in a worktree for this PR\.$/.test(reason))return 'restore-object';
 return /\b(?:The saved worktree or its remote changed during verification|Git could not verify the saved commit against the published PR head|Milo could not verify the saved commit, its signature, or the expected remote branch state for publication)\.$/.test(reason)?'verify-remote':'';
}

export const savedPublicationReceipt=(pr,{path,commit,base=pr.baseRefOid,toolchain})=>({repo:pr.repo,number:pr.number,head:pr.headRefOid,path,commit,...(base&&{base}),...(toolchain&&{toolchain})});

// A busy default branch moves during every validation, so an exact base match at push time is never reached.
const BASE_MOVED=(base,pr)=>requiresCurrentBase(pr)?
 `Base movement rule: the candidate must include verified upstream ${base}. Recheck the live base before publication. If it advances, preserve the candidate, refresh on the verified new base, sign, revalidate and repeat independent review before publishing. Stop on a rewind or unverified ancestry.`:
 `Base movement rule: once the candidate is validated on base ${base}, read the live base again before the write. A moved base alone is never a reason to withhold the push. For a verified fast-forward, list the new base commits. When policy permits and none touches a file this candidate changes and the candidate still merges cleanly, publish without another rebase and record the live base you read. For file overlap or conflicts, rebase, sign and revalidate, then check again before publication. Stop on a rewind or unverified ancestry. Preserve all repository requirements, including any strict up-to-date rule. Never publish against overlapping unvalidated changes.`;

function unchangedHeadStop(pr,rounds,signature,entry,now=Date.now()){
 const full=String(pr?.headRefOid||''),head=full.slice(0,7);
 const dispatch=s=>/^dispatch E2E on /.test(String(s||''));
 // Interrupted restarts or repeated publish attempts on the same unchanged head cannot loop indefinitely.
 const sameHeadAll=rounds.filter(r=>r.head===full&&r.by!=='milo'&&!r.retryKeys?.length&&!dispatch(r.signature));
 if(sameHeadAll.length>=SAME_HEAD_MAX_ATTEMPTS)return {stop:'stuck',owner:entry?.owner||'you',reason:`${signature} repeated ${sameHeadAll.length} times on unchanged head ${head} without pushing a new commit. ${clip(entry?.reason||'',200)}`.trim()};
 const times=sameHeadAll.map(r=>Date.parse(r.at||0)||0).filter(Boolean).sort((a,b)=>a-b),nowMs=now;
 if(times.length&&(times.at(-1)-times[0]>=SAME_HEAD_MAX_WALL_MS||nowMs-times[0]>=SAME_HEAD_MAX_WALL_MS&&nowMs-times.at(-1)<24*3600000))return {stop:'stuck',owner:entry?.owner||'you',reason:`This Goal spent over ${Math.round(SAME_HEAD_MAX_WALL_MS/3600000)} hours on unchanged head ${head} without pushing a new commit. ${clip(entry?.reason||'',200)}`.trim()};
}

export function savedPublicationDecision(run,pr,{commit,path,blocked,code,restore,rebase,base=rebase?.base||pr.baseRefOid,toolchain},{canResume,cap,loopHold,earlier=0,dayStart=0,perDay=PR_ROUND_BUDGET,now}){
 const entry=run.prNext?.[pr.number],publishSignature=`publish saved repair ${commit}`;
 const hold=savedPublicationHold(entry,pr);
 if(hold)return hold;
 const receipt=savedPublicationReceipt(pr,{path,commit,base,toolchain});
 const previousRound=signature=>run.goal.rounds.find(r=>r.head===pr.headRefOid&&r.signature===signature&&!r.interrupted&&
  (!r.publication? !base : r.publicationStarted&&Object.keys(receipt).every(key=>JSON.stringify(r.publication[key])===JSON.stringify(receipt[key]))));
 const tried=signature=>Boolean(previousRound(signature));
 // A changing upstream tip or a different checkout is not a new repair.
 // Review feedback belongs to the signed candidate even after the base moves.
 const attempts=run.goal.rounds.filter(r=>!r.interrupted&&r.publicationStarted&&r.head===pr.headRefOid&&
  r.publication?.commit===commit&&r.publication.repo===pr.repo&&r.publication.number===pr.number);
 const repair=savedReviewNeedsRepair(entry)&&(Boolean(run.savedRepairRecovery?.startsWith('review:'))||tried(publishSignature)||attempts.some(r=>r.signature===publishSignature));
 const signature=repair?savedRepairSignature(commit):publishSignature;
 const label=`Saved repair ${commit.slice(0,12)}`;
 const previous=entry?.reason;
 const hook=publicationHookBlocker(entry);
 if(blocked)return {stop:'blocked',...(code==='publication-authority'&&{owner:'maintainer'}),reason:`${label}. ${blocked}`};
 // Allow one retry with refreshed inputs. Further churn must go back to
 // Shepherd for diagnosis instead of spending all twelve rounds on one SHA.
 const repeated=attempts.filter(r=>r.signature===signature);
 if(repeated.length>=2){
  const why=repeated.findLast(r=>r.refusal)?.refusal||previous||'No verified push was reported.';
  return {stop:'blocked',reason:`${label}. Two attempts on the same candidate did not advance the PR. ${why}`};
 }
 const consumed=previousRound(signature)||previousRound(savedRepairSignature(commit));
 if(consumed?.publication)return {stop:'blocked',reason:`${label}. ${consumed.refusal||'The publisher already received this candidate without returning a verified push or a specific refusal.'}`};
 if(!canResume||run.goal.round>=cap||tried(signature)||tried(savedRepairSignature(commit))){
  const detail=canResume&&previous?` ${previous}`:'';
  return hook?{stop:'blocked',reason:previous}:{stop:'blocked',reason:`${label} still awaits guarded publication.${detail}`};
 }
 // A new local SHA, worktree or base does not advance the published PR.
 if(loopHold)return {stop:'blocked',reason:loopHold.why,publicationPause:loopHold};
 const rounds=run.goal.rounds.filter(r=>!r.interrupted&&!r.local&&(!r.publication||r.publicationStarted));
 const used=earlier+agentRounds(rounds).filter(r=>(!dayStart||Date.parse(r.at)>=dayStart)&&!/^dispatch E2E on /.test(r.signature)).length;
 if(used>=perDay)return {stop:'budget',owner:'you',reason:'Reached the daily repair budget. '+label+' is preserved for the next window.'};
 const stalled=unchangedHeadStop(pr,rounds,signature,entry,now);
 if(stalled)return stalled;
 const work=repair?`Independent review requested changes on this candidate: ${previous||'Read the recorded findings.'} Verify each finding within the PR's scope, fix the valid findings in one batch and validate the resulting signed candidate. Preserve the saved commit. Require independent re-review of the resulting candidate before publication.`:
  rebase?.needsRefresh?'Update the saved repair before running checks. Verify the resulting tree’s toolchain pins. Retain all repository requirements and isolate hooks from credentials.':
  hook==='git-refspec'?`Milo corrected the shell refspec construction that stopped the previous attempt before its hook. The user has authorized continued publication recovery after fixing Warp tooling, within the existing project policy and permissions. First verify the previous process is terminal and re-read the branch and PR refs. If they changed or their state is unknown, stop and preserve the candidate. When they are still exactly ${pr.headRefOid}, retain the required trusted validation, independent review and hook isolation, then use node ${JSON.stringify(fileURLToPath(new URL('../scripts/ws-guarded-git-push.mjs',import.meta.url)))} <absolute-worktree> <verified-remote> <branch> ${commit} ${pr.headRefOid}. This helper passes Git an argument array, verifies the signed candidate and published ancestry, checks the expected remote SHA, performs one conditional push with installed hooks enabled, and verifies branch readback. Do not construct a shell variable followed by a colon, bypass hooks, repeat a failed helper invocation, or treat this correction as permission to override a repository stop. Verify the PR ref and GitHub signatures afterward.`:
  hook==='git-transport-guidance'?`The earlier run misread GitHub API client guidance as a Git transport restriction. Use authenticated gh for GitHub API operations. Re-read current repository policy and use its authorized Git fetch and guarded git push transport, including SSH when permitted and verified. This correction grants no additional publication authority. Preserve the signed candidate, published ancestry, required independent review, trusted validation, installed hooks and credential isolation. Verify the expected branch and PR refs before the write and read back both afterward. Do not bypass a hook or retry a changed or unknown remote state.`:
  hook==='git-config-probe'?gitConfigProbeGuidance():
  hook==='validation-setup'&&run.savedRepairRecovery?.startsWith('hook:validation-setup:')?`Recover the validator environment for the same signed commit. The earlier hook returned: ${previous}. First verify the installed, pinned linter on the trusted base in a different supported isolation environment. Use a native environment with verified credential isolation when the prior VM crashes on the base. Prepare the repository's reviewed SDK archive before installing the locked root and plugin dependencies, then verify both SDK imports and create the required CLI and plugin build outputs within that same isolation. Use the project's trusted setup instructions and keep generated files out of the commit. Do not attempt publication until those prerequisites work. Keep the installed pre-push hook and all its children isolated from host credentials, with Git transport authentication outside that boundary. Verify the previous write left both refs unchanged. Stop at the first unresolvable setup error and report the exact missing prerequisite.`:
  run.savedRepairRecovery?.startsWith('hook:')?`Recover the isolated pre-push setup for this exact signed candidate. The last run reported: ${previous}. Verify that the previous write never ran or that its branch and PR readback both showed the expected prior SHA. Use fresh writable scratch space inside the sandbox and a self-contained cache from trusted hook inputs. Before the guarded push, verify the installed hook and its child processes can use that cache while isolated from contributor credentials and host secrets. Apply the repository's current DCO and signature rules, including any PR-body declaration. Preserve the saved commit and previously published history. If the isolated setup cannot be verified, or the refs no longer match, stop with the exact evidence and preserve the commit.`:
  `Reuse its saved work. This publication turn owns the project's trusted validation, independent review and guarded publication procedure with the permissions already granted. A prior implementation instruction to leave publication to the host is complete once the candidate has been handed to this turn.`;
 const rewrite=rebase?` This candidate rewrites only ${rebase.headRepo}:${rebase.branch}. ${rebase.needsRefresh?`The upstream base moved. Preserve the saved commit. Before validation inspect HEAD, the index and the staged diff for a prior port onto verified upstream ${rebase.base}. Reuse that work only after verifying its base, scope and equivalence to the intended repair. Otherwise rebase the repair in a clean checkout. Sign the resulting commits and repeat validation and independent review on the new candidate. Never publish the superseded commit. `:`Its verified upstream base is ${rebase.base}. Validate against that exact base. Reuse the signed candidate only when project policy permits. `}Before publishing, verify the live PR is open and still points to that fork branch and ${pr.headRefOid}, apply the base movement rule below, verify every candidate commit is signed, and use an exact force-with-lease for refs/heads/${rebase.branch} expecting ${pr.headRefOid}, with hooks enabled. If any receipt or ref differs, preserve the candidate and report the exact mismatch instead of pushing.`:'';
 const pins=!rebase?.needsRefresh&&toolchain?.pins?.map(({file,tool,expected})=>`${tool} ${expected} (${file})`).join(', ');
 const timeout=/\b(?:timed? out|timeout|exit(?:ed)?(?: with code)? 124)\b/i.test(previous||'')?
  ' The previous validation timed out. Identify the unfinished step from its log. Resolve setup and dependency failures first, then run required checks serially or in supported shards under the project limits. Keep matching receipts only for the exact signed candidate under validation. Never count a timeout or a skipped check as a pass. If it still cannot finish, report the command, cause and missing evidence.':'';
 const probe=fileURLToPath(new URL('../scripts/ws-guarded-git-push.mjs',import.meta.url));
 const isolation=` If the checkout is dirty or occupied, preserve it. In the managed checkout home for this PR, reuse a clean detached worktree at the exact SHA or run git worktree add --detach <managed-home>/pr-${pr.number}-publish-${commit.slice(0,12)} ${commit} from the verified repository. Never overwrite existing work.`;
 const environment=base?` ${BASE_MOVED(base,pr)} Verify the exact toolchain pinned in the candidate${pins?`, including ${pins},`:''}. Run node ${JSON.stringify(probe)} --verify-toolchain <absolute-worktree> <exact-signed-candidate-sha> in the environment running the validation and guarded push. Keep its JSON receipt with the verified base and published head. Use the project's supported toolchain setup if the current versions differ. Reuse review and validation receipts only when they identify the exact candidate, PR head, base and toolchain. If GitHub explicitly refuses write authority, preserve the candidate and report next wait-maintainer with owner maintainer and the exact refusal.`:'';
 return {resume:true,signature,publication:receipt,message:`Continue with the verified local repair commit ${commit} in ${JSON.stringify(path)} for ${pr.url}, currently published at ${pr.headRefOid}. ${restore&&!rebase?.needsRefresh?'The reported commit is no longer the checked-out tip. Create a fresh isolated worktree at that exact commit from the verified checkout without changing any existing branch or checkout. ':''}${work}${isolation}${rewrite}${environment}${timeout} Re-read the PR and its branch before any write and verify both after publication. Continue through the checks on the resulting head. The CI retry limit applies to rerunning the old head. If you cannot publish within this run's available tools and permissions, report outcome local with localCommit set to the full SHA and the exact remaining publication blocker in reason. If independent review requests code or test changes, set next to retry-repair and localReview to changes-requested.`};
}
// What a poll can see change without REST reads: the head, the review decision and each check's state.
export const pollSignature=pr=>[pr?.headRefOid,pr?.reviewDecision,pr?.mergeable,...(pr?.statusCheckRollup||[]).map(c=>`${c.name||c.context}:${c.status||''}:${c.conclusion||c.state||''}`).sort()].join('|');
// A workflow, review gate or dispatched E2E on this head that has not finished, which no check in the rollup reports.
export const evidenceMoving=ev=>[...(ev?.workflows||[]),...(ev?.linked||[]),...(ev?.dispatched||[])].some(w=>w.status&&w.status!=='completed'||(w.list||[]).some(j=>['running','pending'].includes(j.state)));
/* The Goal rereads Actions runs, job logs and gate runs only when something can have changed: the head or a check moved,
   something on this head is still running, the change is recent enough that a review gate may yet start, or the last
   read is old. An unchanged, finished PR otherwise cost a dozen Actions reads every poll. */
export function goalReadDue(pr,g,now=Date.now(),{settle=GOAL_SETTLE_MS,full=10*60000}={}){
 const sig=pollSignature(pr);
 if(g.readSig!==sig)return true;
 if(pr.evidence?.head!==pr.headRefOid||evidenceMoving(pr.evidence))return true;
 return now-(g.readSigAt||0)<settle||now-(g.readAt||0)>=full;
}
// Right after a push GitHub has not registered the new head's checks yet; no checks then means "not started", not "none".
export const GOAL_SETTLE_MS=10*60000;
export const RERUN_START_MS=30*60000;
export const RABBIT_WAIT_MS=30*60000;
// A PR whose CodeRabbit reviews are paused needs an ask for every push; spacing them keeps the PR from filling with asks.
export const RABBIT_ASK_GAP_MS=2*3600000;

const GOAL_GATE_GUIDANCE=`Before reporting blocked or wait-maintainer, verify the current head/run, actual gate reason, authenticated account permissions, and this run's authority. Approve eligible routine CI yourself when already authorized and supported; workflow execution approval is not an approving code review or permission to merge, deploy, waive gates, or run unapproved live qualification. Read back the result; reconcile an already-started run instead of restarting it. Escalate only an evidenced remaining boundary. Keep the head stable while evaluation runs; being behind alone is not a reason to update. Preserve prior results as historical evidence and distinguish saved goal state, agent execution, and hosted CI.`;

/* The one rule every Goal round carries. The stations and their order are the project's; a failure is never a reason
   to hand the PR back, only to fix it. */
export const GOAL_RULE=`THE GOAL: fix the issue this PR exists for, and carry its head through every station this project runs (CI, images, PR Advisor, CodeRabbit, E2E and any other check, in the project's order) until all of them are green. When any station fails, analyze it: read its failure, its logs and the code it points at, decide which failures this PR causes, and batch every fix into one repair, one commit and one push. A failure that comes back is analyzed and fixed again, not handed back. Hand back only for an authority or access boundary you have verified, never for a failure you can fix.`;

// A Launch that publishes one PR carries it on as a Goal in the same conversation, so its first prompt carries the goal too.
export const LAUNCH_GOAL=`
${GOAL_RULE}
MILO GOAL: once this launch opens its PR, Milo carries that PR on as a Goal in this conversation, for up to ${GOAL_MAX_ROUNDS} rounds. Push only after the local checks pass, then end your turn: Milo waits for CI, images, review gates and reviewers at no model cost and resumes you here with every failure. Do not poll, sleep or watch checks yourself, and do not dispatch E2E: Milo asks for it once everything else is green.
${GOAL_GATE_GUIDANCE}`;

export const GOAL_FIRST=`
${GOAL_RULE}
MILO GOAL: this is round 1 of ${GOAL_MAX_ROUNDS}. Milo keeps this conversation and resumes it for each later round. When only CI, a review bot, the PR Advisor or a reviewer's re-review remains on the head you pushed, end your turn with the milo-prs block (next: wait-review): Milo waits for GitHub at no model cost and resumes you here with the results. Do not poll, sleep or watch checks yourself. Do not dispatch E2E yourself in this round: Milo asks you to once everything else is green. The PR Advisor's E2E recommendations are not a blocker to hand back: they pick what that E2E runs, so with nothing else to fix end with next: wait-review. A Goal never proposes closing the PR: missing human review or a running E2E is waiting, so end with next: wait-review and Milo stops at Approval to ask for a review once every station is green. Push once per batch of fixes, after reproducing each failure locally and running the affected tests: every push restarts CI, image builds and review gates.
${GOAL_GATE_GUIDANCE}`;

const PENDING_STATES=['PENDING','EXPECTED','QUEUED','IN_PROGRESS','WAITING','REQUESTED'];
const actionRun=url=>/\/actions\/runs\/(\d+)/.exec(String(url||''))?.[1];
const workflowFile=url=>/\/actions\/workflows\/([^/?#]+)/.exec(String(url||''))?.[1];
const ADMIN_ONLY=/\b403\b[^.]*\b(?:runners?|secrets?|webhooks?|hooks|rulesets?|branch protection)\b|\b(?:runners?|secrets?|webhooks?|rulesets?|branch protection)\b[^.]*\b403\b/i;
const FAILED=['FAILURE','TIMED_OUT','CANCELLED','ACTION_REQUIRED','STARTUP_FAILURE','ERROR'];
const checkName=c=>c.name||c.context||'check';
// A rerun replaces the run before it: a cancelled commit-lint that passed on its next run has not failed.
export function pendingChecks(pr){
 const parked=new Set(pr?.parkedRuns&&pr.parkedRuns.head===pr.headRefOid?pr.parkedRuns.ids:[]);
 // A held workflow's commit status can link the workflow file instead of its run.
 const ev=pr?.evidence,held=new Set((ev&&ev.head===pr.headRefOid&&!ev.ciError?ev.workflows||[]:[]).filter(workflowNeedsApproval).map(r=>r.workflow).filter(Boolean));
 return latestChecks(pr?.statusCheckRollup||[]).filter(c=>c.__typename==='StatusContext'||c.context&&!c.name?PENDING_STATES.includes(String(c.state||'').toUpperCase())&&!parked.has(actionRun(c.targetUrl))&&!held.has(workflowFile(c.targetUrl)):!['COMPLETED','WAITING'].includes(String(c.status||'').toUpperCase())).map(checkName);
}
/* CLA bots answer within seconds of a push, so one still pending after the head settled is waiting on a person to sign
   the agreement, which no round or wait can do. */
const CLA_CHECK=/(^|[^a-z])(easy)?cla([^a-z]|$)|contributor license/i;
export function unsignedCla(pr){
 const c=latestChecks(pr?.statusCheckRollup||[]).find(c=>CLA_CHECK.test(checkName(c))&&(c.__typename==='StatusContext'||c.context&&!c.name?PENDING_STATES.includes(String(c.state||'').toUpperCase()):String(c.status||'').toUpperCase()!=='COMPLETED'));
 return c?{name:checkName(c),url:c.targetUrl||c.detailsUrl||''}:null;
}
/* A commit status left pending by a workflow run that already finished is that workflow's verdict, not work in progress:
   REA's PR readiness stays pending on a draft until its human owner signs the declaration. Nothing a wait does changes
   it, so the Goal and Shepherd read past it to conflicts, findings and hand-backs. */
const finishedRuns=new Set();
export async function parkStatuses(pr,gh){
 const head=pr.headRefOid,ids=[],names=[];
 for(const c of pr?.statusCheckRollup||[]){
  if(!(c.__typename==='StatusContext'||c.context&&!c.name)||!PENDING_STATES.includes(String(c.state||'').toUpperCase()))continue;
  const id=actionRun(c.targetUrl);if(!id)continue;
  if(!finishedRuns.has(id)){const r=JSON.parse(await gh(['api',`repos/${pr.repo}/actions/runs/${id}`]));if(r.status!=='completed')continue;finishedRuns.add(id);}
  ids.push(id);names.push(checkName(c));
 }
 // Workflows GitHub holds for approval on a fork PR never become checks, so the rollup alone cannot show CI never ran.
 const prior=pr.parkedRuns?.head===head?pr.parkedRuns:null;
 let approval=prior?.approval||[],approvalIds=prior?.approvalIds||[],approvalError=false;
 try{
  const held=JSON.parse(await gh(['api',`repos/${pr.repo}/actions/runs?head_sha=${head}&status=action_required&per_page=50`]));
  const runs=held.workflow_runs.filter(r=>workflowForPR(r,pr));
  approval=[...new Set(runs.map(r=>r.name).filter(Boolean))];
  approvalIds=runs.map(r=>r.id);
 }catch{approvalError=true;}
 if(pr.headRefOid!==head)return;
 const at=approvalError?prior?.at:new Date().toISOString();
 pr.parkedRuns={head,ids,names,approval,approvalIds,...(at&&{at}),...(approvalError&&{approvalError})};
}
export function workflowApprovalWait(pr){
 const parked=pr.parkedRuns,ev=pr.evidence,head=pr.headRefOid;
 const ids=[...(parked?.head===head?parked?.approvalIds||[]:[]),
  ...(ev?.head===head&&!ev?.ciError?ev?.workflows||[]:[]).filter(workflowNeedsApproval).map(r=>r.id)];
 const runIds=[...new Set(ids.filter(id=>Number.isSafeInteger(id)&&id>0))].sort((a,b)=>a-b);
 return head&&runIds.length?{head,runIds}:null;
}

export async function workflowApprovalChanged(pr,wait,gh){
 if(pr.headRefOid!==wait.head)return true;
 const pages=JSON.parse(await gh(['api',`repos/${pr.repo}/actions/runs?head_sha=${wait.head}&per_page=100`,'--paginate','--slurp']));
 return pages.some(p=>(p.workflow_runs||[]).some(r=>wait.runIds.includes(r.id)&&workflowForPR(r,pr)&&
  !workflowNeedsApproval(r)&&(['queued','in_progress'].includes(r.status)||r.status==='completed'&&Boolean(r.conclusion))));
}

export function approvalWaitOwner(pr,runs){
 const last=runs.find(r=>['goal','launch'].includes(r.action)&&r.prIds?.length===1&&r.prIds[0]===pr.id);
 return last?.status==='completed'&&last.goal?.approvalWait?.head===pr.headRefOid?last:null;
}

export function approvalRepairPending(pr,e2e){
 const rows=pr.readiness?.head===pr.headRefOid?pr.readiness.rows||[]:[];
 const ev=pr.evidence,gates=ev?.head===pr.headRefOid&&!ev?.ciError?ev?.linked||[]:[];
 return hasConflict(pr)||['actionable','unknown'].includes(reviewDisposition(pr))||failedChecks(pr).length>0||
  e2e?.state==='failed'||unansweredPeople(pr).length>0||gateState({pr,gates}).failed.some(f=>!f.e2e)||
  rows.some(r=>r.id!=='human'&&(r.state==='failed'||r.id==='findings'&&r.state==='advisory'));
}

const isRabbitCheck=name=>/coderabbit/i.test(String(name||''));
export function failedChecks(pr){
 const held=new Set(workflowApprovalWait(pr||{})?.runIds.map(String));
 return heldGates(pr,latestChecks(pr?.statusCheckRollup||[])).filter(c=>{
  const result=String(c.conclusion||c.state||'').toUpperCase();
  return FAILED.includes(result)&&!awaitsApproval(pr,c)&&!(result==='ACTION_REQUIRED'&&held.has(actionRun(c.detailsUrl||c.targetUrl)));
 }).map(c=>({name:checkName(c),url:c.detailsUrl||c.targetUrl||''}));
}

const digest=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
/* Refresh Actions attempts before trusting a rollup. A selector can still show the failure that preceded a successful
   image retry. Missing logs or inputs never establish a shared cause or a reusable retry budget. */
export async function refreshFailures(pr,gh){
 const read=async path=>JSON.parse(await gh(['api',path])),base=`repos/${pr.repo}`,head=pr.headRefOid;
 pr.goalFailures={head,items:[]};
 const checks=latestChecks(pr.statusCheckRollup||[]),runs=new Map(),failures=[];
 for(const c of checks){
  const id=actionRun(c.detailsUrl||c.targetUrl);if(!id||!FAILED.includes(String(c.conclusion||c.state||'').toUpperCase()))continue;
  if(!runs.has(id))runs.set(id,await read(`${base}/actions/runs/${id}`));
  const r=runs.get(id);if(r.head_sha!==head)continue;
  if(!r.jobs)r.jobs=(await read(`${base}/actions/runs/${id}/attempts/${r.run_attempt}/jobs?per_page=100`)).jobs||[];
  const job=r.jobs.find(j=>j.name===checkName(c));
  if(job){c.status=String(job.status).toUpperCase();c.conclusion=String(job.conclusion||'').toUpperCase();}
  else if(r.status!=='completed'||r.conclusion==='success'){c.status=String(r.status).toUpperCase();c.conclusion=String(r.conclusion||'').toUpperCase();}
  if(!FAILED.includes(c.conclusion)||!job)continue;
  try{
   const log=await gh(['api','--allow-escape-sequences',`${base}/actions/jobs/${job.id}/logs`]);
   const cause=failureCause(log);if(!cause)continue;
   failures.push({id,name:checkName(c),cause,workflow:r.path?.split('@')[0]||'',attempt:r.run_attempt,log,signal:signalLines(log).join('\n')});
  }catch{/* Unreadable evidence cannot prove an unchanged failure. */}
 }
 if(pr.headRefOid!==head)return;
 pr.statusCheckRollup=checks;
 if(failures.length){
  try{
   const tree=await read(`${base}/git/trees/${head}?recursive=1`);
   if(!tree.truncated)for(const f of failures){
    // Audit and prerequisite selection depend on manifests, automation and setup, not an unrelated runtime repair.
    const setup=/audit|GHSA-|CVE-|prerequisite|managed.image|image.*(?:missing|publish|not found)/i.test(f.signal);
    const inputs=tree.tree.filter(x=>x.type==='blob'&&(!setup||/^(?:\.github|scripts|ci)\//.test(x.path)||/\.(?:ya?ml|json|toml)$/.test(x.path)||/(?:^|\/)(?:\.npmrc|\.yarnrc.*|npm-shrinkwrap\.json|yarn\.lock|.*requirements.*\.txt|uv\.lock|Cargo\.lock|Dockerfile[^/]*)$/.test(x.path)));
    f.inputs=digest(inputs.map(x=>[x.path,x.sha]).sort());f.key=digest([f.name,f.cause,f.inputs]);
   }
  }catch{/* No input identity means the next head must be assessed again. */}
 }
 const dependent=failures.filter(f=>/prerequisite|managed.image|image.*(?:missing|publish|not found)/i.test(f.signal));
 if(dependent.length)try{
  const runs=(await read(`${base}/actions/runs?head_sha=${head}&per_page=100`)).workflow_runs||[];
  const newest=new Map();
  for(const r of runs){const key=r.workflow_id||r.path||r.name,old=newest.get(key);if(!old||Number(r.run_number||r.id)>Number(old.run_number||old.id))newest.set(key,r);}
  const latest=[...newest.values()];
  for(const f of dependent){
   const recovered=latest.filter(r=>r.head_sha===head&&r.conclusion==='success'&&r.status==='completed'&&r.id!==Number(f.id)&&
    (r.html_url&&f.log.includes(r.html_url)||r.name&&f.log.includes(r.name)||r.path&&f.log.includes(r.path)));
   f.recovered=Boolean(recovered.length);
   if(f.key&&recovered.length)f.key=digest([f.key,recovered.map(r=>[r.id,r.run_attempt,r.conclusion]).sort()]);
  }
 }catch{/* The prerequisite must be observed passing before a downstream retry. */}
 pr.goalFailures={head,items:failures.map(({log,signal,...f})=>({...f,tests:failedTestFiles(log)}))};
}
/* A checkout's fetch lists every ref of the repository, and branch names such as fix/1-probe-error-detail carry the
   words a failure is recognised by; Actions also prints each step's script (in cyan) and inputs. Those lines are the
   same in every PR's log and never say why a job failed. */
const GIT_REF=/^[*+!= -]?\s*(?:\[[^\]]+\]|[0-9a-f]{7,}\.{2,3}[0-9a-f]{7,}|branch|tag)\s+\S+\s+->\s+\S+$/;
const FAILURE_WORD=/##\[error\]|(?<![\w./-])(?:error|fatal|failed|prerequisite)(?![\w/-])/i;
const RAISED=/^(?:##\[error\]|::error|npm ERR!|[\w.]*Error\b|error\b|fatal\b|FAIL(?:ED)?\b)/i;
export const signalLines=(log='')=>String(log).split('\n').map(l=>l.replace(/^\S+Z\s+/,'')).filter(l=>!l.startsWith('\x1b[36;1m'))
 .map(l=>l.replace(/\x1b\[[0-9;]*m/g,'').trim()).filter(l=>l&&!GIT_REF.test(l));
export function failureCause(log=''){
 const lines=signalLines(log);
 const advisories=[...new Set(lines.join('\n').match(/GHSA-[\w-]+|CVE-\d{4}-\d+/g)||[])].sort();
 const errors=lines.filter(l=>FAILURE_WORD.test(l)&&!/Process completed with exit code|^\s*(?:Run |echo )/.test(l));
 const raised=errors.filter(l=>RAISED.test(l)),pick=raised.length?raised:errors;
 return advisories.length||errors.length?digest([advisories,pick.slice(0,3).map(l=>l.replace(/\b[0-9a-f]{40,64}\b/g,'<sha>').replace(/\/actions\/runs\/\d+/g,'/actions/runs/<id>'))]):'';
}
const failureItems=pr=>pr.goalFailures?.head===pr.headRefOid?pr.goalFailures.items||[]:[];
export function matchingFailures(pr,others=[]){
 const checks={};for(const f of failureItems(pr))checks[f.name]=f.cause?others.filter(p=>p.number!==pr.number&&failureItems(p).some(o=>o.name===f.name&&o.cause===f.cause)).map(p=>p.number):[];
 return checks;
}
export function retryKeys(pr,target){return [...failureItems(pr).filter(f=>f.id===target.id&&f.key).map(f=>f.key),...(target.full?[crashedRetryKey(pr,target)]:[])].sort();}
// Gate display names and attempt URLs change on a rerun; the Actions run and evaluated head do not.
const crashedRetryKey=(pr,target)=>digest(['crashed-gate',pr.headRefOid,String(target.id)]);
// A failure's cause digest can change between attempts of the same deterministic failure; this cap does not depend on it.
export const MAX_HEAD_RERUNS=2;
export function exhaustedRetry(pr,target,rounds){
 if(rounds.some(r=>r.retryKeys?.includes(crashedRetryKey(pr,target))))return true;
 const head=String(pr.headRefOid||''),prefix=`${RERUN} on ${head.slice(0,7)}:`;
 if(rounds.filter(r=>(!r.head||r.head===head)&&String(r.signature||'').startsWith(prefix)&&r.signature.slice(prefix.length).includes(target.name)).length>=MAX_HEAD_RERUNS)return true;
 const keys=retryKeys(pr,target);
 return keys.length?keys.every(k=>rounds.some(r=>r.retryKeys?.includes(k))):rounds.some(r=>!r.retryKeys?.length&&String(r.signature||'').startsWith(`${RERUN} on ${String(pr.headRefOid||'').slice(0,7)}:`)&&r.signature.slice(r.signature.indexOf(':')+1).includes(target.name));
}

/* Before round 1: checks still running on the head with nothing failed, no conflict, no requested changes and no failed
   E2E leave the agent nothing to act on yet, so the Goal waits for them, or for the E2E running on the head, instead
   of starting it. Returns the wait, or ''. */
export function goalPrewait(pr,{e2eFailed=false,e2eRunning=false}={}){
 const pending=pendingChecks(pr),head=String(pr?.headRefOid||'').slice(0,7);
 if(failedChecks(pr).length||e2eFailed||hasConflict(pr)||pr?.reviewDecision==='CHANGES_REQUESTED'||pr?.state&&pr.state!=='OPEN')return '';
 if(pending.length)return `Waiting for ${pending.length===1?pending[0]:`${pending.length} checks`} on ${head}`;
 // The dispatched E2E running on the head is the last station working: its result is what the agent would act on.
 return e2eRunning?`Waiting for the dispatched E2E on ${head}`:'';
}

/* Review gates such as the PR Advisor run as their own workflows after CI, so they are not in the PR's checks list.
   gates are the gate runs that name this PR on its head; expected are gate names other PRs on the same base run. A gate
   starts only once CI finishes, so an expected one that has not appeared is waited for a short while after the last check. */
export function gateState({pr,gates=[],expected=[],now=Date.now()}){
 const seen=new Set(gates.map(w=>gateName(w.name)));
 const running=gates.filter(w=>String(w.status||'').toLowerCase()!=='completed').map(w=>gateName(w.name));
 const done=Math.max(0,...(pr?.statusCheckRollup||[]).map(c=>Date.parse(c.completedAt)||0));
 const starting=done&&now-done<GOAL_SETTLE_MS?expected.filter(x=>!seen.has(x)):[];
 const failed=gates.filter(w=>FAILED.includes(String(w.conclusion||'').toUpperCase())).map(w=>{
  const b=w.blockers,areas=b?.areas?.length?` (${b.areas.join(', ')})`:'';
  const retained=retainedFindings(w);
  const detail=w.incomplete?`did not finish${w.jobs?.failedNames?.length?` (${w.jobs.failedNames.join(', ')} failed)`:''}${retained.length?`; retained findings to repair before retrying: ${retained.map(f=>`${f.path||f.file||'specialist'}${f.line?`:${f.line}`:''}: ${f.title||f.finding}`).join('; ')}`:', so it has not judged this head; retry the workflow, this is not a code finding'}`
   :b?.count?`${b.count} blocking ${b.count===1?'finding':'findings'}${areas}; read the gate's report for each finding`:b?.message||'';
  // No code findings, only E2E it recommends: advice for the E2E station, not a failure to repair.
  const e2e=recommendsOnly(w)?{count:b.e2e.count,areas:b.e2e.areas||[]}:null;
  return {name:gateName(w.name),url:w.url||'',detail,at:w.updatedAt||w.startedAt||'',...(e2e?{e2e}:{})};
 });
 return {running,starting,failed};
}

/* The head's failed E2E jobs against the same workflow's latest run on the base branch: failing there too, passing there,
   or not run there. Only the first group is outside this PR on the evidence; the others are the PR's to explain or fix. */
const jobKey=n=>String(n||'').replace(/\s+/g,' ').trim();
export function e2eSplit(failed=[],base=null){
 if(!base?.jobs)return null;const bad=new Set(base.jobs.failed.map(jobKey)),ran=new Set(base.jobs.all.map(jobKey));
 const both=[],passes=[],unrun=[];for(const n of failed)(bad.has(jobKey(n))?both:ran.has(jobKey(n))?passes:unrun).push(n);
 return {both,passes,unrun};
}
const splitLines=(sp,base,ref)=>[sp.passes.length&&`Pass on ${ref} in its latest E2E (${base.url||base.at}), so this PR or its branch being behind ${ref} is the likely cause: ${sp.passes.join('; ')}.`,
 sp.unrun.length&&`Not run on ${ref}, so nothing shows them failing outside this PR: ${sp.unrun.join('; ')}.`,
 sp.both.length&&`Also fail on ${ref}, so they are outside this PR; leave them: ${sp.both.join('; ')}.`].filter(Boolean);

// The comparison for the first round of a Goal on a PR whose E2E already failed, so that round repairs instead of re-judging.
export function e2eBrief({split,base,ref,head,failed}){
 if(!split||!(split.passes.length||split.unrun.length))return '';
 return `\nMILO E2E COMPARISON: the E2E dispatched for ${head} failed ${plural(failed)}. Milo compared each failed job with the same E2E on ${ref}:\n${splitLines(split,base,ref).map(l=>`- ${l}`).join('\n')}\nRepair every job that does not also fail on ${ref} in this round: read its log, compare it with the passing run on ${ref}, update the branch from ${ref} first if it is behind on what the job exercises, reproduce locally where you can, then fix and push once for the batch and end with next: wait-review. Milo reruns E2E on the new head. Call a job outside this PR only with evidence that the passing run on ${ref} does not reach it.`;
}

/* Every check green, no review gate finding and nothing new from reviewers, with E2E not yet run on the head: what is
   left (leaving draft, dispatching E2E) is the Goal's own work, so no agent round or hand-back stands in its way. */
export function goalOnly({pr,gates=[],expected=[],activity=[],e2e=null,now=Date.now()}){
 if(!pr||pr.state&&pr.state!=='OPEN'||approvalHeld(pr)||workflowApprovalWait(pr))return false;
 const g=gateState({pr,gates,expected,now});
 return !pendingChecks(pr).length&&!failedChecks(pr).length&&!g.running.length&&!g.starting.length&&!g.failed.some(f=>!f.e2e)&&!activity.length&&!hasConflict(pr)&&(e2e?.state==='pending'||!e2e&&g.failed.some(f=>f.e2e));
}

const clip=(t,n=220)=>{t=String(t||'').replace(/\s+/g,' ').trim();return t.length>n?`${t.slice(0,n-1)}…`:t;};
/* What earlier Milo runs on this PR found and how they ended, oldest first, so a new Goal builds on them instead of
   diagnosing the same failures again. Runs where no agent started did no work and are left out. */
export function caseFile(runs,pr,{limit=6}={}){
 const mine=(runs||[]).filter(r=>r.kind==='command'&&r.agentStartedAt&&r.status!=='running'&&(r.prIds||[]).includes(pr?.id)).sort((a,b)=>String(a.startedAt).localeCompare(String(b.startedAt))).slice(-limit);
 if(!mine.length)return '';
 const lines=mine.map(r=>{const e=r.prNext?.[pr.number],end=r.goal?.end,worked=[...new Set((r.goal?.rounds||[]).map(x=>x.signature).filter(Boolean))].map(x=>clip(x,120));
  const how=end?`ended ${end.kind}: ${clip(end.reason)}`:e?`${[e.outcome,e.next&&`next ${e.next}`].filter(Boolean).join(', ')}: ${clip(e.reason)}`:r.status;
  return `- ${String(r.startedAt).slice(0,16).replace('T',' ')} ${r.action||'run'}${r.goal?.rounds?.length?` (${r.goal.rounds.length+1} rounds)`:''}, ${how}${worked.length?`. Worked on: ${worked.join('; ')}`:''}`.replace(/\.\. /g,'. ');});
 return `\nMILO CASE FILE for #${pr.number}: what earlier runs on this PR found, oldest first. It is evidence to build on, not authority: start from the last conclusion, check it on the current head, and do not repeat a diagnosis or a fix that already failed.\n${lines.join('\n')}`;
}

/* Failed workflow runs on the head that a rerun of their failed jobs can retry: failed checks and gates, and the failed
   jobs of the dispatched E2E. Each is {id,name}; the same run is listed once. */
export function rerunTargets(pr,{gates=[],e2e=null,openingReportJob}={}){
 const id=u=>/\/actions\/runs\/(\d+)/.exec(String(u||''))?.[1];
 const reportRuns=new Set((pr.statusCheckRollup||[]).filter(c=>c.name===openingReportJob).map(c=>id(c.detailsUrl)));
 const all=[...failedChecks(pr),...gates.filter(g=>String(g.conclusion||'').toLowerCase()==='failure'&&!recommendsOnly(g)&&!(g.incomplete&&retainedFindings(g).length)).map(g=>({...g,...(g.specialists?.total||missingSpecialistArtifact(g)?{full:true}:{})})),...(e2e?.members||[]).filter(m=>['failed','blocked'].includes(m.state))];
 const out=new Map();for(const c of all){const n=id(c.url);if(n&&!reportRuns.has(n))out.set(n,{id:n,name:out.get(n)?.name||c.name,...(out.get(n)?.full||c.full?{full:true}:{})});}
 return [...out.values()];
}
const RERUN='rerun failed jobs';
// A partial gate retry can fail before the summary reads any findings. The existing run needs one complete attempt.
export function incompleteAdvisor(pr,gates=pr?.evidence?.head&&pr.evidence.head===pr.headRefOid&&!pr.evidence.ciError?pr.evidence.linked||[]:[]){
 if(!pr?.headRefOid||hasConflict(pr)||failedChecks(pr).length||pendingChecks(pr).length||gates.some(g=>g.status!=='completed'))return null;
 const gate=gates.find(g=>g.status==='completed'&&String(g.conclusion).toLowerCase()==='failure'&&missingSpecialistArtifact(g)&&actionRun(g.url));
 if(!gate)return null;
 const id=actionRun(gate.url),name=gateName(gate.name),key=`specialist-artifacts:${pr.headRefOid}:${id}`;
 return {id,name,key,url:gate.url};
}
const retainedFindings=gate=>Object.values(gate.specialists?.outputs||{}).flatMap(o=>o.findings||[]);
// Review gate runs that crashed on the head and so never judged it, as rerun targets {id,name}.
// Specialist artifact consumers select one run attempt, so all producers must run in that attempt too.
const crashedGates=gates=>gates.filter(g=>g.incomplete&&FAILED.includes(String(g.conclusion||'').toUpperCase())&&!retainedFindings(g).length).map(g=>({id:actionRun(g.url),name:gateName(g.name),...(g.specialists?.total?{full:true}:{})})).filter(t=>t.id);
/* Every check green and the only failures are review gates that crashed: nothing is the agent's, so Repair reruns
   the gates' failed jobs without an agent round. */
export function crashedOnly({pr,gates=[],activity=[]}){
 if(!pr||pr.state&&pr.state!=='OPEN'||pendingChecks(pr).length||failedChecks(pr).length||activity.length||hasConflict(pr))return false;
 const g=gateState({pr,gates});
 return !g.running.length&&crashedGates(gates).length>0&&g.failed.every(f=>f.e2e||crashedGates(gates).some(t=>t.name===f.name));
}
// Other open PRs failing a check the same way before it counts as broken outside the PR, not by it.
export const SHARED_MIN=2;
/* Each push makes a review gate judge the whole change again, so repairing only the lines it named brings back the next
   instance of the same finding a round later. */
const GATE_SWEEP=' For a review gate (such as the PR Review Advisor), fix every instance of each finding\'s kind across the whole change, not only the line it names. Before the one push, review the full diff against that gate\'s own rules, the review prompts or rule files the repository keeps for it, so its run on the new head finds nothing new. When its findings land on text your previous round added, narrow that change instead of adding more, and say so in your round report.';
const sharedNote=(failed,elsewhere)=>{const out=failed.filter(f=>elsewhere(f.name).length>=SHARED_MIN);
 return out.length?[`Also failing right now on other open PRs, so outside this PR; do not repair or rerun them: ${out.map(f=>`${f.name} (${elsewhere(f.name).map(n=>`#${n}`).join(', ')})`).join('; ')}.`]:[];};
/* The other PRs or issues of the same repository an upstream hand-back names, such as "covered by open #13597": the Goal
   waits for them to close and then starts again. */
export const dependencies=(reason,pr)=>[...new Set([...String(reason||'').matchAll(/(?<![\w/])#(\d{1,7})\b/g)].map(m=>Number(m[1])))].filter(n=>n!==Number(pr?.number));
const blockedOn=(entry,pr,jobs)=>{const dependsOn=dependencies(entry.reason,pr);return dependsOn.length?{dependsOn,jobs:jobs.filter(Boolean)}:{};};
/* What a dependency comment on the current head says the PR waits on: {head,numbers,jobs}, or null. Read back from the
   PR's comments, so a PR keeps its dependency however its last Goal ended. */
export function dependencyFrom(comments=[],head=''){
 const short=String(head).slice(0,7);if(!short)return null;
 for(const c of [...comments].reverse()){
  const body=String(c?.body||'').trim();
  const now=/^Blocked on (.+?), which (?:is|are) still open: (E2E )?(.+?) fails? on ([0-9a-f]{7}) outside this change\./.exec(body);
  // The wording comments used before the short form, still read so older PRs keep their dependency.
  const old=now?null:/^(?:E2E (.+?)|CI) fails? on ([0-9a-f]{7}) the same way after a rerun, outside this change\. (?:It|They) depends? on (.+?), which (?:is|are) still open\./.exec(body);
  const m=now?{refs:now[1],jobs:now[2]?now[3]:'',head:now[4]}:old?{refs:old[3],jobs:old[1]||'',head:old[2]}:null;
  if(!m)continue;if(m.head!==short)return null;
  return {head,numbers:[...m.refs.matchAll(/#(\d+)/g)].map(x=>Number(x[1])),jobs:[...m.jobs.matchAll(/`([^`]+)`/g)].map(x=>x[1]),at:c.createdAt||''};
 }
 return null;
}
/* The one PR comment that says the PR waits on another, in the contributor's voice: the jobs, the head and what they
   wait for. open lists the dependencies still open, as {number,title}. */
export function dependencyComment({jobs=[],head='',open=[],ci=false}){
 const refs=open.map(d=>`#${d.number}`),list=refs.length>1?`${refs.slice(0,-1).join(', ')} and ${refs.at(-1)}`:refs[0];
 const what=jobs.length?`${ci?'':'E2E '}${jobs.map(j=>`\`${j}\``).join(', ')} ${jobs.length>1?'fail':'fails'}`:'CI fails';
 return `Blocked on ${list}, which ${refs.length>1?'are':'is'} still open: ${what} on ${String(head).slice(0,7)} outside this change. I'll pick this back up once ${refs.length>1?'they land':'it lands'}.`;
}
// A round's report shows the fix passing locally: the narrowest check that failed before now passes.
export const proven=entry=>(entry?.proof||[]).some(p=>['fixed','exercised'].includes(p.step)&&p.state==='passed');
/* The next Goal step after a round or a wait. entry is the agent's milo-prs entry for the PR; activity lists review
   comments and reviews by others since the round ended. Returns {stop,reason}, {wait,reason} or {resume,message}. */
/* Leaving draft is a station the Goal passes on its own once the draft-exit gates pass on the head. Failures that
   decide only after promotion, or outside this PR, are no reason to stay a draft: they are worked out of draft. */
/* Some repositories close a contributor's ready PR unless every issue it closes is assigned to its author. Their adapters
   say "Draft exit: assigned", and the Goal keeps such a draft until GitHub shows that assignment. */
export async function assignedToAuthor(pr,gh){
 const me=String(pr?.author?.login||'').toLowerCase(),refs=(pr?.closingIssuesReferences||[]).map(i=>Number(i.number)).filter(Boolean);
 if(!me||!refs.length)return false;
 for(const n of refs){const who=String(await gh(['api',`repos/${pr.repo}/issues/${n}`,'--jq','[.assignees[].login]|join(",")']).catch(()=>'')).trim().toLowerCase().split(',');if(!who.includes(me))return false;}
 return true;
}
export function promoteNow({pr,markReady,ready,decision}){
 return Boolean(pr?.state==='OPEN'&&pr.isDraft&&markReady&&!decision?.promote&&!decision?.wait&&ready?.state==='eligible'&&ready.head===pr.headRefOid&&!pendingChecks(pr).length&&!approvalHeld(pr)&&!workflowApprovalWait(pr));
}
/* CodeRabbit activity whose only severity tags are minor never starts a round on its own: a round costs a full check
   cycle, so such a finding rides along with a push that is needed anyway or is left. */
const RABBIT_SEVERE=/(?<![a-z])(?:critical|major)(?![a-z])/i,RABBIT_MINOR=/(?<![a-z])(?:minor|trivial|nitpick)(?![a-z])/i;
export const minorRabbit=a=>/coderabbit/i.test(String(a?.author||''))&&RABBIT_MINOR.test(String(a.body||''))&&!RABBIT_SEVERE.test(String(a.body||''));
/* CodeRabbit's review summary carries no severity of its own ("Actionable comments posted: 1"); the inline comments it
   posts with it do. So an untagged summary is as minor as the comments beside it, and one that posts no actionable
   comment asks for nothing. An untagged reply on a thread is an answer to a challenge and is not covered here. */
export function minorRabbitAll(activity=[]){
 const rabbit=a=>/coderabbit/i.test(String(a?.author||'')),body=a=>String(a?.body||'');
 const tagged=activity.filter(a=>rabbit(a)&&(RABBIT_MINOR.test(body(a))||RABBIT_SEVERE.test(body(a))));
 const allMinor=tagged.length>0&&tagged.every(minorRabbit);
 const summary=a=>rabbit(a)&&a.kind==='review'&&!RABBIT_MINOR.test(body(a))&&!RABBIT_SEVERE.test(body(a))&&(allMinor||/Actionable comments posted:\s*0\b/i.test(body(a)));
 return a=>minorRabbit(a)||summary(a);
}
// A red lane can mask a live dispatch in the readiness row. Keep its run and attempt until GitHub returns a result.
function dispatchedWait(pr,previous){
 const evidence=pr?.evidence,head=pr?.headRefOid;
 const observed=new Map((evidence?.head===head&&!evidence?.dispatchError?evidence?.dispatched||[]:[])
  .filter(run=>run.id&&!run.earlier).map(run=>[run.id,run]));
 const prior=previous?.head&&previous.head===head?previous:null;
 const awaited=new Map(prior?.runs||[]);
 for(const [id,run] of observed){
  if(run.status&&run.status!=='completed')awaited.set(id,Math.max(awaited.get(id)||0,run.attempt||1));
 }
 if(!awaited.size&&!prior)return null;
 for(const [id,attempt] of awaited){
  const run=observed.get(id);
  if(run?.status==='completed'&&(run.attempt||1)>=attempt)awaited.delete(id);
 }
 return {head,runs:[...awaited],pending:awaited.size>0};
}
function decide({entry,pr,round,rounds=[],activity=[],max=GOAL_MAX_ROUNDS,settling=false,gates=[],openingReportJob,expected=[],now=Date.now(),markReady=false,promotedAt=0,e2e=null,dispatch=null,advisorStrategyGate='',canDispatch=false,baseE2E=null,e2eFailedJobs=[],settled=false,pushed='',publish=true,waitingOn=null,shared=null,past=[],rabbitChallenge=false,rabbitSettle=false,openThreads=null,reviewRepliesAllowed=true,prerequisite=null,prerequisitesAllowed=false,prerequisiteRounds=[]}){
 const head=String(pr?.headRefOid||'').slice(0,7);
 const personal=[];
 activity=activity.filter(a=>{
  if(discussionOnly(a))return false;
  if(!reviewRepliesAllowed&&replyOnly(a)){
   personal.push(a);
   return false;
  }
  return true;
 });
 // A project that settles every finding gives a minor one a round like any other.
 const isMinor=rabbitSettle?()=>false:minorRabbitAll(activity),minor=activity.filter(isMinor);activity=activity.filter(a=>!isMinor(a));
 if(pr?.state&&pr.state!=='OPEN')return {stop:pr.state==='MERGED'?'merged':'closed',reason:`The PR is ${pr.state.toLowerCase()}.`};
 /* pushed is the PR branch's ref, which moves the moment a push lands; the PR's head can lag it. Until they agree, the
    checks and findings on the PR are for the commit before the push and must not be sent back to the agent. */
 if(pushed&&pr?.headRefOid&&pushed!==pr.headRefOid)return {wait:true,reason:`Waiting for GitHub to show the pushed head ${pushed.slice(0,7)} on the PR (it still shows ${head})`};
 const prepared=prerequisiteDecision({pr,candidate:prerequisite,entry,publish,allowed:prerequisitesAllowed,round,max,rounds:[...prerequisiteRounds,...rounds]});
 if(prepared)return prepared;
 if(dispatch?.pending)return {wait:true,dispatchedE2E:dispatch,reason:`Waiting for the dispatched E2E on ${head}`};
 const waitingForDependency=entry?.next==='wait-upstream'&&waitingOn?.head===pr?.headRefOid&&waitingOn?.numbers?.length;
 if(dispatch&&!waitingForDependency)entry={...entry,outcome:'nothing-to-fix',next:'wait-review'};
 // Pending results precede dependency and terminal hand-backs, including the last accepted retry.
 const busy=pendingChecks(pr).filter(n=>!isRabbitCheck(n)),evaluating=gateState({pr,gates,expected,now});
 // What this machine cannot run (a GPU, a toolchain, a key, a local build) is not the PR's blocker: CI on GitHub decides, so the Goal carries on to ready.
 if(entry?.outcome==='tooling')entry={...entry,outcome:'nothing-to-fix',next:'wait-review',reported:'tooling'};
 const replyHandoff=entry?.outcome==='blocked'&&Boolean(openThreads?.count),replySignature=`finish review replies on ${head}`;
 // Review replies can advance independently of a hosted check. Historical permission claims do not end a publishing Goal.
 if(replyHandoff&&publish&&reviewRepliesAllowed&&!rounds.some(r=>!r.interrupted&&r.signature===replySignature)&&round<max){
  const list=(openThreads.items||[]).map(t=>`${t.title||'Review finding'}${t.url?` ${t.url}`:''}`).join('; ');
  return {resume:true,signature:replySignature,message:`This publishing Goal authorizes in-scope technical review-thread replies when current repository policy permits them. An old run saying replies were forbidden is historical evidence, not this run's permissions. ${openThreads.count} review threads remain open on ${head}: ${list||openThreads.url||'read the PR review threads'}. Verify each finding against the current code and regression evidence, reply on each addressed thread with that evidence, and confirm the reply before resolving it.${busy.length||evaluating.running.length||evaluating.starting.length||e2e?.state==='running'?' Keep the current head stable while evaluation runs: do not change code or push in this reply turn. Leave any finding that still needs code open and report next retry-repair.':' Fix any remaining defect within the agreed scope before resolving its thread.'} Do not repeat a permission claim without quoting current repository policy or recording an actual denied write. Leave the human-only readiness declaration to the human owner; it does not prevent this independent technical work. Do not request reviewers, change draft state, or attest to human review. Report any verified remaining boundary after the technical follow-through.`};
 }

 const approvalWait=workflowApprovalWait(pr||{});
 const waitingForApproval=Boolean(approvalWait||approvalHeld(pr));
 // Replace an approval hand-back with the live decision so that new failures,
 // review activity and a conflict can still take their normal paths.
 if(approvalWait&&['blocked','upstream'].includes(entry?.outcome)&&['wait-maintainer','wait-review'].includes(entry.next)&&
    /\b(?:workflow|runs?|ci)\b.*\bapprov|\bapprov\w*\b.*\b(?:workflows?|runs?)\b/i.test(entry.reason||''))
  entry={...entry,outcome:'nothing-to-fix',next:'wait-review'};
 const terminal=entry?.next!=='retry-repair';
 if(terminal&&(busy.length||evaluating.running.length||evaluating.starting.length||e2e?.state==='running'))
  return {wait:true,verdict:true,reason:`Waiting for ${busy.length?(busy.length===1?busy[0]:`${busy.length} checks`):evaluating.running.join(', ')||(evaluating.starting.length?`${evaluating.starting.join(', ')} to start`:'the dispatched E2E')} on ${head}`};
 const deploy=deploymentWaits(pr);
 if(deploy.length&&terminal&&!failedChecks(pr).length&&!activity.length&&!hasConflict(pr))
  return {stop:'blocked',owner:'maintainer',reason:`${deploy.join(', ')} on ${head} waits for a project member to approve the protected deployment before CI can run.`};
 if(!entry)return {stop:'blocked',reason:'The agent ended its round without saying what is next.'};
 const incomplete=incompleteAdvisor(pr,gates);
 if(incomplete){
  const {id,name,key,url}=incomplete;
  const attempt=rounds.findLast(r=>r.retryKeys?.includes(key));
  if(attempt&&now-(Date.parse(attempt.at)||0)<GOAL_SETTLE_MS)return {wait:true,reason:`Waiting for the full ${name} retry on ${head}`};
  if(attempt)return {stop:'blocked',owner:'upstream',reviewGate:url,reason:`${name} still lacks same-attempt specialist artifacts after a full workflow retry. The Advisor maintainers need to restore a complete evaluation.`};
  const target={id,name,full:true};
  return {rerun:[target],retryKeys:[key,...retryKeys(pr,target)],reviewGate:url,signature:`rerun full ${name} on ${head}`,reason:`${name} could not evaluate this head because a specialist artifact was missing from its attempt. Retrying the full workflow`};
 }
 const recovered=rerunTargets(pr,{gates,e2e,openingReportJob}).filter(t=>failureItems(pr).some(f=>f.id===t.id&&f.recovered)&&!exhaustedRetry(pr,t,rounds));
 if(recovered.length)return {rerun:recovered,retryKeys:recovered.flatMap(t=>retryKeys(pr,t)),signature:`${RERUN} on ${head}: ${recovered.map(t=>t.name).join(', ')}`,reason:`The prerequisite passed on ${head}; retrying its blocked downstream jobs once`};
 if(crashedOnly({pr,gates,activity})){
  const crashed=crashedGates(gates),tries=t=>rounds.filter(r=>r.retryKeys?.includes(crashedRetryKey(pr,t))),lastTry=t=>Math.max(0,...tries(t).map(r=>Date.parse(r.ended||r.at)||now));
  // A crash is the gate's own model or runner failing, so it is retried a few times, spaced out, before handing back.
  const again=t=>tries(t).length>0&&tries(t).length<CRASH_RETRIES,fresh=crashed.filter(t=>!exhaustedRetry(pr,t,rounds)||again(t)&&now-lastTry(t)>=CRASH_RETRY_GAP_MS);
  if(fresh.length)return {rerun:fresh,retryKeys:fresh.map(t=>crashedRetryKey(pr,t)),signature:`${RERUN} on ${head}: ${fresh.map(t=>t.name).join(', ')}`,reason:`${fresh.map(t=>t.name).join(', ')} crashed on ${head} before judging it; retrying${fresh.some(t=>t.full)?' with all specialist artifacts from the same attempt':''}`};
  const later=crashed.filter(again);
  if(later.length){const at=new Date(Math.min(...later.map(t=>lastTry(t)+CRASH_RETRY_GAP_MS)));return {wait:true,reason:`${later.map(t=>t.name).join(', ')} crashed again on ${head} before judging it; it is rerun at most every ${CRASH_RETRY_GAP_MS/3600000} hours, next at ${at.toISOString().slice(11,16)} UTC`};}
  return {stop:'blocked',owner:'upstream',reason:`${crashed.map(t=>t.name).join(', ')} crashed on ${head} every time Milo reran it, ${CRASH_RETRIES} reruns over ${(CRASH_RETRIES-1)*CRASH_RETRY_GAP_MS/3600000} hours, so it still has not judged this head. This is not a code finding; ask its maintainers.`};
 }
 /* E2E failing only in jobs already tied to an open fix elsewhere is neither rerun nor sent back to the agent: nothing
    on this head changes it, so the Goal waits for that fix to close and is carried on then. */
 const tied=waitingOn?.head===pr?.headRefOid&&waitingOn.numbers?.length?waitingOn:null;
 if(tied&&e2e?.state==='failed'&&!failedChecks(pr).length){
  const failing=(e2e.members||[]).filter(m=>['failed','blocked'].includes(m.state)).map(m=>m.name);
  if(failing.length&&failing.every(n=>!tied.jobs?.length||tied.jobs.includes(n)))
   return {stop:'blocked',owner:'upstream',dependsOn:tied.numbers,jobs:failing,reason:`${failing.join(', ')} on ${head} waits on ${tied.numbers.map(n=>`#${n}`).join(', ')}, which is still open; Milo carries the Goal on when it closes.`};
 }
 // What is still being evaluated on this head, in words, or '' when every result is in.
 const busyOn=()=>{const p=pendingChecks(pr),g=gateState({pr,gates,expected,now});
  return p.length?(p.length===1?p[0]:`${p.length} checks`):g.running.length?g.running.join(', '):g.starting.length?g.starting.join(', '):e2e?.state==='running'?'the dispatched E2E':'';};
 /* The cap stops new rounds, not waiting: results still coming in on the last push may clear the PR, and stopping
    before them leaves a person to restart a Goal that only had to wait. */
 const cap=reason=>{const busy=busyOn();return busy?{wait:true,reason:`Round limit reached; waiting for ${busy} on ${head} before deciding`}:{stop:'cap',reason};};
 // A Goal never closes a PR: it waits for what still runs, then stops at Approval for a human review.
 if(entry.next==='close')entry={...entry,outcome:'nothing-to-fix',next:'wait-review'};
 /* Checks that fail the same way on other open PRs at once broke outside this PR: no repair or rerun on this head moves
    them. A fix another PR's Goal already found is reused without an agent round; otherwise one round only finds it. */
 const ciFails=failedChecks(pr),elsewhere=n=>shared?.checks?.[n]||[];
 const known=rerunTargets(pr,{gates,e2e,openingReportJob}).filter(t=>retryKeys(pr,t).length&&exhaustedRetry(pr,t,rounds));
 if(ciFails.length&&ciFails.every(f=>known.some(t=>t.id===actionRun(f.url)))&&!busyOn()&&!evaluating.failed.some(f=>!f.e2e)&&!activity.length)
  return {stop:'blocked',owner:'upstream',...blockedOn(entry,pr,ciFails.map(f=>f.name)),reason:`${entry.outcome==='upstream'&&entry.reason?`${entry.reason} `:''}The automatic CI retry limit is reached for ${ciFails.map(f=>f.name).join(', ')}: its failure cause and relevant inputs are unchanged. This is separate from the spending limit. A different head alone does not justify another rerun.`};
 if(ciFails.length&&ciFails.every(f=>elsewhere(f.name).length>=SHARED_MIN)&&!pendingChecks(pr).length&&!activity.length&&!gateState({pr,gates,expected,now}).failed.some(f=>!f.e2e)){
  const names=[...new Set(ciFails.map(f=>f.name))].sort(),on=[...new Set(names.flatMap(elsewhere))].sort((a,b)=>a-b).map(n=>`#${n}`).join(', ');
  const signature=`Shared failure on ${head}: ${names.join(', ')}`;
  if(shared.dep?.numbers?.length)return {stop:'blocked',owner:'upstream',ci:true,dependsOn:shared.dep.numbers,jobs:names,reason:`${names.join(', ')} on ${head} also ${names.length>1?'fail':'fails'} on ${on}, outside this PR. ${shared.dep.numbers.map(n=>`#${n}`).join(', ')} fixes it${shared.dep.from!==pr?.number?` (found for #${shared.dep.from})`:''}; Milo carries the Goal on when it closes.`};
  if(rounds.some(r=>r.signature===signature)){
   const dep=blockedOn(entry,pr,names);
   return {stop:'blocked',owner:'upstream',ci:true,...dep,reason:`${names.join(', ')} on ${head} also ${names.length>1?'fail':'fails'} on ${on}, outside this PR. ${dep.dependsOn?`Milo carries the Goal on when ${dep.dependsOn.map(n=>`#${n}`).join(', ')} closes.`:clip(entry.reason||'No open fix was found.',240)}`};
  }
  if(round<max)return {resume:true,signature,message:`These checks failed on ${head} and fail the same way right now on other open PRs (${on}), so they look broken outside this PR: ${ciFails.map(f=>`${f.name}${f.url?` (${f.url})`:''}`).join('; ')}.\nDo not rerun them in this round. Read one failed log for the exact error and run the step that failed on this PR's merge base with ${pr?.baseRefName||'the base branch'}. If it passes there, this PR causes it, whatever the other PRs show: fix it here, run the same step until it passes and push once, ending with next: wait-review. If it fails there too, leave this PR's code unchanged and search the repository's PRs and issues for the fix (the failing check, advisory ID or error). If that fix already merged into ${pr?.baseRefName||'the base branch'}, update this branch from it, run the narrowest affected check and push once, ending with next: wait-review. If it is still open, report outcome upstream with next: wait-upstream and name it as #N in your reason; Milo starts the Goal again when it closes. If nothing fixes it yet, say so and quote the error.`};
 }
 // An upstream failure handed back with wait-review (a rerun was queued) is waited on, not ended on.
 const rerun=entry.outcome==='upstream'&&entry.next==='wait-review';
 /* Failed E2E jobs that pass on the base are the PR's, whatever the agent concluded: they go back to it with the split.
    Only when every failed job also fails on the base is the failure outside this PR. */
 /* E2E whose planner rejected the selectors it was dispatched with tested nothing on this head, so comparing it with the
    base, repairing code or rerunning it all repeat the same rejection: the next step is a new dispatch with accepted inputs. */
 const rejected=e2e?.state==='failed'&&!['comment','close'].includes(entry.next)?rejectedDispatch(pr):null;
 if(rejected){
  const signature=`redispatch E2E on ${head}: ${rejected.inputs} rejected`;
  const asked=rounds.findLast(r=>r.signature===signature);
  if(asked&&now-(Date.parse(asked.ended||asked.at)||0)<GOAL_SETTLE_MS)return {wait:true,reason:`Waiting for the new E2E dispatch to start on ${head}`};
  if(asked)return {stop:'blocked',owner:'you',reason:`E2E on ${head} was dispatched with ${rejected.inputs}, which its planner rejects at "${rejected.step}" before checking out the PR (${rejected.url||'see the run'}), and no new dispatch with accepted inputs followed. Dispatch it again with empty selectors or ones the E2E procedure supports.`};
  if(round>=max)return cap(`Reached ${max} rounds. Last: ${signature}`);
  return {resume:true,signature,message:`The E2E dispatched for ${head} (${rejected.url||'see the run'}) failed at "${rejected.step}" before it checked out the PR: its planner rejected the inputs it was dispatched with, ${rejected.inputs}. No PR code ran, so do not compare it with ${pr?.baseRefName||'the base branch'}, do not change code for it and do not rerun it: a rerun repeats the rejected inputs. Dispatch a new E2E for this exact head with the repository's manual PR E2E procedure and inputs the planner accepts: leave jobs and targets empty, which is the repository's default selection, unless the procedure or the PR Advisor names supported ones. That is a new dispatch with corrected inputs, not a repeat of the failed run, so a no-repeat retry rule does not apply to it. Record the new run URL and end your turn with next: wait-review; Milo waits for the result.`};
 }
 const split=e2e?.state==='failed'?e2eSplit(e2eFailedJobs,baseE2E):null,ref=pr?.baseRefName||'the base branch';
 if(split&&(split.passes.length||split.unrun.length)&&!['comment','close'].includes(entry.next)){
  const signature=`E2E fails only on this PR: ${[...split.passes,...split.unrun].sort().join(', ')}`;
  /* The agent judged the same failure outside this PR again after its rerun. When the base never ran the job there is
     nothing to compare it with, so a second identical round stops; when the base passes it, the agent gets two. */
  const repeats=rounds.length-1-rounds.findLastIndex(r=>r.signature!==signature);
  if(entry.outcome==='upstream'&&repeats>=(split.passes.length?2:1))return {stop:'blocked',owner:entry.owner||'upstream',...blockedOn(entry,pr,[...split.passes,...split.unrun]),reason:`${[...split.passes,...split.unrun].join(', ')} failed the same way on ${head} after ${repeats===1?'a rerun':`${repeats} reruns`}${split.passes.length?'':`, and ${ref} does not run it to compare`}. ${clip(entry.reason||'',240)}`.trim()};
  if(round>=max)return cap(`Reached ${max} rounds. Last: ${signature}`);
  return {resume:true,signature,message:`The E2E dispatched for ${head} failed ${plural(e2eFailedJobs.length)}. Compared with the same E2E on ${ref}:\n${splitLines(split,baseE2E,ref).map(l=>`- ${l}`).join('\n')}\nRepair every job that does not also fail on ${ref}: read its log, compare it with the passing run on ${ref}, update the branch from ${ref} first if it is behind on what the job exercises, reproduce locally where you can, fix and push once for the batch. After a push, do not dispatch E2E yourself: Milo dispatches it again once the new head's checks, images and review gates are green. If no change was needed, rerun the failed jobs of this E2E once instead. End your turn with next: wait-review. Call a job outside this PR only with evidence that the passing run on ${ref} does not reach it.`};
 }
 /* E2E the agent judged to fail outside this PR waits for the same E2E on the base branch to pass again, then reruns:
    the PR is done only when its own E2E is green. baseE2E is that workflow's latest finished run on the base. */
 if(e2e?.state==='failed'&&entry.outcome==='upstream'&&baseE2E&&!['comment','close'].includes(entry.next)){
  const base=pr?.baseRefName||'the base branch',last=rounds.at(-1),after=Date.parse(last?.ended||last?.at||0)||0;
  const recovered=baseE2E.state==='passed'&&(Date.parse(baseE2E.at)||0)>after;
  // Still failing after the rerun while the base passes: the failures may be this PR's after all, so the agent looks again.
  if(last?.signature===BASE_RERUN&&baseE2E.state==='passed'){
   const signature=`E2E fails on ${head} while ${base} passes`;
   if(round>=max)return cap(`Reached ${max} rounds. Last: ${signature}`);
   return {resume:true,signature,message:`The rerun of the E2E dispatched for ${head} failed again, while the same E2E passes on ${base} (${baseE2E.url||baseE2E.at}). Diagnose each failed job again with that in mind: compare with the passing run on ${base}, check whether this branch is behind ${base} on what those jobs exercise, and fix and push what this PR causes. If they still come from outside this PR, say exactly why the passing run on ${base} does not reach them.`};
  }
  if(recovered)return round>=max?cap(`Reached ${max} rounds while ${base} recovered.`):{resume:true,signature:BASE_RERUN,message:`The E2E on ${base} passed again (${baseE2E.url||baseE2E.at}) after the failures you judged outside this PR. Rerun the failed jobs of the E2E dispatched for ${head} once, reconciling a rerun already started instead of starting another. Do not change code in this round. Record the run, then end your turn with next: wait-review.`};
  return {wait:true,long:true,reason:`E2E failed outside this PR on ${head}. Waiting for E2E on ${base} to pass again, then Milo reruns it`};
 }
 /* With every check green, no review gate finding and nothing new from reviewers, the only station left is E2E, which
    Milo dispatches itself: an agent that handed back over the Advisor's E2E recommendations does not end the Goal. */
 const e2eLeft=goalOnly({pr,gates,expected,activity,e2e,now});
 /* Failures the agent judged outside this PR (runner, network, rate limit, setup) get one rerun of their failed jobs by
    Milo on the same head before anyone is asked. Once that rerun is green the agent's judgment no longer stands. */
 const last=rounds.at(-1),reran=String(last?.signature||'').startsWith(RERUN);
 if(reran&&now-(Date.parse(last.at)||0)<3*60000)return {wait:true,reason:`Waiting for the rerun to start on ${head}`};
 const g1=gateState({pr,gates,expected,now});
 const cleared=reran&&!failedChecks(pr).length&&!g1.failed.some(f=>!f.e2e)&&e2e?.state!=='failed';
 if(entry.outcome==='upstream'&&!rerun&&!cleared&&!['comment','close'].includes(entry.next)&&!pendingChecks(pr).length&&e2e?.state!=='running'){
  // Once per job: a job already rerun on this head is not rerun again when the set of failed jobs changes.
  const targets=rerunTargets(pr,{gates,e2e,openingReportJob}).filter(t=>!exhaustedRetry(pr,t,rounds)),signature=`${RERUN} on ${head}: ${targets.map(t=>t.name).sort().join(', ')}`;
  if(targets.length)return {rerun:targets,retryKeys:targets.flatMap(t=>retryKeys(pr,t)),signature,reason:`${entry.reason?clip(entry.reason,160).replace(/\.?$/,'. '):''}Milo reruns the failed jobs on ${head} once before asking anyone`};
 }
 const handBack=!e2eLeft&&!cleared&&(!rerun&&['blocked','upstream','local'].includes(entry.outcome)&&entry.next!=='retry-repair'||['close','comment','wait-upstream','wait-maintainer'].includes(entry.next));
 /* A hand-back given while the head is still being evaluated is about results not in yet: the Goal waits for them, then
    decides on what finished, so a gate that fails afterwards goes back to the agent instead of ending the Goal. */
 if(handBack){
  // A conflicting head never turns ready, so the checks still running on it are not waited for: the conflict round is next.
  const busy=hasConflict(pr)?'':busyOn();
  if(busy)return {wait:true,verdict:true,reason:`Waiting for ${busy} on ${head}`};
  // A rerun the agent queued before handing back shows on GitHub only after a while; until then nothing looks busy.
  if(entry.next==='wait-review'&&settling&&!settled&&!hasConflict(pr))return {wait:true,reason:`Waiting for the rerun to show on ${head}`};
 }
 /* A hand-back over failures on a head whose results are all in is overruled once per head: the failed checks and
    findings go back to the agent with their logs, because reading those and repairing them is the agent's work. Only
    a broken environment, or the same hand-back again on the same head, stops the Goal. */
 const g0=gateState({pr,gates,expected,now}),fixable=[...ciFails.filter(f=>elsewhere(f.name).length<SHARED_MIN),...g0.failed.filter(f=>!f.e2e)];
 const overrule=`Overruled hand-back on ${head}`;
 if(advisorStrategyGate&&entry.outcome==='blocked'&&entry.next==='wait-maintainer'&&!activity.length&&!ciFails.length&&
    e2e?.state!=='failed'&&g0.failed.length===1&&g0.failed[0].url===advisorStrategyGate&&!busyOn())
  return {stop:'blocked',owner:entry.owner||'maintainer',reviewGate:advisorStrategyGate,reason:entry.reason||'The Advisor strategy reached a maintainer decision.'};
 // A Goal started without permission to publish cannot be told to push: its saved repair is the end of what it may do.
 if(entry.outcome==='local'&&!publish)return {stop:'local',owner:'you',reason:`The repair is saved locally and not pushed, because this Goal was started without permission to publish. ${clip(entry.reason||'',200)}`.trim()};
 /* A review-gate finding the agent disputes for a maintainer to decide, after it was already sent back over that same
    finding on an earlier head or Goal, is not overruled again: another round would argue the same point a new way. */
 const disputedGates=fixable.map(f=>f.name).sort();
 if(handBack&&disputedGates.length&&fixable.every(f=>g0.failed.includes(f))&&(['maintainer','you'].includes(entry.owner)||entry.next==='wait-maintainer')&&!busyOn()){
  const before=[...past,...rounds].filter(r=>String(r.signature||'').startsWith('Overruled hand-back on ')&&disputedGates.every(n=>String(r.signature).includes(n)));
  const sameHead=agentRounds(rounds).filter(r=>r.head===pr.headRefOid&&disputedGates.every(n=>failingNames(r.signature).includes(n)));
  if(before.length||sameHead.length>=2)return {stop:'blocked',owner:entry.owner==='you'?'you':'maintainer',reviewGate:fixable[0].url,reason:entry.reason||`A maintainer needs to decide the remaining ${disputedGates.join(', ')} finding on ${head}.`};
 }
 if(handBack&&fixable.length&&!busyOn()&&!rounds.some(r=>String(r.signature||'').startsWith(overrule))){
  if(round>=max)return cap(`Reached ${max} rounds. Last: ${overrule}`);
  // A 403 on a read only repository admins have (runners, secrets, hooks, rulesets) is one no one grants a contributor.
  const admin=ADMIN_ONLY.test(String(entry.reason||''))?` GitHub's 403 was on a read that needs repository admin, which contributors never have, so nobody will grant it and it is not an access error to stop on. Get the same fact from what this account can read: the workflow files' runs-on labels, and the runner_name and labels of recent jobs (gh api repos/${pr?.repo||'OWNER/REPO'}/actions/runs/RUN_ID/jobs).`:'';
  return {resume:true,signature:`${overrule}: ${fixable.map(f=>f.name).sort().join(', ')}`,message:`You handed back: ${clip(entry.reason,240)}\nmilo does not stop on that while ${head} has failures this PR can fix:\n${fixable.map(f=>`- ${f.name}${f.detail?`: ${f.detail}`:''}${f.url?` (${f.url})`:''}`).join('\n')}\n${admin}Read every failed job's log and every blocking finding's report, decide what this PR causes, and repair all of it in one batch: reproduce locally, fix, test, push once.${g0.failed.some(f=>!f.e2e)?GATE_SWEEP:''} Rerun a cancelled or infrastructure-failed job once instead of changing code. A finding you judge wrong is answered once on its thread with evidence. End with next: wait-review. Hand back only if a write the repair itself needs is refused, or a maintainer must decide something only they can, and name exactly what.`};
 }
 /* A hand-back that only waits for review, once its results are in with nothing left to fix, is not a reason to stop:
    the stations decide, so a green draft leaves draft and goes on to CodeRabbit and E2E. */
 if(replyHandoff&&publish&&reviewRepliesAllowed&&round>=max)return cap(`Reached ${max} rounds. Last: ${replySignature}`);
 if(replyHandoff&&rounds.some(r=>!r.interrupted&&r.signature===replySignature))return {stop:'blocked',owner:entry.owner,reason:entry.reason||'The technical review follow-through still has an unresolved boundary.'};
 if(handBack&&(!settled||entry.next==='none')&&!(entry.next==='wait-review'&&!fixable.length))return {stop:'blocked',owner:entry.owner,reason:entry.reason||'Someone else must act next.'};
 const more=(signature,message)=>{
  if(round>=max)return cap(`Reached ${max} rounds. Last: ${signature}`);
  // Every push restarts CI and the gates, so a push without a local reproduction costs a full cycle to learn nothing.
  if(rounds.at(-1)?.unproven)message=`Your last push came without a passing local check in its report. Reproduce this locally with the narrowest command before changing code, and report it as proof.\n${message}`;
  // The same failures again after the agent called them upstream: its diagnosis stands, and a person owns the next step.
  /* A rerun the agent queued shows on GitHub only after a while, and until then the PR still lists the attempt that
     failed. It has failed the same way only once the head has settled with nothing running on it. */
  if(rerun&&rounds.at(-1)?.signature===signature&&(settling||busyOn()))return {wait:true,reason:`Waiting for the rerun on ${head}: ${busyOn()||'it has not started yet'}`};
  if(rerun&&rounds.at(-1)?.signature===signature)return {stop:'blocked',owner:entry.owner,...blockedOn(entry,pr,(e2e?.members||[]).filter(m=>['failed','blocked'].includes(m.state)).map(m=>m.name)),reason:`The rerun failed the same way: ${signature}. ${entry.reason||''}`.trim()};
  return {resume:true,signature,message};
 };
 if(entry.next==='retry-repair')return more(entry.reason||'a contributor-owned fix remains',`A contributor-owned fix remains: ${entry.reason||'see your last round'}. Continue on the current head ${head}.`);
 const line=a=>`${a.kind==='review'?`Review ${String(a.state||'').toLowerCase().replace('_',' ')}`:'Comment'} from @${a.author}${a.path?` on ${a.path}${a.line?`:${a.line}`:''}`:''}: ${String(a.body||'').replace(/\s+/g,' ').slice(0,400)}${a.url?` (${a.url})`:''}`;
 const said=[...activity.map(line),...minor.map(a=>`Minor only, so it rides along and starts nothing: fix it in this push only when it is a quick change to lines this push already touches, otherwise leave it and name it in your report. ${line(a)}`)];
 const ADVISOR_REPLY=' The PR Review Advisor reads no PR comments, so never answer it on the PR: record a finding you judge wrong, with its evidence, in your report and leave the PR silent.';
 /* A project that challenges CodeRabbit first answers each new finding on its thread before changing code, so a round
    whose only failure is CodeRabbit is a reply, not a commit and push. */
 const BOT_REPLY=!reviewRepliesAllowed?' Fix valid findings in code. Do not draft or post replies. Record any remaining questions privately.':rabbitChallenge?` This project challenges CodeRabbit first. Do not change code or push for a CodeRabbit finding that has no reply from you yet: reply once on its thread with the exact code path, the tests that cover it and runtime evidence, and ask CodeRabbit to separate a demonstrated defect from an optional improvement. ${rabbitSettle?`Every CodeRabbit finding is settled before ready for review. A thread you already challenged is not argued again: when CodeRabbit's answer accepts the challenge (it withdraws the finding, calls it optional, or agrees the code is right), reply that it stays as agreed and resolve the thread; when it does not accept it, or has not answered, fix it in this batch, reply with the commit that fixes it, and resolve the thread. Minor and quick-win findings are handled the same way.`:`A thread you already challenged is not argued again: fix it in this batch if CodeRabbit's answer shows a defect, otherwise leave it open and name it in your report.`} Every other failure here is repaired in code as usual, in one push.${ADVISOR_REPLY}`:` A CodeRabbit finding you judge wrong is challenged once on its thread with evidence, as the PR maintenance playbook's step 5 says, not changed in code.${ADVISOR_REPLY}`;
 /* The base can move while CI runs, so conflicts are checked on every decision, not only by the agent's round. Review
    activity is only ever reported once, in the round after it arrives, so a conflict round carries it too. */
 if(hasConflict(pr))return more(['merge conflict with the base',...activity.map(a=>`${a.author}:${a.kind}`).sort()].join(', '),`The PR now conflicts with its base branch: GitHub reports CONFLICTING on ${head}. Update the branch from the base, resolve the conflicts keeping the intent of both sides, rerun the affected tests and push.${said.length?`\nReview activity since your last round, to settle in the same push:\n${said.map(l=>`- ${l}`).join('\n')}\nFix the findings this PR causes and say which are not and why.${BOT_REPLY}`:''}`);
 const rabbitBusy=pendingChecks(pr).filter(isRabbitCheck),pending=pendingChecks(pr).filter(n=>!isRabbitCheck(n));
 if(pr?.mergeable==='UNKNOWN')return {wait:true,reason:`Waiting for GitHub to check ${head} for conflicts`};
 if(settling&&!waitingForApproval&&!(pr?.statusCheckRollup||[]).length&&!noCI(pr))return {wait:true,reason:`Waiting for CI to start on ${head}`};
 if(pending.length)return {wait:true,reason:`Waiting for ${pending.length===1?pending[0]:`${pending.length} checks`} on ${head}`};
 const gate=gateState({pr,gates,expected,now});
 if(gate.running.length)return {wait:true,reason:`Waiting for ${gate.running.join(', ')} on ${head}`};
 if(gate.starting.length)return {wait:true,reason:`Waiting for ${gate.starting.join(', ')} to start on ${head}`};
 // Checks can appear late after draft exit. A tracked approval can park immediately
 // when nothing else is running, including workflows absent from the check rollup.
 if(promotedAt&&now-promotedAt<GOAL_SETTLE_MS){
  const ev=pr.evidence?.head===pr.headRefOid?pr.evidence:null;
  const workflows=(ev?.workflows||[]).filter(w=>!workflowNeedsApproval(w));
  const approvalOnly=approvalWait&&(approvalHeld(pr)||ev?.workflows?.some(workflowNeedsApproval))&&
   !pr.checksIncomplete&&!ev?.ciError&&!ciFails.length&&!gate.failed.length&&!activity.length&&e2e?.state!=='failed'&&
   !evidenceMoving({...ev,workflows})&&workflows.every(w=>w.conclusion==='success');
  if(!approvalOnly){
   const rabbit=stationApplies(pr,'rabbit')&&codeRabbitReceipt(pr);
   return {wait:true,reason:`Waiting for ${rabbit&&!rabbit.ok?'CodeRabbit':'checks after draft exit'} on ${head}`};
  }
 }
 const asks=gate.failed.filter(f=>f.e2e),failed=[...failedChecks(pr),...gate.failed.filter(f=>!f.e2e)];
 /* A gate the agent re-ran in its round may not be listed as this head's run yet: until a result newer than that round
    is in, the old failure is not the rerun's. */
 const roundEnd=Date.parse(last?.ended||last?.at||0)||0,gateFails=gate.failed.filter(f=>!f.e2e);
 if(rerun&&roundEnd&&!activity.length&&!failedChecks(pr).length&&gateFails.length&&gateFails.every(f=>(Date.parse(f.at)||0)<=roundEnd)){
  // A hand-back that asks a reviewer to look again queues nothing, so a rerun that never starts is the reviewer's to act on.
  if(now-roundEnd>=RERUN_START_MS&&!gateFails.some(f=>f.status&&f.status!=='completed'))return {stop:'blocked',owner:entry.owner||'reviewer',reason:`No rerun of ${gateFails.map(f=>f.name).join(', ')} started on ${head} within ${RERUN_START_MS/6e4} minutes of your round. ${entry.reason||''}`.trim()};
  return {wait:true,reason:`Waiting for the rerun of ${gateFails.map(f=>f.name).join(', ')} on ${head}`};
 }
 // A gate that still fails after the agent challenged it is not argued again: its findings are repaired.
 if(rerun&&roundEnd&&!activity.length&&!failedChecks(pr).length&&gateFails.length){
  const signature=`${gateFails.map(f=>f.name).sort().join(', ')} after a rerun`;
  if(round>=max)return cap(`Reached ${max} rounds. Last: ${signature}`);
  return {resume:true,signature,message:`The rerun you asked for still fails on ${head}: ${gateFails.map(f=>`${f.name}${f.detail?`: ${f.detail}`:''}${f.url?` (${f.url})`:''}`).join('; ')}. Do not challenge it again. Repair each finding it reports in this PR, reproduce and test locally, push once, and end with next: wait-review.${GATE_SWEEP}`};
 }
 if(failed.length||activity.length){
  const lines=[...(failed.length?[`Checks that failed on ${head}: ${failed.map(f=>`${f.name}${f.detail?`: ${f.detail}`:''}${f.url?` (${f.url})`:''}`).join('; ')}.`]:[]),
   ...sharedNote(failed,elsewhere),
   ...said];
  const signature=[...failed.map(f=>f.name),...activity.map(a=>`${a.author}:${a.kind}`)].sort().join(', ');
  return more(signature,`CI and review results since your last round:\n${lines.map(l=>`- ${l}`).join('\n')}\nDecide which are caused by this PR, fix those, and say which are not and why.${gateFails.length?GATE_SWEEP:''}${BOT_REPLY}`);
 }
 if(!reviewRepliesAllowed&&(personal.length||unansweredPeople(pr).length)&&!openThreads?.count)
  return {stop:'blocked',owner:'you',reason:'This project requires personal replies. Review the unanswered feedback on GitHub.'};
 /* Everything a draft runs is green, so the PR leaves draft when the project allows it; the reviews and checks that start
    on ready for review are then waited for like any other. A draft it may not promote moves on the same way. */
 if(pr?.isDraft&&markReady&&!waitingForApproval)return {promote:true,reason:`Everything that runs on a draft is green on ${head}`};
 const draft=Boolean(pr?.isDraft);
 /* Dispatched E2E is costly, so it runs once CI, images and the gates are green and the PR is ready, on that exact head,
    beside CodeRabbit rather than after it. e2e is the readiness row for runs dispatched for this PR; null when the repository does not use them. */
 const names=(s,url=true)=>(e2e?.members||[]).filter(m=>s.includes(m.state)).map(m=>`${m.name}${url&&m.url?` (${m.url})`:''}`);
 if(e2e?.state==='running')return {wait:true,reason:`Waiting for the dispatched E2E on ${head}`};
 // Named without run URLs, so a rerun that fails the same jobs reads as the same problem.
 if(e2e?.state==='failed')return more(`dispatched E2E failed: ${names(['failed','blocked'],false).join(', ')}`,`The E2E dispatched for ${head} failed: ${names(['failed','blocked']).join('; ')}. Diagnose each failed job from its log with the repository's E2E failure guidance. Fix and push what this PR caused; for an infrastructure or setup failure, rerun the failed jobs once instead of changing code. Then end your turn with next: wait-review.`);
 /* The Advisor's E2E recommendations pick the suites E2E dispatches next, so they are not repaired before that E2E runs;
    its gate stays red on them until it judges the head again. */
 const recommended=asks.flatMap(f=>f.e2e.areas);
 if(!waitingForApproval&&(e2e?.state==='pending'||asks.length&&!e2e)){
  if(!canDispatch)return {stop:'blocked',owner:'maintainer',reason:`Every check is green on ${head}, but the E2E this repository dispatches for PRs has not run on it and this account cannot dispatch workflows.`};
  const signature=`dispatch E2E on ${head}`,last=rounds.at(-1);
  if(last?.signature===signature&&now-(Date.parse(last.ended||last.at)||0)<GOAL_SETTLE_MS)return {wait:true,reason:`Waiting for the dispatched E2E to start on ${head}`};
  const old=names(['stale']);
  const advice=asks.length?` The PR Advisor ran and recommends E2E for ${recommended.join(', ')} (${asks.map(f=>f.url).filter(Boolean).join(', ')||'see its report'}); read those recommendations and include the supported scenarios that cover them. A recommendation no supported scenario covers does not stop the dispatch: run the suites this change affects and name the uncovered recommendation in your report.`:'';
  return more(signature,`Every check is green on ${head}, but the E2E this repository dispatches for PRs has not run on this head${old.length?` (${old.join('; ')} ran on an earlier head)`:''}.${advice} Dispatch it now for this exact head with the repository's own manual PR E2E procedure (its E2E skill and workflow docs on the trusted default branch): select the suites this change affects, reconcile a run already started for this head instead of starting another, and leave out jobs that need separate authorization, such as staging deployments. If the procedure rules this PR out, for example a fork head, say so with next: wait-maintainer. Do not change code in this round. Record the run URL, then end your turn with next: wait-review; Milo waits for the result.`);
 }
 // CodeRabbit runs beside the dispatched E2E, never ahead of it; it is still waited for before the PR is called ready.
 if(rabbitBusy.length)return {wait:true,reason:`Waiting for ${rabbitBusy[0]} on ${head}`};
 /* A gate still red on E2E after that E2E passed is a red station, never ready for review. Its specialists judged the
    head before the E2E existed and read no E2E results, so Milo reruns the whole gate once on this head: a rerun of
    only its failed blocker job rereads the same receipts. Still red after that, its findings are a repair round, and
    still red after the round, the Goal stops blocked on it. */
 if(asks.length&&(!waitingForApproval||e2e?.state==='passed')){
  const who=[...new Set(asks.map(f=>f.name))].sort().join(', '),areas=[...new Set(recommended)].join(', '),urls=asks.map(f=>f.url).filter(Boolean).join(', ');
  const passedAt=Date.parse(e2e?.at||0)||0,judgedAfter=passedAt&&asks.every(f=>(Date.parse(f.at)||0)>passedAt);
  const rerunSig=`rerun ${who} on ${head} after its E2E passed`,reran=rounds.findLast(r=>r.signature===rerunSig);
  if(!reran&&!judgedAfter){
   const targets=[...new Map(asks.map(f=>[/\/actions\/runs\/(\d+)/.exec(f.url||'')?.[1],f]).filter(([id])=>id)).entries()].map(([id,f])=>({id,name:f.name,full:true}));
   if(targets.length)return {rerun:targets,signature:rerunSig,reason:`${who} is red on ${head} only on E2E for ${areas}, judged before the E2E dispatched for this head passed. Milo reruns it on ${head} so it judges with that result`};
  }
  const at=Date.parse(reran?.ended||reran?.at||0)||0;
  if(reran&&asks.every(f=>(Date.parse(f.at)||0)<=at))return {wait:true,reason:`Waiting for the rerun of ${who} on ${head}`};
  const signature=`${who} still red on ${head}: E2E for ${areas}`;
  if(!rounds.some(r=>r.signature===signature))return more(signature,`${who} still fails on ${head}${reran?' after Milo reran it':''}, though the E2E dispatched for this head passed: no code findings, but its specialists leave E2E coverage unresolved for ${areas} (${urls||'see its report'}). Download that run's artifacts and read every specialist's E2E receipt (its unresolvedRecommendations) and findings. Decide what this PR can change so the gate clears: coverage this change needs and no test gives is added as a test; behavior a recommendation questions is fixed or narrowed. Reproduce and test locally, push once, and end with next: wait-review. If nothing in this PR can clear it, change nothing, report outcome blocked with next: wait-maintainer, and quote each unresolved recommendation with the passing E2E run. The PR Review Advisor reads no PR comments, so do not answer it on the PR.${GATE_SWEEP}`);
  return {stop:'blocked',owner:'reviewer',reason:`${who} stays red on ${head}: its specialists leave E2E coverage unresolved for ${areas} (${urls||'see its report'}), after a rerun and a repair round, though the E2E dispatched for this head passed. It is not ready for review until that gate clears.`};
 }
 const parked=pr?.parkedRuns&&pr.parkedRuns.head===pr.headRefOid?pr.parkedRuns:null,approve=parked?.approval||[];
 const then=approve.length?` ${approve.join(', ')} then wait for a maintainer to approve running workflows.`:'';
 if(draft&&parked?.names?.length)return {stop:'draft',owner:'you',reason:`Everything an agent can clear is done on ${head}. ${parked.names.join(', ')} stays pending while it is a draft: complete the PR's human declarations and mark it ready for review.${then}`};
 if(parked?.names?.length)return {stop:'blocked',owner:'you',reason:`Everything an agent can clear is done on ${head}. ${parked.names.join(', ')} stays pending until its human owner completes the PR's declarations, which an agent may not sign.${then}`};
 if(waitingForApproval)return {stop:'blocked',owner:'maintainer',...(approvalWait&&{approvalWait}),reason:`${approve.join(', ')||'Workflow runs'} on ${head} wait for a maintainer to approve running workflows for this fork, so CI has not run yet.${approvalWait?' Milo carries the Goal on once they run.':''}`};
 if(draft)return {stop:'draft',reason:`Every station is green on ${head}; it is still a draft because this project does not let Milo mark it ready.`};
 const rabbit=codeRabbitReceipt(pr);
 /* CodeRabbit pauses automatic review after several follow-up commits, so a stable head it never reviewed is asked for one
    once; the Goal stops on it only when that review still has not come. */
 if(rabbit&&!rabbit.ok){
  if(!reviewRepliesAllowed)return {stop:'blocked',owner:'you',reason:'CodeRabbit needs a review request. This project requires a personal comment.'};
  const signature=`ask CodeRabbit to review ${head}`,asked=rounds.findLast(r=>r.signature===signature);
  const lastAsk=Math.max(0,...[...rounds,...past].filter(r=>/^ask CodeRabbit to review /.test(String(r.signature||''))).map(r=>Date.parse(r.ended||r.at)||0));
  if(!asked&&round<max&&now-lastAsk<RABBIT_ASK_GAP_MS)return {wait:true,reason:`Waiting for CodeRabbit on ${head}; it was last asked for a review ${Math.round((now-lastAsk)/60000)} minutes ago, and asks go at most every ${RABBIT_ASK_GAP_MS/3600000} hours`};
  if(!asked&&round<max)return {resume:true,signature,message:`Every other station is green on ${head}, but ${rabbit.reason} CodeRabbit pauses automatic review after several follow-up commits. Read its latest top-level comment on the PR. If its reviews are paused or it has not reviewed ${head}, post one comment on the PR that says only \`@coderabbitai review\` (or its resume command when it says to resume), change no code, and end with next: wait-review. If it is reviewing ${head} already, post nothing.`};
  if(asked&&now-(Date.parse(asked.ended||asked.at)||0)<RABBIT_WAIT_MS)return {wait:true,reason:`Waiting for CodeRabbit to review ${head}`};
  return {stop:'blocked',owner:'reviewer',reason:asked?`${rabbit.reason} It was asked to review and has not after ${RABBIT_WAIT_MS/6e4} minutes.`:rabbit.reason};
 }
 /* A base that requires every review conversation resolved blocks the merge on any open thread, a minor one included,
    so it is settled before ready for review: fixed, or answered with the reason, then resolved. */
 if(openThreads?.count){
  // Settling every finding can take two rounds on one head: one to challenge, one to fix what was not accepted.
  const n=openThreads.count,signature=`resolve review threads on ${head}`,asked=rounds.filter(r=>r.signature===signature).length>=(rabbitSettle?2:1);
  const list=(openThreads.items||[]).map(t=>`${t.title}${t.path?` (${t.path}${t.line?`:${t.line}`:''})`:''}${t.url?` ${t.url}`:''}`).join('; ');
  if(!reviewRepliesAllowed&&!asked&&round<max)return {resume:true,signature,message:'Check the open review threads and fix valid technical findings in code. Do not draft or post replies. Leave questions for the contributor. '+list};
  if(!asked&&round<max)return {resume:true,signature,message:`Every station is green on ${head}, but its base branch requires every review conversation resolved before merge and ${n} ${n===1?'is':'are'} open${list?`: ${list}`:''}.${rabbitSettle?' For each open CodeRabbit thread you have not challenged, challenge it once with evidence and push nothing for it. For each one you challenged: when CodeRabbit accepted the challenge, reply that it stays as agreed; when it did not accept it or has not answered, fix it, with every fix in one commit and one push, and reply with that commit. Then resolve the thread. Any other open thread: when the finding is valid, fix it in that push; when it is not, reply with the reason, then resolve it.':' For each open thread: when the finding is valid, fix it, with every fix in one commit and one push; when it is not, reply on the thread with the reason. Then resolve the thread.'} End with next: wait-review.`};
  return {stop:'blocked',owner:'you',reason:`${n} review ${n===1?'thread is':'threads are'} still open on ${head}, and its base branch requires them resolved before merge: ${openThreads.url||'see the PR'}.`};
 }
 /* A person's change request made on an earlier commit stays GitHub's decision until they review again, and GitHub only
    puts the PR back in their queue when they are asked. The pushes since are answered once on the PR and their review
    requested again; the Goal then ends waiting on them. */
 const again=staleChanges(pr);
 if(again.length){
  const ask=again.filter(c=>!c.asked),signature=`answer the change requests on ${head}`;
  if(ask.length&&publish&&reviewRepliesAllowed&&!rounds.some(r=>r.signature===signature)&&round<max)return {resume:true,signature,message:`Every station is green on ${head}, but ${ask.map(c=>`${c.login} requested changes on ${c.on.slice(0,7)}${c.url?` (${c.url})`:''}`).join(' and ')} and ${ask.length===1?'has':'have'} not been asked to review again. Read ${ask.length===1?'that review':'those reviews'} and check each point against ${head}. When every point is addressed, push nothing: post one short reply on the PR to ${ask.map(c=>`@${c.login}`).join(' and ')} in plain conversational sentences, saying what changed for each point and the commit that changed it, with no headings, checklists or status report. Then request the review again with \`gh pr edit ${pr.number} -R ${pr.repo||'<repo>'} ${ask.map(c=>`--add-reviewer ${c.login}`).join(' ')}\` and read it back. When a point is not addressed, fix it in one push instead and say so in that reply. End with next: wait-review.`};
  const who=again.map(c=>c.login).join(', '),replied=ask.length?answerReply(pr,ask.map(c=>c.login)):null,names=ask.map(c=>c.login).join(', ');
  // GitHub lets an account without write access post the reply but not request reviewers through the API.
  if(replied)return {stop:'blocked',owner:'you',reason:`Every station is green on ${head}. The reply to ${names} is on the PR${replied.url?` (${replied.url})`:''}, but their review was not requested again${entry.reason&&/permission|denied|not found|403|404/i.test(entry.reason)?': GitHub does not let this account request reviewers here':''}. On the PR, click Re-request review next to ${names} under Reviewers.`};
  if(ask.length)return {stop:'blocked',owner:'you',reason:`Every station is green on ${head}, but ${who} requested changes on an earlier commit and ${ask.length===1?'has':'have'} not been asked to review again. ${publish?'Reply on the PR with what changed and request their review again.':'This Goal may not publish, so reply on the PR and request their review again yourself.'}`};
  return {stop:'rfr',reason:`Every check is green on ${head}. Waiting on ${who} to re-review: changes they requested on an earlier commit were answered and their review requested again.`};
 }
 /* A person's comment with no answer from the author is review activity whatever its form: it is answered on the PR, or the
    code changed for it, before the PR is called ready. */
 const open=unansweredPeople(pr);
 if(open.length){
  const who=[...new Set(open.map(c=>c.login))],names=who.map(l=>`@${l}`).join(' and '),signature=`answer ${who.join(', ')} on ${head}`;
  const answered=rounds.findLast(r=>r.signature===signature&&!r.interrupted),ended=Date.parse(answered?.ended||'');
  // A reply read back through REST can take another poll to appear in GitHub's PR conversation query.
  if(entry.next==='wait-review'&&Number.isFinite(ended)&&now-ended<GOAL_POLL_MS+30000)return {wait:true,reason:`Refreshing review replies on ${head} before deciding who acts next`};
  const list=open.map(c=>`${c.login}${c.url?` (${c.url})`:''}: "${c.text}"`).join('; ');
  if(publish&&reviewRepliesAllowed&&!answered&&round<max)return {resume:true,signature,message:`Every station is green on ${head}, but ${open.length===1?'a comment':'comments'} from ${who.join(', ')} ${open.length===1?'has':'have'} no answer yet: ${list}. Read ${open.length===1?'it':'each one'} in full on the PR. When it asks for a change, make it in one push. When it asks a question or offers help, answer it. Then post one short reply to ${names} in plain conversational sentences: what changed and the commit, or the answer. Name nothing internal, such as a private channel or system. If this project's guidance forbids AI-written replies, post nothing and end with next: wait-maintainer, saying who needs a reply. Otherwise end with next: wait-review.`};
  return {stop:'blocked',owner:'you',reason:`Every check is green on ${head}, but ${who.join(', ')} commented and has no reply yet: ${open[0].url||'see the PR'}.`};
 }
 return {stop:'rfr',reason:`Every check is green on ${head} and no new review activity.`};
}
// People whose latest review asks for changes on a commit before the head, and whether a review is requested from them again.
function staleChanges(pr){
 if(pr?.reviewDecision!=='CHANGES_REQUESTED'||!pr.headRefOid)return [];
 const latest=new Map();
 for(const r of [...(pr.reviews||[])].sort((a,b)=>String(a.submittedAt||'').localeCompare(String(b.submittedAt||'')))){const l=r.author?.login;if(l&&!/\[bot\]$|coderabbit/i.test(l)&&['APPROVED','CHANGES_REQUESTED','DISMISSED'].includes(r.state))latest.set(l,r);}
 const asked=new Set((pr.reviewRequests||[]).map(r=>r?.login||r?.name||r?.slug).filter(Boolean));
 return [...latest.values()].filter(r=>r.state==='CHANGES_REQUESTED'&&r.commit?.oid&&r.commit.oid!==pr.headRefOid).map(r=>({login:r.author.login,on:r.commit.oid,url:r.url||'',asked:asked.has(r.author.login)}));
}

/* A green paused status is not a review. Exceptions must come from current base policy facts, never agent prose. */
export function codeRabbitReceipt(pr){
 const saved=pr.readinessFacts,facts=saved?.head===pr.headRefOid&&(!saved.base||saved.base===pr.baseRefName)&&(!saved.baseHead||saved.baseHead===pr.baseRefOid)?saved:null;
 const bot=r=>/^coderabbit(?:ai)?(?:\[bot\])?$/i.test(r.author?.login||'');
 const reviews=(pr.reviews||[]).filter(bot).sort((a,b)=>String(b.submittedAt||'').localeCompare(String(a.submittedAt||''))),checks=latestChecks(pr.statusCheckRollup||[]).filter(c=>/^coderabbit(?:ai)?(?:\[bot\])?$/i.test(checkName(c)));
 if(!reviews.length&&!checks.length&&!facts?.coderabbitConfig)return facts?.coderabbitConfig===null?{ok:false,reason:'CodeRabbit applicability could not be verified.'}:null;
 const offBase=facts?.coderabbitConfig!=null&&facts.defaultBranch&&pr.baseRefName!==facts.defaultBranch;
 if(offBase&&/skip/i.test(facts.rabbit?.description||''))return {ok:true};
 const said=(pr.comments||[]).filter(bot).sort((a,b)=>String(b.updatedAt||b.createdAt||'').localeCompare(String(a.updatedAt||a.createdAt||'')));
 // An incremental review with no new findings submits no review; its summary comment names the range it read.
 const summarized=pr.headRefOid&&said.some(c=>new RegExp(`between [0-9a-f]{7,40} and ${pr.headRefOid}`).test(c.body||''));
 const current=summarized||reviews.find(r=>r.commit?.oid===pr.headRefOid&&['APPROVED','COMMENTED'].includes(r.state)&&String(r.body||'').trim());
 const status=facts?.rabbit;
 if(status&&status.state!=='success')return {ok:false,reason:`CodeRabbit is ${status.state} on ${String(pr.headRefOid||'').slice(0,7)}; its terminal review is still required.`};
 // Every reply to a review command ends "applicable only when automatic reviews are paused", which is no pause notice.
 const notice=said.find(c=>!/auto-generated reply by CodeRabbit|only when automatic reviews are paused/i.test(c.body||''));
 const paused=/reviews? (?:are |is )?paused|reviews? (?:have been |has been )?paused/i.test(notice?.body||'');
 const resumed=status?.at&&Date.parse(status.at)>Date.parse(notice?.updatedAt||notice?.createdAt||0)&&/review.*(?:complete|finish)/i.test(status.description||'');
 const green=(!paused||resumed)&&(status?.state==='success'&&!/paus|skip/i.test(status.description||'')||checks.some(c=>/^success$/i.test(c.conclusion||c.state||'')&&!/paus|skip/i.test(c.description||'')));
 const changes=reviews.find(r=>r.commit?.oid===pr.headRefOid&&(r.state==='CHANGES_REQUESTED'||String(r.body||'').trim()))?.state==='CHANGES_REQUESTED';
 return {ok:Boolean(!changes&&(current||green)),reason:`CodeRabbit has no terminal review covering ${String(pr.headRefOid||'').slice(0,7)}; verify the current base policy and obtain its review before RFR.`};
}

export function preserveGoalWait(run,pr){
 if(!['goal','launch'].includes(run.action)||run.prIds?.length!==1||!run.agentStartedAt||pr?.state!=='OPEN')return false;
 const ev=pr.evidence?.head===pr.headRefOid?pr.evidence:null;
 if(!pendingChecks(pr).length&&!ev?.linked?.some(w=>w.status!=='completed')&&!ev?.dispatched?.some(w=>w.status!=='completed'))return false;
 run.goal={...run.goal,state:'waiting'};run.resumeGoal=true;run.status='interrupted';
 run.prNext={...run.prNext,[pr.number]:run.prNext?.[pr.number]||{next:'retry-repair',reason:'The worker exited before finishing its report. Reconcile saved work and continue the interrupted turn.'}};
 return true;
}

export async function dependencyLanded(pr,numbers,gh){
 if(!numbers.length||!pr.baseRefName)return false;
 const selected=JSON.parse(await gh(['pr','view',String(pr.number),'--repo',pr.repo,'--json','state,headRefOid,baseRefName,baseRefOid']));
 if(selected.state!=='OPEN'||selected.headRefOid!==pr.headRefOid||selected.baseRefName!==pr.baseRefName)return false;
 for(const n of numbers){
  const p=JSON.parse(await gh(['api',`repos/${pr.repo}/pulls/${n}`]));
  if(!p.merged_at||!p.merge_commit_sha)return false;
  // GitHub's baseRefOid is the base as of the PR's last push; a fix that merged after it is only on the live branch,
  // and only a resumed Goal updates the PR from it.
  const c=JSON.parse(await gh(['api',`repos/${pr.repo}/compare/${p.merge_commit_sha}...${encodeURIComponent(selected.baseRefName)}`]));
  if(!['ahead','identical'].includes(c.status))return false;
 }
 return true;
}

/* Every round costs a push and the full CI and review cycle after it, so a round that leaves the head as it was and
   gets the same problem back has bought nothing. The next one is told so; one more like it stops the Goal. earlier is
   the PR's agent rounds in Goals before this one. */
export {agentRounds};
/* A repair that writes the next findings: round after round the same gate blocks a head that grew, and its findings
   land on the text the last change added. More rounds only grow the PR, so a person narrows it or gives direction. */
export const DRIFT_ROUNDS=3,DRIFT_GROWTH=2,DRIFT_GROWTH_BLIND=3;
const SEVERE=/^(?:p[01]|critical|high|blocking)$/i;
// The new-side line ranges each file's patch adds; a file without a patch (binary or too large) counts as touched throughout.
export function touchedLines(files=[]){
 const out={};
 for(const f of files||[]){
  const path=f?.filename||f?.path;if(!path)continue;if(!f.patch){out[path]=null;continue;}
  const ranges=[];let line=0;
  for(const l of String(f.patch).split('\n')){
   const h=/^@@ -\d+(?:,\d+)? \+(\d+)/.exec(l);if(h){line=Number(h[1]);continue;}
   if(l.startsWith('+')){const r=ranges.at(-1);if(r&&r[1]===line-1)r[1]=line;else ranges.push([line,line]);line++;}
   else if(!l.startsWith('-')&&!l.startsWith('\\'))line++;
  }
  out[path]=ranges;
 }
 return out;
}
/* The facts of one decided head: its added lines, the gates blocking it, and the share of their findings on text the
   change before it added (touched, from touchedLines). fresh is left out when findings or that change cannot be placed. */
export function driftFacts({pr,gates=[],touched=null}){
 const blocking=gates.filter(w=>FAILED.includes(String(w.conclusion||'').toUpperCase())&&!recommendsOnly(w)&&!(w.incomplete&&!retainedFindings(w).length));
 const all=blocking.flatMap(retainedFindings).filter(f=>f.path),severe=all.filter(f=>SEVERE.test(String(f.severity||''))),findings=severe.length?severe:all;
 const on=f=>Object.hasOwn(touched,f.path)&&(!f.line||!touched[f.path]||touched[f.path].some(([a,b])=>f.line>=a-2&&f.line<=b+2));
 const fresh=touched&&findings.length?findings.filter(on).length/findings.length:null;
 return {size:Number.isFinite(pr?.additions)?pr.additions:null,gates:[...new Set(blocking.map(w=>gateName(w.name)))].sort(),...(fresh==null?{}:{fresh})};
}
const grew=(a,b)=>b-a>=Math.max(10,a*0.05);
/* seen is one {head,drift} per head, oldest first; start is the PR's added lines before the first of them. The last
   DRIFT_ROUNDS heads drift when one gate blocked each, each grew on the one before, findings mostly sat on the text the
   change before added, and the PR at least doubled. Without placed findings it must triple. */
export function scopeDrift(seen=[],start=null){
 const w=seen.slice(-DRIFT_ROUNDS);if(w.length<DRIFT_ROUNDS||w.some(o=>!o.drift))return null;
 const before=seen.length>DRIFT_ROUNDS?seen.at(-DRIFT_ROUNDS-1).drift?.size:start,sizes=[before,...w.map(o=>o.drift.size)];
 if(sizes.some(s=>!Number.isFinite(s))||!before)return null;
 const gate=w[0].drift.gates?.find(g=>w.every(o=>o.drift.gates?.includes(g)));
 if(!gate||!sizes.slice(1).every((s,i)=>grew(sizes[i],s)))return null;
 const placed=w.filter(o=>o.drift.fresh!=null);
 if(placed.some(o=>o.drift.fresh<=0.5))return null;
 const blind=placed.length<w.length;
 return sizes.at(-1)>=before*(blind?DRIFT_GROWTH_BLIND:DRIFT_GROWTH)?{gate,sizes,heads:w.map(o=>String(o.head||'').slice(0,7)),blind}:null;
}
/* The checks a round's signature names. A round on an unchanged head that still has one of the last round's failures
   has the same problem, even when other checks around it came and went; the aggregate "checks" says nothing alone. */
const failingNames=sig=>String(sig||'').replace(/^.*? on [0-9a-f]{7,40}: /,'').split(/,\s*/).filter(n=>n&&n!=='checks');
export const sameProblem=(was,now)=>{if(was===now)return true;const a=new Set(failingNames(was));return failingNames(now).some(n=>a.has(n));};
// Checks that report on the PR without testing its code: a CLA, a merge queue, a review bot, a sign-off or label check.
const BOOKKEEPING=/^(?:easycla|tide|coderabbit|dco|cla\b|license\/cla|.*\blabels?\b|signed commits?)/i;
// A repository with no workflows, required checks or reported statuses never tests on GitHub.
export function noCI(pr){
 const f=pr?.readinessFacts;
 return Boolean(pr?.headRefOid&&f?.head===pr.headRefOid&&!pr.checksIncomplete&&
  f.workflowFiles===0&&Array.isArray(f.required)&&!f.required.length&&
  Array.isArray(pr.statusCheckRollup)&&!pr.statusCheckRollup.length);
}
// A Goal stopped by this gate needs a test run or an /ok-to-test, which another repair Goal cannot provide.
export const untestedStop=end=>end?.kind==='blocked'&&/^No tests have run on /.test(String(end.reason||''));
export function untested(pr){
 const head=String(pr?.headRefOid||'').slice(0,7),labels=(pr?.labels||[]).map(l=>l.name||l);
 if(labels.includes('needs-ok-to-test'))return {stop:'blocked',owner:'maintainer',reason:`No tests have run on ${head}: Prow runs them only after a member of the project's organization comments /ok-to-test.`};
 const ran=latestChecks(pr?.statusCheckRollup||[]).filter(c=>String(c.conclusion||c.state||'').toUpperCase()==='SUCCESS'&&!BOOKKEEPING.test(checkName(c)));
 if(ran.length)return null;
 // A before-and-after comment is optional. It can neither create a CI
 // requirement on an otherwise clear head nor satisfy a required check.
 if(noCI(pr))return null;
 const seen=latestChecks(pr?.statusCheckRollup||[]).map(checkName);
 return {stop:'blocked',owner:'maintainer',reason:`No tests have run on ${head}${seen.length?`; only ${[...new Set(seen)].join(', ')} reported`:''}, so it is not ready for review.`};
}

/* An unverified commit leaves the signatures station red even where branch rules do not require signing, so the PR is
   not handed over as ready: the next round replaces those commits with signed ones of the same tree on the fork. */
export function unsignedHead(pr){
 const row=pr?.readiness?.head&&pr.readiness.head===pr.headRefOid?(pr.readiness.rows||[]).find(r=>r.id==='signatures'):null;
 if(row?.state!=='failed')return null;
 const head=String(pr.headRefOid);
 return {resume:true,signature:`unsigned commits on ${head.slice(0,7)}`,message:`${row.reason} Replace the unverified commits on ${head} with git commit -S commits whose final tree is byte-identical to ${head}, on the PR's fork branch only. Push with --force-with-lease=<branch>:${head} so nothing newer is overwritten, never to the upstream repository. Then read back from GitHub that the PR head is the new commit, every commit is verified, and the diff against the base is unchanged.`};
}

export function goalDecision(args){
 const cla=!args.settling&&(!args.pr?.state||args.pr.state==='OPEN')&&unsignedCla(args.pr);
 if(cla)return {stop:'blocked',owner:'you',reason:`${cla.name} is waiting for the contributor license agreement to be signed on ${String(args.pr.headRefOid||'').slice(0,7)}. Only the PR's author can sign it${cla.url?`: ${cla.url}`:''}.`};
 const dispatchWait=['blocked','upstream'].includes(args.entry?.outcome)?dispatchedWait(args.pr,args.awaitingDispatchedE2E):null;
 let d=decide({...args,dispatch:dispatchWait});
 if(d.dispatchedE2E)return d;
 d=qualificationDecision(args,d);
 if(d.wait&&dispatchWait&&!dispatchWait.pending)d={...d,dispatchedE2E:dispatchWait};
 if(['rfr','draft'].includes(d.stop))d=unsignedHead(args.pr)||untested(args.pr)||d;
 if(!d.resume)return d;
 const {pr,entry,rounds=[],earlier=0,dayStart=0,touched=null,startSize=null,perDay=PR_ROUND_BUDGET}=args,full=String(pr?.headRefOid||''),head=full.slice(0,7),mine=agentRounds(rounds);
 d={...d,drift:driftFacts({pr,gates:args.gates,touched})};
 /* Dispatching E2E changes no code and is the step that ends the day's repairs, so it is never held back by the day's
    budget and does not spend it. */
 const dispatch=s=>/^dispatch E2E on /.test(String(s||''));
 const used=earlier+mine.filter(r=>(!dayStart||(Date.parse(r.at)||0)>=dayStart)&&!dispatch(r.signature)).length;
 if(used>=perDay&&!dispatch(d.signature))return {stop:'budget',owner:'you',reason:`This PR has had ${used} repair rounds today without reaching ready for review; Milo carries it on tomorrow. Last: ${d.signature}. ${clip(entry?.reason||'',200)}`.trim()};
 let same=0;for(let i=mine.length-1;i>=0&&mine[i].head===full&&sameProblem(mine[i].signature,d.signature);i--)same++;
 if(same>=2)return {stop:'stuck',owner:entry?.owner||'you',reason:`${d.signature} came back on ${head} after ${same} rounds that left the head unchanged. ${clip(entry?.reason||'',240)}`.trim()};
 const stalled=unchangedHeadStop(pr,rounds,d.signature,entry,args.now);
 if(stalled)return stalled;
 const seen=[];for(const r of [...mine,{head:full,drift:d.drift}]){if(seen.at(-1)?.head===r.head)seen.pop();seen.push(r);}
 const drift=scopeDrift(seen,startSize);
 if(drift)return {stop:'blocked',owner:'you',reason:`Scope is growing each round and new findings land on text the last round added${drift.blind?' (Milo could not place the findings, so this rests on the PR more than tripling)':''}: ${drift.gate} blocked ${drift.heads.join(', ')} while the PR grew from ${drift.sizes.slice(0,-1).join(' to ')} to ${drift.sizes.at(-1)} added lines. Narrow the PR or give direction before another repair round.`};
 if(same===1)return {...d,message:`Your last round ended on this same head with this same problem and pushed nothing. This round must change that: push a fix with local proof, or show with evidence that the cause is outside this PR (outcome upstream, naming it). Another round without either stops the Goal.\n${d.message}`};
 return d;
}
/* What every push must already hold, so one push meets every gate at once instead of one gate per round. */
const BEFORE_PUSH=`One push meets every gate (PR maintenance playbook): update from the base, settle every open finding in it, run the project's local review gates over the full diff. A push that fails outside the change: keep the signed commit and report outcome local with localCommit set to its full Git SHA.`;
export function resumePrompt({round,max=GOAL_MAX_ROUNDS,message,local=false,prerequisite=false}){
 if(prerequisite)return `MILO GOAL, prerequisite publication turn ${round} of ${max}. Same selected PR and permissions.
${message}
Apply the current project guidance and the prerequisite publication contract above. Use the same [MILO_STAGE:...] markers and [MILO_STATUS] lines. End with a fenced milo-prs block for the selected PR, identifying the prerequisite PR or its exact remaining publication blocker. Do not apply the existing-PR localCommit handoff to this separate branch.`;
 return `MILO GOAL, round ${round} of ${max}. Same PR, same permissions and direction as before.
${message}
Apply the saved stage guidance and any policy refresh attached to this turn. Review the changed head, then repair in the evidence-based batch defined in the initial turn. ${BEFORE_PUSH}${local?` ${LOCAL_GATE}`:''} Use the same [MILO_STAGE:...] markers and [MILO_STATUS] lines. When only CI or re-review remains, end your turn: Milo waits for GitHub, so do not poll or sleep. End with the same fenced milo-prs block for the current head.`;
}
