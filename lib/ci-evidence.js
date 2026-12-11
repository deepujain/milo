// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import {mkdir,mkdtemp,readFile,readdir,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fetchReviewEvidence} from './review-evidence.js';
import {missingSpecialistArtifact} from '../public/live-journey.js';
export const workflowNeedsApproval=r=>r.status==='action_required'||r.conclusion==='action_required';
export const workflowForPR=(r,pr)=>r.head_sha===pr.headRefOid&&(!r.pull_requests?.length||r.pull_requests.some(p=>p.number===pr.number));

export function latestWorkflows(runs, head) {
  const latest = new Map();
  for (const r of [...runs].filter(r=>r.head_sha===head).sort((a,b)=>String(b.run_started_at||b.created_at).localeCompare(String(a.run_started_at||a.created_at)) || b.id-a.id)) {
    const key = `${r.workflow_id}:${r.event}`;
    if (!latest.has(key)) latest.set(key, {id:r.id,name:r.name,workflow:r.path?String(r.path).split('/').pop():'',status:r.status,conclusion:r.conclusion,attempt:r.run_attempt||1,startedAt:r.run_started_at||r.created_at,updatedAt:r.updated_at,url:`${r.html_url}/attempts/${r.run_attempt||1}`});
  }
  return [...latest.values()];
}
/* Follow-up gates such as a review advisor run as workflow_run on the default branch, so they never appear on the PR head
   or in its check list. Their run name is the only link: it must name this PR and its full head SHA. */
export function linkedWorkflows(runs, pr) {
  const head=pr.headRefOid, num=new RegExp(`#${pr.number}\\b`);
  const mine=runs.filter(r=>r.event==='workflow_run'&&r.head_sha!==head&&num.test(r.name||r.display_title||'')&&String(r.name||r.display_title||'').includes(head));
  // A skipped run for a gate-off CI pass says nothing when the same gate also ran for this head.
  const ran=new Set(mine.filter(r=>r.conclusion!=='skipped').map(r=>r.workflow_id));
  return latestWorkflows(mine.filter(r=>r.conclusion!=='skipped'||!ran.has(r.workflow_id)).map(r=>({...r,head_sha:head})),head);
}
/* Qualification such as live E2E is often dispatched by hand, from the default branch's trusted controller, so it is
   neither on the PR head nor in its check list. A run counts for this head when its name names the PR and it started
   after the head was pushed; one that ran on the head itself is bound exactly, the rest only by name and time. Runs from
   from (before the head) are kept as earlier-head results, so a selected E2E that has not rerun on this head shows as such. */
export function dispatchedWorkflows(runs, pr, since, from=since) {
  const head=pr.headRefOid, num=new RegExp(`(?:^|\\s|\\()(?:PR\\s*)?#${pr.number}\\b`,'i');
  return runs.filter(r=>r.event==='workflow_dispatch'&&num.test(r.name||r.display_title||'')&&String(r.created_at||'')>=String(from||''))
    .sort((a,b)=>String(b.created_at).localeCompare(String(a.created_at))||b.id-a.id).slice(0,12)
    .map(r=>({id:r.id,name:r.display_title||r.name,workflow:r.path?String(r.path).split('/').pop():'',status:r.status,conclusion:r.conclusion,attempt:r.run_attempt||1,
      startedAt:r.run_started_at||r.created_at,updatedAt:r.updated_at,url:`${r.html_url}/attempts/${r.run_attempt||1}`,bound:r.head_sha===head?'head':'time',ref:r.head_branch||'',
      ...(String(r.created_at||'')<String(since||'')?{earlier:true}:{})}));
}
const jobState=j=>j.status!=='completed'?(j.status==='queued'||j.status==='waiting'||j.status==='pending'?'pending':'running'):j.conclusion==='success'?'passed':['skipped','neutral'].includes(j.conclusion)?'skipped':'failed';
/* Each dispatched run is named after what it did, not its shared title: the jobs it ran that the other runs did not, the
   worst of them first. Matrix jobs GitHub never expanded keep their template name and are skipped. A failed job every
   run shares is setup, such as matrix planning, so the run's own tests never ran. */
// The part of a run a job belongs to, read from its name, so a failure says whether tests ran at all.
// A summary job only rolls up the jobs before it, so its failure repeats theirs.
// A matrix-expanded name (a runtime in parentheses, or "test / variant") is a test, whatever words its title uses.
export const jobPhase=name=>/^(?:relevant|all|required|selected)\s+(?:e2e|tests?|jobs?)$/i.test(name)?'summary'
  :/\s\/\s|\((?:docker|podman)\)/i.test(name)?'runtime'
  :/\b(?:setup|plan|planning|matrix|prepare|resolve|select|detect|changes|preflight|gate)\b/i.test(name)?'setup'
  :/\b(?:build|image|images|publish|publication|push|package)\b/i.test(name)?'image build':/\b(?:cleanup|clean up|teardown|tear down|destroy|summary|report|notify|collect)\b/i.test(name)?'cleanup':'runtime';
/* An E2E test is any job but the plumbing every set repeats: summary and cleanup jobs, and setup or image jobs named
   like workflow ids (generate-matrix, base-image-publication). Named setup-phase jobs such as image startup checks are tests.
   The station, its lanes, the ticket and the churn table all count tests by this one rule. */
export const isTestJob=(name,phase=jobPhase(name))=>!['summary','cleanup'].includes(phase)&&(phase==='runtime'||/\s/.test(name));
export function dispatchJobs(runs){
  const real=runs.map(r=>(r.jobList||[]).filter(j=>!/\$\{\{/.test(j.name)));
  const ran=real.map(list=>list.filter(j=>j.state!=='skipped'));
  const shared=ran.length>1?new Set(ran[0].map(j=>j.name).filter(n=>ran.every(list=>list.some(j=>j.name===n)))):new Set();
  const phaseOf=j=>shared.has(j.name)&&jobPhase(j.name)==='runtime'?'setup':jobPhase(j.name);
  const rank={failed:0,running:1,pending:1,passed:2};
  // The tests a run ran that not every run did tell its selected set apart; setup and image jobs are common to every set.
  const own=ran.map(list=>new Set(list.filter(j=>!shared.has(j.name)&&phaseOf(j)==='runtime').map(j=>j.name)));
  const failedOf=i=>{const all=ran[i].filter(j=>j.state==='failed'),real=all.filter(j=>phaseOf(j)!=='summary');return real.length?real:all;};
  // A run is named after the selected test it ran, the worst first; setup, image publishing and summary jobs say nothing about what was selected.
  const tested=runs.map((r,i)=>{const t=ran[i].filter(j=>phaseOf(j)==='runtime'),p=[...t].sort((a,b)=>(rank[a.state]??3)-(rank[b.state]??3))[0];
    return p?p.name.replace(/\s*\/.*$/,'').replace(/\s*\((?:docker|podman|[^)]*runtime[^)]*)\)\s*$/i,'').trim():'';});
  const picks=runs.map(r=>r.selection?[...r.selection.jobs,...r.selection.targets]:[]);
  const selName=i=>picks[i].length?`Selected E2E: ${picks[i].slice(0,2).join(', ')}${picks[i].length>2?` +${picks[i].length-2}`:''}`:'';
  /* Reruns of one selected set share its jobs, or its selection when setup failed, so they share one name: the newest
     run's that has one. A rerun then replaces the earlier run instead of adding a lane, even while it is still in setup
     or fails a different test. Runs are newest first. */
  // A rerun that widens or narrows its selection (adds or drops a test) is still the same set.
  const within=(a,b)=>a.length>0&&a.every(x=>b.includes(x));
  const sameSel=(a,b)=>{if(!a||!b)return false;const x=[...a.jobs,...a.targets],y=[...b.jobs,...b.targets];return within(x,y)||within(y,x);};
  const group=[];runs.forEach((r,i)=>{const k=runs.findIndex((x,k)=>k<i&&([...own[i]].some(n=>own[k].has(n))||sameSel(r.selection,x.selection)));group[i]=k<0?i:group[k];});
  return runs.map((r,i)=>{
    const failed=failedOf(i),setup=failed.some(j=>phaseOf(j)==='setup'),sel=r.selection;
    // A set that selected more than two tests is named by its selection, so every rerun keeps one name; a smaller set
    // by its newest run's worst test, then by its selection.
    const mates=runs.map((_,k)=>k).filter(k=>group[k]===group[i]),big=mates.find(k=>picks[k].length>2),test=mates.find(k=>tested[k]),pick=mates.find(k=>picks[k].length);
    const label=big!=null?selName(big):test!=null?tested[test]:pick!=null?selName(pick):setup?'Setup failed before any test ran':r.name;
    const phases=[...new Set(failed.map(phaseOf))],steps=[...new Set(failed.map(j=>j.step).filter(Boolean))];
    const {jobList,selection,...rest}=r;
    const plumbing=j=>!isTestJob(j.name,phaseOf(j)),tests=ran[i].filter(j=>!plumbing(j));
    return {...rest,label,...(setup?{setup:true}:{}),...(sel?{selection:sel}:{}),...(steps.length?{failedSteps:steps}:{}),...(phases.length?{phases}:{}),list:real[i].slice(0,300).map(j=>({name:j.name,state:j.state,phase:phaseOf(j),...(j.state!=='skipped'&&!plumbing(j)?{test:true}:{})})),jobs:{total:ran[i].length,skipped:(r.jobList||[]).length-ran[i].length,passed:ran[i].filter(j=>j.state==='passed').length,failed:ran[i].filter(j=>j.state==='failed').length,running:ran[i].filter(j=>['running','pending'].includes(j.state)).length,
      tests:{total:tests.length,passed:tests.filter(j=>j.state==='passed').length,failed:tests.filter(j=>j.state==='failed').length,running:tests.filter(j=>['running','pending'].includes(j.state)).length},
      failedNames:failed.map(j=>j.name),runningNames:ran[i].filter(j=>['running','pending'].includes(j.state)).map(j=>j.name)}};
  });
}
const LOOKBACK=14*864e5;
/* A run whose setup failed never names its tests, so what was selected is read from the setup job's log, where the
   dispatch prints its job and target selectors. A finished job's log never changes, so each is read once. */
const selectionMemo=new Map();
export function dispatchSelection(log){
  const plain=String(log||'').replace(/\x1b\[[0-9;]*m/g,''),read=key=>(new RegExp(`^\\S*\\s+DISPATCH_${key}:[ \\t]*(.*)$`,'m').exec(plain)?.[1]||'').split(',').map(s=>s.trim()).filter(Boolean);
  const jobs=read('JOBS'),targets=read('TARGETS');
  return jobs.length||targets.length?{jobs,targets}:null;
}
async function setupSelection(base,job,gh){
  if(!job?.id)return null;
  if(!selectionMemo.has(job.id))selectionMemo.set(job.id,gh(['api','--allow-escape-sequences',`${base}/actions/jobs/${job.id}/logs`]).then(dispatchSelection,()=>{selectionMemo.delete(job.id);return null;}));
  return selectionMemo.get(job.id);
}
// A full suite runs about a hundred jobs, so a run's jobs are read past the first page.
// A run whose jobs could not be read this time keeps the jobs last read for it, so one failed read never empties the run.
export const lastJobs=(pr,id)=>((pr.evidence?.dispatched||[]).find(w=>w.id===id)?.list||[]).map(j=>({name:j.name,state:j.state}));
export async function runJobs(base,id,gh){
  const all=[];for(let page=1;page<=3;page++){const p=JSON.parse(await gh(['api',`${base}/actions/runs/${id}/jobs?per_page=100&page=${page}`])),list=p.jobs||[];all.push(...list);if(list.length<100||all.length>=(p.total_count||0))break;}
  return all;
}
async function dispatchedSince(base,since,pr,gh){
  const from=new Date(Math.max(Date.parse(since)-LOOKBACK,Date.parse(pr.createdAt||'')||0)).toISOString().replace(/\.\d+Z$/,'Z');
  const read=page=>gh(['api',`${base}/actions/runs?event=workflow_dispatch&created=%3E%3D${from}&per_page=100&page=${page}`]).then(JSON.parse);
  const all=[];for(let page=1;page<=3;page++){const p=await read(page),list=p.workflow_runs||[];all.push(...list);if(list.length<100)break;}
  const runs=dispatchedWorkflows(all,pr,since,from);
  const withJobs=await Promise.all(runs.map(r=>runJobs(base,r.id,gh).then(jobs=>({...r,jobList:jobs.map(x=>{const state=jobState(x),step=state==='failed'?(x.steps||[]).find(s=>s.conclusion==='failure')?.name:'';
    return {id:x.id,name:x.name,state,...(step?{step}:{})};})}),()=>({...r,jobList:lastJobs(pr,r.id)}))));
  const out=dispatchJobs(withJobs);
  // A finished setup job's log names the run's selection, so a rerun of a set matches the set even while it is in setup
  // or fails a different test. A finished job's log never changes, so each is read once.
  const setupJob=list=>{const done=list.filter(j=>jobPhase(j.name)==='setup'&&['passed','failed'].includes(j.state));return done.find(j=>j.state==='failed')||done.find(j=>/matrix/i.test(j.name))||done[0];};
  const sel=await Promise.all(out.map((r,i)=>setupSelection(base,setupJob(withJobs[i].jobList),gh)));
  return sel.some(Boolean)?dispatchJobs(withJobs.map((r,i)=>sel[i]?{...r,selection:sel[i]}:r)):out;
}
/* Busy repositories start hundreds of workflow_run runs a day, so one page rarely reaches back to the head's push. */
/* The listing is the repository's, not the PR's: callers pick their PR's runs from it. Its window starts on the hour, so
   PRs pushed in the same hour and reads moments apart share one listing instead of each paging through it again. */
const runsSinceMemo=new Map(),RUNS_SINCE_TTL=90000;
export function workflowRunsSince(base,since,gh,maxPages=10,now=Date.now()){
  const hour=new Date(Math.floor(Date.parse(since)/36e5)*36e5).toISOString().replace(/\.\d+Z$/,'Z'),key=`${base}|${hour}|${maxPages}`;
  const hit=runsSinceMemo.get(key);if(hit&&now-hit.at<RUNS_SINCE_TTL)return hit.value;
  for(const [k,v] of runsSinceMemo)if(now-v.at>=RUNS_SINCE_TTL)runsSinceMemo.delete(k);
  const value=listRunsSince(base,hour,gh,maxPages);runsSinceMemo.set(key,{at:now,value});
  value.catch(()=>runsSinceMemo.delete(key));
  return value;
}
async function listRunsSince(base,since,gh,maxPages){
  const until=new Date(Date.parse(since)+25*36e5).toISOString().replace(/\.\d+Z$/,'Z');
  const read=async page=>JSON.parse(await gh(['api',`${base}/actions/runs?event=workflow_run&created=${since}..${until}&per_page=100&page=${page}`]));
  const first=await read(1),out=[...(first.workflow_runs||[])];
  if(out.length<100)return out;
  // The first page's total says how many more there are, so the rest are read together.
  if(Number.isInteger(first.total_count)){
    const last=Math.min(maxPages,Math.ceil(first.total_count/100));
    const rest=await Promise.all(Array.from({length:Math.max(0,last-1)},(_,i)=>read(i+2)));
    return out.concat(...rest.map(p=>p.workflow_runs||[]));
  }
  for(let page=2;page<=maxPages;page++){
    const runs=(await read(page)).workflow_runs||[];
    out.push(...runs);
    if(runs.length<100)break;
  }
  return out;
}
/* A failed gate run says why in its failing jobs' annotations, for example "blocked: 3 P0/P1 finding(s) (security, delivery-flow)".
   Pulls the blocker count and areas when a message states them, plus how many of the run's jobs passed. */
// "…; 2 unresolved E2E recommendation(s) (a, b)." is coverage the reviewers asked for that no supported E2E job runs,
// which blocks the gate even with zero findings and which no code repair clears.
export function gateBlockers(messages){
  const list=s=>(s||'').split(',').map(x=>x.trim()).filter(x=>x&&x!=='none');
  for(const m of messages){const x=/(\d+)\s+[^.;:]*?finding\(?s?\)?\s*(?:\(([^)]*)\))?/i.exec(m||'');if(x){const e=/(\d+)\s+unresolved E2E recommendation\(?s?\)?\s*(?:\(([^)]*)\))?/i.exec(m);return {count:Number(x[1]),areas:list(x[2]),message:m,...(e&&Number(e[1])?{e2e:{count:Number(e[1]),areas:list(e[2])}}:{})};}}
  const m=messages.find(Boolean);return m?{count:null,areas:[],message:m}:null;
}
async function gateDetail(base,run,gh,{outputs:read=true}={}){
  const jobs=await runJobs(base,run.id,gh);
  const failed=jobs.filter(j=>j.conclusion==='failure');
  const notes=(await Promise.all(failed.slice(0,3).map(j=>gh(['api',`${base}/check-runs/${j.id}/annotations`]).then(JSON.parse,()=>[])))).flat()
    .filter(a=>a.annotation_level==='failure'&&!/^Process completed with exit code/i.test(a.message||'')).map(a=>a.message);
  const missingArtifact=notes.some(message=>missingSpecialistArtifact({blockers:{message}}));
  // The summary can fail before evaluating when a partial rerun omitted a same-attempt artifact.
  const incomplete=missingArtifact||failed.some(j=>/^Specialist\b/i.test(j.name))||notes.some(n=>/lifecycle did not complete/i.test(n));
  // Advisor-style gates run one job per specialist reviewer; their count is what the gate itself reports, not its job total.
  const spec=jobs.filter(j=>/^Specialist\b/i.test(j.name)&&j.conclusion!=='skipped');
  const specialists=spec.length?{total:spec.length,passed:spec.filter(j=>j.conclusion==='success').length,failed:spec.filter(j=>j.conclusion==='failure').length,failedNames:spec.filter(j=>j.conclusion==='failure').map(j=>j.name)}:null;
  const list=jobs.map(j=>({name:j.name,state:j.status==='completed'?j.conclusion||'unknown':j.status,url:j.html_url||'',startedAt:j.started_at||'',completedAt:j.completed_at||''}));
  const outputs=read&&specialists&&run.status==='completed'?await specialistOutputs(base,run,gh).catch(()=>null):null;
  if(specialists&&outputs&&Object.keys(outputs).length)specialists.outputs=outputs;
  return {jobs:{total:jobs.length,passed:jobs.filter(j=>j.conclusion==='success').length,failed:failed.length,failedNames:failed.map(j=>j.name),list},...(specialists?{specialists}:{}),blockers:gateBlockers(notes),...(incomplete?{incomplete:true}:{}),...(missingArtifact?{missingArtifact:true}:{})};
}
/* What one Advisor specialist said, from its findings ledger and E2E receipt: the blocking findings, the E2E selectors it
   recommends, and the E2E it asked for that no selector the Advisor may pick covers. Only the last two can block without code. */
// The E2E job an ask names: quoted in backticks, or written bare as a dashed job id such as dashboard-remote-bind.
export const e2eJobNamed=t=>/`([^`]+)`/.exec(t)?.[1]||/\b([a-z0-9]+(?:-[a-z0-9]+){2,})\b/.exec(t)?.[1]||'';
export function specialistOutput(ledger,receipt){
  const str=(...v)=>String(v.find(x=>x!=null&&x!=='')??'');
  const findings=(Array.isArray(ledger?.findings)?ledger.findings:[]).map(f=>({title:str(f.title,f.summary,f.message).slice(0,200),severity:str(f.severity,f.priority),path:str(f.path,f.file),line:Number(f.line??f.startLine)||null}));
  const a=receipt?.advisor||{};
  const recommended=(Array.isArray(a.recommendations)?a.recommendations:[]).map(r=>typeof r==='string'?r:str(r.id,r.jobId,r.name)).filter(Boolean);
  const unresolved=(Array.isArray(a.unresolvedRecommendations)?a.unresolvedRecommendations:[]).map(t=>{const text=typeof t==='string'?t:str(t.reason,t.text,t.id);return {job:e2eJobNamed(text),text:text.slice(0,500)};});
  return {findings,recommended,unresolved,...(ledger||receipt?{}:{missing:true})};
}
/* A finished run's artifacts never change, so each run attempt's specialist outputs are read once and kept on disk, past
   restarts. Artifact folders are named pr-review-specialist-<interest>-<attempt>; the newest attempt per interest wins. */
const outputsRead=new Map();
export function specialistOutputs(base,run,gh,{dir=join(tmpdir(),'warpspeed-advisor')}={}){
  const key=`${run.id}-${run.attempt||run.run_attempt||1}`,seen=join(dir,key);
  if(!outputsRead.has(seen))outputsRead.set(seen,(async()=>{
    const file=join(dir,`${key}.json`);
    try{return JSON.parse(await readFile(file,'utf8'));}catch{}
    await mkdir(dir,{recursive:true});
    const into=await mkdtemp(join(dir,'run-'));
    try{
      await gh(['run','download',String(run.id),'--repo',base.replace(/^repos\//,''),'--pattern','pr-review-specialist-*','--dir',into]);
      const newest=new Map();
      for(const name of await readdir(into)){const m=/^pr-review-specialist-(.+)-(\d+)$/.exec(name);if(m&&!(newest.get(m[1])?.n>Number(m[2])))newest.set(m[1],{n:Number(m[2]),name});}
      const out={};
      for(const [interest,{name}] of newest){
        const read=s=>readFile(join(into,name,`pr-review-${interest}-${s}.json`),'utf8').then(JSON.parse,()=>null);
        out[interest]=specialistOutput(await read('findings'),await read('e2e'));
      }
      if(newest.size)await writeFile(file,JSON.stringify(out));
      return out;
    }finally{await rm(into,{recursive:true,force:true});}
  })().catch(e=>{outputsRead.delete(seen);throw e;}));
  return outputsRead.get(seen);
}
/* Gate runs saved before each job was kept count their jobs but cannot list them, and finished PRs are not read again.
   Reads each such run's jobs once so its station shows one lane per job. Returns how many runs were filled. */
export async function backfillGateJobs(prs,gh){
  let filled=0;
  for(const pr of prs){
    for(const w of pr.evidence?.linked||[]){
      if(!w.id||w.jobs?.list||!(w.jobs?.total||['success','failure'].includes(w.conclusion)))continue;
      try{Object.assign(w,await gateDetail(`repos/${pr.repo}`,w,gh,{outputs:false}));filled++;}catch{}
    }
  }
  return filled;
}
/* GitHub lists a job only once it is created, so a job waiting on others is missing until it starts. The newest
   finished run of each workflow still running on the head, from the same branch and fork, says which jobs to expect. */
export async function expectedJobs(base,headRuns,head,gh,max=4){
  const open=[...new Map(headRuns.filter(r=>r.status!=='completed').map(r=>[r.workflow_id,r])).values()].slice(0,max);
  const lists=await Promise.all(open.map(async r=>{
    const runs=JSON.parse(await gh(['api',`${base}/actions/workflows/${r.workflow_id}/runs?branch=${encodeURIComponent(r.head_branch||'')}&status=completed&per_page=10`])).workflow_runs||[];
    const prev=runs.find(o=>o.head_sha!==head&&o.conclusion!=='action_required'&&o.head_repository?.full_name===r.head_repository?.full_name);
    if(!prev)return [];
    // A job's workflow_name is the run's title when the workflow sets run-name; checks report the workflow's own name.
    const [flow,jobs]=await Promise.all([gh(['api',`${base}/actions/workflows/${r.workflow_id}`]).then(t=>JSON.parse(t).name,()=>null),
      runJobs(base,prev.id,gh)]);
    return jobs.map(j=>[flow||j.workflow_name||r.name,j.name]);
  }).map(p=>p.catch(()=>[])));
  return lists.flat();
}
export async function fetchEvidence(pr, gh) {
  const base=`repos/${pr.repo}`, head=pr.headRefOid;
  const calls=[`${base}/actions/runs?head_sha=${head}&per_page=100`,`${base}/commits/${head}/statuses?per_page=100`,`${base}/commits/${head}/check-runs?filter=latest&per_page=100`];
  const review=fetchReviewEvidence(pr,gh);review.catch(()=>{});
  const results=await Promise.allSettled(calls.map(path=>gh(['api',path,'--paginate','--slurp']).then(JSON.parse)));
  const pages=i=>results[i].status==='fulfilled'?results[i].value:[];
  const headRuns=pages(0).flatMap(p=>p.workflow_runs||[]).filter(r=>r.head_sha===head&&(!workflowNeedsApproval(r)||workflowForPR(r,pr)));
  const since=headRuns.map(r=>r.created_at).filter(Boolean).sort()[0];
  let linked=[],dispatched=[];
  const dispatch=since?dispatchedSince(base,since,pr,gh).catch(()=>null):Promise.resolve([]);
  const expecting=expectedJobs(base,headRuns,head,gh).catch(()=>[]);
  if(since)try{linked=linkedWorkflows(await workflowRunsSince(base,since,gh),pr);}catch{}
  dispatched=await dispatch;
  const expected=await expecting;
  // A gate shows its jobs while it runs and after, so the lane reads 15/15 rather than a bare Passed.
  linked=await Promise.all(linked.map(w=>w.status!=='completed'||['failure','success'].includes(w.conclusion)?gateDetail(base,w,gh).then(d=>({...w,...d}),()=>w):w));
  const rabbit=/^coderabbit(?:ai)?(?:\[bot\])?$/i;
  const statuses=pages(1).flat().filter(s=>rabbit.test(s.context)).map(s=>({state:s.state,at:s.updated_at||s.created_at,url:s.target_url,description:s.description||''}));
  const checks=pages(2).flatMap(p=>p.check_runs||[]).filter(c=>rabbit.test(c.name)||rabbit.test(c.app?.slug)).map(c=>({state:c.status==='completed'?c.conclusion:c.status,at:c.completed_at||c.started_at,url:c.details_url,description:c.output?.title||''}));
  return {reviewRepair:await review,head,observedAt:new Date().toISOString(),workflows:latestWorkflows(headRuns,head),expected,linked,dispatched:dispatched||[],dispatchError:dispatched===null,ciError:results[0].status==='rejected',rabbit:[...statuses,...checks].sort((a,b)=>String(b.at).localeCompare(String(a.at)))[0]||null,rabbitError:results[1].status==='rejected'||results[2].status==='rejected'};
}
