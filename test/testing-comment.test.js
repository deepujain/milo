// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {publishTestingComment,testingBody} from '../lib/testing-comment.js';

const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
const commands=readFileSync(new URL('../lib/commands.js',import.meta.url),'utf8');
const url='https://github.com/o/r/pull/11',head='a'.repeat(40);
const pic='https://github.com/user-attachments/assets/a-b-c';
const old='Before (base of this PR): X\n\nAfter (this PR): Y';
const text='Before (base of this PR): X\n\nAfter (this PR): Z';
const comment=(body,id=42,login='me')=>({id,html_url:url+'#issuecomment-'+id,user:{login},body});

function fixture(list=[]){
 const pr={id:crypto.randomUUID(),number:11,url,repo:'o/r',headRefOid:head,state:'OPEN',author:{login:'me'}};
 const writes=[],live={headRefOid:head,state:'OPEN',author:{login:'me'}};
 const opts={pr,head,me:'me',text,allowed:()=>true,gh:async args=>{
  if(args[0]==='pr')return JSON.stringify(live);
  if(args.includes('--paginate'))return JSON.stringify([list]);
  if(args[1]!=='-X')return JSON.stringify(list.find(c=>args[1].endsWith('/'+c.id)));
  const [, ,method,path,,field]=args;
  writes.push([method,path]);
  const body=field.slice(5);
  if(method==='PATCH'){
   if(opts.failEdit)throw Error('denied');
   const c=list.find(c=>path.endsWith('/'+c.id));c.body=body;
   return JSON.stringify(c);
  }
  assert.equal(method,'POST');const c=comment(body,91);list.push(c);
  if(opts.lostResponse)throw Error('connection lost');
  return JSON.stringify(c);
 }};
 return {opts,pr,writes,live,list,publish:()=>publishTestingComment(opts)};
}

test('test completion goes to the single comment publisher, never a description writer',()=>{
 assert.doesNotMatch(server,/updateTestingDescription|continueTestingProof|proofContinuation|### Before-and-after testing/);
 assert.match(server,/run\.testingSettled&&run\.status==='completed'\)void postTesting\(tPr.id\)/);
 assert.match(commands,/Never add before-and-after test results, screenshots, or links to that comparison to the PR description/);
});

test('a newer report preserves uploaded images once and identifies their earlier revision',async()=>{
 const f=fixture([comment(old+'\n\n<img src="'+pic+'" />\n\n![duplicate]('+pic+')')]);
 f.pr.testingPosted={head:'b'.repeat(40),url:f.list[0].html_url};
 await f.publish();await f.publish();
 assert.deepEqual(f.writes,[['PATCH','repos/o/r/issues/comments/42']]);
 assert.ok(f.list[0].body.startsWith(text));
 assert.match(f.list[0].body,/Earlier test images from bbbbbbb/);
 assert.equal(f.list[0].body.split(pic).length,2);
 assert.equal(f.pr.comments[0].body,f.list[0].body);
});

test('a failed edit cannot create a duplicate, even with an empty comment cache',async()=>{
 const f=fixture([comment(old)]);
 f.opts.failEdit=true;
 await assert.rejects(f.publish(),/denied/);
 assert.equal(f.pr.testingPosted,undefined);
 assert.deepEqual(f.writes,[['PATCH','repos/o/r/issues/comments/42']]);
});

test('lost creation response is recovered from GitHub without touching a different screenshot',async()=>{
 const f=fixture([comment('Unrelated ![image]('+pic+')'),comment(old,51,'another')]);
 f.opts.lostResponse=true;
 await assert.rejects(f.publish(),/connection lost/);await f.publish();
 assert.deepEqual(f.writes,[['POST','repos/o/r/issues/11/comments']]);
 assert.equal(f.pr.testingPosted.url,url+'#issuecomment-91');
 assert.equal(f.list[0].body,'Unrelated ![image]('+pic+')');
});

test('a settled comparison can publish on a known draft without marking it ready',async()=>{
 const f=fixture();
 f.live.isDraft=f.pr.isDraft=true;
 f.opts.runId='verified';
 f.opts.imageForReport=async()=>pic;
 await f.publish();await f.publish();
 assert.equal(f.writes.length,1);
 assert.ok(f.list[0].body.includes(pic));
 assert.equal(f.pr.isDraft,true);
});

test('rejects stale heads, pauses, concurrent edits and unexpected drafts',async()=>{
 for(const change of [{headRefOid:'b'.repeat(40)},{state:'CLOSED'},{author:{login:'other'}},{isDraft:true}]){
  const f=fixture();Object.assign(f.live,change);await assert.rejects(f.publish());assert.equal(f.writes.length,0);
 }
 const f=fixture([comment(old)]);
 f.opts.allowed=()=>false;await assert.rejects(f.publish(),/paused/);
 f.opts.allowed=()=>true;
 const gh=f.opts.gh;
 f.opts.gh=async a=>a[1]==='repos/o/r/issues/comments/42'?JSON.stringify(comment('manual edit')):gh(a);
 await assert.rejects(f.publish(),/changed during/);assert.equal(f.writes.length,0);
});

test('preserves manual changes, ignores an appended image for text matching and carries a hosted image in the same comment',async()=>{
 const f=fixture();await f.publish();
 f.list[0].body+='\n\n![my picture]('+pic+')';
 await f.publish();assert.equal(f.writes.length,1);
 f.list[0].body+='\n\nMy note';f.opts.text='changed';
 await assert.rejects(f.publish(),/Preserving/);
 const withImage='changed\n\n![joined]('+pic+')';
 assert.equal(testingBody(withImage,comment(old+'\n![earlier]('+pic+')')),withImage);
});

test('identical text on a new commit does not pass an older image off as current',async()=>{
 const f=fixture([comment(text+'\n\n![manual]('+pic+')')]);
 f.pr.testingPosted={head:'b'.repeat(40),url:f.list[0].html_url};
 await f.publish();await f.publish();
 assert.equal(f.writes.length,1);
 assert.match(f.list[0].body,/Earlier test images from bbbbbbb/);
});

test('a lost receipt with an added picture still resolves to the original comment',async()=>{
 const f=fixture([comment('My test report\n\n![manual]('+pic+')')]);
 f.opts.text='My test report';
 await f.publish();
 assert.equal(f.writes.length,0);
 assert.equal(f.pr.testingPosted.url,f.list[0].html_url);
});

test('an existing text-only receipt gets its image in place and never a second comment',async()=>{
 const f=fixture([comment(text)]);
 f.pr.testingPosted={url:f.list[0].html_url,head};
 let uploaded=0;
 f.opts.imageForReport=async()=>{uploaded++;return pic;};
 f.opts.runId='r1';
 await f.publish();await f.publish();
 assert.equal(uploaded,1);
 assert.equal(f.pr.testingPosted.imageStatus,'attached');
 assert.equal(f.list[0].body.split(pic).length,2);
 assert.deepEqual(f.writes,[['PATCH','repos/o/r/issues/comments/42']]);
});

test('preserve a matching user attachment, deduplicate identical URLs and replace older evidence on rerun',async()=>{
 const f=fixture([comment(text+'\n\n![manual]('+pic+')\n\n<img src="'+pic+'" />')]);
 f.opts.imageForReport=async()=>assert.fail('unnecessary upload');
 f.opts.runId='r1';await f.publish();
 assert.equal(f.list[0].body.split(pic).length,2);
 f.opts.runId='r2';f.opts.imageForReport=async()=>pic+'new';
 await f.publish();
 assert.equal(f.list[0].body.split(pic).length,2);
 assert.ok(f.list[0].body.includes(pic+'new'));
});

test('failed uploads and races leave no partial or duplicate comment',async()=>{
 const f=fixture();
 f.opts.imageForReport=async()=>{throw Error('offline');};
 await assert.rejects(f.publish(),/offline/);
 f.opts.imageForReport=async()=>{f.list.push(comment(text));return pic;};
 await assert.rejects(f.publish(),/appeared/);
 f.opts.imageForReport=async()=>{f.live.headRefOid='moved';return pic;};
 await assert.rejects(f.publish(),/changed/);
 assert.equal(f.writes.length,0);
});

test('adopt an edited report with an existing image without rewriting the author’s words',async()=>{
 const edited=text+'\nMy own explanation\n![picture]('+pic+')';
 const f=fixture([comment(edited)]);
 f.pr.testingPosted={head,url:f.list[0].html_url};
 f.opts.imageForReport=async()=>assert.fail('unexpected upload');
 f.opts.runId='one';
 await f.publish();
 assert.equal(f.pr.testingPosted.imageStatus,'attached');
 assert.equal(f.list[0].body,edited);
 f.opts.runId='two';
 await assert.rejects(f.publish(),/Preserving/);
 assert.equal(f.writes.length,0);
});
