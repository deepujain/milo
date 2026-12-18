// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');

test('an issue is assigned once its PR lands, never before work starts',()=>{
 const claim=server.slice(server.indexOf("url.pathname==='/api/issues/claim'"),server.indexOf('const match=/^\\/api\\/prs\\/([\\w-]+)\\/run$/'));
 const assign=server.slice(server.indexOf("url.pathname==='/api/issues/assign'"),server.indexOf("url.pathname==='/api/text/tidy'"));
 for(const part of [claim,assign]){assert.doesNotMatch(part,/issues\/\$\{n\}\/assignees/);assert.match(part,/deferAssign\(p\.repo,n,issue\.me\)/);}
 assert.equal((server.match(/recordLanding\(next\)/g)||[]).length,3,'ordinary merge observations assign what waited on them');
 assert.match(server,/if\(canCelebrate\(was,current\)\)recordLanding\(current,\{deferAssignment:true\}\)/);
 assert.match(server,/filter\(p=>!monitorOnly\(\)&&p\.assignLandedPending&&p\.state==='MERGED'\)[\s\S]*await assignLanded\(fresh\);delete pr\.assignLandedPending/);
 assert.match(server,/const refs=new Set\(\(pr\.closingIssuesReferences\|\|\[\]\)\.map/);
 assert.match(app,/to you on GitHub once its PR lands, never before/);
});

import {runInNewContext} from 'node:vm';
import {mergePR,summarizePR} from '../lib/domain.js';
import {landed,landedAt} from '../public/pr-status.js';
import {creditRepos,needsLandingCheck} from '../lib/acceptance.js';
import {inProject,projectOf} from '../public/project-lines.js';

test('monitor-only counts live and historical landings once, celebrates only new ones, and respects branches',async()=>{
 const project={repo:'o/r',provider:'github',id:'main',name:'Example',author:'me',defaultBranch:'main',mergedCount:0};
 const branch={...project,id:'v1',name:'Example v1',branch:'v1',branchOf:'main'};
 const prs=[1,2,3].map(number=>({id:String(number),number,title:'Fix '+number,author:{login:'me'},repo:project.repo,
  state:'OPEN',baseRefName:number===1?'v1':'main',watch:{runsOn:'cloud'}}));
 const state={projects:[project,branch],prs,celebrations:[]};
 const context={store:{state,save(){},event(){}},crypto,mergePR,summarizePR,landed,landingTime:landedAt,creditRepos,needsLandingCheck,
  prProject:p=>projectOf(p,state.projects,prs),repoProject:()=>project,inProject:(p,q)=>inProject(p,q,state.projects,prs),
  monitorOnly:()=>true,backgroundReads:()=>true,shuttingDown:false,landingsChanged:false,queueFinishedCleanup(){},broadcast(){},
  githubIdentity:async()=>'me',gh(){},landingEvidence:async batch=>new Map(batch.map(p=>[p,{kind:'closing-commit'}])),
  cleanDiagnostic:String,logError:(_,message)=>assert.fail(message)};
 const code=server.slice(server.indexOf('function updatePR('),server.indexOf('function applyLiveStatus('))+
  server.slice(server.indexOf('const recentClosures='),server.indexOf('function dropAdopted('));
 const {updatePR,checkLandings,recordLanding,countCredits}=runInNewContext(code+';({updatePR,checkLandings,recordLanding,countCredits})',context);
 const closedAt=new Date().toISOString();
 updatePR(prs[0],{state:'CLOSED',closedAt});
 updatePR(prs[1],{state:'CLOSED',closedAt},{},{history:true});
 updatePR(prs[2],{state:'MERGED',mergedAt:closedAt});
 recordLanding(prs[2]);
 await checkLandings();await checkLandings();recordLanding(prs[0]);
 countCredits(project,'me',1);
 assert.equal(project.mergedCount,2);
 assert.equal(branch.mergedCount,1);
 assert.equal(project.openCount,0);
 assert.deepEqual(state.celebrations.map(c=>[c.project,c.number]),[['Example',3],['Example v1',1]]);
 assert.equal(context.landingsChanged,true);
 updatePR(prs[0],{state:'OPEN',closedAt:null,updatedAt:new Date(Date.parse(closedAt)+5000).toISOString()});
 assert.equal(prs[0].acceptance,undefined);
 assert.equal(branch.mergedCount,0);
 assert.equal(project.mergedCount,2);
});
