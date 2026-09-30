// Merged PRs for the Receipt tab. One GraphQL request searches several repositories through aliases, pages with
// cursors, and reports the remaining quota, so a receipt costs a few requests per cache period however many tabs
// are open. GitHub search returns at most SEARCH_CAP results per query; beyond that a receipt is marked truncated.
export const REPO_BATCH=10,ALL_BATCH=4,PER_PAGE=100,SEARCH_CAP=1000;
const LOGIN=/^[A-Za-z0-9](?:[A-Za-z0-9-]|\[bot\])*$/,REPO=/^[\w.-]+\/[\w.-]+$/;
const stamp=ms=>new Date(ms).toISOString().slice(0,19)+'+00:00';

export function mergedWindow(since,until,now=Date.now()){
  if(since==='all')return {since:null,until:null,all:true};
  const s=Date.parse(since),u=until?Date.parse(until):null;
  if(!Number.isFinite(s))throw new Error('Choose a valid start time.');
  if(s<now-35*86400000||s>now+86400000)throw new Error('Receipts cover the last five weeks.');
  if(u!=null&&(!Number.isFinite(u)||u<=s))throw new Error('Choose a valid end time.');
  return {since:new Date(s).toISOString(),until:u==null?null:new Date(u).toISOString()};
}

export function mergedSearch(repo,login,{since,until,all}){
  if(all)return `is:pr is:merged author:${login} repo:${repo} sort:created-desc`;
  const range=until?`${stamp(Date.parse(since))}..${stamp(Date.parse(until)-1000)}`:`>=${stamp(Date.parse(since))}`;
  return `is:pr is:merged author:${login} repo:${repo} merged:${range}`;
}

// cursors[i] continues repos[i] after an earlier page.
export function mergedQuery(repos,login,window,cursors=[]){
  if(!LOGIN.test(login))throw new Error('Unexpected GitHub login.');
  const parts=repos.map((repo,i)=>{
    if(!REPO.test(repo))throw new Error('Unexpected repository name.');
    const after=cursors[i]?`,after:${JSON.stringify(String(cursors[i]))}`:'';
    return `r${i}:search(type:ISSUE,first:${PER_PAGE}${after},query:${JSON.stringify(mergedSearch(repo,login,window))}){issueCount pageInfo{hasNextPage endCursor} nodes{... on PullRequest{number title url mergedAt additions deletions changedFiles baseRefName headRefOid mergeCommit{oid} files(first:100){nodes{path additions deletions}} author{login} commits{totalCount} lastCommit:commits(last:1){nodes{commit{statusCheckRollup{state contexts(first:1){checkRunCount checkRunCountsByState{state count}}}}}} reviews(first:30){totalCount nodes{state author{login}}} closingIssuesReferences(first:5){nodes{number url}}}}}`;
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

// ttl / allTtl: freshness of a dated / all-time receipt. lowWater: remaining-quota level where new receipts wait
// for backoffMs, and where a long fetch stops early and reports itself incomplete.
export function createMergedReceipts({gh,now=()=>Date.now(),ttl=120000,allTtl=600000,lowWater=500,backoffMs=5*60000}){
  const entries=new Map(),quota={remaining:null,resetAt:null,backoffUntil:0};
  async function fetchAll(repos,login,window){
    const items=[];let incomplete=false,truncated=false;
    let pending=repos.map(repo=>({repo,cursor:null,fetched:0}));
    const batch=window.all?ALL_BATCH:REPO_BATCH;
    while(pending.length){
      const chunk=pending.slice(0,batch),rest=pending.slice(batch);
      const res=JSON.parse(await gh(['api','graphql','-f',`query=${mergedQuery(chunk.map(s=>s.repo),login,window,chunk.map(s=>s.cursor))}`]));
      if(res.errors?.length&&!res.data)throw new Error(res.errors[0].message||'GitHub rejected the merged PR search.');
      items.push(...parseMerged(chunk.map(s=>s.repo),res.data,window).items);
      const again=[];
      chunk.forEach((s,i)=>{
        const r=res.data?.[`r${i}`];if(!r){incomplete=true;return;}
        s.fetched+=(r.nodes||[]).length;
        const next=r.pageInfo?.hasNextPage&&r.pageInfo.endCursor;
        if(next&&s.fetched<SEARCH_CAP){s.cursor=r.pageInfo.endCursor;again.push(s);return;}
        if((r.issueCount||0)>s.fetched||next){if(s.fetched>=SEARCH_CAP)truncated=true;else incomplete=true;}
      });
      pending=[...rest,...again];
      const rl=res.data?.rateLimit;if(rl){quota.remaining=rl.remaining;quota.resetAt=rl.resetAt;}
      if(pending.length&&quota.remaining!=null&&quota.remaining<lowWater){incomplete=true;break;}
    }
    const seen=new Set(),unique=items.filter(i=>{const k=i.repo+'#'+i.number;if(seen.has(k))return false;seen.add(k);return true;});
    unique.sort((a,b)=>Date.parse(a.mergedAt)-Date.parse(b.mergedAt)||a.repo.localeCompare(b.repo)||a.number-b.number);
    return {items:unique,incomplete,truncated};
  }
  function view(entry,extra={}){
    const t=now();
    return {...entry.value,observedAt:new Date(entry.at).toISOString(),remaining:quota.remaining,
      backoff:quota.backoffUntil>t?{until:new Date(quota.backoffUntil).toISOString(),remaining:quota.remaining}:null,...extra};
  }
  async function get({login,repos,since,until=null}){
    const window=mergedWindow(since,until,now());
    const list=[...new Set(repos)].sort(),key=[login,window.all?'all':window.since,window.until,...list].join('|');
    const t=now(),fresh=window.all?allTtl:ttl;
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
