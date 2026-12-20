// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

/* Draft-exit and post-promotion readiness, built from the PR and live facts about its repository.
   Two gates: draft exit (may the PR be marked ready for review?) and post-promotion (have the project's checks and
   reviews that start on promotion finished cleanly?). Applicability comes from what the repository actually configures
   and reports, never from one project's check names: a tool the repository does not use is not applicable, and a
   source that could not be read is "needs assessment", never passed. */
import {landed,handoffClear,hasConflict,latestChecks,reviewDisposition,realDate,prowTide,okToTest,ownChecks,heldGates,approvalHeld,APPROVAL_BOT} from './pr-status.js';

const rabbitName=s=>/^coderabbit(?:ai)?(?:\[bot\])?(?:[\s/:_-].*)?$/i.test(s||'');
/* NVIDIA's copy-pr-bot runs no workflow from an outside author until a vetter comments "/ok to test <sha>" naming the
   commit; each new head needs its own. */
function vettingWait(pr){
 const head=String(pr.headRefOid||'').toLowerCase(),said=(pr.comments||[]).map(c=>({who:c.author?.login||'',at:c.createdAt||'',body:String(c.body||'')}));
 const asked=said.filter(c=>c.who==='copy-pr-bot'&&/requires additional validation before any workflows can run/i.test(c.body)).at(-1);
 if(!asked||!head)return false;
 const vetted=said.filter(c=>c.who!==pr.author?.login).flatMap(c=>[...c.body.matchAll(/^\/ok to test\s+([0-9a-f]{7,40})\b/gim)].map(m=>m[1].toLowerCase()));
 return !vetted.some(sha=>head.startsWith(sha));
}
const CATEGORIES=[
 ['governance','Governance and DCO',/\bdco\b|sign-?off|\b(?:easy-?)?cla\b|governance|licen[cs]e|commit-?lint|pr title|\blabels?\b|growth|policy|maintainer edits/i],
 ['automation','Automation and routing',/^automation\b|dispatch|(^|\s)changes$|paths?-filter/i],
 ['docs','Documentation',/\bdocs?\b|documentation|preview|netlify|readthedocs|vercel|mkdocs|sphinx/i],
 ['security','Security scanning',/codeql|security|secret|scan|audit|snyk|trivy|semgrep|bandit|gitleaks|\bsast\b|vuln|shellcheck|\bhash(es)?\b|dependency review/i],
 ['images','Container images',/\bimages?\b|docker|container|activation|startup/i],
 ['e2e','E2E in CI',/\be2e\b|end-to-end|qualif|podman|rootless/i],
 ['static','Static checks',/static|\blint|typecheck|type-check|mypy|ruff|eslint|pre-commit|format|(^|\s)checks$/i],
 ['build','Build',/\bbuild\b|compile|package|artifact|bundle/i],
 ['ci','Tests',/./],
];
const QUALIFY=new Set(['e2e','images']);
export const CHECK_CATEGORIES=CATEGORIES.map(([id,name])=>[id,name]);
const E2E_CATEGORY=CATEGORIES.find(([id])=>id==='e2e');
/* The station a hosted check reports to, the same on the timeline, the stations and the ticket: image jobs are Images
   wherever they run, other jobs of a workflow named for E2E (a self-hosted PR qualification, say) are E2E, the rest CI. */
export const E2E_FLOW=/^E2E\b/i;
export const hostedStation=c=>category(c)[0]==='images'?'images':E2E_FLOW.test(c.workflowName||'')?'e2e':'ci';
const TESTS=CATEGORIES.at(-1);
export const category=c=>{if(c.e2e)return E2E_CATEGORY;const m=CATEGORIES.find(([,,re])=>re.test(`${c.workflowName||''} ${c.name||c.context||''}`))||TESTS;return c.noImages&&m[0]==='images'?TESTS:m;};
/* Marks the checks a project's adapter names as its E2E: e2e is the suite a check belongs to, or "select" for the job
   that picks the suites. A project that builds no images marks every check noImages, so its Docker jobs count as tests.
   Returns new check objects; checks of a project without such lines come back unmarked. */
export function tagE2E(checks,project){
 const rules=project?.e2e,none=project?.images===false,has=(c,x)=>`${c.workflowName||''} / ${c.name||c.context||''}`.toLowerCase().includes(x.toLowerCase());
 return (checks||[]).map(c=>{const {e2e,noImages,...rest}=c;if(!rules&&!none)return e2e||noImages?rest:c;
  const tag=rules&&(rules.select.some(x=>has(c,x))?'select':rules.suites.find(x=>has(c,x)));return {...rest,...(tag&&{e2e:tag}),...(none&&{noImages:true})};});
}

export function checkState(c){
 const s=String(c.conclusion||c.state||'').toUpperCase(),st=String(c.status||'').toUpperCase();
 if(s==='ACTION_REQUIRED')return 'blocked';
 if(['FAILURE','ERROR','TIMED_OUT','CANCELLED','STARTUP_FAILURE'].includes(s))return 'failed';
 if(st&&st!=='COMPLETED'||['PENDING','EXPECTED','QUEUED','IN_PROGRESS','REQUESTED','WAITING'].includes(s))return 'running';
 if(s==='SUCCESS')return 'passed';
 if(['SKIPPED','NEUTRAL'].includes(s))return 'skipped';
 return 'pending';
}
const BAD=['failed','blocked','missing','stale'],WAIT=['running','pending','needs-assessment'];
export const gateName=n=>String(n||'').split(/\s+(?:PR\s+)?#\d/)[0].trim();
const short=s=>String(s||'').slice(0,7);

/* Jobs that only pick or prepare what runs, and commit statuses a workflow publishes to sum up its jobs (linking the PR
   or an Actions run rather than an outside CI), pass even when every suite they lead to was skipped. */
const SETUP=/\b(?:metadata|resolve|select(?:ion)?|setup|prepare|detect|changes|filter|version|matrix|plan)\b/i;
const summaryStatus=(pr,c)=>(c.__typename==='StatusContext'||c.context&&!c.name&&!c.workflowName)&&(!c.targetUrl||String(c.targetUrl).startsWith(pr.url||'\u0000')||/^https:\/\/github\.com\/[^/]+\/[^/]+\/actions\//.test(c.targetUrl));
// Every logical check on the head once, with earlier attempts of the same check kept as history.
function checkMembers(pr,required){
 // Prow's merge pool is read by the review and branch protection rows, not as a test.
 const all=(pr.statusCheckRollup||[]).filter(c=>!rabbitName(c.name||c.context)&&!rabbitName(c.app?.slug)&&!prowTide(c)&&!(APPROVAL_BOT.test(c.name||c.context||'')&&pr.reviewDecision!=='APPROVED'));
 const key=c=>`${c.workflowName||''}\u0000${c.name||c.context||''}`;
 return heldGates(pr,latestChecks(all)).map(c=>({
  name:c.name||c.context||'check',workflow:c.workflowName||'',state:checkState(c),url:c.detailsUrl||c.targetUrl||'',at:c.completedAt||c.startedAt||'',
  required:required?required.has(c.name||c.context):null,category:category(c),...(summaryStatus(pr,c)?{summary:true}:c.workflowName&&SETUP.test(c.name||'')?{setup:true}:{}),
  history:all.filter(o=>key(o)===key(c)&&!(o.startedAt===c.startedAt&&checkState(o)===checkState(c))).map(o=>({state:checkState(o),url:o.detailsUrl||o.targetUrl||'',at:realDate(o.completedAt)||o.startedAt||''})).sort((a,b)=>String(b.at).localeCompare(String(a.at))),
 }));
}
function rollUp(members){
 const states=members.map(m=>m.state);
 for(const s of ['failed','blocked','missing','running','pending'])if(states.includes(s))return s;
 if(states.includes('passed'))return 'passed';
 return states.length?'skipped':'pending';
}

function checkRows(pr,facts){
 const required=Array.isArray(facts.required)?new Set(facts.required):null;
 const members=checkMembers(pr,required),seen=new Set(members.map(m=>m.name));
 for(const name of required||[])if(!seen.has(name))members.push({name,workflow:'',state:approvalHeld(pr)?'blocked':'missing',url:'',at:'',required:true,category:category({name}),history:[]});
 // A workflow whose run on this head waits for approval has not run its jobs, whatever a status summing it up says.
 const evidence=pr.evidence?.head===pr.headRefOid&&!pr.evidence.ciError?pr.evidence:null;
 for(const w of evidence?.workflows||[])if(w.conclusion==='action_required'&&w.name)
  members.push({name:w.name,workflow:w.name,state:'blocked',url:w.url||'',at:w.updatedAt||w.startedAt||'',required:null,held:true,category:category({workflowName:w.name,name:w.name}),history:[]});
 return CATEGORIES.map(([id,name])=>{
  const list=members.filter(m=>m.category[0]===id);if(!list.length)return null;
  const req=list.filter(m=>m.required),gating=required?list.filter(m=>m.required||m.held):list;
  // Runtime and image qualification decides whether the change works, so it gates after promotion even where branch
  // rules do not require it. A draft can still be marked ready while it runs.
  const applicability=!required?'assumed':req.length?'required':QUALIFY.has(id)?'qualification':'advisory';
  // Required jobs that passed do not make the category done while another of its jobs still runs on this head.
  const others=required?list.filter(m=>!m.required&&['running','pending'].includes(m.state)):[];
  const suites=list.filter(m=>m.workflow&&!m.summary&&!m.setup&&!m.held),unrun=suites.length&&suites.every(m=>m.state==='skipped')&&!list.some(m=>!m.workflow&&!m.summary&&m.state==='passed');
  const rolled=rollUp(gating.length?gating:list),gated=rolled==='passed'&&unrun?'skipped':rolled,state=gated==='passed'&&others.length?'running':gated;
  const failing=list.filter(m=>BAD.includes(m.state)),running=list.filter(m=>m.state==='running'),advisoryBad=required?list.filter(m=>!m.required&&!m.held&&BAD.includes(m.state)):[];
  const n=s=>list.filter(m=>m.state===s).length;
  const counts=[`${n('passed')} passed`,n('skipped')&&`${n('skipped')} skipped`,n('pending')&&`${n('pending')} pending`].filter(Boolean).join(', ');
  const waitText=others.length?`Required checks passed; ${others.map(m=>m.name).slice(0,3).join(', ')}${others.length>3?` and ${others.length-3} more`:''} still running · ${counts}`:'';
  const reason=state==='failed'||state==='missing'||state==='blocked'?`${failing.filter(m=>(gating.length?gating:list).includes(m)).map(m=>`${m.name} ${m.state==='missing'?'not reported':m.state==='blocked'?'awaits workflow approval':'failed'}`).join(', ')}`
   :waitText||(state==='running'?`${running.length} running · ${counts}`:state==='skipped'?'Skipped by workflow conditions':counts);
  const gate=applicability==='advisory'?'advisory':applicability==='assumed'?'assumed':'required';
  const qualify=applicability==='qualification';
  return {id:`checks:${id}`,name,kind:'checks',applicability,applicabilityReason:applicability==='assumed'?'Branch rules could not be read, so every check is treated as required.':qualify?'Branch rules do not require these, but they qualify the change at runtime, so a failure blocks after promotion.':applicability==='advisory'?'None of these checks is required by branch rules.':'Branch rules require at least one of these checks.',
   draft:qualify?'advisory':gate,after:qualify?'qualification':gate,state,reason:advisoryBad.length&&state!=='failed'?`${reason} · ${advisoryBad.length} advisory failing`:reason,members:list,url:'',at:list.map(m=>m.at).sort().at(-1)||''};
 }).filter(Boolean);
}

// Prow starts no tests on a PR from outside the org until a member comments /ok-to-test, so none report.
function okToTestRow(pr,checks){
 if(vettingWait(pr)){
  // The bot's original comment stays on the PR after authorization. Count actual
  // build/test jobs on this head, never the bot, setup jobs or workflow summaries.
  const jobs=checks.flatMap(row=>row.members);
  const ran=jobs.some(m=>!m.setup&&!m.summary&&!m.held&&['passed','failed','running'].includes(m.state)&&
   ['build','ci','e2e','images'].includes(m.category[0])&&/\b(?:ci|build|compile|tests?|e2e|integration|end-to-end)\b/i.test(m.workflow+' '+m.name));
  const remaining=jobs.filter(m=>m.required&&['missing','blocked'].includes(m.state));
  if(ran&&(!remaining.length||jobs.some(m=>m.state==='failed')))return null;
  const reason=ran
   ? 'CI ran. Waiting for a vetter to authorize the remaining checks with /ok to test. Still missing: '+remaining.slice(0,3).map(m=>m.name).join(', ')+'.'
   : 'Protected CI is waiting for a vetter to comment /ok to test with this commit.';
  return {id:'ok-to-test',name:'Test authorization',kind:'authorization',applicability:'required',draft:'required',after:'required',state:'blocked',owner:'Maintainer',command:'/ok to test',
   reason,at:pr.observedAt||''};
 }
 if(!okToTest(pr))return null;
 return {id:'ok-to-test',name:'Test authorization',kind:'authorization',applicability:'required',draft:'required',after:'required',state:'blocked',owner:'Maintainer',
  reason:'No tests have started. Prow runs them only after a project member comments /ok-to-test.',at:pr.observedAt||''};
}
function mergeRow(pr,facts){
 // CI checks out refs/pull/N; when GitHub fails to move it, every run tests an older commit than the PR shows.
 if(facts.pullRef&&pr.headRefOid&&facts.pullRef!==pr.headRefOid)return {id:'pull-ref',name:'Mergeability and base',kind:'merge',applicability:'required',draft:'required',after:'required',state:'blocked',owner:'GitHub',
  reason:`GitHub's pull ref still points at ${facts.pullRef.slice(0,7)}, not the PR head ${pr.headRefOid.slice(0,7)}, so CI runs against the wrong commit. Close and reopen the PR, or push a new commit, to make GitHub refresh it.`,at:pr.observedAt||''};
 const state=hasConflict(pr)?'failed':pr.mergeable==='MERGEABLE'?'passed':'pending';
 return {id:'merge',name:'Mergeability and base',kind:'merge',applicability:'required',draft:'required',after:'required',state,owner:state==='failed'?'You':null,
  reason:state==='failed'?'Conflicts with the base branch.':state==='passed'?`No conflicts with ${pr.baseRefName||'the base branch'}. Being behind alone is not a blocker.`:'GitHub is still computing mergeability.',at:pr.observedAt||''};
}

// Gates seen on other open PRs in the repository, expected on this one only when they share its base: a release branch
// can run a different CI that never triggers them.
export function expectedGates(prs,pr){
 const repo=String(pr.repo||'').toLowerCase(),base=pr.baseRefName;
 return [...new Set(prs.filter(p=>String(p.repo||'').toLowerCase()===repo&&p.id!==pr.id&&(!base||!p.baseRefName||p.baseRefName===base)).flatMap(p=>(p.evidence?.linked||[]).map(w=>gateName(w.name))))];
}
function gateRows(pr,facts){
 const ev=pr.evidence;
 if(ev&&ev.head!==pr.headRefOid)return (ev.linked||[]).map(w=>({id:`gate:${gateName(w.name)}`,name:gateName(w.name),kind:'gate',applicability:'required',draft:'required',after:'required',state:'stale',reason:`Evidence is for ${short(ev.head)}, not the current head.`,url:w.url,at:w.updatedAt}));
 const linked=ev?.linked||[],rows=linked.map(w=>{
  const raw=checkState({status:String(w.status).toUpperCase(),conclusion:String(w.conclusion||'').toUpperCase()});
  // A gate that skipped this head has not evaluated it, which is not a pass.
  const state=raw==='skipped'?'pending':raw;
  if(raw==='skipped')return {id:`gate:${gateName(w.name)}`,name:gateName(w.name),kind:'gate',applicability:'required',applicabilityReason:'A follow-up review gate that names this PR and head.',draft:'required',after:'required',state,reason:'Skipped this head, so it has not evaluated it yet. It usually runs once CI passes.',url:w.url,at:w.updatedAt||w.startedAt};
  const b=w.blockers,n=b?.count,areas=b?.areas?.length?` (${b.areas.join(', ')})`:'',e2e=b?.e2e,failed=state==='failed';
  const incomplete=failed&&w.incomplete,coverage=failed&&!incomplete&&e2e?.count>0;
  const e2eText=coverage?`E2E coverage unresolved in ${e2e.count} ${e2e.count===1?'area':'areas'}${e2e.areas.length?` (${e2e.areas.join(', ')})`:''}; it stays red until it judges this head again after the E2E that covers ${e2e.count===1?'it':'them'} passes`:'';
  const tally=failed&&n!=null?{blocking:n,areas:b.areas,...(coverage?{e2e:e2e.count,e2eAreas:e2e.areas}:{})}:w.specialists?.total?{passed:w.specialists.passed,total:w.specialists.total,unit:'specialists'}:w.jobs?{passed:w.jobs.passed,total:w.jobs.total}:null;
  const why=incomplete?`The run did not finish${w.jobs?.failedNames?.length?`: ${w.jobs.failedNames.join(', ')} failed`:''}, so it has not judged this head. Rerunning the failed jobs is the fix, not a code change.`
   :coverage?(n?`${n} blocking ${n===1?'finding':'findings'}${areas}; ${e2eText}.`:`No code findings. ${e2eText}.`)
   :n!=null?`${n} blocking ${n===1?'finding':'findings'}${areas}.`:b?.message?`${b.message.replace(/\.?$/,'.')}`:'Reported blocking findings on this head.';
  return {id:`gate:${gateName(w.name)}`,name:gateName(w.name),kind:'gate',applicability:'required',applicabilityReason:'A follow-up review gate that names this PR and head.',draft:'required',after:'required',state,owner:failed?(incomplete?'Maintainer':'You'):null,tally,
   ...(incomplete?{incomplete:true,runId:w.id}:{}),...(coverage&&!n?{coverage:true}:{}),
   reason:failed?why:state==='running'?'Evaluating this head.':state==='passed'?`Clear on this head.${w.specialists?.total?` ${w.specialists.passed} of ${w.specialists.total} specialists passed.`:''}`:`Concluded ${String(w.conclusion||w.status).replaceAll('_',' ')}.`,url:w.url,at:w.updatedAt||w.startedAt,attempt:w.attempt};
 });
 for(const name of facts.gateNames||[])if(!rows.some(r=>r.name===name))rows.push({id:`gate:${name}`,name,kind:'gate',applicability:'required',applicabilityReason:`This gate runs on other PRs into ${pr.baseRefName||'this base'}.`,draft:'required',after:'required',state:'pending',reason:'Has not run on this head yet.',url:'',at:''});
 return rows;
}

function rabbitRow(pr,facts){
 const reviews=(pr.reviews||[]).filter(r=>rabbitName(r.author?.login)).sort((a,b)=>String(b.submittedAt||'').localeCompare(String(a.submittedAt||'')));
 // A reply in one of its threads files an empty COMMENTED review on the head; that is not a review of the head.
 const written=r=>r.state==='CHANGES_REQUESTED'||Boolean(String(r.body||'').trim());
 const current=reviews.find(r=>r.commit?.oid===pr.headRefOid&&written(r)),earlier=reviews.find(written)||reviews[0];
 const status=facts.rabbit,seen=Boolean(status||reviews.length||(pr.statusCheckRollup||[]).some(c=>rabbitName(c.name||c.context)));
 if(!seen&&facts.coderabbitConfig===false)return {id:'coderabbit',name:'CodeRabbit',kind:'review-tool',applicability:'n/a',state:'n/a',reason:pr.baseRefName?`Not used on ${pr.baseRefName}: no CodeRabbit config on that branch and no activity on this PR.`:'No CodeRabbit config or activity in this repository.'};
 if(!seen&&facts.coderabbitConfig==null)return {id:'coderabbit',name:'CodeRabbit',kind:'review-tool',applicability:'unknown',draft:'unknown',after:'unknown',state:'needs-assessment',reason:'The repository config could not be read, so Milo cannot tell whether CodeRabbit applies.'};
 const skipped=/skip/i.test(status?.description||'');
 // CodeRabbit auto-reviews only PRs into the default branch unless configured otherwise; a stacked PR's skip is final.
 const offBase=facts.defaultBranch&&pr.baseRefName&&pr.baseRefName!==facts.defaultBranch;
 if(offBase&&!current&&(skipped||!status&&!reviews.length))return {id:'coderabbit',name:'CodeRabbit',kind:'review-tool',applicability:'n/a',state:'n/a',reason:`Does not review PRs into ${pr.baseRefName}: CodeRabbit auto-reviews PRs into ${facts.defaultBranch}.${skipped?` It reported: ${status.description}.`:''}`,url:status?.url||'',at:status?.at||''};
 let state,reason,url=current?.url||status?.url||'',at=current?.submittedAt||status?.at||'';
 const rolled=(pr.statusCheckRollup||[]).find(c=>rabbitName(c.name||c.context)),rolledGreen=Boolean(rolled)&&/^success$/i.test(rolled.conclusion||rolled.state||'')&&!/paus|skip/i.test(rolled.description||'');
 const noFiles=!pr.isDraft&&Boolean(rolled)&&/^skipped$/i.test(rolled.conclusion||'')&&/no files to review/i.test(rolled.title||facts.rabbitCheckTitle||'');
 const reviewing=status&&['pending','queued','in_progress'].includes(status.state)||Boolean(rolled)&&/^(pending|queued|in_progress|expected)$/i.test(rolled.conclusion||rolled.state||rolled.status||'');
 if(current&&current.state==='CHANGES_REQUESTED'){state='failed';reason='Requested changes on this head.';}
 else if(reviewing){state='running';reason=status?.description||'Reviewing this head.';}
 else if(current){state='passed';reason='Reviewed this head.';}
 // The repository's CodeRabbit settings leave out every file this head changes, so no review is coming; a draft skip is not this.
 else if(noFiles&&!earlier)return {id:'coderabbit',name:'CodeRabbit',kind:'review-tool',applicability:'n/a',state:'n/a',reason:'No files to review: the repository’s CodeRabbit settings leave out every file this PR changes.',url:rolled.detailsUrl||'',at:rolled.completedAt||''};
 else if(noFiles){state='advisory';reason=`No files to review on this head; its last review was on ${short(earlier.commit?.oid)}.`;url=earlier.url||rolled.detailsUrl||'';at=earlier.submittedAt||rolled.completedAt||'';}
 else if(status&&skipped){state='skipped';reason=status.description;}
 else if(status&&['pending','queued','in_progress'].includes(status.state)){state='running';reason=status.description||'Reviewing.';}
 else if(status&&['failure','error'].includes(status.state)){state='failed';reason=status.description||'The CodeRabbit check failed.';}
 /* CodeRabbit keeps its status green while its review is paused, which it does by itself after many commits: that is not
    a review of this head, yet no finding stands and no push resumes it, so it is advice, not a blocker. */
 else if(status?.state==='success'&&/paus/i.test(status.description||'')){state='advisory';reason=`Review paused; its check is green on this head${earlier?` and its last review was on ${short(earlier.commit?.oid)}`:''}.`;url=earlier?.url||url;at=earlier?.submittedAt||at;}
 else if(status?.state==='success'){state='passed';reason=status.description||'Review check passed on this head.';}
 // CodeRabbit often turns its check green on a later commit without writing a new review; the check is on this head.
 else if(rolled&&/^success$/i.test(rolled.conclusion||rolled.state||'')&&/paus/i.test(rolled.description||'')){state='advisory';reason=`Review paused; its check is green on this head${earlier?` and its last review was on ${short(earlier.commit?.oid)}`:''}.`;url=earlier?.url||rolled.detailsUrl||rolled.targetUrl||url;at=earlier?.submittedAt||rolled.completedAt||at;}
 else if(rolledGreen){state='passed';reason=`Check is green on this head; no new written review${earlier?` since ${short(earlier.commit?.oid)}`:''}.`;url=rolled.detailsUrl||rolled.targetUrl||url;at=rolled.completedAt||at;}
 else if(earlier){state='stale';reason=`Last review was on ${short(earlier.commit?.oid)}, not this head.`;url=earlier.url||'';at=earlier.submittedAt||'';}
 else {state='pending';reason='No review on this head yet.';}
 // A review that skips drafts runs after promotion; that is expected, not a pass.
 const deferred=pr.isDraft&&(skipped||state==='pending'||state==='stale');
 // A green CodeRabbit result can leave files out; the count comes from its own review summary.
 const left=[...String((current||earlier)?.body||'').matchAll(/Files (?:skipped from review|ignored due to path filters)[^(\n]*\((\d+)\)/gi)].reduce((n,m)=>n+Number(m[1]),0);
 if(left&&state==='passed')reason=`${reason} ${left} ${left===1?'file was':'files were'} not reviewed (skipped or filtered).`;
 return {id:'coderabbit',name:'CodeRabbit',kind:'review-tool',applicability:'required',applicabilityReason:facts.coderabbitConfig?'The repository has a CodeRabbit config.':'CodeRabbit reports on this PR.',
  draft:deferred?'deferred':'required',after:'required',state,owner:state==='failed'?'You':null,reason:deferred&&skipped?`${reason}. Expected to review after promotion.`:reason,url,at};
}

function signatureRow(facts){
 const c=facts.commits,req=facts.signaturesRequired;
 const applicability=req===true?'required':req===false?'advisory':'unknown',gate=req===true?'required':req===false?'advisory':'unknown';
 if(!c)return {id:'signatures',name:'Commit signatures',kind:'signatures',applicability,draft:gate,after:gate,state:'needs-assessment',reason:'Commit verification could not be read.'};
 return {id:'signatures',name:'Commit signatures',kind:'signatures',applicability,applicabilityReason:req===true?'Branch rules require signed commits.':req===false?'Branch rules do not require signed commits.':'Branch rules could not be read.',
  draft:gate,after:gate,state:c.unverified?'failed':'passed',owner:c.unverified?'You':null,reason:c.unverified?`${c.unverified} of ${c.total} commits are not verified.`:c.total===1?'The commit is verified.':`All ${c.total} commits verified.`};
}

export const MINOR_SEVERITY=/^(minor|trivial|nitpick|nit|info|informational)$/i;
function findingsRow(pr,facts){
 const t=facts.threads,changes=reviewDisposition(pr)==='actionable';
 if(changes)return {id:'findings',name:'Open inline threads',kind:'findings',applicability:'required',draft:'required',after:'required',state:'failed',owner:'You',reason:'A reviewer requested changes on this head.'};
 if(!t)return {id:'findings',name:'Open inline threads',kind:'findings',applicability:'required',draft:'required',after:'required',state:'needs-assessment',reason:'Review threads could not be read.'};
 const who=[t.bots&&`${t.bots} from bots`,t.humans&&`${t.humans} from people`].filter(Boolean).join(', ');
 // Open threads that are all CodeRabbit's and that it rates minor or below are advice, not a blocker, unless the branch
 // requires every conversation resolved before merge.
 const minor=!facts.threadsRequired&&t.unresolved>0&&t.rabbit===t.unresolved&&t.rabbitItems?.length===t.unresolved&&t.rabbitItems.every(it=>MINOR_SEVERITY.test(String(it.severity||'')));
 return {id:'findings',name:'Open inline threads',kind:'findings',applicability:'required',draft:'required',after:'required',state:minor?'advisory':t.unresolved?'failed':'passed',owner:t.unresolved&&!minor?'You':null,
  reason:minor?`${t.unresolved} minor CodeRabbit ${t.unresolved===1?'thread':'threads'} still open. Advice, not a blocker, unless the branch rules require resolved conversations.`:t.unresolved?`${t.unresolved} open inline ${t.unresolved===1?'thread':'threads'} (${who}).`:`No open inline threads.${changers(pr).length?` A review from ${changers(pr).join(', ')} still requests changes; see Human review.`:''}`,url:t.url||'',
  ...(t.unresolved&&t.rabbit!=null?{tally:{rabbit:t.rabbit,others:t.unresolved-t.rabbit}}:{}),...(t.rabbitItems?.length?{rabbitItems:t.rabbitItems}:{})};
}

const START_GRACE_MS=10*60*1000;
// GitHub's filter patterns: * stays within a path segment, ** crosses them, and a later !pattern excludes again.
const globRe=g=>new RegExp(`^${g.replace(/[.+^${}()|\\]/g,'\\$&').replace(/\*\*\/?|\*|\?/g,t=>t==='*'?'[^/]*':t==='?'?'[^/]':t==='**'?'.*':'(?:.*/)?')}$`);
const filtered=(file,patterns)=>{let hit=false;for(const p of patterns)if(p.startsWith('!')){if(hit&&globRe(p.slice(1)).test(file))hit=false;}else if(globRe(p).test(file))hit=true;return hit;};
const pathsTrigger=(w,files)=>(!w.paths||files.some(f=>filtered(f,w.paths)))&&(!w.pathsIgnore||files.some(f=>!filtered(f,w.pathsIgnore)));

function promotionRow(pr,facts){
 let wf=facts.readyWorkflows;
 if(wf==null)return {id:'promotion',name:'Runs on ready for review',kind:'promotion',applicability:'unknown',draft:'none',after:'unknown',state:'needs-assessment',reason:'Workflow definitions could not be read, so Milo cannot tell what starts on promotion.'};
 if(!wf.length)return {id:'promotion',name:'Runs on ready for review',kind:'promotion',applicability:'n/a',state:'n/a',reason:'No workflow listens for the ready_for_review event.'};
 const names=wf.map(w=>w.name);
 if(pr.isDraft)return {id:'promotion',name:'Runs on ready for review',kind:'promotion',applicability:'required',applicabilityReason:'These workflows list ready_for_review in their triggers.',draft:'none',after:'required',state:'pending',tally:{passed:0,failed:0,total:names.length,waiting:names.length},reason:`Starts when marked ready: ${names.join(', ')}. Other workflows do not rerun on promotion.`};
 const runs=pr.evidence?.head===pr.headRefOid?pr.evidence.workflows||[]:[];
 // Out of draft, a workflow that runs only on promotion ran then and never starts on a later head, so nothing waits on it.
 const once=wf.filter(w=>w.pushes===false&&!runs.some(x=>x.name===w.name));
 const files=(pr.files||[]).map(f=>f?.path||f).filter(Boolean),allFiles=files.length&&!(pr.changedFiles>files.length);
 const offPath=allFiles?wf.filter(w=>!once.includes(w)&&!runs.some(x=>x.name===w.name)&&!pathsTrigger(w,files)):[];
 // GitHub creates every pull_request run for a head together, so one still absent well after the others began never will be.
 const began=runs.map(r=>Date.parse(r.startedAt||'')).filter(Number.isFinite),seen=Date.parse(pr.evidence?.observedAt||'');
 const settled=began.length&&Number.isFinite(seen)&&seen-Math.min(...began)>=START_GRACE_MS;
 // A pull_request_target run usually carries the base commit, so its absence proves nothing, unless a sibling one is listed on this head.
 const targetsOnHead=wf.some(w=>w.target&&runs.some(x=>x.name===w.name));
 const unstarted=settled?wf.filter(w=>(w.target===false||targetsOnHead)&&!once.includes(w)&&!offPath.includes(w)&&!runs.some(x=>x.name===w.name)):[];
 // GitHub could not start a run whose workflow this PR does not touch: the repository's setup holds it, not the PR, so it
 // does not hold the PR's readiness. If that workflow is required, branch protection still holds the merge.
 const ownWorkflows=files.some(f=>/^\.github\/workflows\//.test(f)),held=r=>r?.conclusion==='startup_failure'&&allFiles&&!ownWorkflows;
 const repoHeld=wf.filter(w=>!once.includes(w)&&held(runs.find(x=>x.name===w.name)));
 wf=wf.filter(w=>!once.includes(w)&&!offPath.includes(w)&&!unstarted.includes(w)&&!repoHeld.includes(w));
 const skipped=[offPath.length?`Path filters skip these files: ${offPath.map(w=>w.name).join(', ')}.`:'',unstarted.length?`GitHub did not start these on this head: ${unstarted.map(w=>w.name).join(', ')}.`:'',repoHeld.length?`GitHub could not start ${repoHeld.map(w=>w.name).join(', ')}, and this PR does not change its workflows, so the repository has to fix it.`:''].filter(Boolean).join(' ');
 if(!wf.length)return {id:'promotion',name:'Runs on ready for review',kind:'promotion',applicability:'n/a',state:'n/a',reason:[once.length?`Runs only when the PR leaves draft, not on new pushes: ${once.map(w=>w.name).join(', ')}.`:'',skipped].filter(Boolean).join(' ')};
 const asks=r=>r?.conclusion==='action_required';
 const members=wf.map(w=>{const r=runs.find(x=>x.name===w.name);return {name:w.name,workflow:w.file,state:r?checkState({status:String(r.status).toUpperCase(),conclusion:String(r.conclusion||'').toUpperCase()}):'pending',url:r?.url||'',at:r?.updatedAt||'',history:[]};});
 const state=rollUp(members),missing=members.filter(m=>m.state==='pending').map(m=>m.name);
 const tally={passed:members.filter(m=>m.state==='passed').length,failed:members.filter(m=>m.state==='failed').length,total:members.length,waiting:missing.length};
 return {id:'promotion',name:'Runs on ready for review',kind:'promotion',applicability:'required',draft:'none',after:'required',state,members,tally,owner:state==='failed'?'You':null,
  reason:`${state==='failed'?`${members.filter(m=>m.state==='failed').map(m=>m.name).join(', ')} failed.`:state==='blocked'?(a=>a.length?`Waiting for a maintainer to approve ${a.join(', ')} on this head.`:'')(wf.filter(w=>asks(runs.find(x=>x.name===w.name))).map(w=>w.name)):missing.length?`Not started yet: ${missing.join(', ')}.`:state==='running'?'Running.':state==='passed'?`${members.length===1?'Passed':`All ${members.length} passed`}: ${members.map(m=>m.name).join(', ')}.`:'Finished.'}${skipped?` ${skipped}`:''}`};
}

/* Live qualification dispatched for this PR, such as selected E2E on a cloud machine. It runs from the default branch,
   so the PR's checks list stays green while it fails; each run is its own member. */
export function dispatchMembers(pr){
 const ev=pr.evidence;if(!ev||ev.head!==pr.headRefOid)return [];
 // One member per selected E2E: its newest run, with older runs as history. One whose newest run predates this head has
 // not qualified it, whatever that run concluded.
 const all=(ev.dispatched||[]).map(w=>({...dispatchMember(w),cancelled:String(w.conclusion||'').toLowerCase()==='cancelled',rejected:Boolean(w.setup)&&String(w.conclusion||'').toLowerCase()==='failure'&&(w.phases||[]).every(p=>p==='setup')})),seen=new Map();
 // A finished run that never printed its selection and ran no tests matches no set. The next run on this head that names
 // its set superseded it, so it joins that lane's history; with no such run it stays a lane of its own.
 const at=m=>Date.parse(m.startedAt)||0,named=all.filter(m=>!m.unmatched&&!m.earlier);
 // A run cancelled on an earlier head tested nothing, so a run on this head replaces it whatever it selected.
 const successor=m=>m.unmatched?named.filter(n=>at(n)>at(m)).sort((a,b)=>at(a)-at(b))[0]
  :m.earlier&&m.cancelled?[...named].sort((a,b)=>at(b)-at(a))[0]||null
  // A run that failed in setup on its own inputs tested nothing; a later run on this head that got past setup replaced it.
  :m.rejected&&!m.earlier?named.filter(n=>!n.rejected&&at(n)>at(m)).sort((a,b)=>at(a)-at(b))[0]||null:null;
 const past=m=>({state:m.state,url:m.url,at:m.at,note:m.earlier?'earlier head':''});
 for(const m of all){if(successor(m))continue;const o=seen.get(m.name);if(!o)seen.set(m.name,m);else o.history.push(past(m));}
 for(const m of all){const s=successor(m);if(s)seen.get(s.name)?.history.push(past(m));}
 // Earlier-head results are the last batch dispatched before this head; older selections were replaced by it.
 const lastOld=Math.max(0,...all.filter(m=>m.earlier).map(m=>Date.parse(m.startedAt)||0));
 const lanes=[...seen.values()].filter(m=>!m.earlier||(Date.parse(m.startedAt)||0)>=lastOld-864e5).map(m=>m.earlier?{...m,ranState:m.state,state:'stale',note:`Not rerun on this head. Its last run, on an earlier head, ${m.state==='passed'?'passed':m.state==='failed'?'failed':`was ${m.state}`}: ${m.note}`}:m);
 // A failed lane the agent showed fails outside this PR is excepted only once a later E2E on this head passed.
 const exc=pr.e2eExceptions?.head===pr.headRefOid?pr.e2eExceptions.list||[]:[];
 return lanes.map(m=>{
  const x=m.state==='failed'&&exc.find(e=>e.job===m.name);
  if(!x||!lanes.some(o=>o!==m&&!o.earlier&&o.state==='passed'&&at(o)>at(m)))return m;
  return {...m,ranState:m.state,state:'excepted',note:`Fails outside this PR: ${x.reason||'see the run'} (${x.url}). A later E2E on this head passed. ${m.note}`.trim()};
 });
}
/* The newest E2E dispatched for this head failed in setup, before any test, on selectors it was given: the planner
   rejected the inputs, so no PR code ran. A rerun repeats those inputs; only a new dispatch with inputs it accepts tests
   the head. Null when no such run is the latest on the head. */
export function rejectedDispatch(pr){
 const ev=pr?.evidence;if(!ev||!pr.headRefOid||ev.head!==pr.headRefOid)return null;
 const w=[...(ev.dispatched||[])].sort((a,b)=>(Date.parse(b.startedAt)||0)-(Date.parse(a.startedAt)||0))[0];
 if(!w||!w.setup||String(w.conclusion||'').toLowerCase()!=='failure'||(w.phases||[]).some(p=>p!=='setup'))return null;
 const jobs=w.selection?.jobs||[],targets=w.selection?.targets||[];
 if(!jobs.length&&!targets.length)return null;
 return {url:w.url||'',jobs,targets,step:w.failedSteps?.[0]||'setup',inputs:[jobs.length&&`jobs=${jobs.join(',')}`,targets.length&&`targets=${targets.join(',')}`].filter(Boolean).join(' ')};
}
/* Each failure Repair has to fix on this head, one line per failed check, E2E run or CodeRabbit thread, keyed by the
   station Repair names. A check that fails in the same workflow run as an image build failure is marked, since it may
   only fail because of that build. */
export function repairItems(pr){
 const out={CI:[],Images:[],E2E:[],CodeRabbit:[]},KEY={ci:'CI',images:'Images',e2e:'E2E'};
 const run=u=>/\/actions\/runs\/(\d+)/.exec(u||'')?.[1]||'';
 const failed=ownChecks(pr).filter(c=>H_BAD.has(checkState(c))).map(c=>({k:KEY[hostedStation(c)]||'CI',name:c.name||c.context||'a check',url:c.detailsUrl||c.targetUrl||''}));
 const builds=new Set(failed.filter(f=>f.k==='Images').map(f=>run(f.url)).filter(Boolean));
 for(const f of failed)out[f.k].push(`"${f.name}" failed${f.url?` (${f.url})`:''}.${f.k!=='Images'&&builds.has(run(f.url))?' It ran in the same workflow run as an image build failure below, so it may only fail because of that build.':''}`);
 for(const m of dispatchMembers(pr).filter(m=>H_BAD.has(m.state)))out.E2E.push(`${m.name}${m.url?` (${m.url})`:''}: ${m.note||(m.jobs?.failedNames?.length?`Failed ${m.jobs.failedNames.join(', ')}.`:'')}`.trim());
 for(const t of pr?.readinessFacts?.threads?.rabbitItems||[])if(!t.outdated)out.CodeRabbit.push(`${t.title||'A finding'}${t.path?` (${t.path}${t.line?`:${t.line}`:''})`:''}${t.url?` ${t.url}`:''}`);
 return out;
}
/* E2E the PR Advisor's specialists ask for on this head that no selector covers, when they report no code findings: a
   passing E2E does not clear them, so only a reviewer's decision or evidence outside E2E does. */
export function advisorUncovered(pr){
 const ev=pr?.evidence;if(!ev||!pr.headRefOid||ev.head!==pr.headRefOid)return [];
 const outs=(ev.linked||[]).flatMap(l=>Object.entries(l.specialists?.outputs||{}));
 if(outs.some(([,o])=>o.findings?.length))return [];
 return outs.flatMap(([area,o])=>(o.unresolved||[]).filter(u=>!u.job).map(u=>({area,text:String(u.text||'').trim()})));
}
function dispatchMember(w){
  const state=checkState({status:String(w.status||'').toUpperCase(),conclusion:String(w.conclusion||'').toUpperCase()}),j=w.jobs||{};
  const ph=w.phases||[],PHASE={runtime:'runtime assertions','image build':'the image build',cleanup:'cleanup'};
  const sel=w.selection,chosen=sel?[sel.jobs.length&&`${sel.jobs.length} ${sel.jobs.length===1?'job':'jobs'} (${sel.jobs.join(', ')})`,sel.targets.length&&`${sel.targets.length} ${sel.targets.length===1?'target':'targets'} (${sel.targets.join(', ')})`].filter(Boolean).join(' and '):'';
  const what=w.setup?`Setup failed (${(j.failedNames||[]).join(', ')}${w.failedSteps?.length?` at ${w.failedSteps.map(s=>`"${s}"`).join(', ')}`:''}), so its tests did not run.${chosen?` Selected ${chosen}.`:''}`
   :j.failedNames?.length?(ph.length===1&&ph[0]==='cleanup'?`Only cleanup failed (${j.failedNames.join(', ')}); the tests before it finished.`:`Failed in ${ph.map(p=>PHASE[p]||p).join(' and ')||'its jobs'}: ${j.failedNames.join(', ')}.`)
   :j.runningNames?.length?`Running: ${j.runningNames.join(', ')}.`:j.total?`${j.passed} of ${j.total} jobs passed.`:'';
  const list=w.list||[],count=st=>list.filter(x=>x.state===st).length,queued=count('pending');
  const cover=list.length?` Jobs: ${[[count('passed'),'passed'],[count('failed'),'failed'],[count('running'),'running'],[queued,'queued'],[j.skipped??count('skipped'),'skipped']].filter(([n])=>n).map(([n,w])=>`${n} ${w}`).join(', ')}.`:'';
  // Runtime matrix jobs carry the runtime in their name, so each run says how Docker and Podman did separately.
  const runtimes=[['Docker',/\(docker\)|\bon docker\b/i],['Podman',/\(podman\)|\bon (?:rootless )?podman\b/i]].map(([rt,re])=>[rt,list.filter(x=>re.test(x.name)&&x.state!=='skipped')]).filter(([,l])=>l.length)
   .map(([rt,l])=>{const k=st=>l.filter(x=>x.state===st).length;return {runtime:rt,passed:k('passed'),failed:k('failed'),running:k('running')+k('pending'),total:l.length};});
  const byRuntime=runtimes.length?` ${runtimes.map(r=>`${r.runtime}: ${[[r.passed,'passed'],[r.failed,'failed'],[r.running,'running']].filter(([n])=>n).map(([n,w])=>`${n} ${w}`).join(', ')}.`).join(' ')}`:'';
  const where=w.bound==='time'?` Ran from ${w.ref||'the default branch'}; matched to this head by PR number and start time.`:'';
  const unmatched=!sel&&!['running','pending'].includes(state)&&!(j.tests?.total)&&!list.some(x=>x.test);
  return {id:w.id,name:w.label||w.name,workflow:w.workflow||'',state,earlier:Boolean(w.earlier),setup:Boolean(w.setup),...(unmatched?{unmatched:true}:{}),bound:w.bound||'',url:w.url||'',at:w.updatedAt||w.startedAt||'',note:`${what}${cover}${byRuntime}${where}`.trim(),jobs:j,list,phases:ph,runtimes,attempt:w.attempt||1,startedAt:w.startedAt,updatedAt:w.updatedAt,history:[]};
}
export function dispatchRow(pr,facts={}){
 if(pr.evidence?.head!==pr.headRefOid)return null;
 if(pr.evidence.dispatchError)return {id:'dispatch',name:'Dispatched E2E',kind:'dispatch',applicability:'unknown',draft:'advisory',after:'unknown',state:'needs-assessment',reason:'Workflow runs dispatched for this PR could not be read.'};
 const members=dispatchMembers(pr);
 if(!members.length)return facts.dispatchElsewhere?{id:'dispatch',name:'Dispatched E2E',kind:'dispatch',applicability:'qualification',applicabilityReason:'Other PRs in this repository run dispatched E2E.',draft:'advisory',after:'qualification',state:'pending',reason:'No dispatched E2E run has started for this head yet. Other PRs here run it, so runtime qualification is unverified.'}:null;
 const of=s=>members.filter(m=>s.includes(m.state)),failed=of(['failed','blocked']),busy=of(['running','pending']),ok=of(['passed']),old=of(['stale']),waived=of(['excepted']);
 const state=failed.length?'failed':busy.length?'running':old.length?'pending':rollUp(members),names=l=>l.map(m=>m.name).join('; ');
 const parts=[failed.length&&`${failed.length} failed (${names(failed)})`,busy.length&&`${busy.length} not finished (${names(busy)})`,old.length&&`${old.length} not rerun on this head (${names(old)})`,ok.length&&`${ok.length} passed`,waived.length&&`${waived.length} failing outside this PR (${names(waived)})`].filter(Boolean);
 return {id:'dispatch',name:'Dispatched E2E',kind:'dispatch',applicability:'qualification',applicabilityReason:'Runs dispatched for this PR after its head was pushed. They are not in the PR checks list.',
  draft:'advisory',after:'qualification',state,owner:failed.length?(failed.every(m=>m.setup)?'Maintainer':'You'):old.length?'Maintainer':null,members,tally:{passed:ok.length,failed:failed.length,total:members.length},
  reason:`${members.length===1?'One selected E2E':`${members.length} selected E2E`}: ${parts.join(', ')}.`,url:'',at:members.map(m=>m.at).sort().at(-1)||''};
}
// GitHub's own answer to "can this merge now" under the base branch's rules; it gates merging, not review.
const PROTECTION={CLEAN:['passed','GitHub reports every required check and review is satisfied.'],HAS_HOOKS:['passed','Mergeable; the repository runs merge hooks.'],UNSTABLE:['passed','Mergeable, but a check that is not required is failing.'],
 BLOCKED:['pending','GitHub blocks merging until a required review or check is satisfied.'],BEHIND:['pending','Branch rules require the branch to be up to date with the base before it merges.'],
 DIRTY:['failed','Conflicts with the base branch.'],DRAFT:['pending','A draft cannot merge.'],UNKNOWN:['pending','GitHub has not computed the merge state yet.']};
function protectionRow(pr){
 const p=pr.state==='MERGED'?['passed','Merged.']:PROTECTION[pr.mergeStateStatus];if(!p)return null;
 return {id:'protection',name:'Branch protection',kind:'protection',applicability:'required',applicabilityReason:"GitHub's merge state for this PR under the base branch's rules.",draft:'none',after:'merge',state:p[0],reason:p[1]};
}
// People whose latest review asks for changes, from the reviews themselves when GitHub's decision is all there is.
const changers=pr=>{const latest=new Map();for(const r of [...(pr.reviews||[])].sort((a,b)=>String(a.submittedAt||'').localeCompare(String(b.submittedAt||''))))if(r.author?.login&&!rabbitName(r.author.login)&&!/\[bot\]$/.test(r.author.login)&&['APPROVED','CHANGES_REQUESTED','DISMISSED'].includes(r.state))latest.set(r.author.login,r.state);return [...latest].filter(([,s])=>s==='CHANGES_REQUESTED').map(([l])=>l);};
/* The PR author's newest comment after the latest change request from those reviewers: the answer to it. Null when the
   author has said nothing on the PR since. */
export function answerReply(pr,logins){
 const at=Math.max(0,...(pr?.reviews||[]).filter(r=>logins.includes(r.author?.login)&&r.state==='CHANGES_REQUESTED').map(r=>Date.parse(r.submittedAt)||0));
 const me=pr?.author?.login;if(!at||!me)return null;
 const c=(pr.comments||[]).filter(c=>c.author?.login===me&&(Date.parse(c.createdAt)||0)>at).sort((a,b)=>String(b.createdAt).localeCompare(String(a.createdAt)))[0];
 return c?{url:c.url||'',at:c.createdAt}:null;
}
const askedOf=pr=>[...new Set((pr.reviewRequests||[]).map(r=>r?.login||r?.name||r?.slug).filter(Boolean))];
/* Reviewers are asked only once the PR reached ready for review on its head: open, out of draft, its readiness a
   handoff on this exact head, and no change request still unanswered. Empty when it may ask; otherwise why not. */
export function reviewGate(pr){
 if(pr?.state&&pr.state!=='OPEN')return 'This PR is not open.';
 if(pr?.isDraft)return 'Still a draft: mark it ready for review first.';
 const r=pr?.readiness;
 if(!r||!pr.headRefOid||r.head!==pr.headRefOid)return 'Readiness has not been read on this head yet.';
 if(r.state!=='handoff')return `Not ready for review yet. ${r.detail||r.label||''}`.trim();
 if(!handoffClear(pr))return 'Not ready for review yet. Refresh the current checks and review findings.';
 if(r.rereview&&!r.replied)return 'Changes were requested on an earlier commit: answer them before asking for review.';
 return '';
}
const LOGIN=/^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/,BOT=/\[bot\]$|-bot$/i;
/* Who to ask on a PR: GitHub's suggestions for it first, then the most active recent approvers, leaving out the author,
   bots and anyone already asked or who approved, up to two people asked in all (fill false lists every candidate). A
   configured list counts only when neither source names anyone. */
export function recommendReviewers({pr,suggested=[],recent=[],configured=[],max=2,fill=true}){
 const login=r=>String(typeof r==='string'?r:r?.login||'').trim().replace(/^@/,'');
 const asked=askedOf(pr||{});
 const skip=new Set([login(pr?.author),...asked,...(pr?.reviews||[]).filter(r=>r?.state==='APPROVED').map(r=>login(r.author))].map(l=>l.toLowerCase()).filter(Boolean));
 const pick=list=>{const out=[];for(const l of (list||[]).map(login))if(LOGIN.test(l)&&!BOT.test(l)&&!skip.has(l.toLowerCase())&&!out.some(o=>o.toLowerCase()===l.toLowerCase()))out.push(l);return out;};
 const found=pick([...(suggested||[]),...(recent||[])]);
 return (found.length?found:pick(configured)).slice(0,fill?Math.max(0,max-asked.length):max);
}
function humanRow(pr,facts){
 const d=pr.reviewDecision,asked=(pr.reviewRequests||[]).map(r=>r.login||r.name||r.slug).filter(Boolean);
 const state=d==='APPROVED'?'passed':d==='CHANGES_REQUESTED'?'failed':'pending';
 // GitHub's own suggestions for this PR come first, as in its reviewer picker; recent approvers fill in when it has none.
 const fromGitHub=(facts.githubSuggested||[]).filter(l=>l!==pr.author?.login).map(login=>({login}));
 const suggested=state==='pending'&&!asked.length?(fromGitHub.length?fromGitHub:(facts.recentReviewers||[]).filter(r=>r.login!==pr.author?.login)).slice(0,3):[];
 const hint=!suggested.length?'':fromGitHub.length?` GitHub suggests: ${suggested.map(r=>r.login).join(', ')}.`:` Most active approvers on PRs merged in the last 7 days: ${suggested.map(r=>`${r.login} (${r.approvals})`).join(', ')}.`;
 const who=changers(pr);
 return {id:'human',name:'Human review',kind:'human',applicability:'required',draft:'none',after:'merge',state,suggested:suggested.map(r=>r.login),suggestedBy:fromGitHub.length?'github':'recent',recommended:recommendReviewers({pr,suggested:facts.githubSuggested,recent:facts.recentReviewers,max:6,fill:false}),...(state==='failed'?{changers:who}:{}),
  reason:state==='passed'?'Approved.':state==='failed'?`Changes requested${who.length?` by ${who.join(', ')}`:''}.${who.some(l=>asked.includes(l))?' Re-review requested.':''}`:asked.length?`Requested from ${asked.join(', ')}.`:pr.isDraft?`Starts after promotion. Reviewer requests are a separate step.${hint}`:`No reviewer requested yet.${hint}`};
}

/* Ready for review on GitHub is a PR state, not proof: qualification, approval and merge are read separately so one green
   word never stands for all of them. */
function facets(pr,rows){
 const of=id=>rows.find(r=>r.id===id),qual=rows.filter(r=>r.after==='qualification'&&r.applicability!=='n/a');
 const q=qual.find(r=>BAD.includes(r.state))?['Qualification failed','red']:qual.some(r=>WAIT.includes(r.state))?['Qualification not finished','purple']:qual.length&&qual.every(r=>r.state==='passed'||r.state==='skipped')?['Qualified','green']:['Qualification unverified','amber'];
 const h=of('human'),m=of('protection');
 return [q,
  h?.state==='passed'?['Approved','green']:h?.state==='failed'?['Changes requested','red']:['Approval pending','amber'],
  m?m.state==='passed'?['Mergeable','green']:m.state==='failed'?['Conflicts','red']:['Merge blocked','amber']:['Merge state unknown','amber']].map(([label,tone])=>({label,tone}));
}
export function readiness(pr,facts={}){
 const checks=checkRows(pr,facts);
 const rows=[mergeRow(pr,facts),okToTestRow(pr,checks),...checks,...gateRows(pr,facts),rabbitRow(pr,facts),signatureRow(facts),findingsRow(pr,facts),promotionRow(pr,facts),dispatchRow(pr,facts),humanRow(pr,facts),protectionRow(pr)].filter(Boolean);
 const applicable=rows.filter(r=>r.applicability!=='n/a');
 const gating=k=>applicable.filter(r=>['required','assumed','qualification'].includes(r[k]));
 const draftGate=gating('draft'),afterGate=gating('after');
 // Skipped CI checks satisfy branch rules; a skipped review or promotion workflow is not a completed result.
 // An advisory row is advice the author may leave open, so nothing waits on it.
 const done=r=>r.state==='passed'||r.state==='advisory'||['checks','promotion'].includes(r.kind)&&r.state==='skipped';
 // An observed failure takes precedence over missing jobs in another CI category.
 const blocker=gates=>{
  const first=gates.find(r=>BAD.includes(r.state));
  return first?.kind==='checks'?gates.find(r=>r.kind==='checks'&&r.state==='failed')||first:first;
 };
 const bad=blocker(pr.isDraft?draftGate:afterGate);
 // Promotion is Milo's own step, so a promotable draft is described by what decides it afterwards.
 const later=pr.isDraft?blocker(afterGate):null;
 const waiting=draftGate.filter(r=>WAIT.includes(r.state));
 const deferred=pr.isDraft?applicable.filter(r=>r.draft==='deferred'||r.draft==='none'&&r.after==='required'||r.draft==='advisory'&&r.after==='qualification'):[];
 const unknown=applicable.filter(r=>r.state==='needs-assessment'&&!draftGate.includes(r));
 const unread=unknown.length?` Could not assess: ${unknown.map(r=>r.name).join(', ')}.`:'';
 let summary;
 if(pr.state&&pr.state!=='OPEN')summary={state:'closed',label:landed(pr)?'Merged':'Closed',detail:'No readiness work remains.'};
 else if(bad)summary={state:'blocked',label:'Blocked',detail:`${bad.name}: ${bad.reason}`,owner:bad.owner||null,gate:bad.id,gateName:bad.name,blocking:bad.tally?.blocking??null,...(bad.incomplete?{incomplete:true,runId:bad.runId}:{}),...(bad.state==='stale'?{stale:true}:{}),...(bad.coverage?{coverage:true}:{})};
 else if(pr.isDraft&&waiting.length)summary={state:'draft-running',label:waiting.every(r=>r.state==='needs-assessment')?'Needs assessment':'Checks running',detail:`Waiting on ${waiting.map(r=>r.name).join(', ')}.${unread}`};
 else if(pr.isDraft){const next=deferred.filter(r=>!BAD.includes(r.state));
  summary=later?{state:'eligible',tone:'ruby',label:'Blocked',detail:`${later.name}: ${later.reason}${unread}`,owner:later.owner||null,gate:later.id,gateName:later.name}
   :{state:'eligible',tone:'amethyst',label:'Not ready yet',detail:`${next.length?`Still to run: ${next.map(r=>r.name).join(', ')}.`:'Every gate Milo read passed on this head.'}${unread}`};}
 else{
  /* Where branch rules require no check at all, every check is advisory, yet a PR whose CI is still running is not
     ready to hand to a reviewer. A failure there stays advisory: such repositories often run approval bots that fail
     until someone approves. */
  const noneRequired=Array.isArray(facts.required)&&!facts.required.length;
  const open=[...afterGate.filter(r=>!done(r)),...(noneRequired?applicable.filter(r=>r.kind==='checks'&&!afterGate.includes(r)&&WAIT.includes(r.state)):[])];
  const asked=askedOf(pr),human=rows.find(r=>r.id==='human');
  // Changes asked for on an earlier commit that this head answers: the gates are clear, but the reviewer has to look again.
  const again=human?.state==='failed'?(human.changers?.length?human.changers:['a reviewer']):null,askedAgain=again&&again.some(l=>asked.includes(l));
  const replied=again&&!askedAgain?answerReply(pr,again):null;
  summary=open.length?{state:'review-running',label:'Not ready yet',...(asked.length?{asked}:{}),detail:`Waiting on ${open.map(r=>r.name).join(', ')}.${asked.length?` Review requested from ${asked.join(', ')}.`:''}${unread}`}
   :again?{state:'handoff',label:askedAgain?'Re-review requested':replied?'Replied, re-request review':'Re-review needed',rereview:again,...(asked.length?{asked}:{}),...(replied?{replied:replied.url}:{}),detail:`Every other gate Milo read passed on this head. ${again.join(', ')} requested changes on an earlier commit${askedAgain?' and has been asked to review again.':replied?`. The reply on the PR answers it${replied.url?` (${replied.url})`:''}, but their review has not been requested again. On the PR, click Re-request review next to ${again.join(', ')} under Reviewers.`:'. Reply to each point, then request a re-review.'}${unread}`}
   :askedOf(pr).length?{state:'handoff',label:'Review requested',asked:askedOf(pr),detail:`Every gate Milo read passed on this head. Waiting on ${askedOf(pr).join(', ')}.${unread}`}
   :{state:'handoff',label:'Human-review handoff ready',detail:`Every gate Milo read passed on this head. Human review is next.${unread}`};
 }
 if(pr.state==='OPEN'||!pr.state)summary.facets=facets(pr,rows);
 return {head:pr.headRefOid||'',base:{ref:pr.baseRefName||'',sha:pr.baseRefOid||''},fetchedAt:facts.fetchedAt||'',summary,rows,
  canMarkReady:pr.state==='OPEN'&&pr.isDraft&&summary.state==='eligible',passed:draftGate.filter(r=>r.state==='passed').map(r=>r.name),deferred:deferred.map(r=>r.name),unknown:unknown.map(r=>r.name)};
}

/* The one status line of a review handoff: every station that is green on this head, named the way the timeline names
   them, then the facts that hold. A station is named only when all of its applicable rows passed. */
export function handoffStatus(rows){
 const ok=r=>['passed','skipped','advisory'].includes(r.state),live=(rows||[]).filter(r=>r.applicability!=='n/a'&&r.id!=='human');
 /* A station whose every check was skipped did not run, so it is reported as not run rather than as green. */
 const skipped=[],station=(label,of)=>{const x=live.filter(of);if(x.length&&x.every(r=>r.state==='skipped')){skipped.push(label);return '';}return x.length&&x.every(ok)?label:'';};
 const e2e=r=>r.id==='checks:e2e'||r.kind==='dispatch';
 const green=[station('CI',r=>r.kind==='checks'&&r.id!=='checks:images'&&!e2e(r)),station('the container images',r=>r.id==='checks:images'),station('E2E',e2e),
  ...live.filter(r=>r.kind==='gate'&&ok(r)).map(r=>`the ${r.name.replace(/\s+after ci$/i,'')}`),station('CodeRabbit',r=>r.id==='coderabbit')].filter(Boolean);
 const facts=[['signatures','all commits are verified'],['findings','no review threads are open']].filter(([id])=>live.some(r=>r.id===id&&r.state==='passed')).map(([,t])=>t);
 const list=a=>a.length<2?a.join(''):`${a.slice(0,-1).join(', ')} and ${a.at(-1)}`;
 const status=[green.length?`${list(green)} ${green.length===1?'is':'are'} green on this head`:'',...facts].filter(Boolean);
 const cap=t=>t.replace(/^./,c=>c.toUpperCase());
 return [status.length?`${cap(list(status))}.`:'',skipped.length?`${cap(list(skipped))} did not run on this head: ${skipped.length===1?'its checks were':'their checks were'} skipped.`:''].filter(Boolean).join(' ');
}

/* The open head as one read of GitHub left it: the PR, its checks, its dispatched E2E and its readiness rows, all stored
   together on the PR by the server. Every view of the head (its stations, the timeline's latest round in both modes, the
   failures chart's head column and the round chip) draws from this one record, so none can disagree with another. Push
   history only says what happened on earlier pushes and where the bars go. */

export const HEAD_STATIONS=['ci','images','e2e','advisor','rabbit'];
export const HEAD_NAMES={ci:'CI',images:'Images',e2e:'E2E',advisor:'PR Advisor',rabbit:'CodeRabbit'};
const H_BAD=new Set(['failed','blocked']),H_ROW_BAD=new Set(['failed','blocked','missing','stale']),H_BUSY=new Set(['running','pending']);
// What a failed row outside the five stations says on the round, in the words its own station uses.
const H_ROW_WORD={human:'Changes requested',findings:'Open threads',merge:'Conflict with base','pull-ref':'Stale pull ref',signatures:'Unsigned commits'};

// The station a readiness row belongs to, of the five a round counts failures at; null for the rest.
export function rowStation(x){
 if(x.id==='coderabbit')return 'rabbit';
 if(x.id==='checks:images')return 'images';
 if(x.id==='checks:e2e'||x.id==='dispatch')return 'e2e';
 if(x.kind==='gate')return 'advisor';
 if(x.kind==='checks'||x.id==='ok-to-test')return 'ci';
 return null;
}

/* rows are the readiness rows as the stations show them; rabbit is CodeRabbit read from the same rows:
   {state:'failed'|'partial'|'passed'|'running'|null, failed, advice, reviewed}. Null when there is no current read. */
export function headState({pr,rows,rabbit}){
 if(!pr||pr.issue||pr.state!=='OPEN'||!pr.headRefOid||pr.readiness?.head!==pr.headRefOid||!rows)return null;
 const checks=ownChecks(pr).filter(c=>!(APPROVAL_BOT.test(c.name||c.context||'')&&pr.reviewDecision!=='APPROVED')),members=dispatchMembers(pr),stations={};
 // Workflows held for a maintainer's approval have not run: CI waits on the approval, it has not failed.
 const gated=pr.evidence?.head===pr.headRefOid&&(pr.evidence.workflows||[]).some(w=>w.conclusion==='action_required')||rows.some(x=>x.id==='ok-to-test'&&x.state==='blocked');
 for(const k of ['ci','images','e2e']){
  const approval=gated&&k==='ci',held=c=>approval&&String(c.conclusion||c.state||'').toUpperCase()==='ACTION_REQUIRED';
  const own=checks.filter(c=>hostedStation(c)===k),mine=rows.filter(x=>rowStation(x)===k&&x.id!=='dispatch');
  const runs=k==='e2e'?members:[],failed=own.filter(c=>!held(c)&&H_BAD.has(checkState(c))).length+runs.filter(m=>H_BAD.has(m.state)).length;
  // A check that has not reported while its workflow is held is waiting on the approval too, whichever station it is in.
  const heldRow=x=>gated&&(x.state==='missing'||x.kind==='checks'&&x.state==='blocked');
  const n=Math.max(failed,!approval&&mine.some(x=>H_ROW_BAD.has(x.state)&&!heldRow(x))?1:0);
  const busy=approval||mine.some(heldRow)||own.some(c=>H_BUSY.has(checkState(c)))||runs.some(m=>H_BUSY.has(m.state))||mine.some(x=>x.state==='running');
  // The station's check rows decide whether it ran; a station whose checks all skipped did not pass.
  const ran=runs.length||mine.some(x=>x.state==='passed')||!mine.some(x=>x.kind==='checks')&&own.some(c=>checkState(c)==='passed');
  stations[k]={state:n?'failed':busy?'running':ran?'passed':null,n,unit:k==='e2e'&&runs.length&&!own.length?'jobs':'checks',...((approval||mine.some(heldRow))&&!n&&{approval:true})};
 }
 const gates=rows.filter(x=>rowStation(x)==='advisor'),bad=gates.filter(x=>H_ROW_BAD.has(x.state));
 stations.advisor={state:bad.length?'failed':gates.some(x=>H_BUSY.has(x.state))?'running':gates.some(x=>x.state==='passed')?'passed':null,n:bad.reduce((s,x)=>s+(Number(x.tally?.blocking)||1),0),unit:'findings'};
 const cr=rabbit||{state:null,failed:0,advice:0,reviewed:false},hasRabbit=rows.some(x=>x.id==='coderabbit');
 stations.rabbit={state:hasRabbit?cr.reviewed?cr.state:'unreviewed':null,n:cr.failed||0,advice:cr.advice||0,unit:'findings'};
 /* Changes requested on an earlier commit, with every other gate green on this head, wait on that reviewer's re-review:
    the pushes since answered them, so the round is not failed on the review. */
 const rereview=pr.readiness.rereview?.length?pr.readiness:null;
 const failedAt=HEAD_STATIONS.filter(k=>stations[k].state==='failed'),others=rows.filter(x=>!rowStation(x)&&x.state==='failed'&&!(rereview&&x.id==='human'));
 const blocked=rows.find(x=>!rowStation(x)&&H_ROW_BAD.has(x.state)&&x.state!=='failed');
 // Branch protection restating a named row's reason (a conflict) is the same blocker, named once.
 const named=others.filter(x=>H_ROW_WORD[x.id]||!others.some(o=>H_ROW_WORD[o.id]&&o.reason===x.reason));
 // Approval bots fail until owning teams review; keep their raw results, but name the human gate.
 const approvalReview=pr.reviewDecision==='REVIEW_REQUIRED'&&ownChecks(pr).some(c=>APPROVAL_BOT.test(c.name||c.context||'')&&checkState(c)==='failed');
 const verdict=failedAt.length?{kind:'fail',text:'Failed'}
  :others.length?{kind:'fail',text:named.length===1&&H_ROW_WORD[named[0].id]||'Failed'}
  :stations.ci.approval?{kind:'wait',text:'Approval required'}
  :stations.rabbit.state==='unreviewed'||stations.rabbit.state==='running'?{kind:'wait',text:'Waiting on CodeRabbit'}
  :HEAD_STATIONS.some(k=>stations[k].state==='running')||pr.readiness.state==='review-running'?{kind:'run',text:'Checks running'}
  :rereview?{kind:'wait',text:rereview.label||'Re-review needed'}
  :approvalReview?{kind:'wait',text:'Waiting for code-owner approval'}
  :blocked?{kind:'wait',text:H_ROW_WORD[blocked.id]||`${blocked.name||'A gate'} ${blocked.state}`}
  :pr.readiness.state==='handoff'?{kind:'pass',text:'Passed'}
  :{kind:'wait',text:'Waiting'};
 // Failed gates outside the five stations (a review, open threads, a conflict): the round and the chart count them too.
 const blockers=others.map(x=>({id:x.id,text:H_ROW_WORD[x.id]||x.name||x.id,reason:x.reason||''}));
 return {oid:pr.headRefOid,at:pr.readiness.at||'',stations,failedAt,blockers,verdict,...(approvalReview&&verdict.text==='Waiting for code-owner approval'&&{reviewApproval:true})};
}

// Changes whenever any station on the head changes, so push history read for an older reading is read again.
export const headSignature=pr=>`${pr?.headRefOid||''}:${(pr?.readiness?.rows||[]).map(x=>`${x.id}=${x.state}${x.tally?.open??''}`).join(',')}:${(pr?.statusCheckRollup||[]).map(c=>c.conclusion||c.state||c.status||'').join('')}`;

/* The live E2E dispatched for the head (the scenarios the review gate asked for) already tests the change in a real
   runtime, so a separate before and after test adds nothing: Testing counts as covered when the latest such run on
   this head ran scenarios and none failed. */
export function e2eCovered(pr){
 const ev=pr?.evidence;if(!pr?.headRefOid||ev?.head!==pr.headRefOid)return null;
 const run=(ev.dispatched||[]).find(r=>!r.earlier&&r.status==='completed');if(!run)return null;
 const ran=(run.list||[]).filter(j=>j.phase==='runtime'&&['passed','failed'].includes(j.state));
 return ran.length&&ran.every(j=>j.state==='passed')?{url:run.url,names:ran.map(j=>j.name)}:null;
}

/* E2E job names read "Area: what it checks (runtime) / condition". The same check on docker and podman is one line with
   both runtimes, grouped by area, so a list of runs reads as the scenarios tested. */
export function e2eScenarios(jobs){
 const groups=[];
 for(const j of jobs){
  const m=/^(?:([^:()]+):\s*)?(.+?)(?:\s*\(([^)]+)\))?(?:\s*\/\s*(.+))?$/.exec(String(j.name||j).trim());if(!m)continue;
  const area=m[1]?.trim()||'Other',what=m[2].trim().replace(/^./,c=>c.toUpperCase()),tags=m[3]?[m[3].trim()]:[],when=m[4]?.trim();
  const g=groups.find(g=>g.area===area)||(groups.push({area,items:[]}),groups.at(-1));
  const it=g.items.find(i=>i.what===what&&i.failed===(j.state==='failed'))||(g.items.push({what,tags:[],when:[],failed:j.state==='failed'}),g.items.at(-1));
  for(const t of tags)if(!it.tags.includes(t))it.tags.push(t);
  if(when&&!it.when.includes(when))it.when.push(when);
 }
 return groups.sort((a,b)=>(a.area==='Other')-(b.area==='Other'));
}

/* Passing E2E stands in for Testing only once a read-only check of the diff says a scenario runs the fixed path; a
   pass that never reaches the fix still needs its own test. */
export function testingCovered(pr){
 const why=pr?.testingWhy;
 return e2eCovered(pr)&&why?.head===pr.headRefOid&&why.covers===true?e2eCovered(pr):null;
}
