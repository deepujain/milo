// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

// Merged PRs for the Receipt tab. One GraphQL request searches several repositories through aliases, pages with
// cursors, and reports the remaining quota, so a receipt costs a few requests per cache period however many tabs
// are open. GitHub search returns at most SEARCH_CAP results per query; beyond that a receipt is marked truncated.
// All-time receipts: GitHub answers a search with every nested field in about 10 seconds or returns HTTP 504,
// so only the first DETAIL_PAGE merges per repository carry check runs and file lists (ALL_DETAIL_BATCH
// repositories per request). Older pages are light, LIGHT_PAGE at a time, and print without those numbers.
export const REPO_BATCH=10,PER_PAGE=100,SEARCH_CAP=1000,DETAIL_PAGE=30,LIGHT_PAGE=50,ALL_DETAIL_BATCH=2,ALL_LIGHT_BATCH=3,RETRIES=2;
const LOGIN=/^[A-Za-z0-9](?:[A-Za-z0-9-]|\[bot\])*$/,REPO=/^[\w.-]+\/[\w.-]+$/;
const stamp=ms=>new Date(ms).toISOString().slice(0,19)+'+00:00';
const badInput=message=>Object.assign(new Error(message),{input:true});

// Dated receipts reach back to EARLIEST (a day early for time zones ahead of UTC). A window longer than
// LONG_DAYS (quarters and years) is long: it pages like All, with check runs and file lists on the newest only.
export const EARLIEST=Date.parse('2007-12-31T00:00:00Z'),LONG_DAYS=35;
export function mergedWindow(since,until,now=Date.now()){
  if(since==='all')return {since:null,until:null,all:true};
  const s=Date.parse(since),u=until?Date.parse(until):null;
  if(!Number.isFinite(s))throw badInput('Choose a valid start time.');
  if(s<EARLIEST||s>now+86400000)throw badInput('Receipts start in 2008.');
  if(u!=null&&(!Number.isFinite(u)||u<=s||u>now+366*86400000))throw badInput('Choose a valid end time.');
  const long=(u??now)-s>LONG_DAYS*86400000;
  return {since:new Date(s).toISOString(),until:u==null?null:new Date(u).toISOString(),...long?{long:true}:{}};
}

// gh failures become messages a person can act on. transient: worth another try.
export function githubFailure(error){
  const text=String(error?.stderr||'')+' '+String(error?.stdout||'')+' '+String(error?.message||'');
  if(/HTTP 50[234]|couldn't respond to your request in time|timed? ?out|ETIMEDOUT|ECONNRESET|socket hang up|killed|SIGTERM/i.test(text)||error?.killed)
    return {transient:true,message:'GitHub took too long to answer. Press PRINT again in a moment.'};
  if(/rate limit|rate_limit|quota/i.test(text))return {transient:false,message:error?.message&&!/^Command failed/.test(error.message)?error.message:'GitHub rate limit reached. Try again after the reset.'};
  if(/HTTP 401|Bad credentials|authentication|gh auth login|not logged in/i.test(text))return {transient:false,message:'GitHub rejected the sign-in. Run gh auth login, then press PRINT.'};
  if(/HTTP 403|Resource not accessible|SAML/i.test(text))return {transient:false,message:'GitHub refused access to one of these repositories.'};
  const line=String(error?.stderr||error?.message||'').split('\n').map(s=>s.replace(/^gh:\s*/,'').trim()).find(s=>s&&!/^Command failed/.test(s));
  return {transient:false,message:line?`GitHub could not complete the search: ${line.slice(0,160)}`:'GitHub could not complete the search.'};
}

// A project that shares its repository with others narrows each search by base branch (window.scope, by repository).
const scoped=(repo,window)=>{const q=window?.scope?.[repo.toLowerCase()];return q?` ${q}`:'';};
export function mergedSearch(repo,login,window){
  const {since,until,all}=window;
  if(all)return `is:pr is:merged author:${login} repo:${repo}${scoped(repo,window)} sort:created-desc`;
  const range=until?`${stamp(Date.parse(since))}..${stamp(Date.parse(until)-1000)}`:`>=${stamp(Date.parse(since))}`;
  return `is:pr is:merged author:${login} repo:${repo}${scoped(repo,window)} merged:${range}${window.long?' sort:created-desc':''}`;
}

// PRs closed without merging in the same window print as returns. One light page per repository; more are
// reported as incomplete rather than fetched.
export const RETURNS_PAGE=50;
export function closedSearch(repo,login,window){
  const {since,all}=window;
  if(all)return `is:pr is:closed is:unmerged author:${login} repo:${repo}${scoped(repo,window)} sort:updated-desc`;
  // GitHub's closed: index can miss a PR closed minutes ago; closing always updates it, so search updated: and
  // parseClosed keeps only PRs whose closedAt falls inside the window.
  return `is:pr is:closed is:unmerged author:${login} repo:${repo}${scoped(repo,window)} updated:>=${stamp(Date.parse(since))}`;
}
export function closedQuery(repos,login,window){
  if(!LOGIN.test(login))throw new Error('Unexpected GitHub login.');
  const parts=repos.map((repo,i)=>{
    if(!REPO.test(repo))throw new Error('Unexpected repository name.');
    return `c${i}:search(type:ISSUE,first:${RETURNS_PAGE},query:${JSON.stringify(closedSearch(repo,login,window))}){issueCount nodes{... on PullRequest{number title url closedAt merged additions deletions changedFiles commits{totalCount}}}}`;
  });
  return `query{rateLimit{remaining resetAt cost} ${parts.join(' ')}}`;
}
export function parseClosed(repos,data,window){
  const items=[];let incomplete=false;
  const from=window.since?Date.parse(window.since):-Infinity,to=window.until?Date.parse(window.until):Infinity;
  repos.forEach((repo,i)=>{
    const result=data?.[`c${i}`];if(!result)return;
    if(result.issueCount>(result.nodes||[]).length)incomplete=true;
    for(const n of result.nodes||[]){
      const at=Date.parse(n?.closedAt);if(!n?.number||n.merged||!(at>=from&&at<to))continue;
      items.push({repo,number:n.number,title:n.title,url:n.url,closedAt:n.closedAt,additions:n.additions||0,deletions:n.deletions||0,changedFiles:n.changedFiles||0,commits:n.commits?.totalCount||0});
    }
  });
  items.sort((a,b)=>Date.parse(a.closedAt)-Date.parse(b.closedAt)||a.repo.localeCompare(b.repo)||a.number-b.number);
  return {items,incomplete};
}

// Reviews you gave on other people's PRs in the same window. GitHub search finds PRs you reviewed but not when, so
// each PR carries your own reviews and parseReviewed keeps the PR only if one was submitted inside the window. One
// light page per repository; more are reported as incomplete rather than fetched.
export const REVIEWS_PAGE=50;
export function reviewedSearch(repo,login,window){
  const {since,all}=window;
  if(all)return `is:pr reviewed-by:${login} -author:${login} repo:${repo}${scoped(repo,window)} sort:updated-desc`;
  return `is:pr reviewed-by:${login} -author:${login} repo:${repo}${scoped(repo,window)} updated:>=${stamp(Date.parse(since))}`;
}
export function reviewedQuery(repos,login,window){
  if(!LOGIN.test(login))throw new Error('Unexpected GitHub login.');
  const parts=repos.map((repo,i)=>{
    if(!REPO.test(repo))throw new Error('Unexpected repository name.');
    return `v${i}:search(type:ISSUE,first:${REVIEWS_PAGE},query:${JSON.stringify(reviewedSearch(repo,login,window))}){issueCount nodes{... on PullRequest{number title url merged author{login} reviews(first:30,author:${JSON.stringify(login)}){nodes{state submittedAt}}}}}`;
  });
  return `query{rateLimit{remaining resetAt cost} ${parts.join(' ')}}`;
}
export function parseReviewed(repos,data,window){
  const items=[];let incomplete=false;
  const from=window.since?Date.parse(window.since):-Infinity,to=window.until?Date.parse(window.until):Infinity;
  repos.forEach((repo,i)=>{
    const result=data?.[`v${i}`];if(!result)return;
    if(result.issueCount>(result.nodes||[]).length)incomplete=true;
    for(const n of result.nodes||[]){
      if(!n?.number)continue;
      const mine=(n.reviews?.nodes||[]).filter(r=>r.state!=='PENDING'&&Date.parse(r.submittedAt)>=from&&Date.parse(r.submittedAt)<to).sort((a,b)=>Date.parse(a.submittedAt)-Date.parse(b.submittedAt));
      if(!mine.length)continue;
      const last=mine.at(-1),verdict=mine.some(r=>r.state==='APPROVED')?'APPROVED':last.state;
      items.push({repo,number:n.number,title:n.title,url:n.url,author:n.author?.login||'',merged:Boolean(n.merged),reviewedAt:last.submittedAt,verdict,rounds:mine.length});
    }
  });
  items.sort((a,b)=>Date.parse(a.reviewedAt)-Date.parse(b.reviewedAt)||a.repo.localeCompare(b.repo)||a.number-b.number);
  return {items,incomplete};
}

const DETAIL_FIELDS='files(first:100){nodes{path additions deletions}} lastCommit:commits(last:1){nodes{commit{statusCheckRollup{state contexts(first:1){checkRunCount checkRunCountsByState{state count}}}}}}';
// cursors[i] continues repos[i] after an earlier page; sizes[i] is its page size. detail:false leaves out check
// runs and file lists, which the receipt then omits for those PRs.
export function mergedQuery(repos,login,window,cursors=[],{sizes=[],detail=true}={}){
  if(!LOGIN.test(login))throw new Error('Unexpected GitHub login.');
  const parts=repos.map((repo,i)=>{
    if(!REPO.test(repo))throw new Error('Unexpected repository name.');
    const after=cursors[i]?`,after:${JSON.stringify(String(cursors[i]))}`:'';
    return `r${i}:search(type:ISSUE,first:${sizes[i]||PER_PAGE}${after},query:${JSON.stringify(mergedSearch(repo,login,window))}){issueCount pageInfo{hasNextPage endCursor} nodes{... on PullRequest{number title url mergedAt additions deletions changedFiles baseRefName headRefOid mergeCommit{oid} author{login} commits{totalCount} ${detail?DETAIL_FIELDS+' ':''}reviews(first:${detail?30:15}){totalCount nodes{state author{login}}} closingIssuesReferences(first:5){nodes{number url}}}}}`;
  });
  return `query{rateLimit{remaining resetAt cost} ${parts.join(' ')}}`;
}

const isBot=login=>/\[bot\]$|^(coderabbitai|copilot|github-actions|dependabot)$/i.test(login||'');
export const isTestPath=p=>/(^|\/)(tests?|__tests__|spec|specs|e2e)\/|\.(test|spec)\.[^/]+$|_test\.[^/]+$|(^|\/)test_[^/]+$/i.test(p);
export const isDocPath=p=>!isTestPath(p)&&/(^|\/)docs?\/|\.(md|mdx|rst|adoc)$/i.test(p);
// Line counts by file kind. Only complete file lists count, so a large PR never reports a partial share.
function fileShares(n){
  const files=n.files?.nodes;
  if(!Array.isArray(files)||files.length!==(n.changedFiles||0))return {testLines:null,docLines:null};
  const lines=pick=>files.filter(f=>pick(f.path||'')).reduce((s,f)=>s+(f.additions||0)+(f.deletions||0),0);
  return {testLines:lines(isTestPath),docLines:lines(isDocPath)};
}
// Check runs on the head commit, counted like the PR's Checks tab. Skipped and neutral runs pass there too.
// Null when GitHub omits the rollup.
const PASSING=new Set(['SUCCESS','SKIPPED','NEUTRAL']),WAITING=new Set(['QUEUED','IN_PROGRESS','PENDING','WAITING','REQUESTED']);
function checkCounts(rollup){
  const c=rollup?.contexts;
  if(!c||!Number.isInteger(c.checkRunCount)||!Array.isArray(c.checkRunCountsByState))return null;
  const sum=pick=>c.checkRunCountsByState.filter(s=>pick(s.state)).reduce((n,s)=>n+(s.count||0),0);
  const passed=sum(s=>PASSING.has(s)),waiting=sum(s=>WAITING.has(s));
  return {total:c.checkRunCount,passed,waiting,failed:Math.max(0,c.checkRunCount-passed-waiting)};
}
export function parseMerged(repos,data,window){
  const items=[];let incomplete=false;
  const from=window.since?Date.parse(window.since):-Infinity,to=window.until?Date.parse(window.until):Infinity;
  repos.forEach((repo,i)=>{
    const result=data?.[`r${i}`];if(!result)return;
    if(result.issueCount>(result.nodes||[]).length)incomplete=true;
    for(const n of result.nodes||[]){
      const at=Date.parse(n?.mergedAt);if(!n?.number||!(at>=from&&at<to))continue;
      const reviews=n.reviews?.nodes||[],author=n.author?.login;
      const people=reviews.filter(r=>r.author?.login&&r.author.login!==author&&!isBot(r.author.login));
      const approvers=[...new Set(people.filter(r=>r.state==='APPROVED').map(r=>r.author.login))];
      const reviewers=[...new Set([...approvers,...people.map(r=>r.author.login)])];
      items.push({repo,number:n.number,title:n.title,url:n.url,mergedAt:n.mergedAt,baseRefName:n.baseRefName,
        headSha:n.headRefOid||null,mergeSha:n.mergeCommit?.oid||null,...fileShares(n),
        additions:n.additions||0,deletions:n.deletions||0,changedFiles:n.changedFiles||0,commits:n.commits?.totalCount||0,
        reviews:n.reviews?.totalCount||0,approvals:approvers.length,changesRequested:reviews.filter(r=>r.state==='CHANGES_REQUESTED').length,reviewers,
        fixes:(n.closingIssuesReferences?.nodes||[]).map(x=>({number:x.number,url:x.url})),
        ci:n.lastCommit?.nodes?.[0]?.commit?.statusCheckRollup?.state||null,
        checks:checkCounts(n.lastCommit?.nodes?.[0]?.commit?.statusCheckRollup)});
    }
  });
  items.sort((a,b)=>Date.parse(a.mergedAt)-Date.parse(b.mergedAt)||a.repo.localeCompare(b.repo)||a.number-b.number);
  return {items,incomplete};
}

/* PRs a maintainer landed by pushing the commit and closing the PR (Apache Spark's merge script): GitHub's is:merged
   search never returns them, so they come from the stored PRs that carry recorded upstream credit. The close is when
   the merge script landed it; the landing commit comes from the credit record. */
export function creditedItems(prs,{login,repos,since,until,keep=()=>true}){
  const from=since?Date.parse(since):-Infinity,to=until?Date.parse(until):Infinity,want=new Set(repos.map(r=>r.toLowerCase()));
  return prs.filter(pr=>keep(pr)&&pr.state==='CLOSED'&&pr.acceptance&&want.has(pr.repo?.toLowerCase())&&pr.author?.login?.toLowerCase()===login.toLowerCase()&&Date.parse(pr.closedAt)>=from&&Date.parse(pr.closedAt)<to).map(pr=>{
    const people=(pr.reviews||[]).filter(r=>r.author?.login&&r.author.login!==pr.author.login&&!isBot(r.author.login));
    const approvers=[...new Set(people.filter(r=>r.state==='APPROVED').map(r=>r.author.login))];
    return {repo:pr.repo,number:pr.number,title:pr.title,url:pr.url,mergedAt:pr.closedAt,baseRefName:pr.baseRefName,
      headSha:pr.headRefOid||null,mergeSha:pr.acceptance.commitUrl?.match(/[a-f0-9]{7,40}$/i)?.[0]||null,credited:true,
      ...fileShares({files:{nodes:pr.files},changedFiles:pr.changedFiles}),
      additions:pr.additions||0,deletions:pr.deletions||0,changedFiles:pr.changedFiles||0,commits:pr.recentCommits?.total||0,
      reviews:(pr.reviews||[]).length,approvals:approvers.length,changesRequested:(pr.reviews||[]).filter(r=>r.state==='CHANGES_REQUESTED').length,
      reviewers:[...new Set([...approvers,...people.map(r=>r.author.login)])],
      fixes:(pr.closingIssuesReferences||[]).map(x=>({number:x.number,url:x.url})),ci:null,checks:null};
  });
}

// ttl / allTtl: freshness of a dated / all-time receipt. lowWater: remaining-quota level where new receipts wait
// for backoffMs, and where a long fetch stops early and reports itself incomplete.
// retryMs: first wait before retrying a GitHub timeout; each retry waits twice as long and asks for less.
export function createMergedReceipts({gh,now=()=>Date.now(),ttl=120000,allTtl=600000,lowWater=500,backoffMs=5*60000,retryMs=1000,sleep=ms=>new Promise(r=>setTimeout(r,ms))}){
  const entries=new Map(),quota={remaining:null,resetAt:null,backoffUntil:0};
  async function ask(chunk,login,window){
    return run(mergedQuery(chunk.map(s=>s.repo),login,window,chunk.map(s=>s.cursor),{sizes:chunk.map(s=>s.size),detail:chunk[0].detail}));
  }
  async function run(q){
    let out;
    try{out=await gh(['api','graphql','-f',`query=${q}`]);}
    catch(error){
      // gh exits non-zero when GraphQL reports errors, even when most of the data came back.
      let body=null;try{body=JSON.parse(error?.stdout||'');}catch{}
      if(body?.data)return body;
      throw error;
    }
    const res=JSON.parse(out);
    if(res.errors?.length&&!res.data)throw Object.assign(new Error(res.errors[0].message||'GitHub rejected the search.'),{stderr:res.errors[0].message||''});
    return res;
  }
  async function fetchAll(repos,login,window){
    const items=[],failures=[],heavy=window.all||window.long;let incomplete=false,truncated=false,requests=0,cost=0,answered=0;
    let pending=repos.map(repo=>({repo,cursor:null,fetched:0,tries:0,detail:true,size:heavy?DETAIL_PAGE:PER_PAGE}));
    while(pending.length){
      const kind=pending[0].detail,batch=pending[0].tries?1:heavy?(kind?ALL_DETAIL_BATCH:ALL_LIGHT_BATCH):REPO_BATCH;
      const chunk=[],rest=[];
      for(const s of pending)(chunk.length<batch&&s.detail===kind?chunk:rest).push(s);
      let res;
      try{requests++;res=await ask(chunk,login,window);}
      catch(error){
        const f=githubFailure(error),head=chunk[0];
        if(f.transient&&head.tries<RETRIES){
          chunk.forEach(s=>s.tries++);
          await sleep(retryMs*2**(head.tries-1));
          if(chunk.length>1)pending=[head,...rest,...chunk.slice(1)];
          else{head.size=Math.max(10,Math.floor(head.size/2));pending=[head,...rest];}
          continue;
        }
        failures.push(f.message);incomplete=true;pending=rest;continue;
      }
      answered++;
      if(res.errors?.length)incomplete=true;
      items.push(...parseMerged(chunk.map(s=>s.repo),res.data,window).items);
      const again=[];
      chunk.forEach((s,i)=>{
        s.tries=0;
        const r=res.data?.[`r${i}`];if(!r){incomplete=true;return;}
        s.fetched+=(r.nodes||[]).length;
        const next=r.pageInfo?.hasNextPage&&r.pageInfo.endCursor;
        if(next&&s.fetched<SEARCH_CAP){s.cursor=r.pageInfo.endCursor;if(heavy&&s.detail){s.detail=false;s.size=LIGHT_PAGE;}s.size=Math.min(s.size,SEARCH_CAP-s.fetched);again.push(s);return;}
        if((r.issueCount||0)>s.fetched||next){if(s.fetched>=SEARCH_CAP)truncated=true;else incomplete=true;}
      });
      pending=[...rest,...again];
      const rl=res.data?.rateLimit;if(rl){quota.remaining=rl.remaining;quota.resetAt=rl.resetAt;cost+=rl.cost||0;}
      if(pending.length&&quota.remaining!=null&&quota.remaining<lowWater){incomplete=true;break;}
    }
    if(!answered&&failures.length)throw Object.assign(new Error(failures[0]),{github:true});
    const seen=new Set(),unique=items.filter(i=>{const k=i.repo+'#'+i.number;if(seen.has(k))return false;seen.add(k);return true;});
    unique.sort((a,b)=>Date.parse(a.mergedAt)-Date.parse(b.mergedAt)||a.repo.localeCompare(b.repo)||a.number-b.number);
    // Returns are a side table: a failed or skipped search leaves them out and marks the receipt incomplete, never voids it.
    const returned=[];
    for(let k=0;k<repos.length;k+=REPO_BATCH){
      if(quota.remaining!=null&&quota.remaining<lowWater){incomplete=true;break;}
      const chunk=repos.slice(k,k+REPO_BATCH);
      try{requests++;const res=await run(closedQuery(chunk,login,window));const got=parseClosed(chunk,res.data,window);returned.push(...got.items);if(got.incomplete||res.errors?.length)incomplete=true;
        const rl=res.data?.rateLimit;if(rl){quota.remaining=rl.remaining;quota.resetAt=rl.resetAt;cost+=rl.cost||0;}}
      catch(error){failures.push(githubFailure(error).message);incomplete=true;}
    }
    returned.sort((a,b)=>Date.parse(a.closedAt)-Date.parse(b.closedAt)||a.repo.localeCompare(b.repo)||a.number-b.number);
    // Reviews are a side table too: a failed search leaves them out and marks the receipt incomplete.
    const reviewed=[];
    for(let k=0;k<repos.length;k+=REPO_BATCH){
      if(quota.remaining!=null&&quota.remaining<lowWater){incomplete=true;break;}
      const chunk=repos.slice(k,k+REPO_BATCH);
      try{requests++;const res=await run(reviewedQuery(chunk,login,window));const got=parseReviewed(chunk,res.data,window);reviewed.push(...got.items);if(got.incomplete||res.errors?.length)incomplete=true;
        const rl=res.data?.rateLimit;if(rl){quota.remaining=rl.remaining;quota.resetAt=rl.resetAt;cost+=rl.cost||0;}}
      catch(error){failures.push(githubFailure(error).message);incomplete=true;}
    }
    reviewed.sort((a,b)=>Date.parse(a.reviewedAt)-Date.parse(b.reviewedAt)||a.repo.localeCompare(b.repo)||a.number-b.number);
    return {items:unique,returned,reviewed,incomplete,truncated,detailed:heavy?DETAIL_PAGE:null,requests,cost,failures:failures.slice(0,3)};
  }
  function view(entry,extra={}){
    const t=now();
    return {...entry.value,observedAt:new Date(entry.at).toISOString(),remaining:quota.remaining,
      backoff:quota.backoffUntil>t?{until:new Date(quota.backoffUntil).toISOString(),remaining:quota.remaining}:null,...extra};
  }
  async function get({login,repos,since,until=null,scope=null}){
    const window={...mergedWindow(since,until,now()),...(scope?{scope}:{})};
    const list=[...new Set(repos)].sort(),key=[login,window.all?'all':window.since,window.until,...list,JSON.stringify(scope||{})].join('|');
    const t=now(),fresh=window.all||window.long?allTtl:ttl;
    for(const [k,e] of entries)if(!e.pending&&t-e.at>3600000)entries.delete(k);
    let entry=entries.get(key);
    if(entry?.pending){try{return view(await entry.pending);}catch(error){if(entry.value)return view(entry,{stale:true,error:error.message});throw error;}}
    if(entry?.value&&(t-entry.at<fresh||quota.backoffUntil>t))return view(entry);
    if(!list.length)return {items:[],incomplete:false,truncated:false,observedAt:new Date(t).toISOString(),remaining:quota.remaining,backoff:null};
    if(quota.backoffUntil>t)throw Object.assign(new Error('GitHub quota is low. The receipt prints again after '+new Date(quota.backoffUntil).toLocaleTimeString()+'.'),{backoff:true});
    const previous=entry?.value?entry:null;
    entry={at:previous?.at||t,value:previous?.value,pending:null};entries.set(key,entry);
    entry.pending=fetchAll(list,login,window).then(value=>{
      entry.value=value;entry.at=now();
      if(quota.remaining!=null&&quota.remaining<lowWater){
        const reset=Date.parse(quota.resetAt)||0;
        quota.backoffUntil=quota.remaining<Math.max(50,lowWater/10)&&reset>now()?reset:now()+backoffMs;
      }else quota.backoffUntil=0;
      return entry;
    }).finally(()=>{entry.pending=null;});
    try{return view(await entry.pending);}
    catch(error){
      if(previous){entry.value=previous.value;entry.at=previous.at;return view(entry,{stale:true,error:error.message});}
      entries.delete(key);throw error;
    }
  }
  return {get};
}
