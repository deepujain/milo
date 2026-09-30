const rabbitName=s=>/^coderabbit(?:ai)?(?:\[bot\])?(?:[\s/:_-].*)?$/i.test(s||'');
export function checkSummary(checks){
 const counts={passed:0,failed:0,pending:0,skipped:0,other:0};
 for(const c of checks){const s=c.conclusion||c.state||'';if(['FAILURE','ERROR','TIMED_OUT','ACTION_REQUIRED','CANCELLED','STARTUP_FAILURE'].includes(s))counts.failed++;else if(c.status&&c.status!=='COMPLETED'||['PENDING','EXPECTED'].includes(s))counts.pending++;else if(s==='SUCCESS')counts.passed++;else if(['SKIPPED','NEUTRAL'].includes(s))counts.skipped++;else counts.other++;}
 const label=!checks.length?'Not reported':counts.failed?'Failed':counts.pending?'Running':counts.other?'Unknown':counts.passed?'Passed':'Skipped';
 return {...counts,total:checks.length,label,tone:counts.failed?'amber':counts.pending?'purple':label==='Passed'?'green':'muted'};
}
export function prSignals(pr){
 const checks=pr.statusCheckRollup||[],rabbit=checks.filter(c=>(rabbitName(c.name||c.context)||rabbitName(c.app?.slug))),ci=checkSummary(checks.filter(c=>!(rabbitName(c.name||c.context)||rabbitName(c.app?.slug))));
 const evidence=pr.evidence?.head===pr.headRefOid?pr.evidence:null;
 if(evidence?.ciError){ci.label='Unavailable';ci.tone='muted';}
 else if(evidence?.workflows?.length){
  const workflows=checkSummary(evidence.workflows.map(w=>({status:w.status.toUpperCase(),conclusion:w.conclusion?.toUpperCase()})));
  Object.assign(ci,workflows);
  if(evidence.workflows.some(w=>w.conclusion==='action_required')){ci.label='Approval required';ci.tone='amber';ci.approvalRequired=true;ci.awaitingApproval=evidence.workflows.filter(w=>w.conclusion==='action_required').length;ci.failed-=ci.awaitingApproval;}
 }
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
 return 'unknown';
}

// Recommendations describe the next owner of work, never imply merge authorization.
export function nextAction(pr){
 const {ci,codeRabbit}=prSignals(pr);
 if(pr.state!=='OPEN')return {owner:'None',label:pr.state==='MERGED'?'Merged':'Closed',detail:'No open repair work.',action:null};
 if(pr.error)return {owner:'Unknown',label:'Refresh status',detail:'Latest PR evidence could not be loaded.',action:'status'};
 if(pr.mergeable==='CONFLICTING')return {owner:'You',label:'Repair conflicts',detail:'Resolve branch conflicts, then rerun checks.',action:'repair'};
 const review=reviewDisposition(pr);
 if(ci.approvalRequired)return {owner:'Maintainer',label:'Approve CI workflows',detail:'Current-head workflows need approval before checks can run. Required review may still be pending.',action:null};
 if(ci.failed)return {owner:'You',label:'Investigate CI failures',detail:'Repair reproducible failures; some failures may be infrastructure related.',action:'repair'};
 if(review==='actionable')return {owner:'You',label:'Repair review findings',detail:'Review feedback remains actionable.',action:'repair'};
 if(review==='unknown')return {owner:'Unknown',label:'Fetch Status',detail:'Earlier changes were requested; current repair needs have not been verified.',action:'status'};
 if(codeRabbit.reviewCurrent&&codeRabbit.reviewLabel==='Changes requested')return {owner:'You',label:'Address CodeRabbit feedback',detail:'Review current findings and repair actionable issues.',action:'repair'};
 if(review==='addressed')return {owner:'Maintainer',label:'Fixes pushed; awaiting maintainer re-review',detail:'Repairs are verified for this head. GitHub’s changes-requested review remains in effect.',action:null};
 if(pr.isDraft)return {owner:'You',label:'Mark ready for review',detail:'Pulsar leaves drafts as drafts unless you allow it in Repair. When the latest report shows no remaining work, click Ready for review on GitHub. Some projects start CI and reviewer assignment only after that.',action:null};
 if(ci.pending)return {owner:'CI',label:'Wait for checks',detail:'Checks are still running.',action:null};
 if(pr.reviewDecision==='REVIEW_REQUIRED'||pr.reviewRequests?.length)return {owner:'Reviewer / maintainer',label:'Await required review',detail:'No repair is implied by this review status. Check existing comments for unresolved feedback.',action:null};
 if(pr.reviewDecision==='APPROVED')return {owner:'Maintainer',label:'Check landing readiness',detail:'Approval is recorded; required checks and repository gates still apply.',action:'status'};
 return {owner:'Unknown',label:'Fetch Status',detail:'Review comments and checks before deciding what needs repair.',action:'status'};
}

export function reviewActivity(pr){
 const latest=new Map();
 for(const review of [...(pr.reviews||[])].sort((a,b)=>String(a.submittedAt||'').localeCompare(String(b.submittedAt||'')))){
  if(['APPROVED','CHANGES_REQUESTED','DISMISSED'].includes(review.state))latest.set(review.author?.login||review.id,review);
 }
 return [...latest.values()].filter(r=>r.state!=='DISMISSED').map(r=>({state:r.state,login:r.author?.login||'Unknown reviewer',at:r.submittedAt,url:r.url,current:Boolean(pr.headRefOid&&r.commit?.oid===pr.headRefOid),earlier:Boolean(r.commit?.oid&&r.commit.oid!==pr.headRefOid),bot:r.author?.__typename==='Bot'||r.author?.type==='Bot'||/\[bot\]$/.test(r.author?.login||'')||rabbitName(r.author?.login)}));
}
export function currentPRStatus(pr){
 if(pr.state==='MERGED')return {label:'Merged',tone:'green'};
 if(pr.state==='CLOSED')return {label:'Closed',tone:'muted'};
 if(pr.isDraft)return {label:'Draft',tone:'muted'};
 if(pr.error)return {label:'Status unavailable',tone:'muted'};
 if(pr.mergeable==='CONFLICTING')return {label:'Conflicts',tone:'amber'};
 const {ci}=prSignals(pr);
 if(ci.approvalRequired)return {label:'Awaiting CI approval',tone:'amber'};
 if(ci.failed)return {label:'Checks failing',tone:'amber'};
 const review=reviewDisposition(pr);
 if(review==='addressed')return {label:'Awaiting re-review',tone:'muted',detail:'Fixes pushed'};
 if(review==='actionable')return {label:'Changes requested',tone:'amber',detail:'Review findings need attention'};
 if(review==='unknown')return {label:'Review needs assessment',tone:'muted',detail:'Earlier requested changes · repair status unverified'};
 if(ci.pending)return {label:'Checks running',tone:'purple'};
 if(pr.reviewDecision==='APPROVED')return {label:'Approved',tone:'green'};
 if(pr.reviewDecision==='REVIEW_REQUIRED'||pr.reviewRequests?.length)return {label:'Awaiting review',tone:'purple'};
 return {label:'Open',tone:'muted'};
}
export function projectChecks(pr){
 const evidence=pr.evidence?.head===pr.headRefOid?pr.evidence:null;
 const workflows=(evidence?.workflows||[]).map(w=>({name:w.name,status:w.status==='completed'?w.conclusion:w.status,url:w.url,at:w.updatedAt||w.startedAt}));
 const checks=(pr.statusCheckRollup||[]).filter(c=>!rabbitName(c.name||c.context)&&!rabbitName(c.app?.slug)).map(c=>({name:c.name||c.context||'Check',status:c.conclusion||c.state||c.status||'Unknown',url:c.detailsUrl||c.targetUrl,at:c.completedAt||c.startedAt}));
 return [...workflows,...checks.filter(c=>!workflows.some(w=>w.name===c.name))];
}
