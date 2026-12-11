// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {projectHealth,FIRE_DAYS} from '../public/pr-status.js';
import {topUpSkip} from '../lib/top-up.js';
import {batchPlan} from '../lib/project-batches.js';

const now=Date.parse('2026-10-11T12:00:00Z'),ago=d=>new Date(now-d*864e5).toISOString();
const project={id:'leaf',repo:'acme/leaf',name:'Leaf',contributionLimit:2};
const pr=(state,extra={})=>({repo:'acme/leaf',state,author:{login:'me'},comments:[],reviews:[],...extra});

test('a project where every PR you sent was closed unmerged is stale',()=>{
  const h=projectHealth(project,[pr('CLOSED'),pr('CLOSED'),pr('OPEN',{repo:'other/repo'})],now);
  assert.equal(h.kind,'stale');
  assert.match(h.detail,/All 2 of your PRs here were closed without merging/);
});

test('an open PR, a merge, an accepted PR or no PRs at all keeps a project from being stale',()=>{
  assert.notEqual(projectHealth(project,[pr('CLOSED'),pr('OPEN')],now)?.kind,'stale');
  assert.notEqual(projectHealth(project,[pr('CLOSED'),pr('MERGED',{mergedAt:ago(90)})],now)?.kind,'stale');
  assert.notEqual(projectHealth(project,[pr('CLOSED'),pr('CLOSED',{acceptance:{at:ago(90)}})],now)?.kind,'stale');
  assert.notEqual(projectHealth({...project,mergedCount:1},[pr('CLOSED')],now)?.kind,'stale');
  assert.equal(projectHealth(project,[],now),null);
});

test('a recent merge or a maintainer reply on an open PR puts a project on fire',()=>{
  assert.equal(FIRE_DAYS,7);
  assert.match(projectHealth(project,[pr('MERGED',{mergedAt:ago(2)})],now).detail,/1 merged in the last 7 days/);
  const reply=pr('OPEN',{comments:[{author:{login:'maint'},createdAt:ago(1)}],reviews:[{author:{login:'lead'},submittedAt:ago(3)}]});
  assert.match(projectHealth(project,[reply],now).detail,/2 maintainer replies on your open PRs/);
});

test('old merges, your own comments and bot comments do not count as fire',()=>{
  const quiet=pr('OPEN',{comments:[{author:{login:'me'},createdAt:ago(1)},{author:{login:'coderabbitai'},createdAt:ago(1)},{author:{login:'maint'},createdAt:ago(20)}]});
  assert.equal(projectHealth(project,[quiet,pr('MERGED',{mergedAt:ago(30)})],now),null);
});

test('top up and batch launch skip a stale project, but repair still runs there',()=>{
  const prs=[pr('CLOSED')];
  assert.equal(topUpSkip(project,prs),'Stale project');
  const launch=batchPlan({command:'launch',projectIds:['leaf']},[project],'',prs);
  assert.deepEqual([launch.projects[0].status,launch.projects[0].reason],['skipped','Stale project']);
  assert.equal(batchPlan({command:'repair',projectIds:['leaf']},[project],'',prs).projects[0].status,'queued');
});
