/* Open issues assigned to you, each with the PR that addresses it and where that PR stands. GitHub links a PR to an
   issue through a closing keyword or the Development sidebar; both appear as closedByPullRequestsReferences. A PR that
   only mentions the issue ("Part of #12589") is not linked, so your own PRs that mention it count too, marked as
   mentions. Shared by the server, which reads GitHub, and the page, which prefers its own richer status for PRs it
   already tracks. */
export const ASSIGNED_LIMIT=100;
const PR_FIELDS='number title url state isDraft mergedAt updatedAt author{login} reviewDecision repository{nameWithOwner} commits(last:1){nodes{commit{statusCheckRollup{state}}}}';
export function assignedQuery(repos,login){
 const scope=repos.map(r=>`repo:${r}`).join(' ');
 return `query{search(query:${JSON.stringify(`${scope} is:issue is:open assignee:${login} sort:updated-desc`)},type:ISSUE,first:${ASSIGNED_LIMIT}){issueCount nodes{... on Issue{number title url updatedAt createdAt repository{nameWithOwner} labels(first:6){nodes{name}} closedByPullRequestsReferences(first:6,includeClosedPrs:true){nodes{${PR_FIELDS}}} timelineItems(last:25,itemTypes:[CROSS_REFERENCED_EVENT]){nodes{... on CrossReferencedEvent{source{... on PullRequest{${PR_FIELDS}}}}}}}}}}`;
}

const ci=p=>String(p.commits?.nodes?.[0]?.commit?.statusCheckRollup?.state||'').toUpperCase()||null;
const pr=(p,mentioned)=>({number:p.number,title:String(p.title||''),url:p.url,repo:p.repository?.nameWithOwner||'',
 state:p.mergedAt?'MERGED':String(p.state||'').toUpperCase(),draft:Boolean(p.isDraft),author:p.author?.login||null,review:p.reviewDecision||null,ci:ci(p),updatedAt:p.updatedAt||null,
 ...(mentioned?{mentioned:true}:{})});
export function normalizeAssigned(data,{login}={}){
 const s=data?.search||{},me=String(login||'').toLowerCase();
 const items=(s.nodes||[]).filter(i=>i&&i.number&&i.url).map(i=>{
  const linked=(i.closedByPullRequestsReferences?.nodes||[]).filter(p=>p&&p.url).map(p=>pr(p,false)),seen=new Set(linked.map(p=>p.url));
  const mentioned=me?(i.timelineItems?.nodes||[]).map(n=>n?.source).filter(p=>p?.url&&String(p.author?.login||'').toLowerCase()===me&&!seen.has(p.url)&&seen.add(p.url)).map(p=>pr(p,true)):[];
  return {repo:i.repository?.nameWithOwner||'',number:i.number,title:String(i.title||''),url:i.url,updatedAt:i.updatedAt||null,createdAt:i.createdAt||null,
   labels:(i.labels?.nodes||[]).map(l=>l.name).filter(Boolean),prs:[...linked,...mentioned]};
 });
 // One PR often mentions several sibling issues ("Slice 3, follows #12589"). It belongs most to the issue it alone mentions.
 const reach=new Map();for(const i of items)for(const p of i.prs)if(p.mentioned)reach.set(p.url,(reach.get(p.url)||0)+1);
 for(const i of items)for(const p of i.prs)if(p.mentioned)p.reach=reach.get(p.url);
 return {total:Number(s.issueCount)||items.length,items};
}

/* The PR that says most about the issue: a linked one before one that only mentions it, then open before merged before
   closed unmerged, then the mention fewest of your assigned issues share, then the newest. */
const RANK={OPEN:0,MERGED:1,CLOSED:2};
export function mainPR(issue){
 return [...(issue.prs||[])].sort((a,b)=>Number(Boolean(a.mentioned))-Number(Boolean(b.mentioned))||(RANK[a.state]??3)-(RANK[b.state]??3)
  ||(a.reach||1)-(b.reach||1)||String(b.updatedAt||'').localeCompare(String(a.updatedAt||'')))[0]||null;
}

/* Where the issue stands, from its main PR. Review comes before CI: a requested change is the author's next step even
   while checks run. */
export function assignedStatus(issue){
 const pr=mainPR(issue);
 if(!pr)return {key:'no-pr',label:'No PR yet',tone:'muted'};
 if(pr.state==='MERGED')return {key:'merged',label:'PR merged, issue still open',tone:'green',pr};
 if(pr.state==='CLOSED')return {key:'closed',label:'PR closed without merging',tone:'amber',pr};
 if(pr.draft)return {key:'draft',label:'Draft PR',tone:'muted',pr};
 if(pr.review==='CHANGES_REQUESTED')return {key:'changes',label:'Changes requested',tone:'red',pr};
 if(['FAILURE','ERROR'].includes(pr.ci))return {key:'ci-failed',label:'Checks failing',tone:'red',pr};
 if(['PENDING','EXPECTED'].includes(pr.ci))return {key:'ci-running',label:'Checks running',tone:'purple',pr};
 if(pr.review==='APPROVED')return {key:'approved',label:'Approved',tone:'green',pr};
 return {key:'review',label:'In review',tone:'blue',pr};
}
