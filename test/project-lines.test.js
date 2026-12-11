// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {projectOf,inProject,offLine,lineOf,rootBase,repoProject,indexProjectLines,onboardedView} from '../public/project-lines.js';
import {commandSpec,commandPrompt} from '../lib/commands.js';
import {batchPlan} from '../lib/project-batches.js';

const main={id:'acme--widget',name:'Widget',repo:'acme/widget',provider:'github',defaultBranch:'main',contributionLimit:4,adapter:'projects/widget/SKILL.md'};
const next={...main,id:'acme--widget--next',name:'Widget next',branch:'next',branchOf:main.id,adapter:'projects/widget-next/SKILL.md'};
const other={id:'acme--gadget',name:'Gadget',repo:'acme/gadget',provider:'github',adapter:'projects/gadget/SKILL.md'};
const projects=[main,next,other];
const pr=(n,base,head=`b${n}`,repo='acme/widget',state='OPEN')=>({id:`p${n}`,number:n,url:`https://github.com/${repo}/pull/${n}`,repo,baseRefName:base,headRefName:head,state});

test('a PR belongs to the project for the branch it lands on, and a stacked PR follows the bottom of its stack',()=>{
 const onMain=pr(1,'main'),onNext=pr(2,'next','feature'),stacked=pr(3,'feature'),elsewhere=pr(4,'release'),gadget=pr(5,'main','g','acme/gadget');
 const prs=[onMain,onNext,stacked,elsewhere,gadget];
 assert.equal(rootBase(stacked,prs),'next');
 assert.equal(projectOf(onMain,projects,prs),main);
 assert.equal(projectOf(onNext,projects,prs),next);
 assert.equal(projectOf(stacked,projects,prs),next);
 assert.equal(projectOf(gadget,projects,prs),other);
 assert.deepEqual(prs.filter(x=>inProject(x,main,projects,prs)).map(x=>x.number),[1]);
 assert.deepEqual(prs.filter(x=>inProject(x,next,projects,prs)).map(x=>x.number),[2,3]);
 assert.equal(repoProject('ACME/widget',projects),main);
});

test('a main project whose adapter names a target branch keeps it when GitHub moves the default to a branch project',async()=>{
 const {launchBase}=await import('../lib/launch-handoff.js');
 const classic={...main,defaultBranch:'next',targetBranch:'v0'},list=[classic,next];
 const prs=[pr(1,'v0'),pr(2,'next'),pr(3,'main')];
 assert.equal(lineOf(classic,list,prs),'v0');
 assert.deepEqual(prs.filter(x=>inProject(x,classic,list,prs)).map(x=>x.number),[1]);
 assert.deepEqual(prs.filter(x=>inProject(x,next,list,prs)).map(x=>x.number),[2]);
 assert.equal(launchBase(classic),'v0');
 assert.equal(launchBase({...next,targetBranch:'v0'}),'next');
 assert.match(commandPrompt(commandSpec({command:'launch',target:classic.id},list),'/root'),/Widget covers PRs into acme\/widget's v0 branch, and new work branches from v0/);
});

test('before the default branch is known, the main line is the most common base outside branch projects',()=>{
 const bare={...main,defaultBranch:undefined},list=[bare,next];
 const prs=[pr(1,'next'),pr(2,'next'),pr(3,'next'),pr(4,'trunk')];
 assert.equal(lineOf(bare,list,prs),'trunk');
 assert.equal(lineOf(next,list,prs),'next');
});

test('the render index preserves project ownership and scope for stacked PRs and inferred branches',()=>{
 const bare={...main,defaultBranch:undefined};
 const list=[bare,next,other];
 const prs=[pr(1,'trunk','base'),pr(2,'base'),pr(3,'next','feature','ACME/Widget'),pr(4,'feature'),
  pr(5,'feature','gadget','acme/gadget'),pr(6,'untracked'),pr(7,'main','outside','acme/outside')];
 const indexed=indexProjectLines(list,prs);
 for(const pull of prs){
  assert.equal(indexed.projectOf(pull),projectOf(pull,list,prs));
  for(const project of list){
   assert.equal(indexed.inProject(pull,project),inProject(pull,project,list,prs));
   assert.equal(indexed.offLine(pull,project),offLine(pull,project,list,prs));
  }
 }
});

test('all-project runs leave branch projects out; a chosen branch project or its PR scopes the run to it',()=>{
 const all=commandSpec({command:'status',target:'all'},projects);
 assert.deepEqual(all.scope.map(p=>p.id),[main.id,other.id]);
 assert.deepEqual(batchPlan({command:'status'},projects,'').projects.map(p=>p.projectId),[main.id,other.id]);
 const known=[pr(2,'next'),pr(1,'main')];
 const chosen=commandSpec({command:'repair',target:next.id,prIds:['p2']},projects,'',known);
 assert.deepEqual(chosen.scope.map(p=>p.id),[next.id]);
 const prompt=commandPrompt(chosen,'/lib');
 assert.match(prompt,/Widget next is the next branch of acme\/widget/);
 assert.match(prompt,/new work branches from next and targets it/);
 const mainRun=commandPrompt(commandSpec({command:'status',target:main.id},projects),'/lib');
 assert.match(mainRun,/PRs into next \(Widget next\) belong to another Warp Speed project and are out of scope/);
 const plain=commandPrompt(commandSpec({command:'status',target:other.id},projects),'/lib');
 assert.doesNotMatch(plain,/branch of|belong to another Warp Speed project/);
});

test('Add project accepts a branch URL and asks for a branch project adapter',()=>{
 const spec=commandSpec({command:'bootstrap',target:'',repository:'https://github.com/acme/widget/tree/next/'},projects);
 assert.equal(spec.repository,'https://github.com/acme/widget');assert.equal(spec.branch,'next');
 const prompt=commandPrompt(spec,'/lib');
 assert.match(prompt,/Target branch: `next`/);assert.match(prompt,/Warp Speed discovery: branch project/);
 assert.equal(commandSpec({command:'bootstrap',target:'',repository:'https://github.com/acme/widget'},projects).branch,undefined);
 assert.throws(()=>commandSpec({command:'bootstrap',target:'',repository:'https://github.com/acme/widget/pull/3'},projects),/GitHub repository URL/);
});

test('onboardedView hides a carrier project and its PRs but keeps them for slot counts', () => {
 const projects=[{id:'r',repo:'o/r',carrier:true},{id:'r--v1',repo:'o/r',branch:'v1',branchOf:'r'}];
 const prs=[{id:'a',repo:'o/r',baseRefName:'v1'},{id:'b',repo:'o/r',baseRefName:'v0'},{id:'c',repo:'o/r',baseRefName:'main'}];
 const shown=onboardedView({projects,prs});
 assert.deepEqual(shown.projects.map(p=>p.id),['r--v1']);
 assert.deepEqual(shown.prs.map(p=>p.id),['a']);
 assert.equal(shown.repoPRs,prs);
 const all={projects:projects.map(p=>({...p,carrier:undefined})),prs};
 assert.equal(onboardedView(all),all);
});
