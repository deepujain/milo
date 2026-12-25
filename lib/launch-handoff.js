// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import {issueCheckouts,worktreeHome} from './checkouts.js';
import {launchPRNumbers} from '../public/run-progress.js';
/* Cursor's sandbox (Run Everything off) cannot add a worktree, write git config or reach github.com with git, so a
   Cursor launch gets what a repair already gets: Milo makes the issue's branch and worktree before the agent
   starts, the agent implements and commits there, and Milo pushes the branch with the repository's hooks and
   opens the draft PR from the title and body the agent wrote. */
export const prFileFor=path=>`${path}.pr.md`;
export const openingReportFileFor=path=>`${path}.opening-report.md`;
export const scratchFor=path=>`${path}.tmp`;
export const commitFileFor=path=>`${path}.commit.txt`;

// A Milo restart is not the launch failing, so it does not use up one of its automatic resumes.
export const launchResumes=r=>(r.autoResumes||0)+(/^Local service stopped/.test(String(r.error||''))?0:1);

// A successful process exit only means a report arrived. A blocked launch
// with no PR is not a delivery. Keep human handovers on their own path.
export function recordLaunchBlock(run){
 const recheck=run.status==='blocked'&&!run.validationCommit&&!run.validationTree&&!run.validationRecovery&&!run.carriedOn&&!run.savedWork;
 if((!recheck&&run.status!=='completed')||run.issueTask!=='implement'||!run.permissions?.publish||run.abandonedAt||run.goal||
    run.launchHandoff||run.prIds?.length||run.handover||run.handovers?.length||run.userCommitMessage||run.userPRBody)return false;
 const issues=run.issueShortlist?.issues;
 if(!issues?.length||!issues.every(i=>i.status==='blocked'&&!i.handover&&!/commit (?:message|subject)/i.test(i.reason))||launchPRNumbers(run).length)return false;
 const issue=issues[0],reason=String(issue.reason||'');
 const validation=issues.length===1&&run.issueUrls?.length===1&&issue.url===run.issueUrls[0]&&
  /\b(?:validation|presubmit|make validate|make check|regression|lint|tests?|testing|preflight|dependencies|dependency|cargo|npm ci|build|formatting)\b/i.test(reason)&&
  /\b(?:timed out|timeouts?|exit(?:ed)?(?: with)?(?: code| status)?[ :=]+124|\d+[- ]minute limit stopped|(?:exceeded|reached|hit) (?:their |the |its |a )?\d+[- ]minute limits?)\b/i.test(reason);
 if((recheck||run.savedWork)&&!validation)return false;
 if(validation){
  // A report need not repeat the hash in its reason. Recover from a
  // matching host checkpoint and evidence, never a path from agent text.
  const tree=run.checkpoint?.workspaces?.find(t=>t.repo===run.scope?.[0]&&t.label==='issue #'+issue.number);
  const verified=tree&&/^[a-f0-9]{40}$/.test(tree.head)&&run.evidence?.[tree.head]?tree.head:undefined;
  const staged=reason.match(/\bstaged (?:in )?tree\s+([a-f0-9]{40})\b/i)?.[1];
  const commit=reason.match(/\b(?:commit|signed candidate)\s+(?:as\s+)?\x60?([a-f0-9]{7,40})\b/i)?.[1]||verified;
  // A runner's single-run prohibition expires with that run. A project
  // or maintainer prohibition still stops recovery.
  const restrictions=reason
   .replace(/\bthe maintainer requested publication before [a-z]+ \d{1,2}\.(?=\s|$)/ig,'')
   .replace(/\b(?:(?:the runner|Milo) prohibits retrying (?:timed-out commands in this run|it(?: in this run)?)|do not retry it in this run)(?=[.,;]|$)/ig,'');
  if((commit||staged)&&!run.validationRecovery&&!run.handoffFailure&&
     !/duplicate|already (?:covered|claimed|assigned)|open[- ]PR|\/pull\/\d+|permission|maintainer|approval|upstream|human|policy|not accepting|do not retry|prohibits retry/i.test(restrictions)){
   if(staged)run.validationTree=staged.toLowerCase();
   else run.validationCommit=commit.toLowerCase();
  }
  if(recheck&&run.validationTimeout&&!run.validationCommit&&!run.validationTree)return false;
  // A local commit alone is not evidence that it is ready to publish.
  delete run.savedWork;
  run.validationTimeout=true;
 }
 run.status='blocked';
 run.phase=validation?'Validation timed out':'Launch blocked';
 return true;
}

// A freshly blocked launch can be waiting before the first scheduler tick.
export const pendingLaunch=(run,now=Date.now())=>!run.abandonedAt&&!run.carriedOn&&(
 run.launchRetry?.until>now||Boolean((run.validationCommit||run.validationTree)&&!run.carryError&&run.status==='blocked'&&
 now-Date.parse(run.finishedAt||run.startedAt)<120000));

// A failed validation retry may contain only a diagnostic. Follow its
// own resume chain, never a sibling launch or a different issue.
export function validationSource(run,runs){
 const url=run?.issueUrls?.[0],seen=new Set();
 for(let r=run;r&&url&&r.issueUrls?.length===1&&r.issueUrls[0]===url&&!seen.has(r.id);){
  if(r.validationCommit||r.validationTree){
   // An interrupted recovery can have amended the original signed commit.
   // Trust only a host checkpoint on the original issue branch and checkout.
   const issue=r.issueShortlist?.issues?.[0],repo=r.scope?.[0];
   if(run!==r&&run.status==='interrupted'&&run.validationRecovery&&r.validationCommit&&issue?.url===url){
    const matches=t=>t.repo===repo&&t.label==='issue #'+issue.number;
    const original=r.checkpoint?.workspaces?.find(matches);
    const current=run.checkpoint?.workspaces?.find(matches);
    if(original?.branch&&original.name&&original.head?.startsWith(r.validationCommit)&&
       current?.branch===original.branch&&current.name===original.name&&/^[a-f0-9]{40}$/.test(current.head)&&current.head!==original.head)
     return {...r,validationCommit:current.head,validationWorkspace:current};
   }
   return r;
  }
  if(!r.validationRecovery||!r.resumeRunId)break;
  seen.add(r.id);
  r=runs.find(x=>x.id===r.resumeRunId&&x.scope?.[0]===run.scope?.[0]&&x.issueTask==='implement');
 }
 return null;
}

// Only inspect Milo's mapped checkout. Never use a path supplied in a report.
export async function validationHead(run,project,base,exec){
 const issue=run.issueShortlist?.issues?.[0],n=issue?.number;
 if(!(run.validationCommit||run.validationTree)||!Number.isSafeInteger(n)||n<1||String(issue.url).toLowerCase()!==`https://github.com/${project.repo.toLowerCase()}/issues/${n}`)return false;
 if(!(run.validationTree?/^[a-f0-9]{40}$/.test(run.validationTree):/^[a-f0-9]{7,40}$/.test(run.validationCommit))||run.issueUrls?.length!==1||run.issueUrls[0]!==issue.url)return false;
 const home=worktreeHome(base,project.repo);
 for(const path of await issueCheckouts({home,repo:project.repo,number:n,exec})){
  try{
   const {stdout}=await exec('git',['-C',path,'rev-parse','--show-prefix','HEAD'],{timeout:5000});
   if(!/^\r?\n[a-f0-9]{40}\s*$/.test(stdout))continue;
   if(!run.validationTree){
    if(!stdout.trim().startsWith(run.validationCommit))continue;
    if(run.validationWorkspace){
     if(path.split('/').pop()!==run.validationWorkspace.name)continue;
     const branch=await exec('git',['-C',path,'symbolic-ref','--short','HEAD'],{timeout:5000});
     if(branch.stdout.trim()!==run.validationWorkspace.branch)continue;
    }
    return path;
    continue;
   }
   // A staged patch has no commit. Match the complete index, never just the base HEAD.
   const git=async(...args)=>(await exec('git',['-C',path,...args],{timeout:10000})).stdout.trim();
   if(await git('cat-file','-t',run.validationTree)!=='tree'||await git('rev-parse','HEAD^{tree}')===run.validationTree)continue;
   await git('diff-index','--cached','--quiet',run.validationTree,'--');
   return path;
  }catch{} // An incomplete checkout must not hide a later successful one.
 }
 return false;
}

// A project that names no branch tracks the repository's default branch, which is not always main.
export const launchBase=project=>project?.branch||project?.targetBranch||project?.defaultBranch||'main';

export function launchBranch(n,title=''){
 const slug=String(title).toLowerCase().replace(/\[[^\]]*\]/g,' ').replace(/[^a-z0-9]+/g,' ').trim().split(/\s+/).filter(Boolean).slice(0,5).join('-').slice(0,40).replace(/-+$/,'');
 return `fix/${n}${slug?`-${slug}`:''}`;
}

export function handoffPrompt(list,publish,openingReport){
 if(!list.length)return '';
 const where=`\nMILO PREPARED THE BRANCHES: this sandbox cannot add worktrees, write git config or reach github.com with git, so Milo did those steps. ${list.map(h=>`Issue #${h.number}: worktree ${h.path} on branch ${h.branch}, from origin/${h.base}`).join('; ')}. Implement each issue in its worktree and commit there with the repository's commit rules (signed, with its sign-off), letting its commit hooks run: never --no-verify, because Milo pushes with every hook and a commit message the hooks reject stops the push. Do not create other worktrees or branches, and do not push or open the PR yourself, whatever the skills or the launch goal say. When the commit hooks cannot run in this sandbox (for example a hook must write a cache outside it), do not skip them and do not stop: stage the whole change with git add, write the complete commit message, subject, body and sign-off, to ${list.map(h=>commitFileFor(h.path)).join(', ')}, and Milo makes the signed commit outside the sandbox with every hook running before it pushes; a hook that rejects it comes back to you. Keep temporary files, including any HOME or cache you point tools at, in ${list.map(h=>scratchFor(h.path)).join(', ')}, never inside a worktree: the repository's push hooks refuse a tree with untracked files.`;
 const report=openingReport?` Prepare the separate authoring-session opening report using the repository's current evidence rules and write it to ${list.map(h=>openingReportFileFor(h.path)).join(', ')}. Milo validates the report and the PR body before publication, then posts and verifies the report as the eligible GitHub account. Report any missing author input as a blocker.`:'';
 return publish?`${where} When a change is ready to publish, write its PR text to ${list.map(h=>h.prFile).join(', ')}: the PR title on the first line, a blank line, then the PR body following the repository template. Write that file only for a change that is ready; Milo then pushes the branch with the repository's hooks, opens the draft PR and continues it to ready for review. Report the issue as ready when its files are written.${report}`:where;
}

// What stopped Milo's push goes back to the agent, which can fix it; the agent never pushes itself.
export const HANDOFF_BACKS=2;
export const handoffBackPrompt=failure=>`Milo could not publish your branch: ${String(failure).trim().slice(-4000)}\nFix this in the prepared worktree: keep the tree clean (no untracked files inside it), make the fix as a signed commit with the commit hooks running (amend your own unpublished commit if only its message is wrong), or, when the hooks cannot run in your sandbox, stage it and write the commit message file Milo names so it commits with the hooks, and update the PR text file if what it says changed. Do not push or open the PR. Then end your turn with the same issue report; Milo pushes again.`;

// Public PR text never names the user, mentions them, uses em dashes or shows local paths.
export function prTextProblems(text,{login='',name='',home='',description=false}={}){
 const t=String(text),out=[];
 if(description&&(/^\s*#{1,6}\s+before[ -]and[ -]after test(?:ing| results)\b/im.test(t)||
    /^Before \(base of this PR\):/mi.test(t)&&/^After \(this PR\):/mi.test(t)||/raw\.githubusercontent\.com\/[^/]+\/[^/]+\/pr-evidence\//i.test(t)))
  out.push('move the before-and-after report out of the description. Milo posts it in the testing comment');
 if(/\u2014/.test(t))out.push('it uses em dashes; use commas, colons or separate sentences');
 if(login&&new RegExp(`@${login.replace(/[^\w-]/g,'')}\\b`,'i').test(t))out.push(`it mentions @${login}; never mention or address the user`);
 if(name&&t.replace(/^Signed-off-by:.*$/gm,'').toLowerCase().includes(name.toLowerCase()))out.push('it names the user outside the sign-off; never name or describe the user');
 if(home&&t.includes(home))out.push(`it shows local paths under ${home}; describe files by their repository path`);
 return out;
}

export function parsePRText(text){
 const lines=String(text||'').replace(/\r/g,'').split('\n');
 const title=(lines.shift()||'').replace(/^#+\s*/,'').trim();
 return {title,body:lines.join('\n').replace(/^\s*\n/,'').trimEnd()};
}

export const prNumberFromUrl=url=>Number((String(url).match(/\/pull\/(\d+)/)||[])[1])||0;

/* A publishing launch hands every PR it opened to a Goal. A PR that handoff could not attach (GitHub unreadable, the
   server restarted first, several PRs from one launch) stays owed to a Goal until one covers it, and the reason it
   was not attached stays on the run instead of being dropped. */
export const HANDOFF_WINDOW_MS=3*864e5;
export const HANDOFF_READS_PER_TICK=5;
export const HANDOFF_OWNED_RECHECK_MS=10*60000,HANDOFF_RETRY_MAX_MS=6*3600000;
export const launchHandoffOwed=(run,now=Date.now())=>Boolean(run?.issueTask==='implement'&&run.permissions?.publish&&run.status==='completed'&&
 !run.goal&&!run.savedWork&&run.launchHandoff?.state!=='done'&&launchPRNumbers(run).length&&
 now-(Date.parse(run.finishedAt||run.startedAt||0)||0)<HANDOFF_WINDOW_MS);
// A Goal covers a PR when a Goal run, or another launch that carried it as a Goal in its own run, has it.
export const goalCovers=(runs,run,pr)=>(run.carriedPRs||[]).includes(pr.id)||runs.some(x=>x!==run&&x.kind==='command'&&(x.action==='goal'||x.goal)&&(x.prIds||[]).includes(pr.id));
/* Records Goal ownership on each owed launch (its PRs and launchGoals, which carryOnGoals acts on) and the error of
   each launch whose PRs could not be read yet. resolve(run) returns the PRs the launch owns. A launch is read again
   when its recheck time comes (a failed read backs off), so a stuck one never starves the rest. Returns whether the
   saved runs changed. */
export async function reconcileLaunchHandoffs({runs,resolve,note=()=>{},now=Date.now(),reads=HANDOFF_READS_PER_TICK}){
 let changed=false,left=reads;const at=new Date(now).toISOString(),later=ms=>new Date(now+ms).toISOString();
 for(const run of runs.filter(r=>launchHandoffOwed(r,now)&&!(Date.parse(r.launchHandoff?.nextAt)>now))){
  if(left--<=0)break;
  const was=run.launchHandoff;
  try{
   const owed=(await resolve(run)).filter(pr=>pr.state==='OPEN'&&!pr.watch&&!goalCovers(runs,run,pr));
   if(!owed.length){run.launchHandoff={state:'done',at};changed=true;continue;}
   const ids=[...new Set([...(run.prIds||[]),...owed.map(p=>p.id)])],fresh=was?.state!=='owned'||ids.length!==(run.prIds||[]).length;
   if(fresh)note(run,`${owed.map(p=>`#${p.number}`).join(', ')} still needs its Goal; Milo starts it.`);
   run.prIds=ids;run.launchGoals=true;run.launchHandoff={state:'owned',prs:owed.map(p=>p.number),at:fresh?at:was.at,nextAt:later(HANDOFF_OWNED_RECHECK_MS)};changed=changed||fresh;
  }catch(error){
   const message=String(error?.message||error).split('\n')[0].slice(0,200),same=was?.state==='pending'&&was.error===message;
   if(!same)note(run,`This launch's PR could not be handed to a Goal yet (${message}). Milo tries again every few minutes.`);
   const tries=(was?.tries||0)+1;
   run.launchHandoff={state:'pending',error:message,at:same?was.at:at,tries,nextAt:later(Math.min(2**tries*60000,HANDOFF_RETRY_MAX_MS))};changed=changed||!same;
  }
 }
 return changed;
}

// Retire only the selected issue, never its checkout or an actual PR. A failed
// eligibility read is not evidence that an issue belongs to someone else.
export async function screenLaunch(run,check,{resume=false}={}){
 if(run.issueTask!=='implement'||!run.issueUrls?.length||run.abandonedAt||run.goal||
    run.prIds?.length||run.launchHandoff||launchPRNumbers(run).length)return false;
 let changed=false;
 for(const url of run.issueUrls){
  if(run.ruledOut?.[url])continue;
  const issue=run.issueShortlist?.issues?.find(i=>i.url===url);
  if(!resume&&issue?.status!=='blocked')continue;
  const failed=['ownership','competing','fixed','fits'].find(g=>issue?.gates?.[g]==='fail');
  let reason=failed&&(issue.reason||'Failed triage: '+failed);
  if(!reason){
   const taken=await check(url).catch(()=>'');
   if(taken==='closed'||taken==='assigned to another contributor'||/^PR #\d+ is open for it$/.test(taken))reason=taken;
  }
  if(!reason)continue;
  (run.ruledOut||={})[url]=reason;
  changed=true;
 }
 if(changed&&run.issueUrls.every(url=>run.ruledOut[url])){
  run.abandonedAt=new Date().toISOString();
  run.phase='Ruled out';
  if(run.status!=='running')run.status='blocked';
  delete run.validationCommit;delete run.validationTree;delete run.validationTimeout;delete run.launchRetry;
 }
 return changed;
}
