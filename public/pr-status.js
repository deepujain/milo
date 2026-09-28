const rabbitName=s=>/^coderabbit(?:ai)?(?:\[bot\])?$/i.test(s||'');
export function checkSummary(checks){
 const counts={passed:0,failed:0,pending:0,skipped:0,other:0};
 for(const c of checks){const s=c.conclusion||c.state||'';if(['FAILURE','ERROR','TIMED_OUT','ACTION_REQUIRED','CANCELLED','STARTUP_FAILURE'].includes(s))counts.failed++;else if(c.status&&c.status!=='COMPLETED'||['PENDING','EXPECTED'].includes(s))counts.pending++;else if(s==='SUCCESS')counts.passed++;else if(['SKIPPED','NEUTRAL'].includes(s))counts.skipped++;else counts.other++;}
 const label=!checks.length?'Not reported':counts.failed?'Failed':counts.pending?'Running':counts.other?'Unknown':counts.passed?'Passed':'Skipped';
 return {...counts,total:checks.length,label,tone:counts.failed?'amber':counts.pending?'purple':label==='Passed'?'green':'muted'};
}
export function prSignals(pr){
 const checks=pr.statusCheckRollup||[],rabbit=checks.filter(c=>rabbitName(c.name||c.context)),ci=checkSummary(checks.filter(c=>!rabbitName(c.name||c.context)));
 const check=checkSummary(rabbit),reviews=(pr.reviews||[]).filter(r=>rabbitName(r.author?.login)).sort((a,b)=>String(b.submittedAt||'').localeCompare(String(a.submittedAt||''))),review=reviews[0];
 const current=review?.commit?.oid===pr.headRefOid;
 const reviewLabel=!review?'No review reported':!current?'Review on earlier commit':review.state==='APPROVED'?'Approved':review.state==='CHANGES_REQUESTED'?'Changes requested':review.state==='DISMISSED'?'Review dismissed':'Review posted';
 return {ci,codeRabbit:{...check,label:rabbit.length?`Check ${check.label.toLowerCase()}`:review?reviewLabel:'Not reported',reviewLabel,reviewCurrent:Boolean(current),reviewUrl:review?.url,reviewAt:review?.submittedAt,checkUrl:rabbit[0]?.detailsUrl||rabbit[0]?.targetUrl}};
}
