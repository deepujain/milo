// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

// Repair laps on one PR over the last day: each push, what CI made of it, and whether review gates and E2E got a turn.
import {hostedStation,category,checkState} from '../public/readiness.js';
import {isTestJob,runJobs} from './ci-evidence.js';
import {latestChecks} from '../public/pr-status.js';
import {rabbitBlocks} from './readiness-facts.js';
export const LAP_HOURS=24,LAP_COMMITS=60,LAP_CONTEXTS=100,RUN_PAGES=5;

/* GitHub runs CI on the commit a push ends at, never on the commits it carries along, so a commit with a check rollup
   is a pushed head. A head with two parents merged the base branch in. */
export const lapsQuery=pr=>{const [owner,name]=pr.repo.split('/');return `query{repository(owner:${JSON.stringify(owner)},name:${JSON.stringify(name)}){pullRequest(number:${Number(pr.number)}){headRefOid createdAt isDraft timelineItems(last:50,itemTypes:[READY_FOR_REVIEW_EVENT,CONVERT_TO_DRAFT_EVENT]){nodes{__typename ... on ReadyForReviewEvent{createdAt} ... on ConvertToDraftEvent{createdAt}}} commits(last:${LAP_COMMITS}){totalCount nodes{commit{oid messageHeadline committedDate parents{totalCount} author{user{login} name} statusCheckRollup{state} checkSuites(first:5){nodes{createdAt}}}}} reviews(last:100){nodes{author{login} commit{oid} comments(first:1){nodes{replyTo{id}}}}} reviewThreads(last:100){nodes{isResolved comments(first:1){nodes{author{login} originalCommit{oid} body}}}}}}}`;};
/* Every check on every commit in one query times out on a busy PR, so checks are read only for the pushes in the
   window, a few heads per query. */
export const LAP_BATCH=6,LAP_CONTEXT_PAGES=5;
// A busy head carries more than one page of checks; after holds each head's cursor for the next page.
export const lapChecksQuery=(repo,oids,after=[])=>{const [owner,name]=repo.split('/');
  return `query{repository(owner:${JSON.stringify(owner)},name:${JSON.stringify(name)}){${oids.map((o,i)=>`c${i}:object(oid:${JSON.stringify(o)}){... on Commit{statusCheckRollup{contexts(first:${LAP_CONTEXTS}${after[i]?`,after:${JSON.stringify(after[i])}`:''}){pageInfo{hasNextPage endCursor} nodes{__typename ... on CheckRun{name status conclusion startedAt completedAt detailsUrl checkSuite{workflowRun{url workflow{name}}}} ... on StatusContext{context state description createdAt targetUrl}}}}}}`).join(' ')}}}`;};

const rabbitName=s=>/^coderabbit/i.test(s||'');
/* One push's checks split the way the stations split them: CodeRabbit by its status, Images by the image category,
   CI everything else. A station is failed if any check failed, running if any still runs, passed once one passed.
   A paused or skipped CodeRabbit (it skips drafts) reports green without reviewing, so it counts as not run. A rerun replaces the run before it. */
export const lapChecks=contexts=>latestChecks(contexts.map(c=>({name:c.name||c.context||'',workflowName:c.checkSuite?.workflowRun?.workflow?.name||'',conclusion:c.conclusion,status:c.status,state:c.state,description:c.description||'',startedAt:c.startedAt||c.createdAt||'',completedAt:c.completedAt||'',context:!c.name,url:c.detailsUrl||c.targetUrl||'',runUrl:c.checkSuite?.workflowRun?.url||''})));
export function lapGroups(contexts){
  const checks=lapChecks(contexts);
  const rabbit=checks.filter(c=>rabbitName(c.name)&&!/paus|skip/i.test(c.description)),hosted=checks.filter(c=>!rabbitName(c.name));
  const of=k=>hosted.filter(c=>hostedStation(c)===k);
  return {ci:of('ci'),images:of('images'),rabbit,e2e:of('e2e')};
}
export function lapStations(contexts=[]){
  const of=ck=>{const s=ck.map(checkState);return s.some(x=>x==='failed'||x==='blocked')?'failed':s.some(x=>x==='running'||x==='pending')?'running':s.includes('passed')?'passed':null;};
  const g=lapGroups(contexts);
  return {ci:of(g.ci),images:of(g.images),rabbit:of(g.rabbit),...(g.e2e.length&&{e2e:of(g.e2e)})};
}
// How many of a push's checks failed at each station, so a round can say whether its fixes cut the failures.
export function lapFails(contexts=[]){
  const g=lapGroups(contexts),n=ck=>ck.filter(c=>['failed','blocked'].includes(checkState(c))).length;
  return {ci:n(g.ci),images:n(g.images),...(g.e2e.length&&{e2e:n(g.e2e)})};
}
// A push's failed checks by name, per station, for the failures shown round by round under the timeline.
export function lapFailed(contexts=[]){
  const g=lapGroups(contexts),bad=c=>['failed','blocked'].includes(checkState(c));
  return ['ci','images','e2e'].flatMap(k=>(g[k]||[]).filter(bad).map(c=>({station:k,name:c.name||c.workflowName,url:c.url||c.runUrl||''})));
}
// Checks that did work on a push, per station: skipped ones did none.
export function lapTotals(contexts=[]){
  const g=lapGroups(contexts),n=ck=>ck.filter(c=>checkState(c)!=='skipped').length;
  return {ci:n(g.ci),images:n(g.images),...(g.e2e.length&&{e2e:n(g.e2e)})};
}
/* When each station worked on a push, as bursts: checks that overlap or start within LAP_GAP_MS of each other are one
   burst, so the checks ready for review starts hours later are a second one. A burst still running ends null.
   Skipped checks did no work. A status such as CodeRabbit's has one time, when it last changed.
   A burst links to GitHub: to its first failed run or job when one failed, otherwise to its first run. */
export const LAP_GAP_MS=10*60000,MAX_ATTEMPTS=8;
export function bursts(spans){
  const out=[];
  for(const s of [...spans].sort((a,b)=>String(a.from).localeCompare(String(b.from)))){
    const cur=out.at(-1);
    // Attempts of one run are each their own bar: a rerun is a separate try, however soon after the last.
    if(cur&&!(s.run&&s.run===cur.run&&s.attempt!==cur.attempt)&&(cur.to===null||Date.parse(s.from)-Date.parse(cur.to)<=LAP_GAP_MS)){cur.to=cur.to===null||s.to===null?null:String(s.to)>String(cur.to)?s.to:cur.to;
      if(s.url&&(!cur.url||s.fail&&!cur.fail)){cur.url=s.url;cur.fail=s.fail;}}
    else out.push({...s});
  }
  return out;
}
export function lapSpans(contexts=[]){
  const span=ck=>{const ran=ck.filter(c=>checkState(c)!=='skipped'&&c.startedAt);if(!ran.length)return null;
    return bursts(ran.map(c=>{const st=checkState(c),fail=st==='failed'||st==='blocked',url=fail?c.url||c.runUrl:c.runUrl||c.url;
      return {from:c.startedAt,to:['running','pending'].includes(st)?null:c.completedAt||c.startedAt,...(url&&{url,fail})};}));};
  const g=lapGroups(contexts);
  return {ci:span(g.ci),images:span(g.images),rabbit:span(g.rabbit),...(g.e2e.length&&{e2e:span(g.e2e)})};
}

/* CodeRabbit passes a push only when its review of that commit left no findings; a review with comments fails it.
   A push whose findings were all closed on GitHub since, answered or fixed later, is resolved rather than failed.
   With no review on the commit, its status decides. */
export function rabbitVerdict(status,findings,open=findings,advice=0){
  if(findings>0)return open>0?'failed':'resolved';
  if(findings===0)return status==='running'?'running':advice>0?'partial':'passed';
  return status;
}

/* A commit made early in a turn may be pushed much later, after the pre-push checks; GitHub creates its check suites
   when it arrives, so the earliest one is when it was pushed. */
const pushedAt=c=>{const suites=(c.checkSuites?.nodes||[]).map(n=>n?.createdAt).filter(Boolean).sort();return suites[0]&&suites[0]>String(c.committedDate)?suites[0]:c.committedDate;};
export function parseLaps(node,since,{settleAll=false}={}){
  const head=node?.headRefOid,nodes=(node?.commits?.nodes||[]).map(n=>n?.commit).filter(c=>c?.oid);
  const laps=nodes.filter(c=>(c.statusCheckRollup||c.oid===head)&&String(c.committedDate)>=since)
    .map(c=>({oid:c.oid,at:pushedAt(c),committedAt:c.committedDate,title:c.messageHeadline||'',ci:c.statusCheckRollup?.state||null,merge:(c.parents?.totalCount||0)>1,by:c.author?.user?.login||c.author?.name||null}));
  /* A commit cannot be pushed after a commit built on it. When GitHub delivers a push late, its check suites start after
     newer pushes; the commit time stands in for the push, and those checks ran on a head already replaced (late). */
  for(let i=laps.length-2,next=laps.at(-1)?.at;i>=0;i--){const l=laps[i];
    if(next&&l.at>next){l.at=l.committedAt<=next?l.committedAt:next;l.late=true;}
    if(!next||l.at<next)next=l.at;}
  /* CodeRabbit's findings on a push are the threads it started on that commit. Its reviews also carry replies in older
     threads, so their comment counts overstate it; a commit it reviewed without starting a thread has none. */
  /* A thread it rates minor is advice, as on its station: counted apart, never a finding, unless the project settles every
     finding (or its base requires every conversation resolved), when a minor one fails the push like any other. */
  const findings={},open={},advice={},reviewed=new Set();
  // A review made only of replies on older threads answers those threads; it is not a review of the commit it sits on.
  for(const r of node?.reviews?.nodes||[])if(rabbitName(r?.author?.login)&&r.commit?.oid&&!r.comments?.nodes?.[0]?.replyTo)reviewed.add(r.commit.oid);
  for(const t of node?.reviewThreads?.nodes||[]){const c=t?.comments?.nodes?.[0];if(!rabbitName(c?.author?.login)||!c.originalCommit?.oid)continue;const o=c.originalCommit.oid;reviewed.add(o);
    if(!settleAll&&!rabbitBlocks(c.body)){if(!t.isResolved)advice[o]=(advice[o]||0)+1;continue;}
    findings[o]=(findings[o]||0)+1;if(!t.isResolved)open[o]=(open[o]||0)+1;}
  for(const l of laps){l.findings=findings[l.oid]??(reviewed.has(l.oid)?0:null);if(l.findings)l.open=open[l.oid]||0;if(advice[l.oid])l.advice=advice[l.oid];}
  // The window may reach past the oldest commit read.
  const short=nodes.length>=LAP_COMMITS&&String(nodes[0]?.committedDate)>=since;
  return {laps,incomplete:short};
}

/* Review gates such as an advisor run as workflow_run named after the PR and the full head SHA; E2E is dispatched by
   hand with the PR in its name. Skipped gate runs are CI passes the gate sat out. */
export function lapRuns(runs,pr,headAt=''){
  const num=new RegExp(`(?:^|\\s|\\()(?:PR\\s*)?#${pr.number}\\b`,'i'),name=r=>String(r.display_title||r.name||'');
  const gates=runs.filter(r=>r.event==='workflow_run'&&num.test(name(r))&&/\b[0-9a-f]{40}\b/.test(name(r))&&r.conclusion!=='skipped');
  const headOf=r=>name(r).match(/\b[0-9a-f]{40}\b/)[0],heads=new Set(gates.map(headOf));
  const e2e=runs.filter(r=>r.event==='workflow_dispatch'&&num.test(name(r)));
  const tally=list=>({runs:list.length,passed:list.filter(r=>r.conclusion==='success').length,failed:list.filter(r=>['failure','timed_out','cancelled'].includes(r.conclusion)).length,running:list.filter(r=>r.status!=='completed').length});
  // Each head's gate result is its latest run per gate workflow: failed if one failed, running if one still runs.
  const latest=new Map();
  for(const r of gates){const k=`${headOf(r)}\u0000${r.workflow_id??r.name??''}`,o=latest.get(k);if(!o||String(r.created_at||'')>=String(o.created_at||''))latest.set(k,r);}
  const byHead={};
  for(const [k,r] of latest){const h=k.split('\u0000')[0],s=r.status!=='completed'?'running':['failure','timed_out','cancelled'].includes(r.conclusion)?'failed':r.conclusion==='success'?'passed':null;
    if(s&&(s==='failed'||byHead[h]!=='failed'&&(s==='running'||!byHead[h])))byHead[h]=s;}
  // When each head's gates worked, as bursts of their latest runs.
  const spans={};
  for(const [k,r] of latest){const h=k.split('\u0000')[0];(spans[h]||=[]).push({from:r.run_started_at||r.created_at,to:r.status!=='completed'?null:r.updated_at,...(r.html_url&&{url:r.html_url,fail:['failure','timed_out','cancelled'].includes(r.conclusion)})});}
  for(const h in spans)spans[h]=bursts(spans[h]);
  // E2E dispatched after the head was committed is the head's E2E: failed if one failed, running if one still runs.
  const own=headAt?e2e.filter(r=>String(r.created_at||'')>=headAt):[],t=tally(own);
  const headE2E=!own.length?null:t.failed?'failed':t.running?'running':t.passed?'passed':null;
  return {gates:{...tally(gates),heads:heads.size,byHead,spans},e2e:{...tally(e2e),latest:headE2E}};
}

/* E2E passes a push only when every E2E job the PR needs passed on it: one passed set among several is not a pass.
   The jobs it needs are the E2E tests (isTestJob) its dispatched runs exercised in the window (matrix variants such as Docker
   and Podman each count). A run belongs to the push that was the head when it was dispatched; the latest result of
   each job on that push decides it. */
const JOB={success:'passed',failure:'failed',timed_out:'failed',cancelled:'failed',startup_failure:'failed'};
const jobResult=j=>j.status!=='completed'?'running':JOB[j.conclusion]||null;
const realJob=j=>j.conclusion!=='skipped'&&isTestJob(j.name)&&!/\$\{\{/.test(j.name);
/* What one attempt's E2E tests did, for the bar's tooltip: how many passed, failed or still run, and which failed. A rerun
   of failed jobs carries the other jobs' results over unrun, with their old start times; those are counted apart as kept. */
export function attemptTally(jobs,since=''){
  const all=Array.isArray(jobs)?jobs.filter(realJob):[];if(!all.length)return null;
  const old=j=>since&&j.started_at&&String(j.started_at)<String(since),real=all.filter(j=>!old(j)),kept=all.filter(old),of=(list,st)=>list.filter(j=>jobResult(j)===st);
  return {passed:of(real,'passed').length,failed:of(real,'failed').length,running:of(real,'running').length,failedNames:of(real,'failed').map(j=>j.name).slice(0,6),
    ...(kept.length&&{kept:{passed:of(kept,'passed').length,failed:of(kept,'failed').length}})};
}
export function e2eByPush(laps,runs){
  const real=realJob;
  const required=[...new Set(runs.flatMap(r=>(r.jobs||[]).filter(real).map(j=>j.name)))].sort();
  const push={passed:0,failed:0,running:0,partial:0};
  laps.forEach((l,i)=>{
    const until=laps[i+1]?.at||'\uffff',mine=runs.filter(r=>String(r.created_at)>=l.at&&String(r.created_at)<until).sort((a,b)=>String(a.created_at).localeCompare(String(b.created_at)));
    if(!mine.length){l.e2e=null;return;}
    l.e2eSpan=bursts(mine.flatMap(r=>(r.attempts?.length?r.attempts:[r]).map(a=>({from:a.run_started_at||a.created_at,to:a.status!=='completed'?null:a.updated_at,suite:true,...(r.attempts?.length&&{run:r.id,attempt:a.run_attempt||1}),...((t=>t&&{tests:t})(attemptTally(a===r?r.jobs:a.jobs,(a.run_attempt||1)>1?a.run_started_at:''))),...(r.html_url&&{url:(a.run_attempt||1)>1?`${r.html_url}/attempts/${a.run_attempt}`:r.html_url,fail:JOB[a.conclusion]==='failed'})}))));
    // A run that has not reached its runtime jobs yet is running, not unrun.
    // Without readable jobs the newest run's own conclusion still says whether this push failed.
    if(!required.length){const busy=mine.some(r=>r.status!=='completed'),failed=!busy&&JOB[mine.at(-1).conclusion]==='failed';
     l.e2e=busy?{passed:0,failed:0,running:0,total:0,verdict:'running'}:failed?{passed:0,failed:0,running:0,total:0,verdict:'failed'}:null;if(busy||failed)push[busy?'running':'failed']++;return;}
    const last={},link={};for(const r of mine)for(const j of (r.jobs||[]).filter(real)){last[j.name]=jobResult(j);link[j.name]=j.html_url||r.html_url||'';}
    const n=st=>required.filter(k=>last[k]===st).length,e={passed:n('passed'),failed:n('failed'),running:n('running'),total:required.length};
    // A run that failed before any of its jobs ran, such as a broken matrix setup, is a failed attempt, not a partial one.
    const stopped=!e.passed&&!e.running&&mine.some(r=>JOB[r.conclusion]==='failed');
    e.verdict=e.failed||stopped?'failed':e.running?'running':e.passed===e.total?'passed':'partial';
    const failing=required.filter(k=>last[k]==='failed');if(failing.length)e.jobs=failing.map(name=>({name,url:link[name]}));
    l.e2e=e;push[e.verdict]++;
  });
  return {required,push};
}
/* The E2E dispatched on a push is that push's E2E as much as its own E2E checks: when it failed or still runs, the push's
   E2E station, count and failed jobs say so, so every view of the push (stations, timeline, failures by round) agrees. */
export function withDispatchedE2E(l){
  const e=l.e2e;if(!e||!['failed','running'].includes(e.verdict))return l;
  const s=l.stations||(l.stations={ci:null,images:null,rabbit:null});
  if(e.verdict==='failed')s.e2e='failed';else if(s.e2e!=='failed')s.e2e='running';
  if(e.verdict!=='failed')return l;
  const jobs=e.jobs?.length?e.jobs:[{name:'Dispatched E2E',url:''}],own=(l.failed||[]).filter(f=>f.station==='e2e').map(f=>f.name);
  l.failed=[...(l.failed||[]),...jobs.filter(j=>!own.includes(j.name)).map(j=>({station:'e2e',name:j.name,url:j.url}))];
  l.fails={...(l.fails||{}),e2e:Math.max(l.fails?.e2e||0,l.failed.filter(f=>f.station==='e2e').length)};
  return l;
}
// Each head's check contexts, or null for a head whose batch GitHub could not read.
export async function headContexts(repo,oids,gh){
  const nodes=new Map(),batches=Array.from({length:Math.ceil(oids.length/LAP_BATCH)},(_,i)=>oids.slice(i*LAP_BATCH,(i+1)*LAP_BATCH));
  await Promise.all(batches.map(async group=>{
    let open=group.map(oid=>({oid,after:''}));
    for(let page=0;open.length&&page<LAP_CONTEXT_PAGES;page++){
      let data={};try{data=JSON.parse(await gh(['api','graphql','-f',`query=${lapChecksQuery(repo,open.map(x=>x.oid),open.map(x=>x.after))}`])).data?.repository||{};}catch{}
      const next=[];
      open.forEach((x,i)=>{const c=data[`c${i}`]?.statusCheckRollup?.contexts;if(!c?.nodes){if(!page)nodes.set(x.oid,null);return;}
        nodes.set(x.oid,[...(nodes.get(x.oid)||[]),...c.nodes]);if(c.pageInfo?.hasNextPage&&c.pageInfo.endCursor)next.push({oid:x.oid,after:c.pageInfo.endCursor});});
      open=next;
    }
  }));
  return nodes;
}
/* A busy repository runs hundreds of workflow_run passes a day, so gate runs are read from the gate workflows this PR's
   own linked runs belong to; without one, every workflow_run is paged. Dispatched E2E is rarer and read whole. */
export async function fetchLaps(pr,gh,now=Date.now(),{settleAll=false}={}){
  // A PR that ended is read back from when it ended, so its history stops moving with the clock.
  // Its whole life is read, from when it opened, up to a week.
  const ended=pr.state!=='OPEN'&&Date.parse(pr.mergedAt||pr.closedAt),done=Number.isFinite(ended);if(done)now=Math.min(now,ended);
  const opened=Date.parse(pr.createdAt),from0=done&&Number.isFinite(opened)?Math.max(now-7*864e5,Math.min(opened,now-LAP_HOURS*3600e3)):now-LAP_HOURS*3600e3;
  const since=new Date(from0).toISOString(),base=`repos/${pr.repo}`,from=`created=%3E%3D${since.slice(0,19)}Z`;
  const data=JSON.parse(await gh(['api','graphql','-f',`query=${lapsQuery(pr)}`]));
  const {laps,incomplete}=parseLaps(data.data?.repository?.pullRequest,since,{settleAll});
  const ids=[...new Set((pr.evidence?.linked||[]).map(w=>w.id).filter(Boolean))].slice(0,3);
  const flows=new Set();
  for(const id of ids){try{const w=JSON.parse(await gh(['api',`${base}/actions/runs/${id}`])).workflow_id;if(w)flows.add(w);}catch{}}
  const sources=[...(flows.size?[...flows].map(w=>`${base}/actions/workflows/${w}/runs?event=workflow_run&${from}`):[`${base}/actions/runs?event=workflow_run&${from}`]),`${base}/actions/runs?event=workflow_dispatch&${from}`];
  const read=(src,page)=>gh(['api',`${src}&per_page=100&page=${page}`]).then(t=>JSON.parse(t));
  const lists=await Promise.all(sources.map(async src=>{
    const first=await read(src,1),pages=Math.min(RUN_PAGES,Math.ceil((first.total_count||0)/100));
    const rest=await Promise.all(Array.from({length:Math.max(0,pages-1)},(_,i)=>read(src,i+2)));
    return {runs:[first,...rest].flatMap(r=>r.workflow_runs||[]),cut:(first.total_count||0)>RUN_PAGES*100};
  }));
  const runs=lists.flatMap(l=>l.runs),cut=lists.some(l=>l.cut),r=lapRuns(runs,pr,laps.at(-1)?.at||'');
  const num=new RegExp(`(?:^|\\s|\\()(?:PR\\s*)?#${pr.number}\\b`,'i'),dispatched=runs.filter(x=>x.event==='workflow_dispatch'&&num.test(String(x.display_title||x.name||''))).slice(0,20);
  await Promise.all(dispatched.map(async x=>{try{x.jobs=await runJobs(base,x.id,gh);}catch{x.jobs=null;}}));
  // A rerun replaces a run's times with its latest attempt's, so the earlier attempts are read one by one.
  await Promise.all(dispatched.filter(x=>x.run_attempt>1).map(async x=>{
    const earlier=await Promise.all(Array.from({length:Math.min(x.run_attempt,MAX_ATTEMPTS)-1},async(_,i)=>{const n=x.run_attempt-1-i;
      try{const a=JSON.parse(await gh(['api',`${base}/actions/runs/${x.id}/attempts/${n}`]));a.jobs=JSON.parse(await gh(['api',`${base}/actions/runs/${x.id}/attempts/${n}/jobs?per_page=100`])).jobs||null;return a;}catch{return null;}}));
    x.attempts=[...earlier.filter(Boolean).reverse(),x];}));
  const sets=e2eByPush(laps,dispatched);r.e2e={...r.e2e,...sets,unread:dispatched.some(x=>!x.jobs)};
  // A batch GitHub could not read leaves its pushes' stations unknown rather than failing the whole summary.
  const nodes=await headContexts(pr.repo,laps.map(l=>l.oid),gh);
  for(const l of laps){const n=nodes.get(l.oid);l.stations=n?lapStations(n):{ci:null,images:null,rabbit:null};l.spans=n?lapSpans(n):{ci:null,images:null,rabbit:null};if(n){l.fails=lapFails(n);l.totals=lapTotals(n);l.failed=lapFailed(n);}}
  // A dispatched E2E keeps its own bar: merged into the PR's E2E checks just before it, it would sit in the round they ran in.
  for(const l of laps){withDispatchedE2E(l);const s=l.stations||{ci:null,images:null,rabbit:null};l.stations={...s,rabbit:rabbitVerdict(s.rabbit,l.findings,l.open,l.advice),advisor:r.gates.byHead[l.oid]||null};
    const e2e=[...(l.spans?.e2e||[]),...(l.e2eSpan||[])].sort((a,b)=>String(a.from).localeCompare(String(b.from)));
    l.spans={...(l.spans||{}),advisor:r.gates.spans[l.oid]||null,e2e:e2e.length?e2e:null};delete l.e2eSpan;}
  // Draft and ready for review over the PR's life, for the timeline's Ready row.
  const node=data.data?.repository?.pullRequest,draft={createdAt:node?.createdAt||null,isDraft:Boolean(node?.isDraft),events:(node?.timelineItems?.nodes||[]).filter(e=>e?.createdAt).map(e=>({at:e.createdAt,draft:e.__typename==='ConvertToDraftEvent'}))};
  return {since,laps,...r,draft,incomplete:incomplete||cut};
}
