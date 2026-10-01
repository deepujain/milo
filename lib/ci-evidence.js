import {fetchReviewEvidence} from './review-evidence.js';
export function latestWorkflows(runs, head) {
  const latest = new Map();
  for (const r of [...runs].filter(r=>r.head_sha===head).sort((a,b)=>String(b.run_started_at||b.created_at).localeCompare(String(a.run_started_at||a.created_at)) || b.id-a.id)) {
    const key = `${r.workflow_id}:${r.event}`;
    if (!latest.has(key)) latest.set(key, {id:r.id,name:r.name,status:r.status,conclusion:r.conclusion,attempt:r.run_attempt||1,startedAt:r.run_started_at||r.created_at,updatedAt:r.updated_at,url:`${r.html_url}/attempts/${r.run_attempt||1}`});
  }
  return [...latest.values()];
}
/* Follow-up gates such as a review advisor run as workflow_run on the default branch, so they never appear on the PR head
   or in its check list. Their run name is the only link: it must name this PR and its full head SHA. */
export function linkedWorkflows(runs, pr) {
  const head=pr.headRefOid, num=new RegExp(`#${pr.number}\\b`);
  return latestWorkflows(runs.filter(r=>r.event==='workflow_run'&&r.head_sha!==head&&num.test(r.name||r.display_title||'')&&String(r.name||r.display_title||'').includes(head)).map(r=>({...r,head_sha:head})),head);
}
export async function fetchEvidence(pr, gh) {
  const base=`repos/${pr.repo}`, head=pr.headRefOid;
  const calls=[`${base}/actions/runs?head_sha=${head}&per_page=100`,`${base}/commits/${head}/statuses?per_page=100`,`${base}/commits/${head}/check-runs?filter=latest&per_page=100`];
  const results=await Promise.allSettled(calls.map(path=>gh(['api',path,'--paginate','--slurp']).then(JSON.parse)));
  const pages=i=>results[i].status==='fulfilled'?results[i].value:[];
  const headRuns=pages(0).flatMap(p=>p.workflow_runs||[]).filter(r=>r.head_sha===head),since=headRuns.map(r=>r.created_at).filter(Boolean).sort()[0];
  let linked=[];
  if(since)try{linked=linkedWorkflows(JSON.parse(await gh(['api',`${base}/actions/runs?event=workflow_run&created=>=${since}&per_page=100`])).workflow_runs||[],pr);}catch{}
  const rabbit=/^coderabbit(?:ai)?(?:\[bot\])?$/i;
  const statuses=pages(1).flat().filter(s=>rabbit.test(s.context)).map(s=>({state:s.state,at:s.updated_at||s.created_at,url:s.target_url}));
  const checks=pages(2).flatMap(p=>p.check_runs||[]).filter(c=>rabbit.test(c.name)||rabbit.test(c.app?.slug)).map(c=>({state:c.status==='completed'?c.conclusion:c.status,at:c.completed_at||c.started_at,url:c.details_url}));
  return {reviewRepair:await fetchReviewEvidence(pr,gh),head,observedAt:new Date().toISOString(),workflows:latestWorkflows(pages(0).flatMap(p=>p.workflow_runs||[]),head),linked,ciError:results[0].status==='rejected',rabbit:[...statuses,...checks].sort((a,b)=>String(b.at).localeCompare(String(a.at)))[0]||null,rabbitError:results[1].status==='rejected'||results[2].status==='rejected'};
}
