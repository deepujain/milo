// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

/* Live repository facts the readiness checklist needs beyond the PR itself. Each fact is null when GitHub could not be
   read, so the checklist reports "needs assessment" instead of guessing. */
import {maintainerFeedback} from './quality.js';
import { gitHooks } from './git-hooks.js';
import { MINOR_SEVERITY } from '../public/readiness.js';
import { BOT } from '../public/pr-status.js';
const rabbit=/^coderabbit(?:ai)?(?:\[bot\])?$/i;
const json=async(gh,args)=>JSON.parse(await gh(args));
const settle=async fn=>{try{return {ok:true,value:await fn()};}catch(error){return {ok:false,error};}};
const notFound=e=>/HTTP 404|Not Found/i.test(String(e?.stderr||e?.message||''));

export async function branchRules(gh,repo,base){
 const [rules,classic]=await Promise.all([
  settle(()=>json(gh,['api',`repos/${repo}/rules/branches/${encodeURIComponent(base)}`])),
  settle(()=>json(gh,['api',`repos/${repo}/branches/${encodeURIComponent(base)}/protection`])),
 ]);
 const classicKnown=classic.ok||notFound(classic.error);
 if(!rules.ok&&!classicKnown)return {required:null,signaturesRequired:null,threadsRequired:null};
 const list=rules.ok&&Array.isArray(rules.value)?rules.value:[],p=classic.ok?classic.value:{};
 const required=new Set([...list.filter(r=>r.type==='required_status_checks').flatMap(r=>(r.parameters?.required_status_checks||[]).map(c=>c.context)),
  ...(p.required_status_checks?.contexts||[]),...(p.required_status_checks?.checks||[]).map(c=>c.context)].filter(Boolean));
 return {required:[...required],signaturesRequired:list.some(r=>r.type==='required_signatures')||Boolean(p.required_signatures?.enabled),
  threadsRequired:list.some(r=>r.type==='pull_request'&&r.parameters?.required_review_thread_resolution)||Boolean(p.required_conversation_resolution?.enabled)};
}

// Read from the PR's base: a release line such as v1 can drop the config the default branch carries.
export async function hasCodeRabbitConfig(gh,repo,ref=''){
 let missing=0;
 const at=ref?`?ref=${encodeURIComponent(ref)}`:'';
 for(const f of ['.coderabbit.yaml','.coderabbit.yml']){const r=await settle(()=>gh(['api',`repos/${repo}/contents/${f}${at}`,'--jq','.name']));if(r.ok)return true;if(notFound(r.error))missing++;}
 return missing===2?false:null;
}

// How many GitHub Actions workflow files the branch defines: 0 when it has none, null when GitHub could not say.
export async function workflowFiles(gh,repo,ref){
 const dir=await settle(()=>json(gh,['api',`repos/${repo}/contents/.github/workflows?ref=${encodeURIComponent(ref)}`]));
 if(!dir.ok)return notFound(dir.error)?0:null;
 return (Array.isArray(dir.value)?dir.value:[]).filter(f=>/\.ya?ml$/.test(f.name)).length;
}

/* Workflows whose triggers name ready_for_review. A pull_request trigger without types does not fire on promotion.
   pushes says whether it also runs on a new head; one that lists types without synchronize runs once, on promotion.
   target marks one only pull_request_target starts, whose runs carry the base commit rather than the PR head. Each file
   is read by its blob hash, so PRs whose workflows match share one read that never goes stale. */
export async function readyWorkflows(gh,repo,ref){
 const dir=await settle(()=>json(gh,['api',`repos/${repo}/contents/.github/workflows?ref=${encodeURIComponent(ref)}`]));
 if(!dir.ok)return notFound(dir.error)?[]:null;
 const files=(Array.isArray(dir.value)?dir.value:[]).filter(f=>/\.ya?ml$/.test(f.name)).slice(0,80),texts=[];
 for(let i=0;i<files.length;i+=10)texts.push(...await Promise.all(files.slice(i,i+10).map(f=>settle(()=>gh(['api','-H','Accept: application/vnd.github.raw',/^[0-9a-f]{40}$/.test(f.sha||'')?`repos/${repo}/git/blobs/${f.sha}`:`repos/${repo}/contents/${f.path}?ref=${encodeURIComponent(ref)}`])))));
 if(texts.some(t=>!t.ok))return null;
 const raw=v=>{const s=String(v??'');if(!/^\s*\{/.test(s))return s;try{const j=JSON.parse(s);return j.encoding==='base64'?Buffer.from(j.content||'','base64').toString('utf8'):s;}catch{return s;}};
 return files.map((f,i)=>({f,text:raw(texts[i].value)})).filter(x=>/\bready_for_review\b/.test(x.text)).map(({f,text})=>({name:/^name:\s*["']?(.+?)["']?\s*$/m.exec(text)?.[1]||f.name,file:f.path,pushes:/\bsynchronize\b/.test(text),target:!/^\s*pull_request\s*:/m.test(text),...prPathFilters(text)}));
}

// The paths and paths-ignore lists under the pull_request trigger, which decide whether it starts for a PR's files.
export function prPathFilters(text){
 const lines=String(text).split('\n'),indent=l=>l.match(/^ */)[0].length,blank=l=>!l.trim()||/^\s*#/.test(l);
 const start=lines.findIndex(l=>/^\s*pull_request(?:_target)?\s*:\s*(#.*)?$/.test(l));if(start<0)return {};
 const base=indent(lines[start]),out={};
 for(let i=start+1;i<lines.length;i++){
  const l=lines[i];if(blank(l))continue;if(indent(l)<=base)break;
  const m=/^\s*(paths|paths-ignore)\s*:\s*(.*?)\s*(#.*)?$/.exec(l);if(!m)continue;
  const unq=s=>s.trim().replace(/^["']|["']$/g,''),key=m[1]==='paths'?'paths':'pathsIgnore';
  if(m[2].startsWith('['))out[key]=m[2].replace(/^\[|\]$/g,'').split(',').map(unq).filter(Boolean);
  else{const list=[],own=indent(l);for(let j=i+1;j<lines.length;j++){const x=lines[j];if(blank(x))continue;const item=/^\s*-\s*(.+?)\s*(#.*)?$/.exec(x);if(!item||indent(x)<own)break;list.push(unq(item[1]));i=j;}out[key]=list;}
 }
 return out;
}

export async function commitVerification(gh,repo,number){
 const pages=await json(gh,['api',`repos/${repo}/pulls/${number}/commits?per_page=100`,'--paginate','--slurp']);
 const commits=pages.flat();
 return {total:commits.length,unverified:commits.filter(c=>!c.commit?.verification?.verified).length};
}

export async function reviewThreads(gh,repo,number){
 const [owner,name]=repo.split('/');
 const q='query($o:String!,$n:String!,$num:Int!,$after:String){repository(owner:$o,name:$n){pullRequest(number:$num){url author{login} reviewThreads(first:100,after:$after){pageInfo{hasNextPage endCursor} nodes{isResolved isOutdated path line originalLine comments(first:1){nodes{author{login} authorAssociation url body}}}}}}}';
 // Long-running PRs pass 100 threads, and the newest ones are the ones still open, so every page is read (bounded).
 let pr=null,nodes=[],after=null;
 for(let page=0;page<10;page++){
  const d=await json(gh,['api','graphql','-f',`query=${q}`,'-F',`o=${owner}`,'-F',`n=${name}`,'-F',`num=${number}`,...(after?['-F',`after=${after}`]:[])]);
  pr=d.data?.repository?.pullRequest;if(!pr)throw new Error('PR not found.');
  nodes.push(...pr.reviewThreads.nodes);
  if(!pr.reviewThreads.pageInfo?.hasNextPage)break;after=pr.reviewThreads.pageInfo.endCursor;
 }
 const bot=t=>BOT.test(t.comments?.nodes?.[0]?.author?.login||'');
 const count=open=>{const mine=open.filter(t=>rabbit.test(t.comments?.nodes?.[0]?.author?.login||''));
  const rabbitItems=mine.slice(0,30).map(t=>{const c=t.comments.nodes[0];return {...rabbitFinding(c.body),path:t.path||'',line:t.line??t.originalLine??null,url:c.url||'',...(t.isOutdated&&{outdated:true})};});
  return {unresolved:open.length,bots:open.filter(bot).length,humans:open.filter(t=>!bot(t)).length,rabbit:mine.length,rabbitItems,url:`${pr.url}/files`};};
 /* An outdated thread no longer points at current code, so it is left out; where the base requires every conversation
    resolved it still blocks the merge, so that count (withOutdated) is what such a base is read with. */
 const unresolved=nodes.filter(t=>!t.isResolved);
 const feedback=maintainerFeedback(nodes.map(t=>t.comments?.nodes?.[0]),pr.author?.login);
 const extra=feedback.length?{feedback}:{};
 return {...count(unresolved.filter(t=>!t.isOutdated)),...extra,withOutdated:{...count(unresolved),...extra}};
}

// A CodeRabbit inline comment opens with "**Category** | **Severity** | **Effort**", or in its newer form an HTML marker
// and "**<icon> Severity** · **Category** · **Effort**", then a bold one-line title, sometimes after a collapsed
// <details> block of the analysis it ran.
const plainBits=s=>s.replace(/\*\*/g,'').replace(/[\p{Extended_Pictographic}\uFE0F]/gu,'').replace(/_/g,'').trim();
export function rabbitFinding(body=''){
 const clean=String(body).replace(/<!--[\s\S]*?-->/g,'').replace(/<\/?(?:picture|img|source|sub|i|b|br)\b[^>]*>/gi,'').replace(/^\s*\n/,'').trimStart();
 const [head='',...rest]=clean.split('\n'),sep=head.includes('|')?'|':/\*\*\s*·\s*\*\*/.test(head)?'·':'',bits=sep?head.split(sep).map(plainBits).filter(Boolean):[];
 const text=(bits.length?rest.join('\n'):clean).replace(/<details>[\s\S]*?<\/details>/g,'');
 const title=plainBits(text.match(/\*\*([^*\n]{4,200})\*\*/)?.[1]||'')||plainBits(text.split('\n').find(l=>l.trim())||'');
 const severity=bits.find(b=>/^(critical|major|minor|trivial|info)$/i.test(b))||null;
 const category=bits.find(b=>b!==severity)||null;
 return {title:title.replace(/\.$/,'').slice(0,160)||'CodeRabbit finding',category,severity,effort:bits.find(b=>b!==category&&b!==severity)||null};
}
// A thread CodeRabbit rates minor or below is advice in every view; anything else, or no rating, blocks.
export const rabbitBlocks=body=>!MINOR_SEVERITY.test(String(rabbitFinding(body).severity||''));

export async function rabbitStatus(gh,repo,head){
 const pages=await json(gh,['api',`repos/${repo}/commits/${head}/statuses?per_page=100`,'--paginate','--slurp']);
 const s=pages.flat().filter(x=>rabbit.test(x.context)).sort((a,b)=>String(b.updated_at||b.created_at).localeCompare(String(a.updated_at||a.created_at)))[0];
 return s?{state:s.state,description:s.description||'',at:s.updated_at||s.created_at,url:s.target_url||''}:null;
}

// The title of CodeRabbit's check run on the head, such as "No files to review": the PR list's checks carry no title.
export async function rabbitCheckTitle(gh,repo,head){
 const runs=(await json(gh,['api',`repos/${repo}/commits/${head}/check-runs?check_name=CodeRabbit&per_page=10`]))?.check_runs||[];
 return runs.sort((a,b)=>String(b.completed_at||b.started_at).localeCompare(String(a.completed_at||a.started_at)))[0]?.output?.title||null;
}

// Who approved recently merged PRs, most active first. Only members and collaborators count, so drive-by approvals do not.
export async function recentReviewers(gh,repo,{days=7,now=Date.now()}={}){
 const since=new Date(now-days*86400000).toISOString().slice(0,10);
 const q='query($q:String!){search(query:$q,type:ISSUE,first:100){nodes{... on PullRequest{author{login} reviews(states:APPROVED,first:20){nodes{author{login} authorAssociation}}}}}}';
 const data=await json(gh,['api','graphql','-f',`q=repo:${repo} is:pr is:merged merged:>=${since}`,'-f',`query=${q}`]);
 const counts=new Map();
 for(const pr of data?.data?.search?.nodes||[])for(const r of new Map((pr.reviews?.nodes||[]).map(r=>[r.author?.login,r])).values()){
  const login=r.author?.login;
  if(!login||login===pr.author?.login||/\[bot\]$|-bot$/i.test(login)||!['OWNER','MEMBER','COLLABORATOR'].includes(r.authorAssociation))continue;
  counts.set(login,(counts.get(login)||0)+1);
 }
 return [...counts].map(([login,approvals])=>({login,approvals})).sort((a,b)=>b.approvals-a.approvals||a.login.localeCompare(b.login));
}

// The reviewers GitHub itself suggests for this PR in its reviewer picker, from who wrote and reviewed the code it changes.
export async function githubSuggested(gh,pr){
 const [owner,name]=pr.repo.split('/');
 const q=`query{repository(owner:${JSON.stringify(owner)},name:${JSON.stringify(name)}){pullRequest(number:${Number(pr.number)}){author{login} suggestedReviewers{isAuthor reviewer{login}}}}}`;
 const node=(await json(gh,['api','graphql','-f',`query=${q}`]))?.data?.repository?.pullRequest;
 return (node?.suggestedReviewers||[]).map(s=>s.reviewer?.login).filter(l=>l&&l!==node?.author?.login&&!/\[bot\]$|-bot$/i.test(l));
}

export async function readinessFacts(pr,gh,{gateNames=[],defaultBranch='',workflows=readyWorkflows,workflowCount=workflowFiles,reviewers=recentReviewers,suggest=githubSuggested}={}){
 const v=r=>r.ok?r.value:null;
 const skipped=(pr.statusCheckRollup||[]).some(c=>/^coderabbit$/i.test(c.name||'')&&/^skipped$/i.test(c.conclusion||'')&&!c.title);
 const [rules,config,ready,commits,threads,status,ref,recent,hooks,gitSuggested,rabbitTitle,files]=await Promise.all([
  settle(()=>branchRules(gh,pr.repo,pr.baseRefName||'main')),settle(()=>hasCodeRabbitConfig(gh,pr.repo,pr.baseRefName||'')),settle(()=>workflows(gh,pr.repo,pr.baseRefName||'main')),
  settle(()=>commitVerification(gh,pr.repo,pr.number)),settle(()=>reviewThreads(gh,pr.repo,pr.number)),settle(()=>rabbitStatus(gh,pr.repo,pr.headRefOid)),
  settle(async()=>(await json(gh,['api',`repos/${pr.repo}/git/ref/pull/${pr.number}/head`]))?.object?.sha||null),
  settle(()=>reviewers(gh,pr.repo)),settle(()=>gitHooks(gh,pr.repo,pr.headRefOid)),settle(()=>suggest(gh,pr)),settle(async()=>skipped?rabbitCheckTitle(gh,pr.repo,pr.headRefOid):null),
  settle(()=>workflowCount(gh,pr.repo,pr.baseRefName||'main')),
 ]);
 const t=v(threads),all=v(rules)?.threadsRequired&&t?.withOutdated?t.withOutdated:t;
 return {head:pr.headRefOid,required:v(rules)?.required??null,signaturesRequired:v(rules)?.signaturesRequired??null,threadsRequired:v(rules)?.threadsRequired??null,coderabbitConfig:v(config),readyWorkflows:v(ready),workflowFiles:v(files),
  commits:v(commits),threads:all&&(({withOutdated,...x})=>x)(all),rabbit:v(status),pullRef:v(ref),recentReviewers:v(recent),githubSuggested:v(gitSuggested),hooks:v(hooks),rabbitCheckTitle:v(rabbitTitle),gateNames,defaultBranch,fetchedAt:new Date().toISOString()};
}
