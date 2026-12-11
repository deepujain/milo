// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import {mkdtemp,readFile,rm,writeFile} from 'node:fs/promises';
import {homedir,tmpdir} from 'node:os';
import {join} from 'node:path';

const opening='<summary>Authoring session — opening</summary>';
const sha=/^[0-9a-f]{40}$/;
const json=async(gh,args)=>JSON.parse(await gh(args));
const diagnostic=error=>String(error.stderr||error.message||error).trim().split('\n')[0];
const sameLogin=(a,b)=>Boolean(a&&b&&a.toLowerCase()===b.toLowerCase());
const isMaintainer=async(gh,repo,login)=>['admin','maintain'].includes((await json(gh,
 ['api',`repos/${repo}/collaborators/${encodeURIComponent(login)}/permission`])).role_name);

async function openingComments(gh,repo,pr,policy){
 const pages=await json(gh,['api','--paginate','--slurp',`repos/${repo}/issues/${pr.number}/comments?per_page=100`]);
 const eligible=[];
 for(const c of pages.flat().filter(c=>c.body?.includes(opening))){
  if(c.user?.id===pr.user.id){eligible.push(c);continue;}
  if(!policy.maintainers||!c.user?.login)continue;
  if(await isMaintainer(gh,repo,c.user.login))eligible.push(c);
 }
 return eligible;
}

// Homebrew's rustup is keg-only, so its proxies are often missing from a server's PATH.
export const rustcCommands=(home=homedir())=>['rustc',join(home,'.cargo/bin/rustc'),'/opt/homebrew/opt/rustup/bin/rustc','/usr/local/opt/rustup/bin/rustc'];

// The worktree directory lets rustup apply the repository's pinned toolchain.
async function compileRust(exec,args,cwd){
 for(const command of rustcCommands()){
  try{return await exec(command,args,{timeout:60000,...(cwd?{cwd}:{})});}
  catch(error){if(error.code!=='ENOENT')throw error;}
 }
 throw Error('rustc is not on PATH, in ~/.cargo/bin or in Homebrew rustup');
}

export async function openingReportValidator({gh,exec,repo,base,policy,cwd}){
 const source=await json(gh,['api',`repos/${repo}/contents/${policy.validator}?ref=${encodeURIComponent(base)}`]);
 if(source.encoding!=='base64'||!source.content)throw Error('GitHub did not return the trusted base opening report validator.');
 const dir=await mkdtemp(join(tmpdir(),'ws-opening-report-')),src=join(dir,'report.rs'),bin=join(dir,'validate'),description=join(dir,'description.md');
 const close=()=>rm(dir,{recursive:true,force:true});
 const validate=async(text,comments)=>{
  const files=await Promise.all(comments.map(async(c,i)=>{const path=join(dir,`comment-${i}.md`);await writeFile(path,c);return path;}));
  await writeFile(description,text);
  try{await exec(bin,['--pr',description,...files],{timeout:30000});}
  catch(error){throw Error(`Opening report validation failed: ${diagnostic(error)}`);}
 };
 try{
  await writeFile(src,Buffer.from(source.content,'base64'));
  try{await compileRust(exec,['--edition=2024','-D','warnings',src,'-o',bin],cwd);}
  catch(error){throw Error(`Could not compile the trusted opening report validator with rustc: ${diagnostic(error)}`);}
  return {validate,close};
 }catch(error){await close();throw error;}
}

export async function prepareOpeningReport({gh,exec,repo,base,policy,body,reportFile,cwd}){
 const report=await readFile(reportFile,'utf8').catch(error=>{
  throw Error(`The author must supply a separate opening report at ${reportFile}: ${diagnostic(error)}`);
 });
 const validator=await openingReportValidator({gh,exec,repo,base,policy,cwd});
 try{
  await validator.validate(body,[report]);
  return {report,body,...validator};
 }catch(error){await validator.close();throw error;}
}

// The caller owns the branch push and its project gates. This step deals only with the PR and its opening comment.
export async function openWithReport({gh,repo,base,head,commit,title,prepared,policy,draft,reserveCreate=()=>true}){
 const {login}=await json(gh,['api','user']);
 const colon=head.indexOf(':'),owner=colon<0?repo.split('/')[0]:head.slice(0,colon),branch=colon<0?head:head.slice(colon+1);
 const headRepo=`${owner}/${repo.split('/')[1]}`,headRef=branch.split('/').map(encodeURIComponent).join('/');
 if(!sha.test(commit)||!branch)throw Error('Provide the exact published commit and head branch for the opening report.');
 const verifyBranch=async()=>{
  const remote=await json(gh,['api',`repos/${headRepo}/git/ref/heads/${headRef}`]);
  if(remote.object?.sha!==commit)throw Error('The published branch differs from the validated opening report candidate.');
 };
 const endpoint=`repos/${repo}/pulls`,query=`state=open&head=${encodeURIComponent(`${owner}:${branch}`)}&per_page=100`;
 const find=async()=>(await json(gh,['api','--paginate','--slurp',`${endpoint}?${query}`])).flat();
 const live=number=>json(gh,['api',`${endpoint}/${number}`]);
 const matches=pr=>pr.state==='open'&&pr.head?.sha===commit&&pr.head?.ref===branch&&
  sameLogin(pr.head?.repo?.full_name,headRepo)&&pr.base?.ref===base;
 const normalize=text=>String(text||'').replace(/\r\n/g,'\n').trimEnd();
 const verifyPR=(pr,context)=>{
  const fields=[...(!matches(pr)?['state, source, head or base']:[]),...(pr.title!==title?['title']:[]),
   ...(normalize(pr.body)!==normalize(prepared.body)?['description']:[]),...(pr.draft!==Boolean(draft)?['draft state']:[])];
  if(fields.length)throw Error(`${context}: PR #${pr.number} differs from the prepared ${fields.join(', ')}. Preserve the source branch and reconcile the PR before retrying.`);
 };
 const one=(prs,context)=>{
  if(prs.length>1)throw Error(`${context}: source branch ${owner}:${branch} has multiple open PRs (${prs.map(p=>`#${p.number}`).join(', ')}).`);
  return prs[0];
 };
 await verifyBranch();
 let pr=one(await find(),'Before creation');
 const created=!pr;
 if(created){
  if(!reserveCreate())throw Error(`The previous creation attempt for ${owner}:${branch} has no verified PR readback. Reconcile the branch before retrying.`);
  let writeError;
  // Use the locally validated snapshot for both writes.
  try{await gh(['api','--method','POST',endpoint,'-f',`title=${title}`,'-f',`body=${prepared.body}`,'-f',`base=${base}`,'-f',`head=${sameLogin(headRepo,repo)?branch:`${owner}:${branch}`}`,'-F',`draft=${Boolean(draft)}`,'-F','maintainer_can_modify=true']);}
  catch(error){writeError=error;}
  const context=writeError?`Creation returned an error (${diagnostic(writeError)})`:'Creation succeeded';
  pr=one(await find(),context);
  if(!pr)throw Error(`${context}, but GitHub showed no open PR for ${owner}:${branch}. Reconcile the branch before retrying.`);
  await verifyBranch();
  verifyPR(pr,context);
  if(!sameLogin(pr.user?.login,login))throw Error(`${context}, but PR #${pr.number} was opened by another account.`);
 }else{
  verifyPR(pr,'Before posting the opening report');
 }
 const verify=async(pr,comments)=>{
  await prepared.validate(pr.body||'',comments.map(c=>c.body));
  if(comments[0].body.trimEnd()!==prepared.report.trimEnd())throw Error('The eligible opening report on GitHub differs from the locally validated report.');
 };
 const comments=await openingComments(gh,repo,pr,policy);
 if(comments.length)await verify(pr,comments);
 else{
  if(!sameLogin(pr.user?.login,login)){
   const eligible=policy.maintainers&&await isMaintainer(gh,repo,login);
   if(!eligible)throw Error(`PR #${pr.number} needs its author's opening report${policy.maintainers?' or a repository maintainer to post it':''}. GitHub is signed in as ${login}.`);
  }
  try{await gh(['api','--method','POST',`repos/${repo}/issues/${pr.number}/comments`,'-f',`body=${prepared.report}`]);}
  catch(error){
   // A lost response can follow a successful post. Read back before allowing another attempt.
   if(!(await openingComments(gh,repo,pr,policy)).length)throw Error(`Could not post the opening report on PR #${pr.number}: ${diagnostic(error)}`);
  }
 }
 pr=await live(pr.number);
 verifyPR(pr,'Opening report readback');
 await verifyBranch();
 await verify(pr,await openingComments(gh,repo,pr,policy));
 return {number:pr.number,url:pr.html_url,created};
}

// The PR rollup links the job to this PR, even for workflow runs whose pull_requests list is empty on forks.
export async function retryOpeningReport({pr,policy,gh,validate,canRetry,reserve}){
 const check=(pr.statusCheckRollup||[]).filter(c=>c.name===policy.job).sort((a,b)=>Date.parse(b.startedAt)-Date.parse(a.startedAt))[0];
 if(check?.conclusion!=='FAILURE')return null;
 const [,repo,runId,jobId]=/^https:\/\/github\.com\/([^/]+\/[^/]+)\/actions\/runs\/(\d+)\/job\/(\d+)(?:[?#].*)?$/.exec(check.detailsUrl||'')||[];
 if(!sameLogin(repo,pr.repo))return null;
 const key=`${pr.repo}:${pr.number}:${pr.headRefOid}:${runId}`;
 const prefix=`repos/${repo}/actions`,readRun=()=>json(gh,['api',`${prefix}/runs/${runId}`]);
 const run=await readRun();
 if(run.head_sha!==pr.headRefOid||run.path?.split('@')[0]!==policy.workflow||run.event!=='pull_request'||run.status!=='completed'||run.run_attempt!==1)return null;
 const job=await json(gh,['api',`${prefix}/jobs/${jobId}`]);
 const step=job.steps?.find(s=>s.name===policy.step&&s.conclusion==='failure');
 if(job.name!==policy.job||job.head_sha!==pr.headRefOid||job.conclusion!=='failure'||String(job.run_id)!==runId||!step)return null;
 const current=await json(gh,['api',`repos/${repo}/pulls/${pr.number}`]);
 if(current.state!=='open'||current.head?.sha!==pr.headRefOid||current.base?.ref!==pr.baseRefName)return null;
 const log=await gh(['api','--allow-escape-sequences',`${prefix}/jobs/${jobId}/logs`]);
 if(!new RegExp(`^\\S+\\s+PR_NUMBER: ${pr.number}\\s*$`,'m').test(log)||!log.includes(`Session report: ${policy.missing}`))return null;
 const comments=await openingComments(gh,repo,current,policy);
 if(!comments.length)return {stop:'blocked',owner:'you',reason:`PR #${pr.number} needs a separate opening report from its author${policy.maintainers?' or a repository maintainer':''}.`};
 if(comments.length!==1||!(Date.parse(comments[0].created_at)>Date.parse(step.started_at)))return null;
 if(!await canRetry())return {stop:'blocked',owner:'maintainer',reason:`The opening report is visible, but rerunning failed metadata job ${jobId} requires an authorized publishing run and GitHub write permission in ${repo}.`};
 await validate(current,comments);
 const latest=await readRun(),live=await json(gh,['api',`repos/${repo}/pulls/${pr.number}`]);
 if(latest.run_attempt!==1||latest.status!=='completed'||live.state!=='open'||live.head?.sha!==pr.headRefOid||live.base?.ref!==pr.baseRefName)return null;
 if(!reserve(key))return null;
 await gh(['run','rerun','--job',jobId,'--repo',repo]);
 return {wait:true,reason:`Warp Speed retried metadata job ${jobId}, which read comments before the opening report was posted`};
}
