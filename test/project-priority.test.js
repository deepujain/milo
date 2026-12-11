// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {projectPriority,orderProjects,coldStorageCandidates,externalStorageCandidates,projectUsesExternalStorage,externalStorageEnabled,projectActivityDays} from '../public/project-priority.js';

const now=Date.parse('2026-11-27T20:00:00Z'),day=864e5;
const home={id:'nvidia--nemoclaw',repo:'NVIDIA/NemoClaw',defaultBranch:'main'},v1={...home,id:'nvidia--nemoclaw--v1',branch:'v1',branchOf:home.id};
const warm={id:'warm',repo:'a/warm',historyFull:true},cold={id:'cold',repo:'a/cold',historyFull:true},unknown={id:'new',repo:'a/new'};
const pr=(repo,extra={})=>({repo,state:'OPEN',baseRefName:'main',createdAt:new Date(now-25*day).toISOString(),author:{login:'me'},...extra});
const response=(login,association='MEMBER')=>({author:{login},authorAssociation:association,createdAt:new Date(now-day).toISOString()});

test('home lines always lead, followed by human engagement and recent merges, then cold projects',()=>{
 const state={projects:[home,v1,warm,cold,unknown],prs:[pr(warm.repo,{comments:[response('maintainer')]}),pr(cold.repo)]};
 assert.equal(projectPriority(home,state,now).tier,'home');assert.equal(projectPriority(v1,state,now).tier,'home');
 assert.equal(projectPriority(warm,state,now).tier,'hot');assert.equal(projectPriority(cold,state,now).tier,'cold');
 assert.equal(projectPriority(unknown,state,now).tier,'cold','without recent activity the project is Cold');
 assert.deepEqual(orderProjects([cold,warm,home,v1],state,now).map(p=>p.id),[home.id,v1.id,warm.id,cold.id]);
 state.prs[1].mergedAt=new Date(now-day).toISOString();state.prs[1].state='MERGED';
 assert.equal(projectPriority(cold,state,now).tier,'hot');
});

test('bots, our own replies, strangers and updated timestamps cannot warm a quiet project',()=>{
 const state={projects:[cold],prs:[pr(cold.repo,{updatedAt:new Date(now).toISOString(),comments:[response('me'),response('greptile-apps'),response('coderabbitai'),response('helper','CONTRIBUTOR')]})]};
 assert.equal(projectPriority(cold,state,now).tier,'cold');
 state.prs[0].comments.push(response('maintainer'));
 assert.equal(projectPriority(cold,state,now).tier,'hot');
 assert.equal(projectPriority(cold,{...state,settings:{projectPriorities:{cold:'cold'}}},now).source,'manual');
 assert.equal(projectPriority(home,{settings:{projectPriorities:{[home.id]:'cold'}}},now).tier,'home');
 assert.equal(projectPriority({...cold,historyIncomplete:true},{projects:[cold]},now).tier,'cold');
});

test('branch signals and median response times use each project own PRs',()=>{
 const state={projects:[home,v1],settings:{quotaProtection:{priorityProjects:[]}},prs:[pr(home.repo,{comments:[response('reviewer')]}),pr(home.repo,{baseRefName:'v1'})]};
 assert.equal(projectPriority(home,state,now).lastResponse,now-day);
 assert.equal(projectPriority(home,state,now).reviewDays,24);
 assert.equal(projectPriority(v1,state,now).lastResponse,null);
});

test('automatic storage selects Active before Quiet, independently of contribution pauses, and protects Core siblings',()=>{
 const state={projects:[home,v1,{...warm,contributionPaused:true},cold],prs:[pr(warm.repo,{comments:[response('maintainer')]})],settings:{externalStorage:{id:'drive'},workspaces:{[home.repo.toLowerCase()]:'/home',[warm.repo]:'/warm',[cold.repo]:'/cold'}}};
 assert.equal(externalStorageEnabled(state.settings),true);
 assert.deepEqual(externalStorageCandidates(state,now).map(p=>p.id),[warm.id,cold.id]);
 assert.equal(coldStorageCandidates,externalStorageCandidates,'old integrations retain their export');
 assert.equal(projectUsesExternalStorage(home,state),false);
 assert.equal(projectUsesExternalStorage(warm,state),true,'priority affects scheduling, not external eligibility');
 state.settings.quotaProtection={priorityProjects:[v1.id]};
 assert.equal(projectUsesExternalStorage(home,state),false,'a Core branch protects its whole repository');
 state.settings.projectStorage={[warm.repo]:{location:'external'}};
 assert.deepEqual(externalStorageCandidates(state,now).map(p=>p.id),[cold.id]);
 state.settings.externalStorage.autoCold=false;
 assert.deepEqual(externalStorageCandidates(state,now),[]);
});

test('automatic storage retries failed moves with backoff',()=>{
 const state={projects:[home,v1,warm,cold],prs:[pr(cold.repo),pr(warm.repo,{comments:[response('maintainer')]})],settings:{externalStorage:{id:'drive'},workspaces:{[home.repo.toLowerCase()]:'/home', [cold.repo]:'/cold',[warm.repo]:'/warm'}}};
 delete state.settings.workspaces[warm.repo];
 assert.deepEqual(coldStorageCandidates(state,now).map(p=>p.id),[cold.id]);
 state.settings.projectStorage={[cold.repo]:{location:'external'}};assert.deepEqual(coldStorageCandidates(state,now),[]);
 delete state.settings.projectStorage;state.storageMoves={[cold.repo]:{startedAt:new Date(now-60000).toISOString(),error:'copy failed'}};
 assert.deepEqual(coldStorageCandidates(state,now),[]);assert.equal(coldStorageCandidates(state,now+31*60000).length,1);
 state.storageMoves[cold.repo].startedAt=new Date(now-3600000).toISOString();state.storageMoves[cold.repo].failedAt=new Date(now-60000).toISOString();
 assert.deepEqual(coldStorageCandidates(state,now),[],'long transfers back off from failure time');
 state.settings.externalStorage.autoCold=false;assert.deepEqual(coldStorageCandidates(state,now+31*60000),[]);
});


test('one configurable activity window applies to replies, reviews and merges with a strict seven-day default',()=>{
 assert.equal(projectActivityDays(),7);
 for(const value of [0,31,7.5,'7'])assert.equal(projectActivityDays({projectActivityDays:value}),7);
 const ago=days=>new Date(now-days*day).toISOString();
 for(const evidence of ['comment','review','merge']){
  const item=pr(cold.repo,{state:'CLOSED',createdAt:ago(90)});
  const set=days=>{if(evidence==='merge')item.mergedAt=ago(days);else item[evidence==='review'?'reviews':'comments']=[{...response('maintainer'),createdAt:ago(days)}];};
  const state={projects:[cold],prs:[item]};
  set(6.99);assert.equal(projectPriority(cold,state,now).tier,'hot',evidence);
  set(7);assert.equal(projectPriority(cold,state,now).tier,'cold','exact cutoff is Cold');
  set(10);assert.equal(projectPriority(cold,state,now).tier,'cold');
  state.settings={projectActivityDays:14};assert.equal(projectPriority(cold,state,now).tier,'hot');
 }
 assert.equal(projectPriority(cold,{settings:{projectPriorities:{cold:'active'}}},now).tier,'hot','legacy overrides remain valid');
});
