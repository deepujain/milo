// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {discoverSearchQuery,parseSearch,discoverStatsQuery,rankDiscovered,findProjects,DISCOVER_TOPICS} from '../lib/discover.js';

const now=Date.parse('2026-10-11T12:00:00Z'),ago=d=>new Date(now-d*864e5).toISOString();
const merged=(assoc,days,took=1,login='dev')=>({authorAssociation:assoc,author:{login},createdAt:ago(days+took),mergedAt:ago(days)});
const repo=(name,prs,extra={})=>({nameWithOwner:name,url:`https://github.com/${name}`,description:'d',stargazerCount:5000,isArchived:false,repositoryTopics:{nodes:[]},openPRs:{totalCount:12},merged:{nodes:prs},...extra});

test('the search covers AI and agent topics, popular and recently pushed, without archives or forks',()=>{
  const q=discoverSearchQuery(now);
  for(const t of ['ai-agents','llm','mcp'])assert.ok(DISCOVER_TOPICS.includes(t));
  assert.match(q,/topic:ai-agents stars:>1000 pushed:>=2026-09-11 archived:false fork:false/);
  assert.deepEqual(parseSearch({s0:{nodes:[{nameWithOwner:'a/x',stargazerCount:10}]},s1:{nodes:[{nameWithOwner:'b/y',stargazerCount:90},{nameWithOwner:'a/x',stargazerCount:10}]}}),['b/y','a/x']);
  assert.match(discoverStatsQuery(['a/x']),/r0:repository\(owner:"a",name:"x"\)/);
});

test('ranking counts recent outside merges and their speed, not members, bots or old merges',()=>{
  const fast=repo('fast/one',[merged('CONTRIBUTOR',1,.2),merged('FIRST_TIME_CONTRIBUTOR',2,.5),merged('NONE',3,.1),merged('MEMBER',1)]);
  const slow=repo('slow/two',[merged('CONTRIBUTOR',1,40),merged('CONTRIBUTOR',2,30),merged('CONTRIBUTOR',3,50),merged('CONTRIBUTOR',4,60)]);
  const insiders=repo('team/only',[merged('MEMBER',1),merged('OWNER',1),merged('COLLABORATOR',2),merged('CONTRIBUTOR',1,1,'dependabot[bot]'),merged('CONTRIBUTOR',40)]);
  const out=rankDiscovered({r0:slow,r1:fast,r2:insiders},{now});
  assert.deepEqual(out.map(s=>s.repo),['fast/one','slow/two']);
  assert.deepEqual([out[0].outsideMerged,out[0].merged,out[0].medianDays],[3,4,0.2]);
});

test('ranking hides tracked, archived and awesome-list repositories',()=>{
  const prs=[merged('CONTRIBUTOR',1),merged('CONTRIBUTOR',2),merged('CONTRIBUTOR',3)];
  const data={r0:repo('mine/tracked',prs),r1:repo('old/gone',prs,{isArchived:true}),r2:repo('x/awesome-agents',prs),r3:repo('y/list',prs,{repositoryTopics:{nodes:[{topic:{name:'awesome-list'}}]}}),r4:repo('ok/real',prs)};
  assert.deepEqual(rankDiscovered(data,{exclude:['Mine/Tracked'],now}).map(s=>s.repo),['ok/real']);
});

test('discovery makes two read-only GraphQL calls and skips tracked repositories before the stats call',async()=>{
  const calls=[];
  const gh=async args=>{calls.push(args);const q=args.at(-1);
    if(q.includes('search('))return JSON.stringify({data:{s0:{nodes:[{nameWithOwner:'mine/tracked',stargazerCount:9},{nameWithOwner:'ok/real',stargazerCount:5}]}}});
    assert.doesNotMatch(q,/mine\/tracked|"tracked"/);
    return JSON.stringify({data:{r0:repo('ok/real',[merged('CONTRIBUTOR',1),merged('CONTRIBUTOR',2),merged('NONE',3)])}});};
  const out=await findProjects(gh,{exclude:['mine/tracked'],now});
  assert.equal(calls.length,2);
  assert.ok(calls.every(a=>a[0]==='api'&&a[1]==='graphql'&&!/mutation/.test(a.at(-1))));
  assert.deepEqual(out.map(s=>s.repo),['ok/real']);
});
