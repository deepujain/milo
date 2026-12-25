// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

// One current-head execution record is shared by the engine and both interfaces.
import {hostedStation} from './readiness.js';
export const hasConflict = pr => pr?.mergeable === 'CONFLICTING' || pr?.mergeStateStatus === 'DIRTY';
export const EXECUTION_VERSION=1;
export const EXECUTION_STATES=['running','waiting','scheduled','external','paused','ready','done'];
export function executionFacts(pr){
 const fields=['state','watch','author','headRefOid','baseRefOid','baseRefName','observedAt','mergeable','mergeStateStatus','isDraft','reviewDecision','error','checksIncomplete','statusCheckRollup','reviews','comments','reviewRequests','labels','readiness','evidence','parkedRuns','dependsOn','agentNext','repairPush','executionHold','ciShape','parent','draftExitAuto'];
 if(pr?.snooze)fields.push('snooze');
 if(pr?.signalPending)fields.push('signalPending');
 if(pr?.acceptance)fields.push('acceptance');
 const text=JSON.stringify(fields.map(k=>pr?.[k]??null));let a=2166136261,b=2246822519;
 for(let i=0;i<text.length;i++){a=Math.imul(a^text.charCodeAt(i),16777619);b=Math.imul(b^text.charCodeAt(i),3266489917);}
 return (a>>>0).toString(16).padStart(8,'0')+(b>>>0).toString(16).padStart(8,'0');
}
export function currentExecution(pr){
 const e=pr?.execution;
 return e?.version===EXECUTION_VERSION&&e.head===(pr.headRefOid||'')&&e.base===(pr.baseRefOid||pr.baseRefName||'')&&e.facts===executionFacts(pr)&&EXECUTION_STATES.includes(e.state)?e:null;
}
export function executionStep(pr){
 const e=currentExecution(pr);if(!e)return null;
 const owner={milo:'Milo',ci:'CI',reviewer:'Reviewer',maintainer:'Maintainer',upstream:'Upstream',author:'You',external:'External owner',none:'None'}[e.owner]||'Milo';
 return {owner,label:e.label,detail:e.reason,action:e.uiAction||null,...(e.evidence?{url:e.evidence}:{}),fromExecution:true,...(e.state==='ready'?{fromReadiness:true}:{}),retryAt:e.retryAt||undefined,runId:e.runId||undefined};
}

const rabbitName=s=>/^coderabbit(?:ai)?(?:\[bot\])?(?:[\s/:_-].*)?$/i.test(s||'');
// One entry per workflow and check name. A copy that was skipped never ran, so it cannot hide a real result from another run on the same head.
// GitHub reports a check still running as completed at 0001-01-01; that is no time at all.
// Some projects land a PR by pushing its commit themselves and closing the PR (Apache Spark's merge script, PyTorch's
// Merged label). GitHub calls those closed; the recorded upstream credit says they landed.
export const landed=pr=>pr.state==='MERGED'||pr.state==='CLOSED'&&Boolean(pr.acceptance);
export const landedAt=pr=>pr.mergedAt||(landed(pr)?pr.closedAt||pr.updatedAt:null)||null;
export const realDate=s=>s&&!/^0001-/.test(String(s))?s:'';
/* Some checks never finish by themselves, so waiting on them waits forever: the WIP app holds a draft in progress until
   it leaves draft, a status asking for workflow approval waits on a maintainer, and an app check from outside GitHub
   still running a day later has stopped reporting. They read as neutral: no Goal waits on them and no station runs. */
const STUCK_MS=24*36e5;
// Prow's tide status is its merge pool: it stays pending until the PR has the labels and approvals it merges on.
export const prowTide=c=>(c?.__typename==='StatusContext'||c?.context&&!c?.name)&&/^tide$/i.test(String(c.context||c.name||''));
export function idleCheck(c,now=Date.now()){
 const status=c.__typename==='StatusContext'||c.context&&!c.name,name=String(c.name||c.context||''),url=String(c.detailsUrl||c.targetUrl||'');
 // A deploy preview for a fork fails until someone on the deploy team authorizes it (Vercel links its authorize page).
 if(status&&String(c.state||'').toUpperCase()==='FAILURE'&&/^https:\/\/vercel\.com\/git\/authorize\b/.test(url))return 'Waits for the deploy team to authorize the preview deployment.';
 if(status?!['PENDING','EXPECTED'].includes(String(c.state||'').toUpperCase()):!c.status||String(c.status).toUpperCase()==='COMPLETED')return '';
 if(c.workflowName||rabbitName(name)||/^https:\/\/github\.com\/[^/]+\/[^/]+\/(?:actions\/)?runs\//.test(url))return '';
 if(!status&&/^https:\/\/github\.com\/marketplace\/wip\b/.test(url))return 'Held in progress by the WIP app until the PR leaves draft.';
 if(status&&/\bapproval\b/i.test(name))return 'Waits for a maintainer to approve the workflows.';
 if(prowTide(c))return 'Prow merges the PR once it has its labels and approvals. It waits on people, not tests.';
 const at=Date.parse(c.startedAt||'');
 return url&&at&&now-at>STUCK_MS?`Still in progress after ${Math.floor((now-at)/36e5)} hours; it has stopped reporting.`:'';
}
const cleanCheck=c=>{
 if(!c)return c;
 const idle=idleCheck(c);if(idle)return {...c,status:'COMPLETED',state:c.state?'NEUTRAL':c.state,conclusion:'NEUTRAL',completedAt:'',idle};
 return /^0001-/.test(String(c.completedAt||''))?{...c,completedAt:''}:c;
};
export function latestChecks(checks=[]){
 checks=(checks||[]).map(cleanCheck);
 const ran=c=>!['SKIPPED','NEUTRAL'].includes(c.conclusion||c.state||''),at=c=>String(c.startedAt||c.completedAt||''),pick=new Map();
 // A run cancelled by a later run of the same check (workflow concurrency) is superseded, even by a skipped one.
 const over=(c,o)=>(o.conclusion||o.state)==='CANCELLED'&&at(c)>at(o);
 for(const c of checks){const name=c.name||c.context,k=name?`${c.workflowName||''}\u0000${name}`:Symbol(),o=pick.get(k);if(!o||over(c,o)||!over(o,c)&&(ran(c)>ran(o)||ran(c)===ran(o)&&at(c)>=at(o)))pick.set(k,c);}
 return [...pick.values()];
}
export function checkSummary(checks){
 const counts={passed:0,failed:0,pending:0,skipped:0,other:0};
 for(const c of checks){const s=c.conclusion||c.state||'';if(['FAILURE','ERROR','TIMED_OUT','ACTION_REQUIRED','CANCELLED','STARTUP_FAILURE'].includes(s))counts.failed++;else if(c.status&&c.status!=='COMPLETED'||['PENDING','EXPECTED'].includes(s))counts.pending++;else if(s==='SUCCESS')counts.passed++;else if(['SKIPPED','NEUTRAL'].includes(s))counts.skipped++;else counts.other++;}
 const label=!checks.length?'Not reported':counts.failed?'Failed':counts.pending?'Running':counts.other?'Unknown':counts.passed?'Passed':'Skipped';
 return {...counts,total:checks.length,label,tone:counts.failed?'amber':counts.pending?'purple':label==='Passed'?'green':'muted'};
}
const isRabbit=c=>rabbitName(c.name||c.context)||rabbitName(c.app?.slug);
export const okToTest=pr=>(pr?.labels||[]).some(l=>(typeof l==='string'?l:l?.name)==='needs-ok-to-test');
// Only standalone requests to someone with CI approval rights. A mixed request
// ("... and fix the test") or a question for the author still needs attention.
const roleCIRequest=/^(?:(?:could|can|would)\s+)?(?:a |an |the |any )?(?:maintainers?|project members?|repo(?:sitory)? admins?)[,:]?\s+(?:please\s+)?(?:approve|authorize|enable|start|trigger|run)\s+(?:the |this |these )?(?:ci(?: (?:runs?|checks?|workflows?))?|workflows?(?: runs?)?|github actions(?: runs?)?|tests?)(?: (?:on|for) (?:this|the) (?:one|pr|pull request|branch|fork))?(?: please)?[?!.]*$/i;
// Named approvers may be tagged after a positive test report. Require the entire
// message to be approval-only and never suppress a mention of the PR author.
export function maintainerCIRequest(body,author){
 const text=String(body||'').trim().replace(/\s+/g,' ');
 if(roleCIRequest.test(text))return true;
 if(!author)return false;
 const request=text.replace(/^(?:i(?:['’]ve| have)? tested this(?: end to end)?(?: in [\w.-]+)?(?: against (?:a real )?[\w.-]+)? and it(?:['’]s| is) good from my side|looks good to me|lgtm)[.!] /i,'');
 const named=/^((?:@[\w-]+[,:]? )+)(?:would|could|can) (?:one of you|you) (?:be able to )?(?:please )?(?:approve|authorize|enable|start|trigger|run) (?:the |this )?(?:ci(?: runs?| checks?| workflows?)?|workflow runs?|workflows?)(?: and take a look)?[?!.]*$/i.exec(request);
 return Boolean(named&&!named[1].toLowerCase().match(/@[\w-]+/g).includes('@'+author.toLowerCase()));
}
// Only entire acknowledgements or review scheduling notes are informational.
// Any question or additional request must remain visible to the repair agent.
export function reviewOffer(body){
 const text=String(body||'').trim().replace(/\s+/g,' ');
 if(!text||text.length>250||text.includes('?'))return false;
 const note=text.replace(/^@[\w-]+[,:]?\s+(?!will\b)/i,'').replace(/^(?:thanks|thank you)(?: for (?:contributing|the (?:pr|patch|update|fix)))?[,!.]*\s+/i,'');
 if(/^(?:(?:thanks|thank you)(?: for (?:contributing|the (?:pr|patch|update|fix)))?|looks good(?: to me)?|lgtm)[!.]*$/i.test(note))return true;
 return /^(?:i (?:can|will)(?: volunteer to)?|i['’]ll|i['’]m happy to|happy to|@?[\w-]+ will) (?:review(?: (?:this|it|(?:the|this|your) (?:pr|pull request)))?|(?:take a look at|look into) (?:it|this))(?: (?:today|tonight|tomorrow|soon|shortly|later(?: today)?|this (?:morning|afternoon|evening)|next week))?[.!]*(?: (?:thanks|thank you)[!.]*)?$/i.test(note);
}
export const discussionOnly=c=>c.state!=='CHANGES_REQUESTED'&&!c.path&&reviewOffer(c.body);
// Only suppress clear requests for a personal response. Ambiguous new
// technical feedback still goes to Shepherd for assessment.
export function replyOnly(c){
 if(c.path||c.state==='CHANGES_REQUESTED')return false;
 const text=String(c.body||'').trim().replace(/\s+/g,' ');
 if(/\b(?:add|fix|remove|change|update|rename|replace|revert|rebase|resolve|address|implement|include|move|correct|adjust|cover|drop|split|refactor|avoid|missing|broken|fails?|failing|bug|regression|incorrect|typo|wrong|crash(?:es)?|breaks?)\b/i.test(text))return false;
 return /^(?:@[\w-]+[,:]? )?(?:(?:can|could|would) you (?:please )?(?:explain|clarify|confirm|answer|reply|respond|share)|do you (?:need|want)|(?:what|where|when|who|why|how) (?:did|does|do|is|are|can)|please (?:explain|clarify|confirm|reply|respond))\b/i.test(text);
}
export function unansweredPeople(pr){
 const me=String(pr?.author?.login||'').toLowerCase(),at=x=>Date.parse(x?.createdAt||x?.submittedAt||0)||0,who=x=>String(x?.author?.login||'');
 const said=[...(pr?.comments||[]).filter(c=>!c.isMinimized),...(pr?.reviews||[]).filter(r=>String(r.body||'').trim()&&r.state!=='APPROVED')];
 const last=Math.max(0,...said.filter(x=>who(x).toLowerCase()===me).map(at));
 return said.filter(x=>who(x)&&!BOT.test(who(x))&&who(x).toLowerCase()!==me&&at(x)>last&&!maintainerCIRequest(x.body,me)&&!discussionOnly(x)).sort((a,b)=>at(a)-at(b)).map(x=>({login:who(x),at:new Date(at(x)).toISOString(),url:x.url||'',text:String(x.body||'').replace(/\s+/g,' ').trim().slice(0,300)}));
}
// Bots that fail until the owning teams approve report the review, not the code; the review row reads that.
export const APPROVAL_BOT=/^(?:codeowners?[-_ ]approvals?|multi[-_ ]approval[-_ ]bot(?:[-_ ]summary)?|check[-_ ]approvals?|approval[-_ ]check)$/i;
export const awaitsApproval=(pr,c)=>pr?.reviewDecision!=='APPROVED'&&APPROVAL_BOT.test(c.name||c.context||'');
// A job held by a protected environment reports WAITING until a project member approves the deployment.
export const deploymentWaits=pr=>latestChecks(pr?.statusCheckRollup||[]).filter(c=>c.name&&String(c.status||'').toUpperCase()==='WAITING').map(c=>c.name);
/* While this head's workflows wait for a maintainer to approve them, a commit status that sums them up ("CI must complete
   successfully") fails only because they have not run: it waits with them. */
/* Run evidence lists every run on the head, held ones included, so when it is newer than the parked list it decides:
   GitHub ends a run nobody approves after 30 days, and a project can delete held runs. */
export const approvalHeld=pr=>{
 if(!pr?.headRefOid)return false;
 const evidence=pr.evidence?.head===pr.headRefOid&&!pr.evidence.ciError?pr.evidence:null,parked=pr.parkedRuns?.head===pr.headRefOid?pr.parkedRuns:null;
 if(evidence?.workflows?.some(w=>w.conclusion==='action_required'))return true;
 if(!parked?.approval?.length)return false;
 return Boolean(!evidence||parked.at&&String(parked.at)>String(evidence.observedAt||''));
};
export const heldGates=(pr,checks)=>approvalHeld(pr)?checks.map(c=>(c.__typename==='StatusContext'||c.context&&!c.name&&!c.workflowName)&&['FAILURE','ERROR'].includes(String(c.state||c.conclusion||'').toUpperCase())?{...c,state:'EXPECTED',conclusion:null,heldByApproval:true}:c):checks;
// The PR's own CI checks on the head, without CodeRabbit, which reports as a review.
export const ownChecks=pr=>heldGates(pr,latestChecks(pr.statusCheckRollup)).filter(c=>!isRabbit(c));
/* The jobs CI ran on the PR's last head where every check finished, so on a new head the jobs not reported yet still
   show. Jobs of a workflow waiting for approval on that head carry over from the head before. */
export function rememberJobs(pr){
 const own=ownChecks(pr);if(!pr?.headRefOid||!own.length||pr.checksIncomplete)return false;
 if(own.some(c=>c.status&&c.status!=='COMPLETED'||['PENDING','EXPECTED','QUEUED','IN_PROGRESS'].includes(c.conclusion||c.state||'')))return false;
 const at=c=>String(c.startedAt||c.completedAt||''),jobs=[...own].sort((a,b)=>at(a).localeCompare(at(b))).map(c=>[c.workflowName||'',c.name||c.context||'']);
 const ran=new Set(jobs.map(([w])=>w)),gated=new Set((pr.evidence?.head===pr.headRefOid?pr.evidence.workflows||[]:[]).filter(w=>w.conclusion==='action_required').map(w=>w.name));
 for(const j of pr.ciShape?.jobs||[])if(gated.has(j[0])&&!ran.has(j[0]))jobs.push(j);
 if(pr.ciShape?.head===pr.headRefOid&&JSON.stringify(pr.ciShape.jobs)===JSON.stringify(jobs))return false;
 pr.ciShape={head:pr.headRefOid,jobs};return true;
}
/* A review gate whose only blockers are E2E it recommends: red until it judges the head again after that E2E, but with
   nothing to repair before the E2E runs. */
export const recommendsOnly=w=>String(w?.conclusion||'').toLowerCase()==='failure'&&!w.incomplete&&!w.blockers?.count&&w.blockers?.e2e?.count>0;
// GitHub closes unapproved fork runs as failures after 30 days. A refresh
// can already have cleared parkedRuns. Only infer expiry in that narrow
// window on a first attempt with a complete, empty check list.
function expiredApproval(pr,w){
 if(!pr.headRefOid||pr.checksIncomplete||pr.statusCheckRollup?.length!==0||w.status!=='completed'||
    w.conclusion!=='failure'||w.attempt>1||w.jobs?.total||w.jobs?.length)return false;
 const age=Date.parse(w.updatedAt)-Date.parse(w.startedAt);
 return age>=30*86400000&&age<30*86400000+3600000;
}
const expiredDetail='The 30-day CI approval window expired before any checks ran. A maintainer needs to restart CI.';
export function prSignals(pr){
 const checks=heldGates(pr,latestChecks(pr.statusCheckRollup)),rabbit=checks.filter(isRabbit),own=checks.filter(c=>!isRabbit(c)),reviewChecks=['REVIEW_REQUIRED','CHANGES_REQUESTED'].includes(pr.reviewDecision)?own.filter(c=>awaitsApproval(pr,c)):[],
  deploy=own.filter(c=>c.name&&String(c.status||'').toUpperCase()==='WAITING'),ci=checkSummary(own.filter(c=>!reviewChecks.includes(c)&&!deploy.includes(c)));
 ci.reviewApprovalRequired=checkSummary(reviewChecks).failed>0;
 if(deploy.length){ci.approvalRequired=true;ci.deploymentApproval=deploy.map(c=>c.name);if(!ci.failed){ci.label='Approval required';ci.tone='amber';}}
 ci.gates={passed:0,failed:0,pending:0,skipped:0,other:0,total:0};
 const evidence=pr.evidence?.head===pr.headRefOid?pr.evidence:null;
 /* Counts come from GitHub's check list, which Live polling keeps current. Run evidence is a snapshot from the last
    run; it supplies counts only when GitHub lists no checks, and otherwise only says whether workflows await approval. */
 if(evidence?.ciError){ci.label='Unavailable';ci.tone='muted';}
 else if(evidence?.workflows?.length){
  if(!own.length){
   // A run held for approval that then failed was ended by GitHub unapproved, before any job ran: nothing failed.
   const parked=new Set(pr.parkedRuns?.head===pr.headRefOid?pr.parkedRuns.approval||[]:[]);
   const expired=evidence.workflows.filter(w=>expiredApproval(pr,w));
   const started=evidence.workflows.filter(w=>!expired.includes(w)&&w.conclusion!=='startup_failure'&&!(w.conclusion==='failure'&&parked.has(w.name)));
   Object.assign(ci,checkSummary(started.map(w=>({name:w.name,status:w.status?.toUpperCase(),conclusion:w.conclusion?.toUpperCase()}))));
   const n=evidence.workflows.length-started.length;
   if(n){ci.notStarted=n;if(!ci.total){ci.label='Not started';ci.tone='amber';}}
   if(expired.length===evidence.workflows.length){ci.expiredApproval=true;ci.approvalRequired=true;ci.label='CI approval expired';}
  }
  const gated=evidence.workflows.filter(w=>w.conclusion==='action_required').length;
  if(gated){ci.label='Approval required';ci.tone='amber';ci.approvalRequired=true;ci.awaitingApproval=gated;ci.failed=Math.max(0,ci.failed-(own.length?own.filter(c=>(c.conclusion||c.state)==='ACTION_REQUIRED').length:gated));}
 }
 // Follow-up gates linked to this exact head by run name (for example a review advisor) count as checks on it.
 const linked=!evidence?.ciError&&evidence?.linked||[];
 if(linked.length){
  const extra=checkSummary(linked.map(w=>({status:w.status.toUpperCase(),conclusion:w.conclusion?.toUpperCase()})));
  for(const k of ['passed','failed','pending','skipped','other','total'])ci[k]+=extra[k];
  ci.gates=extra;
  ci.linkedFailed=linked.filter(w=>['failure','timed_out','cancelled','startup_failure'].includes(w.conclusion)).map(w=>w.name);
  if(!ci.approvalRequired){const s=checkSummary([]);Object.assign(ci,{label:ci.failed?'Failed':ci.pending?'Running':ci.other?'Unknown':ci.passed?'Passed':ci.total?'Skipped':s.label});ci.tone=ci.failed?'amber':ci.pending?'purple':ci.label==='Passed'?'green':'muted';}
 }
 if(ci.reviewApprovalRequired&&!ci.failed&&!ci.pending){ci.label='Waiting for code-owner approval';ci.tone='amber';}
 if(okToTest(pr)&&!ci.failed){ci.label='Not started';ci.tone='amber';ci.awaitingOkToTest=true;}
 const check=checkSummary(rabbit),reviews=(pr.reviews||[]).filter(r=>rabbitName(r.author?.login)).sort((a,b)=>String(b.submittedAt||'').localeCompare(String(a.submittedAt||''))),review=reviews[0];
 const current=review?.commit?.oid===pr.headRefOid;
 if(evidence?.rabbit){Object.assign(check,checkSummary([{conclusion:evidence.rabbit.state.toUpperCase(),status:['queued','in_progress','pending'].includes(evidence.rabbit.state)?'IN_PROGRESS':'COMPLETED'}]));}
 const reviewLabel=!review?'No review reported':!current?'Review on earlier commit':review.state==='APPROVED'?'Approved':review.state==='CHANGES_REQUESTED'?'Changes requested':review.state==='DISMISSED'?'Review dismissed':'Review posted';
 return {ci,codeRabbit:{...check,label:(rabbit.length||evidence?.rabbit)?`Check ${check.label.toLowerCase()}`:review?reviewLabel:'Not reported',reviewLabel,reviewCurrent:Boolean(current),reviewUrl:review?.url,reviewAt:review?.submittedAt,checkUrl:rabbit[0]?.detailsUrl||rabbit[0]?.targetUrl}};
}

// Shared review assessment for every repository, badge and next-action surface.
export function reviewDisposition(pr){
 const requested=pr.reviewDecision==='CHANGES_REQUESTED'||reviewActivity(pr).some(r=>r.state==='CHANGES_REQUESTED'&&r.current);
 if(!requested)return 'none';
 const evidence=pr.headRefOid&&pr.evidence?.head===pr.headRefOid&&pr.evidence?.reviewRepair?.head===pr.headRefOid?pr.evidence.reviewRepair:null;
 if(evidence?.state==='addressed')return 'addressed';
 if(evidence?.state==='new-feedback'||reviewActivity(pr).some(r=>r.state==='CHANGES_REQUESTED'&&r.current))return 'actionable';
 // A verdict judged on this head and review state that leaves the next move to reviewers has checked the old findings.
 if(['wait-review','wait-maintainer'].includes(currentAgentNext(pr)?.next))return 'addressed';
 // So has a readiness read of this head that found every gate, review threads included, passing with human review next.
 if(currentReadiness(pr)?.state==='handoff')return 'addressed';
 // So has a Repair or Goal that pushed this head after the request, unless it asked for another repair.
 const push=pr.repairPush;
 if(push?.head&&push.head===pr.headRefOid&&push.next!=='retry-repair'&&!(pr.agentNext?.head===pr.headRefOid&&pr.agentNext.next==='retry-repair'))return 'addressed';
 return 'unknown';
}

const FAILED=['FAILURE','ERROR','TIMED_OUT','ACTION_REQUIRED','CANCELLED','STARTUP_FAILURE'];
function failingNames(pr){
 const evidence=pr.evidence?.head===pr.headRefOid?pr.evidence:null;
 return [...new Set([...latestChecks(pr.statusCheckRollup).filter(c=>FAILED.includes(c.conclusion||c.state||'')).map(c=>c.name||c.context||''),...(evidence?.workflows||[]).filter(w=>FAILED.includes(String(w.conclusion||'').toUpperCase())&&w.conclusion!=='action_required'&&!expiredApproval(pr,w)).map(w=>w.name||'')])];
}
function labelOnlyFailure(pr){const failing=failingNames(pr);return failing.length>0&&failing.every(n=>/label/i.test(n));}

/* A comment the user can post when the next step belongs to a maintainer or reviewer. The key names the ask and the head
   it was made on, so a posted ask is not suggested again until the PR changes. A review nudge waits until the PR has been
   quiet for ASK_QUIET. */
export const ASK_QUIET=3*864e5;
export function maintainerAsk(pr,now=Date.now()){
 if(pr?.state!=='OPEN'||pr.error)return null;
 const agentStep=nextAction(pr),closing=currentAgentNext(pr);
 if(agentStep.fromRun&&closing?.next==='close'){
  const key=`close:${String(pr.headRefOid||'').slice(0,12)}`,text=closing.comment||`Closing this in favor of ${closing.by?`#${closing.by}`:'the change that already landed'}, which covers the same fix. Thanks for the reviews.`;
  return pr.asks?.[key]?null:{key,title:agentStep.label,text,close:true};
 }
 const next=nextAction(pr,{agent:false}),head=String(pr.headRefOid||'').slice(0,12);
 if(next.rabbitAsk)return null;
 if(agentStep.fromRun&&!['Maintainer','Reviewer / maintainer'].includes(agentStep.owner))return null;
 const users=[...new Set((pr.reviewRequests||[]).map(r=>r?.login).filter(Boolean))].map(l=>`@${l}`);
 const changers=reviewActivity(pr).filter(r=>r.state==='CHANGES_REQUESTED'&&!r.bot).map(r=>`@${r.login}`);
 const ask=(kind,title,text)=>({key:`${kind}:${head}`,title,text});
 let out=null;
 const agent=currentAgentNext(pr);
 if(agent?.next==='comment'&&agent.comment)out={key:`agent:${head}`,title:agentStep.owner==='Reviewer / maintainer'?'Ask a reviewer':'Ask for a decision',text:agent.comment};
 else if(next.label==='Add required labels'){const checks=failingNames(pr);out=ask('labels','Ask for the required labels',`Could someone with triage access add the required labels to this PR? ${checks.length===1?`${checks[0]} is the only failing check`:`${checks.join(' and ')} are the only failing checks`}, since adding labels needs that access.`);}
 else if(next.label==='Approve CI workflows')out=ask('ci-approval','Ask for CI approval',`Could someone with write access approve the CI workflows for the latest commit? They are waiting on approval before the checks can run.`);
 else if(next.label.startsWith('Fixes pushed'))out=ask('rereview','Ask for a re-review',`${changers.length?`${changers.join(' ')} `:''}I pushed fixes for the requested changes. Could you take another look when you have a chance?`);
 else if(['Await required review','Await a reviewer'].includes(next.label)&&!pr.isDraft&&now-(Date.parse(pr.updatedAt||'')||now)>=ASK_QUIET)out=ask('review','Ask for a review',`${users.length?`${users.join(' ')} `:''}${prSignals(pr).ci.label==='Passed'?'Checks are green on the latest commit. ':''}Could ${users.length?'you':'someone'} review this when you have a chance?`);
 if(!out||pr.asks?.[out.key])return null;
 return out;
}

/* The GitHub state an agent's next step was judged on. A step is shown only while the head and this state are unchanged,
   so a CI rerun, new review or draft change makes Milo fall back to its own rules until the next run. */
export function agentStateKey(pr){
 const {ci}=prSignals(pr);
 return [pr.headRefOid||'',pr.isDraft?1:0,pr.reviewDecision||'',hasConflict(pr)?'CONFLICTING':pr.mergeable||'',ci.failed,ci.pending,ci.approvalRequired?1:0].join('|');
}
// CI that was running when the step was judged and has since finished without a new failure keeps the step.
// GitHub reports mergeable UNKNOWN for a while after the PR or its base moves, before it has computed it again, so a key read
// then still matches the one recorded with the computed value.
const MERGEABLE=3;
const keyNow=(pr,recorded)=>{const is=agentStateKey(pr).split('|');if(is[MERGEABLE]==='UNKNOWN'){const was=String(recorded||'').split('|');if(was.length===is.length)is[MERGEABLE]=was[MERGEABLE];}return is.join('|');};
export function currentAgentNext(pr){
 const a=pr?.agentNext;
 if(!a||a.head!==pr.headRefOid)return null;
 const now=keyNow(pr,a.key);if(a.key===now)return a;
 const was=String(a.key||'').split('|'),is=now.split('|'),PENDING=5;
 const same=was.length===is.length&&was.every((v,i)=>i===PENDING||v===is[i]);
 return same&&Number(is[PENDING])<Number(was[PENDING])?a:null;
}
// GitHub or Git refused the agent: SSO, credentials, scopes or permissions. The user fixes these, not a rerun.
const ACCESS=/\b(?:SAML|SSO|single sign-on|unauthori[sz]ed|forbidden|HTTP 40[13]|bad credentials|authentication (?:failed|required|error)|authori[sz]ation (?:error|required|failed)|access (?:error|denied|problem)|permission denied|lacks? (?:the )?[\w:]+ scope|requires? (?:the )?[\w:]+ scope)/i;
export const accessError=text=>ACCESS.test(String(text||''));
// In a project that lets Milo leave draft, Milo promotes a green draft itself on its next pass.
const MILO_EXIT={owner:'Milo',label:'Milo takes it out of draft',action:null};
const draftExit=detail=>({...MILO_EXIT,detail:`${detail} This project lets Milo leave draft, so Milo checks the draft-exit gates on GitHub again and marks it ready for review within a few minutes, then tracks the checks that start after.`});
const AGENT_STEPS={
 'retry-repair':a=>a.outcome==='tooling'&&accessError(a.reason)?{owner:'You',label:'Fix GitHub access, then retry',detail:a.reason,action:'repair'}:{owner:'You',label:'Retry Repair',detail:a.reason||'The last run found a fix it could not apply.',action:'repair'},
 // An outside blocker (a host, a gate, another team), or a repair saved but barred from publishing, is not something a
 // Goal can decide, even for a maintainer: it would redo the work and stop at the same point.
 'comment':(a,pr)=>pr?.maintainer&&!['upstream','local'].includes(a.outcome)?{owner:'You',label:'Decide as maintainer',detail:`${a.reason||'A maintainer decision is needed.'} You maintain this repository, so a new Goal or Repair makes this call itself and records it on the PR for you to overrule.`,action:'repair'}
  :{owner:a.owner==='reviewer'?'Reviewer / maintainer':'Maintainer',label:'Ask on the PR',detail:a.reason||'A maintainer needs to act.',action:null},
 'close':a=>({owner:'You',label:a.by?`Close as duplicate of #${a.by}`:'Close this PR',detail:a.reason||'An equivalent change already landed.',action:null}),
 'wait-upstream':a=>({owner:'Upstream',label:'Blocked upstream',detail:a.reason||'A fix outside this PR must land first.',action:null}),
 'wait-maintainer':(a,pr)=>pr?.maintainer?{owner:'You',label:a.outcome==='upstream'?'Decide on failures outside this PR':'Act as maintainer',detail:`${a.reason||'Only a maintainer can take the next step.'} You maintain this repository, so this step is yours.`,action:null}
  :{owner:'Maintainer',label:'Waiting on a maintainer',detail:a.reason||'Only a maintainer can take the next step.',action:null},
 'wait-review':a=>({owner:'Reviewer / maintainer',label:'Await required review',detail:a.reason||'Ready and waiting for review.',action:null}),
 'mark-ready':(a,pr)=>pr?.draftExitAuto?draftExit(a.reason||'Only the draft state remains.'):{owner:'You',label:'Mark ready for review',detail:a.reason||'Only the draft state remains.',action:null},
};

/* A blocked checklist is not mapped here: the rules below name the specific repair (conflict, CI, review). */
const READINESS_STEPS={
 'eligible':(r,pr)=>pr?.draftExitAuto?draftExit(r.detail):{owner:'You',label:'Mark ready for review',detail:`${r.detail} Use Mark ready for review in the PR details.`,action:null},
 'draft-running':r=>({owner:'CI',label:'Wait for checks',detail:r.detail,action:null}),
 // When dispatched E2E is all that is left, the step says it is running.
 // Review and merge rules wait on people, not checks, so they do not count as checks still running.
 'review-running':(r,pr)=>{const open=(r.rows||[]).filter(x=>x.applicability!=='n/a'&&!['human','protection'].includes(x.id)&&!['passed','skipped','n/a'].includes(x.state));
  const ev=pr?.evidence?.head===pr?.headRefOid?pr.evidence:null,n=open.length&&open.every(x=>x.id==='dispatch')?(ev?.dispatched||[]).filter(w=>!w.earlier&&w.status!=='completed').length:0;
  return {owner:'CI',label:n?'E2E running':'Wait for post-promotion checks',detail:r.detail,action:null,...(r.asked?.length?{asked:r.asked}:{})};},
 /* Until someone is asked, nobody is reviewing. A maintainer picks the reviewers. GitHub lets only people with triage
    access request them, so on a contributor's PR the reviewers hold it and the author can only post a handoff comment. */
 'handoff':(r,pr)=>pr?.reviewRequests?.length?{owner:'Reviewer / maintainer',label:'Await required review',detail:r.detail,action:null,asked:[...new Set(pr.reviewRequests.map(x=>x?.login||x?.name||x?.slug).filter(Boolean))]}
  :pr?.maintainer?{owner:'You',label:'Request review',detail:`${r.detail} No reviewer is requested yet. Pick reviewers and post a handoff comment.`,action:'request-review'}
  :{owner:'Reviewer / maintainer',label:'Await a reviewer',detail:`${r.detail} No reviewer is requested yet, and only a maintainer can request one. A handoff comment asks for a review.`,action:'request-review'},
 // Blocked checks and conflicts fall through to the CI and conflict rules below, which already name the repair.
 'blocked':(r,pr)=>{const why=r.detail.replace(/^[^:]*: /,''),gate=r.gate||'';
  // Failures traced to another open PR or issue wait for it; Milo starts the Goal again when it closes.
  const dep=pr?.dependsOn?.head===pr?.headRefOid&&!pr.dependsOn.carried&&pr.dependsOn.numbers?.length?pr.dependsOn:null;
  if(dep&&(gate==='dispatch'||gate.startsWith('checks:'))){const refs=dep.numbers.map(n=>`#${n}`),list=refs.length>1?`${refs.slice(0,-1).join(', ')} and ${refs.at(-1)}`:refs[0],many=refs.length>1;
   return {owner:'Upstream',label:`Waiting on ${list}`,detail:`${dep.jobs?.length?dep.jobs.join(', '):'These failures'} ${dep.jobs?.length>1||!dep.jobs?.length?'fail':'fails'} outside this change. Milo continues the Goal when ${many?'they close':'it closes'}.`,action:null,dependsOn:dep.numbers};}
  if(gate==='pull-ref')return {owner:'You',label:'Refresh the PR on GitHub',detail:why,action:null};
  if(gate==='ok-to-test')return {owner:'Maintainer',label:`Waiting for ${r.rows?.find(x=>x.id==='ok-to-test')?.command||'/ok-to-test'}`,detail:why,action:null,approval:true};
  if(gate==='findings'){const t=r.rows?.find(x=>x.id==='findings')?.tally;return {owner:'You',label:t?.rabbit&&!t.others?'Resolve CodeRabbit findings':'Resolve review findings',detail:`${why} Address or resolve each thread before review.`,action:'repair'};}
  if(gate.startsWith('gate:')&&r.incomplete){const who=(r.gateName||'review gate').replace(/ after CI$/,'');return pr?.maintainer?{owner:'You',label:`Rerun ${who}`,detail:`${r.detail} You maintain this repository, so you can rerun its failed jobs.`,action:'rerun-gate'}:{owner:'Maintainer',label:`${who} run incomplete`,detail:`${r.detail} Only a maintainer can rerun it.`,action:null};}
  // Red only on E2E it recommends: that E2E runs, then the gate judges this head again, and only then is anything repaired.
  if(gate.startsWith('gate:')&&r.coverage){const who=(r.gateName||'review gate').replace(/ after CI$/,''),row=id=>r.rows?.find(x=>x.id===id),e2e=row('dispatch'),judged=Date.parse(row(gate)?.at||0)||0;
   if(e2e&&['running','pending'].includes(e2e.state))return {owner:'CI',label:e2e.state==='running'?'E2E running':'Dispatch covering E2E',detail:`${r.detail} The E2E dispatched for this head covers it.`,action:null};
   if(e2e?.state==='passed'&&(Date.parse(e2e.at||0)||0)>judged)return {owner:'You',label:`Rerun ${who}`,detail:`${r.detail} The E2E dispatched for this head passed after ${who} ran, so ${who} is rerun on this head to judge with it.`,action:null};
   // A Repair on this head already found nothing it can change or run to cover it, so another one would only end the same way.
   const tried=currentAgentNext(pr);
   const asked=(pr?.reviewRequests||[]).map(q=>q?.login||q?.name||q?.slug).filter(Boolean);
   if(tried?.next==='wait-maintainer'&&asked.length)return {owner:'Reviewers',label:'Reviewers judge the uncovered E2E',detail:`${r.detail} A Repair on this head found no change or test it can run to cover it: ${tried.reason} ${asked.join(', ')} ${asked.length>1?'are':'is'} asked to review.`,action:null};
   if(tried?.next==='wait-maintainer')return {owner:'You',label:'Ask reviewers about the uncovered E2E',detail:`${r.detail} A Repair on this head found no change or test it can run to cover it: ${tried.reason} Reviewers decide it.`,action:'request-review'};
   return {owner:'You',label:`Clear ${who} E2E coverage`,detail:`${r.detail} Repair what its unresolved recommendations ask of this change.`,action:'repair'};}
  // A head CodeRabbit has not reviewed is Repair's to carry: its Goal asks CodeRabbit, waits for the review, and settles
  // each finding until the PR is ready for review.
  if(gate==='coderabbit'&&['stale','pending'].includes(r.rows?.find(x=>x.id==='coderabbit')?.state))return {owner:'You',label:'Ask CodeRabbit to review',detail:`${why} Its automatic reviews are off or paused on this PR, so it reviews a new head only when asked. Repair asks it, waits for its review, then settles each finding until the PR is ready for review.`,action:'repair',rabbitAsk:true};
  if(gate==='coderabbit'||gate.startsWith('gate:')){const who=(r.gateName||'review gate').replace(/ after CI$/,''),n=r.blocking;return {owner:'You',label:n!=null?`Fix ${n} ${who} ${n===1?'finding':'findings'}`:`Fix ${who} findings`,detail:r.detail,action:'repair'};}
  if(gate==='signatures')return {owner:'You',label:'Sign the commits',detail:why,action:null};
  if(gate==='human')return {owner:'You',label:'Address requested changes',detail:why,action:'repair'};
  // Setup that failed in every dispatched run is the workflow's, not the PR's: a code repair cannot clear it.
  if(gate==='dispatch'&&r.stale)return {owner:'Maintainer',label:'Rerun selected E2E',detail:`${why} Their last runs were on an earlier head, so this head is not qualified until they are dispatched again on it.`,action:null};
  if(gate==='dispatch')return r.owner==='Maintainer'?{owner:'Maintainer',label:'E2E setup failed',detail:'Its setup failed before its tests started; rerun it or fix the setup.',action:null}
   :{owner:'You',label:'Fix dispatched E2E failures',detail:`${why} Fix the failing tests, push once, then dispatch the affected runs again on the new head.`,action:'repair'};
  // Checks that never reported are not a code failure; reloading shows whether they started.
  if(gate.startsWith('checks:')&&r.rows?.find(x=>x.id===gate)?.state==='missing'){
   const held=pr?.parkedRuns&&pr.parkedRuns.head===pr.headRefOid?pr.parkedRuns.approval||[]:[];
   // Checks that did run and failed come first: the approval only lets the rest start.
   const ran=[...new Set(latestChecks(pr?.statusCheckRollup).filter(c=>['FAILURE','ERROR','TIMED_OUT','CANCELLED'].includes(c.conclusion||c.state||'')).map(c=>c.name||c.context||''))];
   if(held.length&&ran.length)return {owner:'You',label:`${ran.length===1?`${ran[0]} failed`:`${ran.length} checks failed`}`,detail:`${ran.join(', ')} failed on this head. ${held.join(', ')} also wait for a maintainer to approve the workflow runs for this fork.`,action:null};
   return held.length?{owner:'Maintainer',label:'CI awaits approval',detail:`${held.length===1?`${held[0]} waits`:`${held.length} workflows wait`} for a maintainer to approve running them on this fork.`,held,action:null,approval:true}
    :{owner:'CI',label:'CI not started',detail:`${why} on this head. CI may wait on a workflow approval or a rerun; Milo reads it once it starts.`,action:'status'};}
  return null;},
};
export const READINESS_STATION={'ok-to-test':'ci','pull-ref':'push',merge:'push',signatures:'commit',findings:'queue',coderabbit:'rabbit',human:'queue',promotion:'ci',dispatch:'e2e',protection:'queue'};

// An unrecognized readiness row is not an Advisor finding. Only actual review
// gates belong there; authorization, people and repository rules stay at Approval.
export function readinessStation(row){
 if(row.id==='checks:images')return 'images';
 if(row.id==='promotion')return 'ready';
 if(row.kind==='checks'||row.id==='ok-to-test')return 'ci';
 if(row.id==='signatures')return 'commit';
 if(['merge','pull-ref','push-hooks'].includes(row.id))return 'push';
 if(row.id==='dispatch')return 'e2e';
 if(row.kind==='local')return 'local';
 if(row.id==='coderabbit')return 'rabbit';
 if(row.kind==='gate')return 'review';
 return 'queue';
}

// Positive evidence, scoped to this PR/head, owns optional station visibility.
// A saved run's trouble label and a different project's stations are not evidence.
export function stationApplies(pr,station,{project={},rows}={}){
 const current=rows||(pr.readiness&&pr.readiness.head===pr.headRefOid?pr.readiness.rows||[]:[]);
 const has=test=>current.some(r=>r.applicability!=='n/a'&&r.state!=='n/a'&&test(r));
 const ev=pr.evidence?.head===pr.headRefOid?pr.evidence:null;
 if(station==='review')return has(r=>r.kind==='gate')||Boolean(ev?.expected?.length||ev?.linked?.length);
 if(station==='rabbit')return has(r=>r.id==='coderabbit'||r.id==='findings'&&r.tally?.rabbit>0)||
  Boolean(pr.headRefOid&&pr.readinessFacts?.head===pr.headRefOid&&pr.readinessFacts.coderabbitConfig)||
  (pr.statusCheckRollup||[]).some(c=>/coderabbit/i.test(c.name||c.context||''))||
  (pr.reviews||[]).some(r=>rabbitName(r.author?.login));
 if(station==='images')return project?.images!==false&&has(r=>r.id==='checks:images'&&r.state!=='skipped'&&
  (['pending','running','needs-assessment'].includes(r.state)||!pr.statusCheckRollup?.length||pr.statusCheckRollup.some(c=>hostedStation(c)==='images')));
 if(station==='e2e')return Boolean(project?.e2e)||has(r=>r.id==='dispatch')||Boolean(ev?.dispatched?.length)||
  (pr.statusCheckRollup||[]).some(c=>hostedStation(c)==='e2e');
 if(station==='ci')return has(r=>r.kind==='checks'||r.id==='ok-to-test'||r.id==='promotion')||Boolean(pr.statusCheckRollup?.length||ev?.workflows?.length);
 return true;
}
// A blocker that CI cannot change (an open review thread, a stale pull ref, unsigned commits) stays current for the whole head;
// everything else is current only while CI, review and mergeability are as they were when it was read.
const HEAD_BLOCKERS=new Set(['findings','pull-ref','signatures','coderabbit']);
export function currentReadiness(pr){
 const r=pr?.readiness;
 if(!r||r.head!==pr.headRefOid)return null;
 if(r.key===keyNow(pr,r.key))return r;
 return r.state==='blocked'&&!hasConflict(pr)&&(HEAD_BLOCKERS.has(r.gate)||String(r.gate||'').startsWith('gate:'))?r:null;
}

// Recommendations describe the next owner of work, never imply merge authorization.
export function nextAction(pr,{agent:useAgent=true,execution=true}={}){
 if(execution){const step=executionStep(pr);if(step)return step;}
 const {ci,codeRabbit}=prSignals(pr);
 if(pr.state!=='OPEN')return {owner:'None',label:landed(pr)?'Merged':'Closed',detail:'No open repair work.',action:null};
 if(pr.error)return {owner:'Unknown',label:'Refresh status',detail:'Latest PR evidence could not be loaded.',action:'status'};
 if(['disk','storage'].includes(pr.executionHold?.kind)&&pr.executionHold.head===pr.headRefOid)return {owner:'Milo',label:pr.executionHold.kind==='disk'?'Repair waiting for disk space':'Repair waiting for project storage',detail:pr.executionHold.reason,action:null};
 // The agent's step is keyed to mergeable state too, so it already accounts for a conflict (for example one resolved locally, not pushed).
 if(ci.expiredApproval&&maintainerApprovalRequired(pr)?.kind==='ci-expired')
  return {owner:'Maintainer',label:'Restart CI',detail:expiredDetail,action:null};
 const agent0=useAgent&&currentAgentNext(pr);
 // A verdict to wait while GitHub reports a conflict missed it; only a local resolution, a repair retry, or a close
 // (a superseded PR conflicts with the change that replaced it) still applies.
 // Waiting for review is only true of a PR reviewers can take: a draft or a failing check makes it stale, for example a
 // verdict given while CI was still running that then failed.
 const stale=agent0?.next==='wait-review'&&(pr.isDraft||ci.failed>0);
 const agent=agent0&&!stale&&(!hasConflict(pr)||agent0.outcome==='local'||['retry-repair','close'].includes(agent0.next))?agent0:null,step=agent&&AGENT_STEPS[agent.next];
 // The readiness checklist reads GitHub live, so when it is newer than the agent's verdict it decides the step.
 // A waiting or ready step never hides a failed check; the status column reports the failure, so the step names it too.
 // Nor a pending CI approval, and a handoff to review does not outrank an approval already recorded.
 const ready=currentReadiness(pr),overruled=ready&&ready.state!=='blocked'&&(ci.failed||ci.approvalRequired||ready.state==='handoff'&&(pr.reviewDecision==='APPROVED'||!handoffClear(pr,ci)));
 const readyStep=ready&&!overruled&&READINESS_STEPS[ready.state]?.(ready,pr);
 // A current agent verdict already weighed the blocking gates it saw, so a blocked readiness read does not replace it.
 // A crashed gate run or missing E2E coverage is read straight from the gate, so it names the step more exactly than a verdict.
 // A dispatched E2E that finished after the verdict, such as the rerun the agent asked for, is a result it has not seen.
 const e2eSince=ready?.gate==='dispatch'&&agent&&(pr.evidence?.head===pr.headRefOid?pr.evidence.dispatched||[]:[]).some(w=>!w.earlier&&w.status==='completed'&&Date.parse(w.updatedAt)>Date.parse(agent.at||0));
 // A verdict that it is ready for reviewers is wrong once a newer read finds something on this head still to fix.
 // A newer readiness pass that finds a station Repair can fix outranks the last round's handoff to review or to a maintainer.
 const contradicted=ready?.state==='blocked'&&readyStep?.owner==='You'&&(agent?.next==='wait-review'||agent?.next==='wait-maintainer'&&readyStep.action==='repair')&&Date.parse(ready.at)>Date.parse(agent.at||0);
 if(readyStep&&(!step||contradicted||ready.incomplete||ready.coverage||e2eSince||ready.state!=='blocked'&&Date.parse(ready.at)>Date.parse(agent.at||0)))return {...readyStep,fromReadiness:true,...(e2eSince&&agent.outcome==='upstream'&&!readyStep.dependsOn?{detail:`${readyStep.detail} The last round called these failures upstream: ${agent.reason}`}:{})};
 const parent=pr.parent;
 if(step&&parent&&['local','upstream'].includes(agent.outcome)&&['comment','wait-maintainer','wait-upstream'].includes(agent.next))
  return {owner:'Upstream',label:`Waiting on parent #${parent.number}`,detail:`${agent.reason||'The last run stopped before publishing.'} This PR is stacked on #${parent.number}${parent.author?` by @${parent.author}`:''}, so it lands after that PR. Once #${parent.number} merges into ${parent.base||'the default branch'}, Goal can integrate it and push.`,action:null,fromRun:agent.runId,judgedAt:agent.at};
 if(step)return {...step(agent,pr),fromRun:agent.runId,judgedAt:agent.at};
 if(hasConflict(pr))return {owner:'You',label:'Repair conflicts',detail:'Resolve branch conflicts, then rerun checks.',action:'repair'};
 const review=reviewDisposition(pr);
 if(ci.awaitingOkToTest)return {owner:'Maintainer',label:'Waiting for /ok-to-test',detail:'No tests have started. Prow runs them only after a project member comments /ok-to-test.',action:null};
 if(ci.approvalRequired&&!ci.failed)return {owner:'Maintainer',label:'Approve CI workflows',detail:'Current-head workflows need approval before checks can run. Required review may still be pending.',action:null};
 if(ci.failed&&labelOnlyFailure(pr))return {owner:'Maintainer',label:'Add required labels',detail:'Only the label check is failing. Labels need triage access, so a code repair cannot fix it. Ask a maintainer to add the required labels, or add them yourself if you have triage access.',action:null};
 if(ci.failed&&ci.linkedFailed?.length===ci.failed){const names=[...new Set(ci.linkedFailed.map(n=>n.split(/\s+(?:PR\s+)?#\d/)[0]))].join(', ');return {owner:'You',label:'Repair review gate findings',detail:`${names} failed on this head. Its findings must be repaired before the PR is ready for review.`,action:'repair'};}
 if(ci.failed)return {owner:'You',label:'Investigate CI failures',detail:'Repair reproducible failures; some failures may be infrastructure related.',action:'repair'};
 if(review==='actionable')return {owner:'You',label:'Repair review findings',detail:'Review feedback remains actionable.',action:'repair'};
 // Reload only re-reads GitHub, so it cannot settle this; a Repair checks each finding on the current head and records it.
 if(review==='unknown')return {owner:'You',label:'Check fixes against the review',detail:'A reviewer requested changes on an earlier commit. Newer commits were pushed, but nothing confirms they address each finding. Repair checks every finding on the current head and fixes what remains.',action:'repair'};
 if(codeRabbit.reviewCurrent&&codeRabbit.reviewLabel==='Changes requested')return {owner:'You',label:'Address CodeRabbit feedback',detail:'Review current findings and repair actionable issues.',action:'repair'};
 if(review==='addressed')return {owner:'Maintainer',label:'Fixes pushed; awaiting maintainer re-review',detail:`${pr.repairPush?.head===pr.headRefOid&&pr.evidence?.reviewRepair?.state!=='addressed'?`Milo ${pr.repairPush.action==='goal'?'Goal':'Repair'} pushed this head ${String(pr.headRefOid).slice(0,7)} to answer the requested changes.`:'Repairs are verified for this head.'} GitHub’s changes-requested review remains in effect until the reviewer looks again.`,action:null};
 if(ci.pending)return {owner:'CI',label:'Wait for checks',detail:pr.isDraft?'Checks are still running on this draft. Decide on draft exit once they finish.':'Checks are still running.',action:null};
 if(pr.isDraft&&pr.draftExitAuto)return draftExit('Every check is green on this draft.');
 if(pr.isDraft)return {owner:'You',label:'Mark ready for review',detail:'Milo leaves drafts as drafts unless you allow it in Repair. When the latest report shows no remaining work, click Ready for review on GitHub. Some projects start CI and reviewer assignment only after that.',action:null};
 if(pr.reviewDecision==='REVIEW_REQUIRED'||pr.reviewRequests?.length)return {owner:'Reviewer / maintainer',label:'Await required review',detail:'No repair is implied by this review status. Check existing comments for unresolved feedback.',action:null};
 if(pr.reviewDecision==='APPROVED')return {owner:'Maintainer',label:'Approved, awaits merge',detail:'Approval is recorded; a maintainer merges it once required checks and repository gates pass.',action:'status'};
 return {owner:'Unknown',label:'Read comments and checks',detail:'Review comments and checks before deciding what needs repair.',action:'status'};
}

export function reviewActivity(pr){
 const latest=new Map();
 for(const review of [...(pr.reviews||[])].sort((a,b)=>String(a.submittedAt||'').localeCompare(String(b.submittedAt||'')))){
  if(['APPROVED','CHANGES_REQUESTED','DISMISSED'].includes(review.state))latest.set(review.author?.login||review.id,review);
 }
 return [...latest.values()].filter(r=>r.state!=='DISMISSED').map(r=>({state:r.state,login:r.author?.login||'Unknown reviewer',at:r.submittedAt,url:r.url,current:Boolean(pr.headRefOid&&r.commit?.oid===pr.headRefOid),earlier:Boolean(r.commit?.oid&&r.commit.oid!==pr.headRefOid),bot:r.author?.__typename==='Bot'||r.author?.type==='Bot'||/\[bot\]$/.test(r.author?.login||'')||rabbitName(r.author?.login)}));
}
// Where a PR's open problem sits on the journey: a conflict on the PR, red CI, or review feedback.
export function journeyTrouble(pr){
 if(hasConflict(pr))return 'push';
 // A failed review gate after CI (the PR Advisor) is counted with the checks, but its trouble is at the Advisor, not CI.
 const ci=prSignals(pr).ci,checksFailed=ci.failed-(ci.gates?.failed||0);
 if(currentReadiness(pr)?.state==='blocked'&&['dispatch','coderabbit'].includes(currentReadiness(pr).gate))return READINESS_STATION[currentReadiness(pr).gate];
 // Open threads that are all CodeRabbit's are its findings, so the problem sits at CodeRabbit rather than Review.
 const threads=(pr.readiness?.rows||[]).find(r=>r.id==='findings')?.tally;
 if(currentReadiness(pr)?.state==='blocked'&&currentReadiness(pr).gate==='findings'&&threads?.rabbit&&!threads.others&&!checksFailed)return 'rabbit';
 // Open threads from people are review conversations, which the merge rules gate at Approval, not Advisor findings.
 if(currentReadiness(pr)?.state==='blocked'&&currentReadiness(pr).gate==='findings'&&!checksFailed)return 'queue';
 if(checksFailed)return 'ci';
 if(ci.gates?.failed||stationApplies(pr,'review')&&(pr.readiness?.rows||[]).some(r=>r.kind==='gate'&&['failed','blocked','missing','stale','running','pending'].includes(r.state)))return 'review';
 if(reviewDisposition(pr)!=='none'||pr.reviewDecision==='CHANGES_REQUESTED')return 'queue';
 return pr.isDraft?'push':'change';
}
export const PR_WORKFLOW=[
 ['queued','Queued','muted'],['building','Building','purple'],['repairing','Repairing','purple'],['testing','Testing','purple'],
 ['checks','Checks running','purple'],['approval','Maintainer Approval Required','amber'],
 ['ready','Ready for review','green'],['merged','Merged','green'],['paused','Paused','muted'],['closed','Closed','muted'],
];

// Approval is an evidenced external boundary, never a generic model hand-back.
// Independent code, conflict and review work must be settled before parking here.
export function unpublishedRepair(pr){
 const a=pr.agentNext;
 return !!(a&&a.head===pr.headRefOid&&a.outcome==='local'&&a.owner==='you'&&
  !['wait-upstream','wait-maintainer'].includes(a.next)&&/^[a-f0-9]{40}$/.test(a.localCommit)&&a.localCommit!==pr.headRefOid);
}
// A handoff from branch protection alone is insufficient. CI and the
// approval gate can change independently on the same published commit.
export function handoffClear(pr,ci=prSignals(pr).ci){
 return pr.state==='OPEN'&&!!pr.headRefOid&&!pr.isDraft&&!pr.error&&!pr.checksIncomplete&&
  !(pr.readiness?.state==='handoff'&&pr.readiness.key&&!currentReadiness(pr))&&
  !(pr.evidence?.head===pr.headRefOid&&pr.evidence?.ciError)&&
  !hasConflict(pr)&&!unpublishedRepair(pr)&&!ci.failed&&!ci.pending&&
  !ci.approvalRequired&&!ci.reviewApprovalRequired&&!ci.awaitingOkToTest&&!approvalHeld(pr)&&
  !['actionable','unknown'].includes(reviewDisposition(pr));
}
export function maintainerApprovalRequired(pr){
 if(pr.state!=='OPEN'||hasConflict(pr))return null;
 const ci=prSignals(pr).ci,rows=pr.readiness&&pr.readiness.head===pr.headRefOid?pr.readiness.rows||[]:[],held=approvalHeld(pr)||ci.expiredApproval;
 const vetting=rows.find(r=>r.id==='ok-to-test'&&r.state==='blocked');
 const rerun=pr.execution?.blocker==='rerun-denied'&&currentExecution(pr);
 if(unpublishedRepair(pr)&&currentExecution(pr)?.blocker!=='publication-authority')return null;
 if((rerun?.state==='external'&&rerun.owner==='maintainer'||rerun?.action==='refresh')&&rerun.blocker==='rerun-denied')
  return {owner:'Maintainer',detail:rerun.reason,evidence:rerun.evidence||pr.url,kind:'rerun-denied'};
 // A review on an older commit does not itself identify a change to make.
 // Never let an approval wait hide a current finding or maintainer question.
 if(ci.failed||unansweredPeople(pr).length||['actionable','unknown'].includes(reviewDisposition(pr))||rows.some(r=>
  !((held||vetting)&&r.kind==='review-tool'&&r.state==='stale')&&
  !['human','protection','promotion','ok-to-test'].includes(r.id)&&r.kind!=='authorization'&&
  !((held||ci.awaitingOkToTest||vetting)&&r.kind==='checks'&&['missing','blocked'].includes(r.state))&&['failed','blocked','missing','stale'].includes(r.state)))return null;
 const denial=pr.draftExitTried;
 if(pr.isDraft&&denial?.head===pr.headRefOid&&denial.permissionDenied)
  return {owner:'Maintainer',detail:denial.reason||denial.detail,evidence:pr.url,kind:'draft-promotion'};
 if(ci.expiredApproval)return {owner:'Maintainer',detail:expiredDetail,evidence:pr.url,kind:'ci-expired'};
 if(ci.approvalRequired||ci.awaitingOkToTest||approvalHeld(pr))
  return {owner:'Maintainer',detail:ci.awaitingOkToTest?'A project member must approve CI with /ok-to-test.':ci.deploymentApproval?.length&&!approvalHeld(pr)?`A project member must approve the protected deployment for ${ci.deploymentApproval.join(', ')} before CI can run.`:'A maintainer must approve the CI workflows before they can run.',evidence:pr.url,kind:'ci-approval'};
 // Vetted runners (NVIDIA's /ok to test <sha>) report the same boundary as a readiness row.
 if(vetting)return {owner:'Maintainer',detail:vetting.reason||'A project member must approve CI for this commit.',evidence:pr.url,kind:'ci-approval'};
 if(ci.reviewApprovalRequired)return {owner:'Maintainer',detail:'A code owner must approve this PR.',evidence:pr.url,kind:'review-approval'};
 const e=currentExecution(pr);
 if(e?.state==='external'&&e.owner==='maintainer')return {owner:'Maintainer',detail:e.reason,evidence:e.evidence||pr.url,kind:'permission'};
 return null;
}

// One presentation of the PR workflow, shared by every page and the native bridge.
// Execution, failed checks and recovery reasons remain separate from this label.
export function prWorkflowStatus(pr,{run=null,entry=null,paused=false}={}){
 const execution=currentExecution(pr),ready=currentReadiness(pr),ci=prSignals(pr).ci;
 const make=(key,detail='',owner='Milo')=>{const [,label,tone]=PR_WORKFLOW.find(x=>x[0]===key);return {key,label,tone,detail,owner};};
 if(landed(pr))return make('merged','GitHub confirms this change landed.','None');
 if(pr.state==='CLOSED')return make('closed','Closed without merging.','None');
 const live=run?.status==='running',approval=maintainerApprovalRequired(pr);
 if(live&&run.intent==='testing-proof')return make('testing',run.phase||'Updating before and after evidence.');
 if(live&&run.kind!=='nudge'){
  if(run.goal?.state==='waiting'&&run.agentExecuting!==true)return approval?make('approval',approval.detail,approval.owner):make('checks',run.goal.waitingFor||run.phase,'GitHub');
  // A repair owns its PR during checkout, validation and publication too.
  // A provider retry has released the worker and is still queued.
  const preparing=run.agentExecuting===false&&(!run.agentStartedAt||/Starting|Preparing|Checkout/i.test(run.phase||''));
  if((run.agentExecuting===false&&run.providerRetryAt)||(preparing&&!['goal','repair','autopilot','chain','fix'].includes(run.action)))return make('queued',run.phase||'Preparing the worker.');
  const first=run.issueTask==='implement'&&Date.parse(pr.createdAt)>=Date.parse(run.startedAt)&&
   !run.issueShortlist?.issues?.some(i=>i.pr?.number===pr.number&&i.pr.action==='continued');
  if(run.intent==='testing')return make('testing',run.phase||'Running the before and after test.');
  return make(first?'building':'repairing',run.phase||'Working on this PR.');
 }
 if(execution?.state==='running'&&!live)return make(execution.label==='Testing'?'testing':execution.label==='Repairing'?'repairing':/Starting|Preparing|checking/i.test(execution.reason||execution.label)?'queued':execution.label==='Building'?'building':'repairing',execution.reason);
 if(pr.snooze)return {...make('paused',execution?.reason||'GitHub monitoring continues.'),label:'Snoozed'};
 if(paused||execution?.state==='paused')return make('paused',execution?.reason||entry?.reason||'Work is deliberately paused.');
 if(approval)return make('approval',approval.detail,approval.owner);
 if(execution?.blocker==='repair-loop')return make('paused',execution.reason);
 if(unpublishedRepair(pr))return make('queued',pr.agentNext.reason||'Checking a saved repair before publication.');
 if(entry?.state==='waiting'&&['you','author'].includes(entry.owner))return make('queued',entry.reason,'You');
 if(entry?.state==='held')return make('queued',entry.reason||entry.hold||'Shepherd will retry when this hold clears.');
 if(ready?.state==='handoff'&&handoffClear(pr,ci)&&nextAction(pr,{execution:false}).action!=='repair')return make('ready',ready.detail||'Technical gates pass; human review or merge is next.','Reviewer / maintainer');
 const repair=hasConflict(pr)||ci.failed||['actionable','unknown'].includes(reviewDisposition(pr));
 if(!repair&&(ci.pending||execution?.state==='waiting'||['draft-running','review-running'].includes(ready?.state)))return make('checks',ready?.detail||execution?.reason||'Automated validation is underway.','GitHub');
 return make('queued',pr.error||execution?.reason||entry?.reason||nextAction(pr,{execution:false}).detail||ready?.detail||'Shepherd will continue this PR.');
}
export const currentPRStatus=pr=>prWorkflowStatus(pr);
/* The PR's own state on GitHub, for the PR table's Status column: where the PR stands and how its last checks ended,
   never what Milo is doing with it (queued, paused, repairing). rank orders the column, furthest along first. */
export const PR_STATUS=[['merged','Merged','green',11],['ready','Ready for review','green',10],['approved','Approved','green',9],['approval','Maintainer Approval Required','amber',8],
 ['rereview','Awaiting re-review','amber',7.5],['passed','Checks passed','green',7],['running','Checks running','purple',6],['changes','Changes requested','amber',5],['failed','Checks failed','red',4],
 ['conflict','Merge conflict','red',3],['draft','Draft','muted',2],['none','No checks','muted',1],['closed','Closed','muted',0]];
/* What GitHub shows first wins: a draft is a draft unless a maintainer must act first, and a reviewer's open change
   request blocks the PR on GitHub until that reviewer re-reviews. Once the follow-up on this head is shown to answer it,
   the PR waits on that reviewer, not on a repair. */
export function prStatus(pr){
 const make=(key,detail)=>{const [,label,tone,rank]=PR_STATUS.find(x=>x[0]===key);return {key,label,tone,rank,detail};};
 if(landed(pr))return make('merged','GitHub confirms this change landed.');
 if(pr.state==='CLOSED')return make('closed','Closed without merging.');
 const ci=prSignals(pr).ci,ready=currentReadiness(pr),approval=maintainerApprovalRequired(pr),disposition=reviewDisposition(pr);
 if(pr.isDraft)return approval?make('approval',approval.detail):make('draft','The PR is still a draft.');
 if(hasConflict(pr))return make('conflict','The PR conflicts with its base branch.');
 if(approval?.kind==='rerun-denied')return make('approval',approval.detail);
 if(ci.failed)return make('failed',`${ci.failed} of ${ci.total} checks failed on the current head.`);
 if(pr.reviewDecision==='CHANGES_REQUESTED')return disposition==='addressed'?make('rereview','The follow-up on this head answers the requested changes; that reviewer has not re-reviewed yet.'):
  make('changes',disposition==='actionable'?'Review comments are waiting to be addressed.':'A reviewer requested changes, and nothing yet shows the follow-up answers them.');
 if(disposition==='actionable')return make('changes','Review comments are waiting to be addressed.');
 if((pr.headRefOid&&pr.readiness?.head===pr.headRefOid?pr.readiness.rows||[]:[]).some(r=>r.id==='findings'&&['failed','advisory'].includes(r.state)))return make('changes','Review findings on this head are waiting to be addressed.');
 if(!approval&&unpublishedRepair(pr))return make('changes','A saved repair still needs verification and publication.');
 if(!approval&&ready?.state==='handoff'&&handoffClear(pr,ci)&&nextAction(pr,{execution:false}).action!=='repair')return make('ready',ready.detail||'Every gate passed on this head. Human review is next.');
 if(approval)return make('approval',approval.detail);
 if(ci.awaitingOkToTest)return make('approval','A project member must approve CI with /ok-to-test.');
 if(ci.approvalRequired&&!ci.expiredApproval)return make('approval','A maintainer must approve the CI workflows before they can run.');
 if(pr.reviewDecision==='APPROVED'&&!ci.pending)return make('approved',ci.passed?`Approved, and all ${ci.passed} checks passed on the current head.`:'Approved; no checks ran on the current head.');
 if(ci.pending)return make('running',`${ci.pending} of ${ci.total} checks still running on the current head.`);
 if(ci.passed)return make('passed',ready?.detail||`All ${ci.passed} checks passed on the current head; readiness is not green yet.`);
 if(ci.notStarted)return make('none',`${ci.notStarted} workflow run${ci.notStarted===1?'':'s'} on the current head never started (GitHub ends runs nobody approves after 30 days), so no checks ran.`);
 return make('none','No checks have reported on the current head.');
}
export function projectChecks(pr){
 const evidence=pr.evidence?.head===pr.headRefOid?pr.evidence:null;
 const workflows=[...(evidence?.workflows||[]),...(evidence?.linked||[])].map(w=>({name:w.name,status:evidence.workflows?.includes(w)&&expiredApproval(pr,w)?'expired':w.status==='completed'?w.conclusion:w.status,url:w.url,at:w.updatedAt||w.startedAt}));
 const checks=latestChecks(pr.statusCheckRollup).filter(c=>!rabbitName(c.name||c.context)&&!rabbitName(c.app?.slug)).map(c=>({name:c.name||c.context||'Check',status:c.conclusion||c.state||c.status||'Unknown',url:c.detailsUrl||c.targetUrl,at:c.completedAt||c.startedAt}));
 return [...workflows,...checks.filter(c=>!workflows.some(w=>w.name===c.name))];
}

/* A watched PR belongs to an agent working outside Milo. Milo only reports its checks on the current head, from
   GitHub's check list: the same counts the CI badge shows, plus which checks are still running or failed. */
export function watchReport(pr){
 const {ci}=prSignals(pr),own=latestChecks(pr.statusCheckRollup).filter(c=>!isRabbit(c));
 const named=test=>own.filter(test).map(c=>({name:c.name||c.context||'Check',url:c.detailsUrl||c.targetUrl||`${pr.url}/checks`}));
 const evidence=pr.headRefOid&&pr.evidence?.head===pr.headRefOid&&!pr.evidence.ciError?pr.evidence:null;
 const gate=(test)=>(evidence?.linked||[]).filter(test).map(w=>({name:/^Advisor\b/.test(w.name||'')?'PR Review Advisor':String(w.name||'Gate').replace(/ PR #\d+ head .*$/,''),url:w.url||`${pr.url}/checks`}));
 // Dispatched E2E is not in the checks list, so a green list alone would read as all clear.
 const runs=(evidence?.dispatched||[]).filter(w=>!w.earlier),e2e=test=>runs.filter(test).map(w=>({name:/\bE2E\b/i.test(w.label||'')?w.label:`E2E: ${w.label||w.name}`,url:w.url||`${pr.url}/checks`}));
 // A run still going with jobs already failed has failed; the rest of it cannot make it pass.
 const e2eBad=w=>w.status==='completed'?['failure','timed_out','cancelled','startup_failure'].includes(w.conclusion):w.jobs?.failed>0;
 const e2eFailed=e2e(e2eBad),e2eRunning=e2e(w=>w.status!=='completed'&&!e2eBad(w));
 const failing=[...named(c=>FAILED.includes(c.conclusion||c.state)&&(c.conclusion||c.state)!=='ACTION_REQUIRED'),...gate(w=>['failure','timed_out','cancelled','startup_failure'].includes(w.conclusion)),...e2eFailed];
 const running=[...named(c=>!FAILED.includes(c.conclusion||c.state)&&(c.status&&c.status!=='COMPLETED'||['PENDING','EXPECTED'].includes(c.conclusion||c.state))),...gate(w=>w.status!=='completed'),...e2eRunning];
 const counted=ci.total-ci.skipped;
 // A conflict with the base blocks the PR whatever its checks say, so it leads, and passing counts are left out.
 const conflict=hasConflict(pr)?`Conflicts with ${pr.baseRefName||'base'}`:'';
 const e2eNote=e2eFailed.length?`${e2eFailed.length} E2E ${e2eFailed.length===1?'run':'runs'} failed`:e2eRunning.length?`${e2eRunning.length} E2E ${e2eRunning.length===1?'run':'runs'} running`:'';
 const label=conflict?[conflict,ci.failed?`CI: ${ci.failed} failed`:ci.pending&&`${ci.pending} running`].filter(Boolean).join(' · ')
  :e2eNote&&!ci.failed&&!ci.pending&&ci.total&&!ci.approvalRequired?`${e2eNote} · ${ci.passed}/${counted} checks passed`
  :ci.expiredApproval&&!ci.failed?'CI approval expired'
  :!ci.total?'No checks reported yet'
  :ci.approvalRequired?`CI needs approval · ${ci.passed}/${counted} passed`
  :ci.failed?`CI: ${ci.failed} failed`
  :ci.pending?`${ci.passed}/${counted} passed · ${ci.pending} running`
  :ci.label==='Passed'?(pr.checksIncomplete?`${ci.passed} checks passed · list incomplete`:`All ${ci.passed} checks passed`):`Checks ${ci.label.toLowerCase()}`;
 // "Nothing is running" is only said when every source for this head was read.
 const unknown=!evidence||pr.evidence?.dispatchError||pr.checksIncomplete;
 const list=(xs,max=4)=>xs.slice(0,max).map(x=>x.name).join(', ')+(xs.length>max?` and ${xs.length-max} more`:'');
 // Earlier-head runs count from the last batch dispatched before this head, the same rule as the readiness table.
 const earlier=(evidence?.dispatched||[]).filter(w=>w.earlier),lastOld=Math.max(0,...earlier.map(w=>Date.parse(w.startedAt)||0));
 const fresh=new Set(runs.map(w=>w.label||w.name)),old=[...new Set(earlier.filter(w=>(Date.parse(w.startedAt)||0)>=lastOld-864e5&&!fresh.has(w.label||w.name)).map(w=>w.label||w.name))].map(name=>({name}));
 const detail=[failing.length&&`Failing: ${list(failing)}.`,running.length&&`Running: ${list(running)}.`,old.length&&`Not rerun on this head: ${list(old)}.`,!failing.length&&!running.length&&ci.total&&!ci.approvalRequired&&(unknown?'Activity unknown: not every run for this head could be read.':'Nothing is running on this head.'),
  pr.watch?.runsOn?`Runs on ${pr.watch.runsOn==='cloud'||pr.watch.runsOn==='local'?pr.watch.runsOn:'another machine'}. Milo there runs its agents; this one only watches.`:'Another agent owns this PR. Milo only watches it.'].filter(Boolean).join(' ');
 // Live's caption only adds what the ticket's label does not say: the label already counts failing and running checks.
 const rows=pr.headRefOid&&pr.readiness?.head===pr.headRefOid?pr.readiness.rows||[]:[],merge=rows.find(r=>['merge','pull-ref'].includes(r.id)&&['failed','stale','blocked'].includes(r.state));
 const short=[hasConflict(pr)||merge?.id==='merge'?'Merge conflict with base':merge?'Stale pull ref':'',old.length&&!running.length&&`${old.length} selected E2E not rerun`,!failing.length&&!running.length&&ci.total&&unknown&&'activity unknown'].filter(Boolean);
 return {owner:'Agent',watching:true,label,detail,short:short.length?short.join(' · ').replace(/^./,c=>c.toUpperCase())+'.':'',action:null,tone:ci.failed||e2eFailed.length?'red':ci.pending||ci.approvalRequired||e2eRunning.length?'purple':ci.label==='Passed'?'green':'muted',failing,running,ci};
}

/* The open-PR list in four sections, by who acts next: what needs you, what is in motion (a Milo run or CI), what an
   agent outside Milo owns (watched, never acted on), and what waits on someone else. A wait that has gone quiet long
   enough to ask about moves up to Needs you. */
export const PR_GROUPS=[['you','Needs you'],['motion','In motion'],['watching','Watching'],['waiting','Waiting on others']];
/* What the Pull requests page can start for a PR from its next step: the close the latest run recommended, a Repair or
   Goal for a fix that is yours, or else the comment Milo suggests asking a maintainer or reviewer to act. Null when
   nothing applies, the PR is watched, or an agent is already on it. */
export function bulkStep(pr,next=nextAction(pr)){
 if(pr?.state!=='OPEN'||pr.watch||pr.snooze||next?.running)return null;
 const ask=maintainerAsk(pr);
 if(ask?.close)return {kind:'close',ask};
 if(next?.action==='repair'&&(next.owner==='You'||next.fromRun))return {kind:'fix'};
 if(ask)return {kind:'ask',ask};
 // Any other open PR can still be repaired on request; only one with work already running is left alone.
 return {kind:'fix'};
}
/* A PR that has gone quiet: open at least QUIET_DAYS, and in that time no comment or review from anyone but its author,
   people or bots alike. Until GitHub reports when it was opened, the earliest comment or review stands in for that date;
   with neither, and with comments and reviews not yet loaded, it never counts as quiet. An approval or a change request
   stays with you, so those never count either. */
export const QUIET_DAYS=30;
export const BOT=/\[bot\]$|-bot$|mergebot$|-ci$|-yetus$|-prow$|-robot$|-connector$|^svc|^github-|(?:code|pr)-?review|^codeant-|^(claude|clawsweeper|copilot|copy-pr-bot|coderabbitai|pytorchbot|github-actions|codecov|netlify|vercel|sonarcloud|sonarqubecloud|dependabot|renovate|mergify|linux-foundation-easycla|claassistant|cla-bot|k8s-ci-robot|k8s-triage-robot|greptile-apps|socket-security)$/i;
const isMe=(pr,a)=>String(a?.login||'').toLowerCase()===String(pr?.author?.login||'').toLowerCase();
const at=x=>Date.parse(x?.createdAt||x?.submittedAt||'');
export function humanReplies(pr){return [...(pr?.comments||[]),...(pr?.reviews||[])].filter(x=>Boolean(x.author?.login)&&!x.author.is_bot&&!BOT.test(x.author.login)&&!isMe(pr,x.author));}
export function unanswered(pr,now=Date.now()){
 if(pr?.state!=='OPEN'||!Array.isArray(pr.comments)||!Array.isArray(pr.reviews))return false;
 if(['APPROVED','CHANGES_REQUESTED'].includes(pr.reviewDecision))return false;
 const all=[...pr.comments,...pr.reviews],dated=all.map(at).filter(Number.isFinite);
 const opened=Date.parse(pr.createdAt||'')||(dated.length?Math.min(...dated):NaN),since=now-QUIET_DAYS*864e5;
 if(!Number.isFinite(opened)||opened>since)return false;
 return !all.some(x=>!isMe(pr,x.author)&&!(at(x)<=since));
}
/* One line of what the author put into a PR, for a closing comment, from GitHub facts only: when it opened (or, without
   that date, its first activity), the author's rebases and updates as their own comments record them, the change size,
   commits, green checks on the latest commit, and the issues it fixes. Facts GitHub does not report are left out. */
const day=t=>new Date(t).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'});
export function effortSummary(pr){
 const mine=(pr?.comments||[]).filter(c=>isMe(pr,c.author)),dated=[...(pr?.comments||[]),...(pr?.reviews||[])].map(at).filter(Number.isFinite);
 const opened=Date.parse(pr?.createdAt||''),parts=[];
 if(Number.isFinite(opened))parts.push(`open since ${day(opened)}`);else if(dated.length)parts.push(`active since ${day(Math.min(...dated))}`);
 const rebases=mine.filter(c=>/\brebas/i.test(c.body||'')).length;
 if(rebases)parts.push(`rebased ${rebases===1?'once':`${rebases} times`}`);
 if(mine.length)parts.push(`${mine.length} update${mine.length===1?'':'s'} posted`);
 const commits=pr?.recentCommits?.total;
 if(commits)parts.push(`${commits} commit${commits===1?'':'s'}`);
 if(Number.isFinite(pr?.additions)&&Number.isFinite(pr?.deletions)&&pr?.changedFiles)parts.push(`+${pr.additions} −${pr.deletions} across ${pr.changedFiles} file${pr.changedFiles===1?'':'s'}`);
 if(prSignals(pr).ci.label==='Passed')parts.push('checks green on the latest commit');
 const issues=linkedIssues(pr),fixes=issues.filter(i=>i.kind==='closes').map(i=>`#${i.number}`),toward=issues.filter(i=>i.kind==='advances').map(i=>`#${i.number}`);
 if(fixes.length)parts.push(`fixes ${fixes.join(', ')}`);
 if(toward.length)parts.push(`advances ${toward.join(', ')}`);
 return parts.length?`Effort: ${parts.join(', ')}.`:'';
}
/* The issues a PR is for. GitHub links them only for a PR into the default branch, so a PR into another branch (a
   release or next-version line) lists none however its description names them. Then the description is read: an issue
   after a closing word (Fixes, Closes, Resolves) is one it closes, and one after a linking phrase (Advances, Part of,
   slice of, Related to, Refs) is one it works toward and leaves open. Only this repository's issues count; a #number
   GitHub resolves to a pull request (refPRs, read with the PR) is not an issue. */
const ISSUE_REF=String.raw`(?:#|https:\/\/github\.com\/([\w.-]+\/[\w.-]+)\/issues\/)(\d+)\b`;
const CLOSES=new RegExp(String.raw`\b(?:close[sd]?|fix(?:e[sd])?|resolve[sd]?)\b:?\s+`+ISSUE_REF,'gi');
const ADVANCES=new RegExp(String.raw`\b(?:advances|advancing|part of|(?:slice|portion|piece|part|step) of|related to|relates to|refs?|references|towards?|addresses|follow-?up (?:to|for|of))\b:?\s+(?:the\s+)?`+ISSUE_REF,'gi');
// Read on every render for every PR and issue pair, so each PR's answer is kept until its body or links change.
const linkedMemo=new WeakMap();
export function linkedIssues(pr){
 if(!pr||typeof pr!=='object')return linkedIssuesOf(pr);
 const hit=linkedMemo.get(pr);if(hit&&hit.body===pr.body&&hit.refs===pr.closingIssuesReferences&&hit.prs===pr.refPRs&&hit.repo===pr.repo&&hit.number===pr.number)return hit.out;
 const out=linkedIssuesOf(pr);linkedMemo.set(pr,{body:pr.body,refs:pr.closingIssuesReferences,prs:pr.refPRs,repo:pr.repo,number:pr.number,out});return out;
}
function linkedIssuesOf(pr){
 const linked=(pr?.closingIssuesReferences||[]).filter(i=>i?.number!=null);
 if(linked.length)return linked.map(i=>({...i,kind:'closes'}));
 const body=String(pr?.body||'').replace(/<!--[\s\S]*?-->/g,'').replace(/```[\s\S]*?```/g,''),repo=String(pr?.repo||'').toLowerCase(),out=new Map();
 for(const [re,kind] of [[CLOSES,'closes'],[ADVANCES,'advances']])for(const m of body.matchAll(re)){
  if(m[1]&&m[1].toLowerCase()!==repo)continue;const number=Number(m[2]);if(number===pr.number||out.has(number))continue;
  if(pr.refPRs?.includes(number))continue;
  out.set(number,{number,url:`https://github.com/${pr.repo}/issues/${number}`,kind,fromBody:true});}
 return [...out.values()];
}
// A comment you could post to nudge a maintainer or reviewer leaves the PR with them: only your own step is Needs you.
export function prGroup(next){
 if(next?.watching)return 'watching';
 if(next?.running||next?.owner==='milo')return 'motion';
 if(next?.owner==='You')return 'you';
 if(next?.owner==='CI')return 'motion';
 return 'waiting';
}
const since=pr=>Date.parse(pr.updatedAt||pr.observedAt||'')||0;
// Within Needs you, blocking problems first (failing checks, conflicts, a blocked readiness gate), then ready PRs before
// drafts, then the one idle longest. In motion: running agents before CI, newest first. Waiting: the longest wait first.
export function prGroupOrder(group,a,b){
 if(group==='you'){
  const block=x=>x.pr.readiness?.state==='blocked'||prSignals(x.pr).ci.failed>0||/conflict/i.test(x.next?.label||'')?0:1;
  return block(a)-block(b)||(a.pr.isDraft?1:0)-(b.pr.isDraft?1:0)||since(a.pr)-since(b.pr);
 }
 if(group==='motion')return (b.next?.running?1:0)-(a.next?.running?1:0)||since(b.pr)-since(a.pr);
 if(group==='watching')return a.pr.number-b.pr.number;
 return since(a.pr)-since(b.pr);
}
export function groupPRs(prs,{next}){
 const rows=prs.map(pr=>{const n=next(pr);return {pr,next:n,group:prGroup(n)};});
 return PR_GROUPS.map(([id,label])=>({id,label,rows:rows.filter(r=>r.group===id).sort((a,b)=>prGroupOrder(id,a,b))}));
}

/* A project's pulse from your own PRs there. Stale: nothing open, nothing ever merged, and at least one PR closed
   without merging, so every PR you sent ended closed; new issue work skips it. Fire: a merge in the last FIRE_DAYS,
   or a person other than you commented on or reviewed one of your open PRs in that time. */
export const FIRE_DAYS=7;
const same=(a,b)=>String(a||'').toLowerCase()===String(b||'').toLowerCase();
export function projectHealth(project,prs=[],now=Date.now()){
 const mine=prs.filter(pr=>same(pr.repo,project?.repo));
 const open=mine.filter(pr=>pr.state==='OPEN'),closed=mine.filter(pr=>pr.state==='CLOSED'&&!landed(pr));
 const merged=Math.max(project?.mergedCount||0,mine.filter(landed).length);
 const openCount=project?.observedAt&&project.openCount!=null?project.openCount:open.length;
 if(!openCount&&!merged&&closed.length)return {kind:'stale',label:'Stale',detail:`All ${closed.length} of your PRs here were closed without merging. New issue work skips this project.`};
 const since=now-FIRE_DAYS*864e5,recent=t=>Date.parse(t||'')>=since;
 const merges=mine.filter(pr=>landed(pr)&&recent(landedAt(pr))).length;
 const replies=open.flatMap(pr=>humanReplies(pr)).filter(x=>recent(x.createdAt||x.submittedAt)).length;
 if(merges||replies)return {kind:'fire',label:'On fire',detail:[merges&&`${merges} merged`,replies&&`${replies} maintainer ${replies===1?'reply':'replies'} on your open PRs`].filter(Boolean).join(' and ')+` in the last ${FIRE_DAYS} days.`};
 return null;
}
export const isStale=(project,prs,now)=>projectHealth(project,prs,now)?.kind==='stale';


// The repair campaign settles at RFR, a verified maintainer approval stop, or a terminal PR.
export function campaignReady(pr){
 if(!pr)return false;
 if(['MERGED','CLOSED'].includes(pr.state))return true;
 if(pr.state!=='OPEN'||pr.error||pr.checksIncomplete||hasConflict(pr)||pr.mergeable!=='MERGEABLE')return false;
 if(maintainerApprovalRequired(pr))return true;
 if(pr.isDraft)return false;
 const ready=currentReadiness(pr),ci=prSignals(pr).ci;
 return ready?.state==='handoff'&&handoffClear(pr,ci)&&nextAction(pr,{execution:false}).action!=='repair';
}
export function repairCampaignHold(state,project){
 const c=state.settings?.repairCampaign;
 if(!c?.laterProjectIds?.includes(project?.id))return null;
 const pending=c.primaryPRIds.filter(id=>!campaignReady(state.prs?.find(p=>p.id===id)));
 if(!pending.length)return null;
 return {kind:'campaign',label:'Queued after current repairs',message:`Waiting for ${pending.length} earlier PR${pending.length===1?'':'s'} to reach Ready for review or a verified maintainer approval stop.`,pending};
}
export function updateRepairCampaign(state,value){
 if(value===null)return null;
 if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).some(k=>!['primaryPRIds','laterProjectIds'].includes(k)))throw Error('Choose the first repair group and the projects that follow it.');
 const {primaryPRIds:ids,laterProjectIds:projects}=value;
 if(!Array.isArray(ids)||!ids.length||ids.length>100||ids.some(id=>typeof id!=='string'||!state.prs?.some(p=>p.id===id))||new Set(ids).size!==ids.length)throw Error('Choose existing PRs for the first repair group.');
 if(!Array.isArray(projects)||!projects.length||projects.length>20||projects.some(id=>typeof id!=='string'||!state.projects?.some(p=>p.id===id))||new Set(projects).size!==projects.length)throw Error('Choose tracked projects for the later repair group.');
 const later=new Set(projects);
 for(const id of ids){const pr=state.prs.find(p=>p.id===id);if(state.projects.some(p=>later.has(p.id)&&p.repo.toLowerCase()===pr.repo.toLowerCase()))throw Error('A project cannot wait for its own PRs.');}
 return {primaryPRIds:[...ids],laterProjectIds:[...projects],createdAt:new Date().toISOString()};
}

/* The Pull requests table: which PRs a filter keeps, the order a column sorts them in, what each PR cost, and how the
   filters and sort read from and write to the URL. Pure, so the page and the tests share one set of rules. */

export const PR_STATES=['open','merged','unmerged'];
export const PR_ATTENTION=['needs-you','quiet','stuck'];
export const PR_SORT_KEYS=['pr','issue','project','status','station','round','time','updated','test'];
// Text columns read A to Z first; numbers, times and money read biggest or newest first.
export const sortDefaultDir=key=>['pr','issue','project'].includes(key)?1:-1;
export const DEFAULT_PRS_SORT=Object.freeze({key:'updated',dir:-1});

/* Filters and sort from the URL. Anything unknown falls back to the default, so an old or hand-edited link still opens
   a working view. Attention filters describe open PRs only. */
export function readPrView(params){
 const get=k=>params?.get?.(k)??'';
 const state=PR_STATES.includes(get('state'))?get('state'):'open';
 const attention=state==='open'&&PR_ATTENTION.includes(get('show'))?get('show'):'';
 const key=PR_SORT_KEYS.includes(get('sort'))?get('sort'):'';
 const dir=get('dir')==='asc'?1:get('dir')==='desc'?-1:key?sortDefaultDir(key):0;
 return {state,attention,q:get('q').slice(0,200),sort:key?{key,dir}:null};
}
// The opposite of readPrView: only what differs from the default goes in the URL.
export function writePrView(view,params,{defaultSort=DEFAULT_PRS_SORT}={}){
 if(view.state&&view.state!=='open')params.set('state',view.state);
 if(view.state==='open'&&view.attention)params.set('show',view.attention);
 if(view.q)params.set('q',view.q);
 const s=view.sort;
 if(s?.key&&!(defaultSort&&s.key===defaultSort.key&&s.dir===defaultSort.dir)){params.set('sort',s.key);params.set('dir',s.dir>0?'asc':'desc');}
 return params;
}
/* A header click: a new column starts in its natural direction, the same column flips. With clearable, a third click
   returns to the view's own order (null). */
export function nextSort(current,key,{clearable=false}={}){
 if(current?.key!==key)return {key,dir:sortDefaultDir(key)};
 if(clearable&&current.dir!==sortDefaultDir(key))return null;
 return {key,dir:-current.dir};
}
/* Stable: equal keys keep their incoming order. A missing value (null, undefined, NaN) always sorts after the known
   ones, in either direction, so "no cost recorded" never jumps to the top of an ascending sort. */
export function sortItems(items,sort,keyOf){
 if(!sort?.key)return [...items];
 const known=v=>v!=null&&!(typeof v==='number'&&Number.isNaN(v));
 const cmp=(a,b)=>typeof a==='string'||typeof b==='string'?String(a).localeCompare(String(b),undefined,{numeric:true,sensitivity:'base'}):a-b;
 return items.map((item,i)=>({item,i,k:keyOf(item,sort.key)})).sort((a,b)=>{
  const ka=known(a.k),kb=known(b.k);
  if(ka!==kb)return ka?-1:1;
  return (ka?cmp(a.k,b.k)*sort.dir:0)||a.i-b.i;
 }).map(x=>x.item);
}

/* The PRs a view keeps: state first, then the one attention filter, then the search. Predicates come from the page, so
   the rules for needs you, quiet and stuck stay where they are defined. */
export function filterPRs(prs,view,{landed,needsYou,quiet,stuck,text}){
 const byState=view.state==='merged'?prs.filter(landed):view.state==='unmerged'?prs.filter(pr=>pr.state==='CLOSED'&&!landed(pr)):prs.filter(pr=>pr.state==='OPEN');
 const pick={'needs-you':needsYou,quiet,stuck}[view.state==='open'?view.attention:''];
 const kept=pick?byState.filter(pick):byState;
 const q=String(view.q||'').trim().toLowerCase();
 return q?kept.filter(pr=>text(pr).toLowerCase().includes(q)):kept;
}
// The filters in force, each with what clears it, for the one line that lists and clears them.
export function activeFilters(view,{attentionLabel,projectName}={}){
 const out=[];
 if(view.state&&view.state!=='open')out.push({key:'state',label:view.state==='merged'?'Merged':'Closed · not merged'});
 if(view.state==='open'&&view.attention)out.push({key:'attention',label:attentionLabel?.(view.attention)||view.attention});
 if(projectName)out.push({key:'project',label:projectName});
 if(view.q)out.push({key:'q',label:`“${view.q}”`});
 return out;
}

/* ───────── Cost ───────── */

export const costText=n=>n==null||!Number.isFinite(n)?'—':n<1000?`$${n.toFixed(2)}`:`$${Math.round(n).toLocaleString('en-US')}`;
// The PRs a run names; a run over several PRs shares its spend between them.
const runPRIds=run=>new Set([run.prId,...(run.prIds||[]),...(run.prResults||[]).map(r=>r.prId)].filter(Boolean));
const runPRCount=run=>runPRIds(run).size||1;
// A project-wide run covers every open PR in its repository only while it runs; until it names a PR it costs none.
const scopeOnly=run=>run.status==='running'&&!run.issueTask&&!runPRIds(run).size;
// Why a run that reached its agent has no price.
export function unpricedReason(run){
 if(run.status==='running'&&!run.spend?.tokens)return 'running, spend arrives when its first turn ends';
 if(run.spend?.tokens)return 'measured, not priced yet';
 if(run.agent==='cursor')return 'Cursor runs do not report token use';
 if(run.spend?.measured===false)return 'the agent session log is not on this machine';
 return 'no token use recorded';
}
/* What a PR cost across every run that names it, newest run first as the page lists them. Each run's spend is priced
   on the server (spendMeter); a run that never reached its agent cost nothing and is not counted. latest is the newest
   priced run, whose own limit is the budget the next run works under. */
export function prCost(runs){
 let usd=0,priced=0,shared=0;const unpriced=new Map();let latest=null;
 for(const run of runs||[]){
  if(scopeOnly(run))continue;
  const m=run.spendMeter;
  if(m?.usd!=null){const n=runPRCount(run);usd+=m.usd/n;priced++;if(n>1)shared++;
   if(!latest)latest={usd:m.usd,limit:m.limit?.usd??null,stopped:run.goal?.end?.kind==='spend',running:run.status==='running',shared:n>1};continue;}
  if(!run.agentStartedAt&&!run.spend)continue;
  const why=unpricedReason(run);unpriced.set(why,(unpriced.get(why)||0)+1);
 }
 const missing=[...unpriced.values()].reduce((a,b)=>a+b,0);
 return {usd:priced?Math.round(usd*100)/100:null,priced,shared,missing,unpriced:[...unpriced].map(([why,n])=>({why,n})),latest};
}
// The Cost cell: the PR's total, the latest run against its limit, a tone as that run nears it, and why when unknown.
export function costCell(cost,{plural=(n,w)=>`${n} ${w}${n===1?'':'s'}`}={}){
 const gaps=cost.unpriced.map(u=>`${plural(u.n,'run')}: ${u.why}`).join('; ');
 if(cost.usd==null)return {text:'—',sub:'',tone:'muted',sort:null,
  title:cost.missing?`No cost recorded. ${gaps}.`:'No cost recorded: no Milo agent has run on this PR.'};
 const l=cost.latest,f=l?.limit?l.usd/l.limit:0,tone=l?.stopped?'ruby':!l?.limit?'sapphire':f>=0.85?'ruby':f>=0.6?'topaz':'emerald';
 const sub=l?.limit?`last run ${costText(l.usd)} of ${costText(l.limit)}${l.stopped?' · stopped':''}`:'';
 const title=[`${costText(cost.usd)} over ${plural(cost.priced,'priced agent run')}`+(cost.shared?`, ${cost.shared} shared with other PRs and split evenly`:'')+'.',
  l?`Last run${l.running?' (running)':''}: ${costText(l.usd)}${l.limit?` of its ${costText(l.limit)} limit`:', no limit set'}${l.stopped?', stopped at the limit':''}.`:'',
  cost.missing?`Not included, ${gaps}.`:''].filter(Boolean).join(' ');
 return {text:costText(cost.usd)+(cost.missing?'+':''),sub,tone,sort:cost.usd,title};
}
