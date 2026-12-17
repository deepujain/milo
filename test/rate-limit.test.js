// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';import assert from 'node:assert/strict';
import {parseRateLimit,pauseFor,SECONDARY_WAIT} from '../lib/rate-limit.js';

const now=Date.parse('2026-10-07T02:22:00Z'),reset=Math.floor(now/1000)+2400;
const body=(graphql)=>JSON.stringify({resources:{core:{limit:5000,remaining:4800,used:200,reset},graphql:{limit:5000,remaining:graphql,used:5000-graphql,reset},search:{limit:30,remaining:30,reset}}});

test('the API budget lists each bucket with its reset time',()=>{
  const l=parseRateLimit(body(4991),'t');
  assert.deepEqual(l.buckets.map(b=>[b.name,b.remaining,b.limit]),[['GraphQL',4991,5000],['REST',4800,5000],['Search',30,30]]);
  assert.equal(l.buckets[0].resetAt,new Date(reset*1000).toISOString());
  assert.equal(parseRateLimit('not json'),null);
});

test('an empty bucket pauses until its reset; otherwise it is the secondary limit',()=>{
  const primary=pauseFor(parseRateLimit(body(0)),{now});
  assert.equal(primary.limit,'primary');assert.equal(primary.bucket,'GraphQL');assert.equal(primary.retryAt,new Date(reset*1000).toISOString());
  const secondary=pauseFor(parseRateLimit(body(4991)),{now,error:'You have exceeded a secondary rate limit'});
  assert.equal(secondary.limit,'secondary');assert.equal(Date.parse(secondary.retryAt),now+SECONDARY_WAIT);assert.match(secondary.message,/no counter/);
  assert.equal(pauseFor(null,{now,error:'API rate limit exceeded'}).limit,'unknown');
});

import {restCall,restShape,readTtl,createRestLedger,backgroundReads,PR_COST,RESERVE} from '../lib/rate-limit.js';
const sha='a'.repeat(40),sha2='b'.repeat(40);

test('the REST budget names its calls: GraphQL and the rate_limit read spend none of it',()=>{
  assert.equal(restCall(['api','repos/o/r/pulls/3/files']),true);
  assert.equal(restCall(['api','graphql','-f','query=x']),false);
  assert.equal(restCall(['api','rate_limit']),false);
  assert.equal(restCall(['pr','view','3']),false);
  assert.equal(restShape(['api','--paginate',`repos/o/r/commits/${sha}/check-runs?filter=latest`]),'repos/:repo/commits/:sha/check-runs');
  assert.equal(restShape(['api','repos/o/r/actions/runs/123/jobs?per_page=100']),'repos/:repo/actions/runs/:n/jobs');
});

test('only reads that cannot change are kept long; live state is always read again',()=>{
  assert.equal(readTtl(['api',`repos/o/r/compare/${sha}...${sha2}`,'--jq','.x']),24*36e5);
  assert.equal(readTtl(['api','-H','Accept: application/vnd.github.raw',`repos/o/r/contents/.githooks/pre-commit?ref=${sha}`]),24*36e5);
  assert.equal(readTtl(['api','repos/o/r/actions/workflows/77']),24*36e5);
  assert.equal(readTtl(['api','repos/o/r','--jq','.default_branch']),10*60000);
  for(const live of [['api',`repos/o/r/commits/${sha}/statuses?per_page=100`],['api','repos/o/r/actions/runs/5/jobs'],['api','repos/o/r/compare/main...feature'],
    ['api','-X','POST','repos/o/r/issues/3/comments','-f','body=hi'],['api','repos/o/r/issues/3/assignees','-f','assignees[]=me'],['api','graphql','-f','query=x']])
    assert.equal(readTtl(live),0,live.join(' '));
});

test('the ledger counts Warp Speed’s own REST calls over the last hour, by kind',()=>{
  let t=0;const l=createRestLedger({now:()=>t});
  l.note(['api','repos/o/r/pulls/1/files']);l.note(['api','repos/o/r/pulls/2/files']);l.note(['api','graphql','-f','q']);
  assert.equal(l.count(),2);assert.deepEqual(l.top(),[{shape:'repos/:repo/pulls/:n/files',count:2}]);
  t=36e5+1;assert.equal(l.count(),0);
});

test('an exhausted REST hour says how much of it was Warp Speed’s',()=>{
  const b=JSON.stringify({resources:{core:{limit:5000,remaining:0,used:5000,reset}}});
  assert.match(pauseFor(parseRateLimit(b),{now,ours:1200}).message,/Warp Speed made 1,200 of them; the rest came from agents/);
  assert.doesNotMatch(pauseFor(parseRateLimit(body(0)),{now,ours:1200}).message,/Warp Speed made/,'GraphQL pauses do not blame REST');
});

test('background reads keep a reserve and spread the rest until the reset',()=>{
  const at=(remaining,mins)=>({buckets:[{id:'core',remaining,resetAt:new Date(now+mins*60000).toISOString()}]});
  assert.equal(backgroundReads(at(RESERVE+PR_COST-1,30),{now}),0,'never into the reserve');
  assert.equal(backgroundReads(at(0,30),{now}),0);
  assert.equal(backgroundReads(at(RESERVE+60*PR_COST,60),{now}),1,'one a minute spends it evenly');
  assert.equal(backgroundReads(at(5000,2),{now}),3,'a reset close by lets it go faster, up to three');
  assert.equal(backgroundReads(at(RESERVE+400,60),{now}),0,'too little left for the hour waits');
  assert.equal(backgroundReads(null,{now}),1,'with no reading yet, one');
});

import {readFileSync} from 'node:fs';
test('the server paces its sweep, rereads a settled PR only once it moved, and caches what cannot change',()=>{
  const src=readFileSync(new URL('../server.js',import.meta.url),'utf8');
  const sweep=src.slice(src.indexOf('async function sweepReadiness()'),src.indexOf('setInterval(()=>{void sweepReadiness()'));
  assert.match(sweep,/let remaining=backgroundReads\(store\.state\.rateLimit\)/);
  assert.match(sweep,/if\(!remaining\|\|!backgroundReads\(store\.state\.rateLimit\)\)break;[\s\S]*remaining--;[\s\S]*await liveReadiness/);
  assert.match(src,/Date\.parse\(pr\.updatedAt\|\|0\)>Date\.parse\(r\.at\)&&age>5\*60000\|\|age>2\*36e5/);
  assert.match(src,/const ttl=readTtl\(args\)/);assert.match(src,/restLedger\.note\(args\)/);
  assert.match(src,/pause\.bucket!=='GraphQL'/,'a REST pause stops REST calls too');
});

test('a workflow file is read by its blob hash, kept for a day and across restarts, and GraphQL calls are counted by what they read',async()=>{
  const {readTtl,graphqlShape,createRestLedger,graphqlCall}=await import('../lib/rate-limit.js');
  assert.equal(readTtl(['api','-H','Accept: application/vnd.github.raw',`repos/o/r/git/blobs/${'a'.repeat(40)}`]),24*36e5);
  assert.equal(graphqlShape(['api','graphql','-f','query={repository(owner:"o",name:"r"){pullRequest(number:1){id}}}']),'graphql repository.pullRequest');
  const l=createRestLedger({match:graphqlCall,shape:graphqlShape});l.note(['pr','view','1']);l.note(['api','repos/o/r']);assert.equal(l.count(),1);
  const facts=(await import('node:fs')).readFileSync(new URL('../lib/readiness-facts.js',import.meta.url),'utf8');
  assert.match(facts,/`repos\/\$\{repo\}\/git\/blobs\/\$\{f\.sha\}`/);
  const server=(await import('node:fs')).readFileSync(new URL('../server.js',import.meta.url),'utf8');
  assert.match(server,/pinnedFile=join\(dataDir,'rest-pinned\.json'\)/);
});
