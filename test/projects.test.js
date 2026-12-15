// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {discoverProjects} from '../lib/projects.js';
test('a chat-only branch adapter cannot replace the dashboard repository adapter',async()=>{
 const root=await mkdtemp(join(tmpdir(),'warpspeed-branch-adapter-'));
 try{
 for(const [slug,content] of [['nemoclaw','Canonical repository: https://github.com/NVIDIA/NemoClaw'],['nemoclaw-v1','Canonical repository: https://github.com/NVIDIA/NemoClaw\nwarpspeed discovery: chat-only branch adapter']]){
  const dir=join(root,'projects',slug);await mkdir(dir,{recursive:true});await writeFile(join(dir,'SKILL.md'),content);
 }
 const projects=await discoverProjects(root);
 assert.equal(projects.length,1);
 assert.equal(projects[0].adapter,join(root,'projects/nemoclaw/SKILL.md'));
 }finally{await rm(root,{recursive:true,force:true});}
});
test('a branch project adapter becomes its own project next to the repository project',async()=>{
 const root=await mkdtemp(join(tmpdir(),'warpspeed-branch-project-'));
 try{
 await mkdir(join(root,'references'),{recursive:true});
 await writeFile(join(root,'references/project-contribution-limits.md'),'| Widget | acme/widget | 4 | Unknown | Evidence |');
 for(const [slug,content] of [['widget','Canonical repository: https://github.com/acme/widget'],['widget-next','Canonical repository: https://github.com/acme/widget\nTarget branch: `next`\nwarpspeed discovery: branch project'],['orphan-next','Canonical repository: https://github.com/acme/orphan\nTarget branch: `next`\nwarpspeed discovery: branch project']]){
  const dir=join(root,'projects',slug);await mkdir(dir,{recursive:true});await writeFile(join(dir,'SKILL.md'),content);
 }
 const projects=await discoverProjects(root);
 assert.deepEqual(projects.map(p=>p.id),['acme--widget','acme--widget--next']);
 const [main,next]=projects;
 assert.equal(main.adapter,join(root,'projects/widget/SKILL.md'));assert.equal(main.branchOf,undefined);
 assert.equal(next.name,'Widget next');assert.equal(next.branch,'next');assert.equal(next.branchOf,'acme--widget');
 assert.equal(next.contributionLimit,4);assert.equal(next.url,'https://github.com/acme/widget/tree/next');
 assert.equal(next.adapter,join(root,'projects/widget-next/SKILL.md'));
 assert.equal(next.draftExitOptIn,true,'a Goal reaches ready for review unless the adapter keeps drafts manual');
 }finally{await rm(root,{recursive:true,force:true});}
});

test('a branch project leaves draft wherever its repository does, unless its own adapter keeps drafts manual',async()=>{
 const root=await mkdtemp(join(tmpdir(),'warpspeed-branch-draft-'));
 try{
 const open='Canonical repository: https://github.com/acme/widget\n- Draft exit: eligible for opt-in automation after a clean repair';
 for(const [slug,content] of [['widget',open],['widget-next','Canonical repository: https://github.com/acme/widget\nTarget branch: `next`\nwarpspeed discovery: branch project'],['widget-lts','Canonical repository: https://github.com/acme/widget\nTarget branch: `lts`\nwarpspeed discovery: branch project\n- Draft exit: manual']]){
  const dir=join(root,'projects',slug);await mkdir(dir,{recursive:true});await writeFile(join(dir,'SKILL.md'),content);
 }
 const projects=await discoverProjects(root),by=id=>projects.find(p=>p.id===id);
 assert.equal(by('acme--widget').draftExitOptIn,true);
 assert.equal(by('acme--widget--next').draftExitOptIn,true,'the branch inherits it');
 assert.equal(by('acme--widget--lts').draftExitOptIn,false,'its own adapter can keep drafts manual');
 }finally{await rm(root,{recursive:true,force:true});}
});
test('project discovery joins registry and nested adapters, deduplicates, and preserves provider/scope',async()=>{
 const root=await mkdtemp(join(tmpdir(),'warpspeed-catalog-'));
 try{
 await mkdir(join(root,'references'),{recursive:true});
 await writeFile(join(root,'references/project-contribution-limits.md'),'| Spark | apache/spark | 5 | Unknown | Evidence |\n| OpenClaw | openclaw/openclaw | 0 new; repair only | 20 | Cold vault |');
 for(const [slug,content] of [['apache/spark','Repo: https://github.com/apache/spark'],['spark','Repo: https://github.com/apache/spark'],['spark/review/security','Example https://github.com/OWNER/REPO'],['internal','Canonical repository: https://gitlab.example.com/team/internal'],['new-project','Canonical repository: https://github.com/owner/new-project'],['oss-contribution-readme','Repo: https://github.com/owner/readme-template']]){
 const dir=join(root,'projects',slug);await mkdir(dir,{recursive:true});await writeFile(join(dir,'SKILL.md'),content);
 }
 const result=await discoverProjects(root);
 assert.equal(result.length,4);assert.equal(result.filter(p=>p.repo==='apache/spark').length,1);
 assert.equal(result.find(p=>p.repo==='openclaw/openclaw').repairOnly,true);
 assert.equal(result.find(p=>p.repo==='team/internal').provider,'gitlab');
 assert.ok(result.find(p=>p.repo==='apache/spark').adapter);
 assert.ok(result.find(p=>p.repo==='owner/new-project'));
 assert.equal(result.find(p=>p.repo==='apache/spark').draftExitOptIn,true);
 }finally{await rm(root,{recursive:true,force:true});}
});

test('every project leaves draft unless its adapter keeps drafts manual, and the Megatron adapter allows it',async()=>{
 const root=await mkdtemp(join(tmpdir(),'warpspeed-draft-exit-'));
 try{
 for(const [slug,content] of [['open','Repo: https://github.com/owner/open\n- Draft exit: eligible for opt-in automation after a clean repair.'],['gated','Repo: https://github.com/owner/gated\n- Draft exit: manual, a maintainer marks it ready.'],['plain','Repo: https://github.com/owner/plain']]){const dir=join(root,'projects',slug);await mkdir(dir,{recursive:true});await writeFile(join(dir,'SKILL.md'),content);}
 const result=await discoverProjects(root);
 assert.equal(result.find(p=>p.repo==='owner/open').draftExitOptIn,true);assert.equal(result.find(p=>p.repo==='owner/gated').draftExitOptIn,false);assert.equal(result.find(p=>p.repo==='owner/plain').draftExitOptIn,true,'no Draft exit line is not a reason to stay a draft');
 }finally{await rm(root,{recursive:true,force:true});}
 const library=await discoverProjects(new URL('../library',import.meta.url).pathname);
 assert.equal(library.find(p=>p.repo==='NVIDIA/Megatron-LM')?.draftExitOptIn,true);
 // NemoClaw opts in: the user asked the Goal to leave draft once everything a draft runs is green.
 assert.equal(library.find(p=>p.repo==='NVIDIA/NemoClaw')?.draftExitOptIn,true);
});
test('a paused contribution project can remain visible on the dashboard',async()=>{
 const root=await mkdtemp(join(tmpdir(),'warpspeed-visible-'));
 try{await mkdir(join(root,'references'),{recursive:true});await mkdir(join(root,'projects'));
 await writeFile(join(root,'references/project-contribution-limits.md'),'| NemoClaw | NVIDIA/NemoClaw | Untracked | N/A | Dashboard visible; contribution work paused |\n| Hidden | owner/hidden | Untracked | N/A | Paused |');
 const projects=await discoverProjects(root);assert.equal(projects.length,1);assert.equal(projects[0].name,'NemoClaw');
 }finally{await rm(root,{recursive:true,force:true});}
});

test('resuming or pausing contributions rewrites only that project\'s row, and a paused row stays on the dashboard',async()=>{
 const {setContributionCap}=await import('../lib/projects.js');
 const reg=['| Project | Repository | Warp Speed target/cap | Live | Evidence |','| A | o/a | untracked | Unknown | Dashboard visible: re-added 2026-10-27; No contribution queue or publication authorized. Only approved developers open PRs. |','| B | o/b | 5 | Unknown | No cap |'].join('\n');
 const on=setContributionCap(reg,'O/A',3,'2026-10-28'),rowA=on.split('\n')[1];
 assert.match(rowA,/^\| A \| o\/a \| 3 \| Unknown \| Contributions resumed by the user 2026-10-28\. Only approved developers open PRs\. \|$/);
 assert.equal(on.split('\n')[2],reg.split('\n')[2],'other rows are untouched');
 const off=setContributionCap(on,'o/a','untracked','2026-10-29').split('\n')[1];
 assert.match(off,/\| untracked \| Unknown \| Dashboard visible\. Contributions paused by the user 2026-10-29\. Only approved developers open PRs\. \|$/);
 assert.equal(setContributionCap(reg,'x/y',5),null);
});

test('authored PR discovery covers new projects without duplicating branches or taking over watched PRs',async()=>{
 const {missingAuthoredPRs}=await import('../lib/projects.js');
 const project={repo:'O/R',provider:'github',id:'main'};
 const projects=[project,{...project,id:'next',branchOf:'main'}];
 const rows=['o/r','O/R','other/r'].map(nameWithOwner=>({repository:{nameWithOwner},number:12}));
 assert.deepEqual(missingAuthoredPRs(projects,[],rows),[{project,number:12}]);
 assert.deepEqual(missingAuthoredPRs(projects,[{repo:'o/R',number:12,watch:true}],rows),[]);
});
