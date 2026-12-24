// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdtemp,readFile,rm,writeFile,symlink,unlink} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {encodePng} from '../lib/png-join.js';
import {reportPng,uploadTestingImage} from '../lib/testing-image.js';
import {prTextProblems} from '../lib/launch-handoff.js';

const head='a'.repeat(40),pr={number:8,repo:'org/demo',url:'https://github.com/org/demo/pull/8'};
const png=encodePng({width:1,height:1,data:Buffer.from([0,0,0,255])});

function fixture(){
 const tracker={full_name:'me/reports',visibility:'public',permissions:{push:true},default_branch:'main'};
 const live={state:'open',user:{login:'me'},draft:false,base:{repo:{visibility:'public',full_name:pr.repo}},head:{sha:head,repo:{visibility:'public'}}};
 const writes=[];
 const opts={pr,head,me:'me',target:'me/reports',allowed:()=>true,render:async()=>png,
  gh:async args=>{
   assert.deepEqual(args.slice(0,3),['api','--hostname','github.com']);
   if(args[3]==='repos/org/demo/pulls/8')return JSON.stringify(live);
   if(args[3]==='repos/me/reports')return JSON.stringify(tracker);
   if(args.includes('PUT')){
    const data=JSON.parse(await readFile(args.at(-1),'utf8'));
    assert.equal(data.branch,'pr-evidence');
    assert.equal(data.sha,undefined);
    assert.deepEqual(Buffer.from(data.content,'base64'),png);
    assert.match(args[5],/^repos\/me\/reports\/contents\/org\/demo\/8\/a{40}-[a-f0-9]{64}\.png$/);
    writes.push(args[5]);throw Error('response lost');
   }
   assert.ok(args[3].endsWith('?ref=pr-evidence'));
   if(!writes.length)throw Error('HTTP 404');
   return JSON.stringify({type:'file',sha:createHash('sha1').update('blob '+png.length+'\0').update(png).digest('hex')});
  },
  download:async()=>new Response(png)};
 return {live,tracker,writes,opts,run:()=>uploadTestingImage(opts)};
}

test('one immutable PNG after lost response, delayed hosting and retry',async()=>{
 const f=fixture();
 f.opts.download=async()=>new Response('mismatch');
 await assert.rejects(f.run(),/verified comparison/);
 f.opts.download=async()=>new Response(png);
 const url=await f.run();
 assert.match(url,/^https:\/\/raw\.githubusercontent\.com\/me\/reports\/pr-evidence\/org\/demo\/8\//);
 assert.equal(await f.run(),url);
 assert.equal(f.writes.length,1);
});

test('private or unknown source visibility never even reads local image bytes',async()=>{
 for(const side of ['base','head'])for(const visibility of ['private','internal',undefined]){
  const f=fixture();f.live[side].repo.visibility=visibility;
  f.opts.render=()=>assert.fail('private image read');
  assert.equal(await f.run(),null);assert.equal(f.writes.length,0);
 }
});

test('a known draft can host its own verified comparison',async()=>{
 const f=fixture();f.opts.pr={...pr,isDraft:true};f.live.draft=true;
 assert.match(await f.run(),/pr-evidence/);
});

test('wrong owner, changed source, unapproved destination and pauses block uploads',async()=>{
 for(const change of [f=>f.live.user.login='another',f=>f.live.head.sha='new',f=>f.live.draft=true,
  f=>f.opts.target='someone/reports',f=>f.tracker.default_branch='pr-evidence',
  f=>f.tracker.visibility='private',f=>f.opts.allowed=()=>false]){
  const f=fixture();change(f);await assert.rejects(f.run());assert.equal(f.writes.length,0);
 }
});

test('join only this run’s exact pair, reject stale files and symlinks',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'ws-image-test-'));
 t.after(()=>rm(dir,{recursive:true,force:true}));
 const run={startedAt:new Date(Date.now()-5000).toISOString(),finishedAt:new Date(Date.now()+5000).toISOString()};
 for(const name of ['8-before.png','8-after.png','other.png'])await writeFile(join(dir,name),png);
 assert.ok((await reportPng(dir,8,run)).length);
 await assert.rejects(reportPng(dir,8,{...run,startedAt:run.finishedAt}));
 await unlink(join(dir,'8-before.png'));await symlink(join(dir,'other.png'),join(dir,'8-before.png'));
 await assert.rejects(reportPng(dir,8,run));
});

test('launch rejects comparison reports in descriptions and preserves normal template validation',()=>{
 for(const body of ['### Before-and-after testing','Before (base of this PR): x\nAfter (this PR): y',
  '![comparison](https://raw.githubusercontent.com/me/reports/pr-evidence/o/r/test.png)']){
  assert.ok(prTextProblems(body,{description:true}).length);
 }
 assert.deepEqual(prTextProblems('## Testing\n- [x] npm test',{description:true}),[]);
});

test('a machine that cannot reach the raw host verifies the hosted blob through the API',async()=>{
 const f=fixture();f.writes.push('earlier');
 f.opts.download=async()=>{throw new TypeError('fetch failed');};
 assert.match(await f.run(),/^https:\/\/raw\.githubusercontent\.com\/me\/reports\/pr-evidence\//);
 const g=fixture();g.writes.push('earlier');const gh=g.opts.gh;
 g.opts.download=async()=>{throw new TypeError('fetch failed');};
 let reads=0;g.opts.gh=async args=>args[3].endsWith('?ref=pr-evidence')&&reads++?JSON.stringify({type:'file',sha:'0'.repeat(40)}):gh(args);
 await assert.rejects(g.run(),/Unexpected file/);
});
