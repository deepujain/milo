// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {BOOTSTRAP_BACKS,bootstrapBackPrompt,onboardingMode,startOnboardingTriage} from '../lib/bootstrap-resume.js';

test('adding a project resumes an agent whose turn ended cleanly before the adapter was written, then fails only if it still is not there',async()=>{
 const server=await readFile(new URL('../server.js',import.meta.url),'utf8');
 const at=server.indexOf("if(spec.command==='bootstrap'){const asked=");
 const block=server.slice(at,server.indexOf('adapter for it was found afterwards.',at));
 assert.ok(at>0&&at<server.indexOf("if(!goalRun&&run.status!=='stopped'){run.status='completed'",at),'the adapter is checked before the run is marked completed');
 assert.match(block,/for\(let back=0;!ok&&run\.threadId&&back<BOOTSTRAP_BACKS&&run\.status!=='stopped'&&!shuttingDown;back\+\+\)/);
 assert.match(block,/agentResumeCommand\(\{agent:worker\.agent,threadId:run\.threadId,[^]*prompt:bootstrapBackPrompt\(renamed\|\|asked,spec\.branch\)\}\)/);
 assert.match(block,/ok=await found\(\);\}\s*if\(run\.status==='stopped'\)return;\s*if\(!ok\)throw/);
 assert.equal(BOOTSTRAP_BACKS,2);
 const p=bootstrapBackPrompt('ai-openshell/openshell');
 assert.match(p,/no project adapter for ai-openshell\/openshell/);
 assert.match(p,/Continue from where you stopped/);
 assert.match(bootstrapBackPrompt('o/r','v1'),/no v1 branch project adapter/);
});

test('new projects enable contributions and repairs within the per-author limit',()=>{
 const existing=new Set(['previous']);
 for(const [upstreamCap,cap] of [[null,10],[undefined,10],[30,10],[10,10],[3,3],[1,1]]){
  assert.deepEqual(onboardingMode({id:'new',upstreamCap},existing),{mode:'contribute',cap});
 }
 assert.throws(()=>onboardingMode({id:'new',upstreamCap:0},existing),/does not allow/);
 assert.equal(onboardingMode({id:'previous'},existing),null);
 assert.equal(onboardingMode({id:'new',branchOf:'previous'},existing),null);
});

test('onboarding refreshes counts before one read-only triage and rechecks eligibility',async()=>{
 for(const hold of ['none','paused','repair','unavailable','removed']){
  let project={id:'new'};
  const calls=[];
  await startOnboardingTriage('new',{
   lookup:id=>project?.id===id?project:null,
   sync:async p=>{
    calls.push('sync');
    project=hold==='removed'?null:{...p,contributionPaused:hold==='paused',repairOnly:hold==='repair'};
   },
   eligible:()=>hold!=='unavailable',
   start:async request=>calls.push(request)
  });
  assert.deepEqual(calls,hold==='none'?['sync',{command:'status',target:'new',issueTask:'discover',issueUrls:[],publish:false,merge:false}]:['sync']);
 }
});

test('a newly discovered paused project becomes eligible for both launch and repair before triage',async t=>{
 const {mkdtemp,mkdir,writeFile,rm}=await import('node:fs/promises');
 const {tmpdir}=await import('node:os');
 const {join}=await import('node:path');
 const {discoverProjects,setProjectMode}=await import('../lib/projects.js');
 const {commandSpec}=await import('../lib/commands.js');
 const root=await mkdtemp(join(tmpdir(),'ws-onboard-'));
 t.after(()=>rm(root,{recursive:true,force:true}));
 await mkdir(join(root,'references'));
 await mkdir(join(root,'projects','demo'),{recursive:true});
 await writeFile(join(root,'projects','demo','SKILL.md'),'Canonical repository: https://github.com/demo/widget\n');
 const file=join(root,'references','project-contribution-limits.md');
 const original='| Widget | demo/widget | untracked | 4 | Dashboard visible. Contributions paused. |\n';
 await writeFile(file,original);
 const [initial]=await discoverProjects(root);
 assert.ok(initial.contributionPaused);
 const next=setProjectMode(original,initial.repo,onboardingMode(initial,new Set()));
 await writeFile(file,next);
 const projects=await discoverProjects(root);
 const [active]=projects;
 assert.equal(active.contributionLimit,4);
 assert.equal(active.contributionPaused,false);
 assert.equal(active.repairOnly,false);
 for(const command of ['launch','repair']){
  assert.equal(commandSpec({target:active.id,command},projects,next).scope[0].id,active.id);
 }
});
