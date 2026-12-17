// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {BATCH,liveStatusQuery,parseLiveStatus,createLiveStatus,memo,githubSignIn} from '../lib/github-live.js';

const pr=(n,repo='NVIDIA/Megatron-LM')=>({id:`id${n}`,repo,number:n});
const node=(ok=2,fail=1)=>({pullRequest:{state:'OPEN',headRefOid:'abc',mergeable:'MERGEABLE',reviewDecision:null,isDraft:false,commits:{nodes:[{commit:{statusCheckRollup:{contexts:{nodes:[
  ...Array(ok).fill({__typename:'CheckRun',name:'test',status:'COMPLETED',conclusion:'SUCCESS'}),
  ...Array(fail).fill({__typename:'StatusContext',context:'ci',state:'FAILURE'})]}}}}]}}});
function fakeGh(remaining=4000){
  const calls=[];
  const gh=async args=>{
    const q=args.find(a=>a.startsWith('query=')),n=(q.match(/ p\d+:/g)||[]).length;calls.push(n);
    const data={rateLimit:{remaining,resetAt:new Date(Date.now()+3600e3).toISOString(),cost:1}};
    for(let i=0;i<n;i++)data[`p${i}`]=node();
    return JSON.stringify({data});
  };
  return {gh,calls};
}

test('one GraphQL query covers several PRs and reports quota', ()=>{
  const q=liveStatusQuery([pr(1),pr(2,'NVIDIA/NemoClaw')]);
  assert.match(q,/rateLimit\{remaining resetAt cost\}/);
  assert.match(q,/p0:repository\(owner:"NVIDIA",name:"Megatron-LM"\)\{pullRequest\(number:1\)/);
  assert.match(q,/p1:repository\(owner:"NVIDIA",name:"NemoClaw"\)\{pullRequest\(number:2\)/);
  const parsed=parseLiveStatus([pr(1)],{p0:node(2,1)});
  assert.deepEqual(parsed.get('id1').statusCheckRollup.map(c=>c.conclusion||c.state),['SUCCESS','SUCCESS','FAILURE']);
});

test('the same query reads requested reviewers and check links', ()=>{
  const q=liveStatusQuery([pr(1)]);
  assert.match(q,/reviewRequests\(first:20\)\{nodes\{requestedReviewer\{__typename .*\.\.\. on Team\{name slug:combinedSlug\}/);
  assert.match(q,/CheckRun\{name status conclusion title detailsUrl startedAt completedAt checkSuite\{workflowRun\{workflow\{name\}\}\}\}/);
  assert.match(q,/StatusContext\{context state targetUrl\}/);
  assert.equal((q.match(/repository\(/g)||[]).length,1,'no extra per-PR queries');
  const data={p0:{pullRequest:{state:'OPEN',reviewDecision:'REVIEW_REQUIRED',
    reviewRequests:{nodes:[{requestedReviewer:{__typename:'Team',name:'NAT-developers',slug:'NVIDIA/nat-developers'}},{requestedReviewer:{__typename:'User',login:'octo'}},{requestedReviewer:null}]},
    commits:{nodes:[{commit:{statusCheckRollup:{contexts:{nodes:[
      {__typename:'StatusContext',context:'Label Checker',state:'FAILURE',targetUrl:'https://docs.example/label'},
      {__typename:'CheckRun',name:'DCO',status:'COMPLETED',conclusion:'SUCCESS',detailsUrl:'https://dco.example',startedAt:'2026-09-30T04:25:42Z',checkSuite:{workflowRun:{workflow:{name:'CI'}}}},
      {__typename:'CheckRun',name:'CodeRabbit',status:'COMPLETED',conclusion:'SKIPPED',title:'No files to review',detailsUrl:'https://cr.example'}]}}}}]}}}};
  const got=parseLiveStatus([pr(1)],data).get('id1');
  assert.deepEqual(got.reviewRequests,[{__typename:'Team',name:'NAT-developers',slug:'NVIDIA/nat-developers'},{__typename:'User',login:'octo'}]);
  assert.deepEqual(got.statusCheckRollup.map(c=>[c.context||c.name,c.targetUrl??c.detailsUrl]),[['Label Checker','https://docs.example/label'],['DCO','https://dco.example'],['CodeRabbit','https://cr.example']]);
  assert.equal(got.statusCheckRollup[2].title,'No files to review','the check title reaches readiness');assert.equal('title' in got.statusCheckRollup[1],false);
  assert.deepEqual([got.statusCheckRollup[1].workflowName,got.statusCheckRollup[1].startedAt],['CI','2026-09-30T04:25:42Z'],'duplicate runs on one head stay distinguishable');
  assert.equal('reviewRequests' in parseLiveStatus([pr(1)],{p0:node()}).get('id1'),false,'absent field leaves saved reviewers alone');
});

test('the same query reads the last few heads and their CI result', ()=>{
  assert.match(liveStatusQuery([pr(1)]),/recent:commits\(last:3\)\{totalCount nodes\{commit\{oid messageHeadline committedDate statusCheckRollup\{state\}\}\}\}/);
  const data={p0:{pullRequest:{state:'OPEN',recent:{totalCount:7,nodes:[{commit:{oid:'a'.repeat(40),messageHeadline:'first try',committedDate:'2026-10-01T01:00:00Z',statusCheckRollup:{state:'FAILURE'}}},{commit:{oid:'b'.repeat(40),messageHeadline:'fix',committedDate:'2026-10-01T02:00:00Z',statusCheckRollup:null}}]},commits:{nodes:[]}}}};
  assert.deepEqual(parseLiveStatus([pr(1)],data).get('id1').recentCommits,{total:7,list:[{oid:'a'.repeat(40),title:'first try',at:'2026-10-01T01:00:00Z',ci:'FAILURE'},{oid:'b'.repeat(40),title:'fix',at:'2026-10-01T02:00:00Z',ci:null}]});
  assert.equal('recentCommits' in parseLiveStatus([pr(1)],{p0:node()}).get('id1'),false,'absent field leaves saved commits alone');
});

test('live status is cached, batched and shared across callers', async()=>{
  let t=0;const {gh,calls}=fakeGh();
  const live=createLiveStatus({gh,now:()=>t,ttl:60000});
  const prs=Array.from({length:BATCH+4},(_,i)=>pr(i+1));
  const [a]=await Promise.all([live.get(prs),live.get(prs)]);
  assert.deepEqual(calls,[BATCH,4],'24 PRs take two batched requests, concurrent callers share them');
  assert.equal(a.items.size,24);
  t=30000;await live.get(prs);
  assert.equal(calls.length,2,'no request inside the TTL');
  t=61000;await live.get(prs);
  assert.equal(calls.length,4,'refreshes after the TTL');
});

test('stale mode answers from the last snapshot while the refresh runs, then reports it', async()=>{
  let t=0;const {gh,calls}=fakeGh();const updates=[];
  const live=createLiveStatus({gh,now:()=>t,ttl:60000,stale:true,onUpdate:items=>updates.push(items.size)});
  const first=await live.get([pr(1)]);
  assert.equal(first.items.size,1,'the first request waits, there is nothing to show yet');
  t=61000;const second=await live.get([pr(1),pr(2)]);
  assert.equal(second.items.size,1,'an expired snapshot is answered at once');
  assert.equal(calls.length,2,'and its refresh has started');
  await new Promise(r=>setTimeout(r,0));
  assert.deepEqual(updates,[1,2]);
  assert.equal(live.snapshot().items.size,2);
});

test('low quota backs off and reports it', async()=>{
  let t=0;const {gh,calls}=fakeGh(120);
  const live=createLiveStatus({gh,now:()=>t,ttl:60000,lowWater:500,backoffMs:300000});
  const first=await live.get([pr(1)]);
  assert.ok(first.backoff,'backoff is reported to the UI');
  assert.equal(first.remaining,120);
  t=120000;await live.get([pr(1)]);
  assert.equal(calls.length,1,'no request during backoff even after the TTL');
  t=301000;await live.get([pr(1)]);
  assert.equal(calls.length,2,'resumes after the backoff');
});

test('memo de-duplicates in-flight reads and expires', async()=>{
  let t=0,loads=0;const m=memo({ttl:1000,now:()=>t});
  const load=async()=>++loads;
  assert.deepEqual(await Promise.all([m('k',load),m('k',load)]),[1,1]);
  t=500;assert.equal(await m('k',load),1);
  t=1600;assert.equal(await m('k',load),2);
});

test('a rate-limited sign-in check keeps the last verified account instead of asking to sign in again', async () => {
  const known={},ok=await githubSignIn(async()=>({login:'octo',name:'O'}),known);
  assert.equal(ok.connected,true);
  const limited=await githubSignIn(async()=>{throw Object.assign(new Error('x'),{stderr:'gh: API rate limit exceeded for user ID 1 (HTTP 403)'});},known);
  assert.deepEqual([limited.connected,limited.login,limited.limited],[true,'octo',true]);assert.match(limited.message,/rate limit/);
  assert.equal((await githubSignIn(async()=>{throw new Error('secondary rate limit');},{})).connected,false);
  assert.deepEqual(await githubSignIn(async()=>{throw new Error('HTTP 401: Bad credentials');},known),{connected:false,message:'Run gh auth login in your terminal.'});
});
