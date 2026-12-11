// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

/* A repository can carry more than one project: its main project for the default branch, and a branch project for each
   long-lived branch that has its own adapter. A PR belongs to the project for the branch it lands on. */
export const sameRepo=(a,b)=>String(a||'').toLowerCase()===String(b||'').toLowerCase();

// A stacked PR lands where the PR at the bottom of its stack lands.
export function rootBase(pr,prs){
 let b=pr?.baseRefName;const seen=new Set();
 for(;;){const up=b&&!seen.has(b)&&prs.find(o=>o!==pr&&sameRepo(o.repo,pr.repo)&&o.headRefName===b);if(!up)return b;seen.add(b);b=up.baseRefName;}
}

// The repository's own project, not one of its branch projects.
export const repoProject=(repo,projects)=>projects.find(p=>!p.branchOf&&sameRepo(p.repo,repo))||projects.find(p=>sameRepo(p.repo,repo));

/* The branch a project tracks: its adapter's target branch, else GitHub's default branch. Before the first sync records
   the default branch, the main project takes the most common base among its PRs, leaving out branches that have their
   own project. */
export function lineOf(project,projects,prs){
 if(!project)return '';if(project.branch)return project.branch;if(project.targetBranch)return project.targetBranch;if(project.defaultBranch)return project.defaultBranch;
 const taken=new Set(projects.filter(o=>o.branch&&sameRepo(o.repo,project.repo)).map(o=>o.branch)),n=new Map();
 for(const x of prs)if(x.baseRefName&&!taken.has(x.baseRefName)&&sameRepo(x.repo,project.repo))n.set(x.baseRefName,(n.get(x.baseRefName)||0)+1);
 return [...n].sort((a,b)=>b[1]-a[1])[0]?.[0]||'';
}

export const offLine=(pr,project,projects,prs)=>{const line=lineOf(project,projects,prs),b=rootBase(pr,prs);return Boolean(line&&b&&b!==line);};
export const inProject=(pr,project,projects,prs)=>Boolean(pr&&project&&sameRepo(pr.repo,project.repo)&&!offLine(pr,project,projects,prs));
export function projectOf(pr,projects,prs){
 if(!pr)return undefined;const base=rootBase(pr,prs);
 return projects.find(p=>p.branch&&sameRepo(p.repo,pr.repo)&&p.branch===base)||repoProject(pr.repo,projects);
}
// Index branches and PR stacks once per render. Use the same branch rules on just the relevant repository.
export function indexProjectLines(projects,prs){
 const byRepo=items=>{
  const groups=new Map();
  for(const item of items){
   const key=String(item.repo||'').toLowerCase();
   if(!groups.has(key))groups.set(key,[]);
   groups.get(key).push(item);
  }
  return name=>groups.get(String(name||'').toLowerCase())||[];
 };
 const projectGroup=byRepo(projects),prGroup=byRepo(prs);
 const bases=new WeakMap(),lines=new WeakMap(),owners=new WeakMap();
 const base=pr=>{
  if(!bases.has(pr))bases.set(pr,rootBase(pr,prGroup(pr.repo)));
  return bases.get(pr);
 };
 const off=(pr,project)=>{
  if(!pr||!project)return false;
  if(!lines.has(project))lines.set(project,lineOf(project,projectGroup(project.repo),prGroup(project.repo)));
  const line=lines.get(project),branch=base(pr);
  return Boolean(line&&branch&&line!==branch);
 };
 return {
  offLine:off,
  inProject:(pr,project)=>Boolean(pr&&project&&sameRepo(pr.repo,project.repo)&&!off(pr,project)),
  projectOf(pr){
   if(!pr)return undefined;
   if(!owners.has(pr)){
    const group=projectGroup(pr.repo),branch=base(pr);
    owners.set(pr,group.find(p=>p.branch&&p.branch===branch)||repoProject(pr.repo,group));
   }
   return owners.get(pr);
  }
 };
}
/* A repository project kept only so its onboarded branch line syncs stays out of view with the PRs that are not on that
   line. Slots still count every open PR in the repository. */
export function onboardedView(state){
 const carriers=new Set((state.projects||[]).filter(p=>p.carrier).map(p=>p.id));if(!carriers.size)return state;
 const read=indexProjectLines(state.projects,state.prs||[]);
 return {...state,projects:state.projects.filter(p=>!carriers.has(p.id)),prs:(state.prs||[]).filter(pr=>!carriers.has(read.projectOf(pr)?.id)),repoPRs:state.prs};
}
