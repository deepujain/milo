// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

// Search is additive. Missing results never close a PR or reset its ownership.
export function missingAuthoredPRs(projects,prs,results){
 const tracked=new Map(projects.filter(p=>p.provider==='github'&&!p.branchOf).map(p=>[p.repo.toLowerCase(),p]));
 const known=new Set(prs.map(p=>p.repo.toLowerCase()+'#'+p.number));
 const missing=[];
 for(const row of results){
  const repo=row.repository?.nameWithOwner?.toLowerCase(),project=tracked.get(repo),key=repo+'#'+row.number;
  if(!project||known.has(key)||!Number.isSafeInteger(row.number)||row.number<1)continue;
  known.add(key);
  missing.push({project,number:row.number});
 }
 return missing;
}

import { policyLabels } from './policy.js';
import { NAME } from './brand.js';
import { localReviewRules, localTestCommand } from './local-review.js';
import { projectIssueSkills } from './issue-skills.js';
import { loadChecks } from './preflight.js';
import { workCatalogue, registerCatalogues } from './catalogue.js';
import { readdir, readFile } from 'node:fs/promises';
import { join, relative } from 'node:path';
const plain=t=>t.replace(/\[([^\]]+)\]\([^)]*\)/g,'$1').replace(/[*_`]/g,'').replace(/\s+/g,' ').trim();
const firstSentence=t=>plain(t.split(/:\s*\n|:\s+(?=[-*]\s)|(?<=[a-z0-9)`'"][.!?])\s+(?=[A-Z])/)[0]).replace(/[.:]$/,'');
// The rules a project skill sets for choosing issues, so the search panel shows what the agent is told to apply.
/* CI jobs a project runs as its end-to-end tests, and the job that picks which of them run for a change. Without these
   lines a project's E2E is what its dispatched runs and its "e2e"-named checks are. Each name matches checks whose
   workflow and job name contain it. */
export function e2eChecks(text){
  const list=re=>(re.exec(text)?.[1]||'').split(',').map(x=>x.trim().replace(/^`|`$/g,'')).filter(Boolean);
  const suites=list(new RegExp(`^${NAME} E2E checks:\\s*(.+)$`,"mi")),select=list(new RegExp(`^${NAME} E2E selection:\\s*(.+)$`,"mi"));
  return suites.length?{suites,select}:null;
}
// A project whose adapter says it builds no container images has no Images station: its Docker jobs are CI.
export const imageBuilds=text=>new RegExp(`^${NAME} image builds:\\s*none\\b`,"mi").test(text)?false:undefined;
/* GitHub search qualifiers that keep a repository's projects apart: a branch project's PRs are those into its branch
   and its issues carry its issue label ("Warp Speed issue label: v1"); the repository's main project leaves both out. */
const SAFE=/^[\w./-]+$/;
export const issueLabel=text=>new RegExp(`^${NAME} issue label:\\s*\`?([^\`\\n]+?)\`?\\s*$`,"mi").exec(text)?.[1]?.trim()||undefined;
export function lineQualifiers(project,projects){
  const q=v=>/^[\w./-]+$/.test(v)?v:JSON.stringify(v);
  if(project?.branchOf)return {pr:SAFE.test(project.branch||'')?`base:${project.branch}`:'',issue:project.issueLabel?`label:${q(project.issueLabel)}`:''};
  const kids=(projects||[]).filter(p=>project&&p.branchOf===project.id);
  return {pr:kids.filter(p=>SAFE.test(p.branch||'')).map(p=>`-base:${p.branch}`).join(' '),issue:kids.filter(p=>p.issueLabel).map(p=>`-label:${q(p.issueLabel)}`).join(' ')};
}
// An adapter opts into the launch-time in-plan check by declaring a plan-fit gate.
const ASSIGNMENT_REQUIRED=/^[-*]?\s*(?:Issue assignment:\s*required\b|\*\*Wait for maintainer assignment\b)/mi;
const PLAN_FIT=/\*\*Plan-fit gate\.\*\*/;
export function issueCriteria(text){
  const head=/^##\s+(?:\d+(?:\.\d+)*\.?\s+)?(pick an issue|select work|issue selection[^\n]*|pick or define the work)\s*$/im.exec(text);
  if(!head)return null;
  const body=text.slice(head.index+head[0].length).split(/\n#{1,6}\s/)[0].replace(/```[\s\S]*?```/g,'');
  const items=[];
  for(const block of body.split(/\n(?=[-*]\s)|\n\s*\n/)){
    const t=block.trim();if(!t)continue;
    const bullet=/^[-*]\s+([\s\S]*)/.exec(t),src=bullet?bullet[1]:t;
    if(/^trigger phrase/i.test(plain(src)))continue;
    const lead=/^\*\*(.+?)\*\*/.exec(src);
    let line=lead?plain(lead[1]).replace(/[.:]$/,''):firstSentence(src);
    if(line.length>150)line=line.slice(0,147).replace(/\s+\S*$/,'')+'…';
    if(line.length>3)items.push(line);
  }
  return items.length?{section:plain(head[0].replace(/^##\s+/,'')),items:items.slice(0,24)}:null;
}
// Queue mode is runtime user state, not a fact a bootstrap adapter can freeze indefinitely.
export function queueSettingsText(scope=[]){
 const rows=scope.filter(p=>p.repo&&(typeof p.contributionPaused==='boolean'||typeof p.repairOnly==='boolean'||Number.isInteger(p.contributionLimit))).map(p=>({
  repo:p.repo,...(p.branch?{branch:p.branch}:{}),mode:p.queueTracked===false?'Outside queue':p.contributionPaused?'Paused':p.repairOnly?'Repair only':'Contribute',
  openPRTarget:Number.isInteger(p.contributionLimit)?p.upstreamCap>0?Math.min(p.contributionLimit,p.upstreamCap):p.contributionLimit:null,
 }));
 if(!rows.length)return '';
 return `\nCURRENT WARP SPEED QUEUE SETTINGS: ${JSON.stringify(rows)}\nThese are the user's current local queue decisions. They supersede stale local bootstrap text about paused contributions, repair-only mode, authorization to join the queue, or old slot targets in Warp Speed adapters, queue-policy notes, and registry prose. Do not fail an issue gate solely because those local files still describe an earlier mode. Paused, Repair only, and Outside queue remain binding when shown above. Upstream repository restrictions, contributor limits, ownership, competing PRs, and all issue-selection gates still apply. Queue eligibility does not authorize extra actions: this run's selected scope, read-only requirements, publication and merge permissions remain unchanged.\n`;
}

/* The registry with one repository's Warp Speed cap set: a number resumes contributions, 'untracked' pauses them. A paused
   row stays on the dashboard. Returns null when the repository has no row. */
export function setContributionCap(registry,repo,cap,when=new Date().toISOString().slice(0,10)){
  let found=false;
  const out=String(registry).split('\n').map(line=>{
    const cells=line.split('|');
    if(cells.length<6||cells[2].trim().toLowerCase()!==String(repo).toLowerCase())return line;
    found=true;cells[3]=` ${cap} `;
    let note=cells[5].trim().replace(/\s*(?:Dashboard visible[^.;]*[.;]?|Contributions (?:resumed|paused) by the user \d{4}-\d{2}-\d{2}\.)\s*/gi,' ').trim();
    if(cap!=='untracked')note=note.replace(/(^|[.;]\s*)contributions? paused[.;]?(?=\s|$)/gi,'$1').replace(/\s*No contributions?(?: queue)?\b[^.;|]*[.;]?\s*/gi,' ').trim();
    cells[5]=` ${cap==='untracked'?`Dashboard visible. Contributions paused by the user ${when}.`:`Contributions resumed by the user ${when}.`}${note?` ${note}`:''} `;
    return cells.join('|');
  });
  return found?out.join('\n'):null;
}
/* Sets a project's mode in the registry row: contribute with a number of open PR slots, repair only (the slots are
   kept for when it contributes again), or paused. The row's note says who changed it and when. */
export function setProjectMode(registry,repo,{mode,cap},when=new Date().toISOString().slice(0,10)){
  let found=false;
  const out=String(registry).split('\n').map(line=>{
    const cells=line.split('|');
    if(cells.length<6||cells[2].trim().toLowerCase()!==String(repo).toLowerCase())return line;
    found=true;
    cells[3]=` ${mode==='paused'?'untracked':mode==='repair'?`${cap}; repair only`:cap} `;
    const note=cells[5].split(/(?<=[.;])\s+/).map(s=>s.trim()).filter(s=>s&&!/repair only|repair existing|cold vault|excluded from Train|former target|Dashboard visible|Contributions (?:resumed|paused)|Settings changed by the user|No contributions?\b/i.test(s)).join(' ');
    const said=mode==='paused'?`Dashboard visible. Contributions paused by the user ${when}.`:mode==='repair'?`Repair only, set by the user ${when}.`:`Settings changed by the user ${when}.`;
    cells[5]=` ${said}${note?` ${note}`:''} `;
    return cells.join('|');
  });
  return found?out.join('\n'):null;
}
/* The sentence of a contributing guide that closes the project to outside contributions, or ''. A project that says it
   takes none is not added: every PR to it would be closed unread. */
export function refusesContributions(text){
 const t=String(text||'').split('\n').filter(l=>!/^\s*#/.test(l)).join(' ').replace(/\s+/g,' ');
 const m=/[^.!?]*\b(?:(?:is|are)\s+(?:currently\s+|presently\s+)?(?:not|no\s+longer)\s+(?:currently\s+)?accepting|(?:does|do)\s+not\s+(?:currently\s+)?accept|cannot\s+accept)\s+(?:any\s+)?(?:external\s+|outside\s+|public\s+|community\s+|code\s+)?(?:contributions?|pull\s+requests?|PRs?)\b[^.!?]*[.!?]?/i.exec(t);
 return m?m[0].trim():'';
}

export async function discoverProjects(root) {
  const projects = new Map();
  const untracked = new Set();
  const branches = [];
  let registry='';
  try { registry=await readFile(join(root,'references/project-contribution-limits.md'),'utf8'); } catch {}
  for(const line of registry.split('\n')) {
    const cells=line.split('|').map(x=>x.trim());
    if(cells.length<5 || !/^[\w.-]+\/[\w.-]+$/.test(cells[2]))continue;
    const repo=cells[2];
    if (/^untracked$/i.test(cells[3]) && !/dashboard visible/i.test(line)) { untracked.add(repo.toLowerCase()); continue; }
    projects.set(repo.toLowerCase(),{id:repo.toLowerCase().replaceAll('/','--'),name:cells[1],queueTracked:true,contributionLimit:/^\d+(?:; repair only)?$/.test(cells[3])?Number.parseInt(cells[3],10):null,upstreamCap:/^\d+$/.test(cells[4])?Number(cells[4]):null,repo,provider:'github',url:`https://github.com/${repo}`,repairOnly:/repair only|cold vault/i.test(line),contributionPaused:/^untracked$/i.test(cells[3]),adapter:null});
  }
  async function walk(dir,depth=0){
    if(depth>3)return;
    const entries=await readdir(dir,{withFileTypes:true});
    const isProjectRoot=entries.some(entry=>entry.isFile()&&entry.name==='SKILL.md');
    for(const entry of entries){
      if(entry.isDirectory() && !isProjectRoot && !['references','agents'].includes(entry.name))await walk(join(dir,entry.name),depth+1);
      if(entry.isFile()&&entry.name==='SKILL.md'){
        const file=join(dir,entry.name),text=await readFile(file,'utf8');
        // Branch-specific chat adapters share a repository's queue, not its dashboard identity.
        if(new RegExp(`^${NAME} discovery: chat-only branch adapter\\s*$`,"mi").test(text))continue;
        // A branch project is its own card for one long-lived branch of a repository another project already tracks.
        const branch=new RegExp(`^${NAME} discovery: branch project\\s*$`,"mi").test(text)?/^Target branch:\s*`?([\w./-]+)`?\s*$/mi.exec(text)?.[1]:null;
        const slug=relative(join(root,'projects'),dir);
        if(slug==='oss-contribution-readme')continue;
        const canonical=/(?:Canonical repository|Upstream repo|\*\*Repo:\*\*)[^\n]*?(https:\/\/[^\s)\]`]+|`?[\w.-]+\/[\w.-]+`?)/i.exec(text);
        const github=canonical?.[1]?.replaceAll('`','') || /https:\/\/github\.com\/[\w.-]+\/[\w.-]+/.exec(text)?.[0];
        if(!github)continue;
        const isGitlab=github.startsWith('https://')&&!github.startsWith('https://github.com/');
        const repo=github.replace(/^https:\/\/[^/]+\//,'').replace(/\.git$/,'').replace(/\/$/,'');
        if(!/^[\w.-]+\/[\w.-]+$/.test(repo))continue;
        if (untracked.has(repo.toLowerCase())) continue;
        if(branch){branches.push({repo,branch,slug,file,text});continue;}
        // A main project's own Target branch wins over GitHub's default branch, which can move to another line.
        const target=/^Target branch:\s*`?([\w./-]+)`?\s*$/mi.exec(text)?.[1];
        const old=projects.get(repo.toLowerCase());
        const name=old?.name || slug.split('/').pop().split('-').map(w=>w[0].toUpperCase()+w.slice(1)).join(' ');
        projects.set(repo.toLowerCase(),{...old,queueTracked:old?.queueTracked===true,id:repo.toLowerCase().replaceAll('/','--'),name,repo,provider:isGitlab?'gitlab':'github',url:isGitlab?github:`https://github.com/${repo}`,repairOnly:old?old.repairOnly:/## (?:Cold vault|Active scope): repair only/i.test(text),draftExitOptIn:!/^[-*]?\s*Draft exit: (?:manual|never|maintainer)\b/mi.test(text),draftExitAssigned:/^[-*]?\s*Draft exit: assigned\b/mi.test(text),rabbitChallenge:/^[-*]?\s*CodeRabbit: challenge first\b/mi.test(text),rabbitSettle:/^[-*]?\s*CodeRabbit: settle every finding\b/mi.test(text),localReview:localReviewRules(text),localTests:localTestCommand(text),checks:loadChecks(file)||undefined,issueCriteria:issueCriteria(text),planFit:PLAN_FIT.test(text),assignmentRequired:ASSIGNMENT_REQUIRED.test(text),policy:policyLabels(text),e2e:e2eChecks(text)||undefined,images:imageBuilds(text),catalogue:workCatalogue(text),issueSkills:Object.fromEntries(['triage','research','launch'].map(st=>[st,projectIssueSkills(repo,st).map(s=>({name:s.name,use:s.use}))])),adapter:file,targetBranch:target||undefined});
      }
    }
  }
  await walk(join(root,'projects'));
  /* It shares the repository's PR sync and contribution limit with the main project, so its PRs are counted once, and
     it stays out of all-project runs: a run reaches it only when it is chosen. */
  for(const b of branches){
    const main=projects.get(b.repo.toLowerCase());if(!main)continue;
    const id=`${main.id}--${b.branch.toLowerCase().replace(/[^\w.-]+/g,'-')}`;
    projects.set(`${b.repo.toLowerCase()}@${b.branch}`,{...main,id,name:`${main.name} ${b.branch}`,branch:b.branch,branchOf:main.id,url:`${main.url}/tree/${b.branch}`,
     issueCriteria:issueCriteria(b.text),planFit:PLAN_FIT.test(b.text),assignmentRequired:main.assignmentRequired||ASSIGNMENT_REQUIRED.test(b.text),policy:policyLabels(b.text),e2e:e2eChecks(b.text)||undefined,images:imageBuilds(b.text),issueLabel:issueLabel(b.text),localReview:localReviewRules(b.text)||main.localReview,localTests:localTestCommand(b.text)||main.localTests,checks:loadChecks(b.file)||main.checks,draftExitOptIn:main.draftExitOptIn&&!/^[-*]?\s*Draft exit: (?:manual|never|maintainer)\b/mi.test(b.text),rabbitChallenge:main.rabbitChallenge||/^[-*]?\s*CodeRabbit: challenge first\b/mi.test(b.text),rabbitSettle:/^[-*]?\s*CodeRabbit: settle every finding\b/mi.test(b.text),adapter:b.file});
  }
  const list=[...projects.values()].sort((a,b)=>a.name.localeCompare(b.name));
  registerCatalogues(list);
  return list;
}
