// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {testedHead,testingComment} from '../lib/testing.js';

test('automatic testing posts settled evidence once for the current head and respects local ownership and pauses',async()=>{
 const src=readFileSync(new URL('../server.js',import.meta.url),'utf8');
 const pr={id:'pr',author:{login:'me'},headRefOid:'h',state:'OPEN'};
 const run={id:'run',intent:'testing',status:'completed',testingSettled:true,prIds:['pr'],prHeads:{pr:'h'},startedAt:'2026-01-01'};
 const project={repo:'o/r'},proof={images:[{},{}],comment:'The new result.',at:'2026-01-02'};
 const state={prs:[pr],runs:[run]},posts=[];
 const context={testingImageTarget:()=>'',enabled:()=>true,shuttingDown:false,githubIdentity:async()=>'me',prProject:()=>project,projectAutomationHeld:()=>false,
  store:{state,save(){}},testsHere:()=>false,testingCommentAllowed:async()=>true,testingComment,testedHead,
  readTesting:async()=>proof,testingDir:()=>'',prDataDir:()=>'',githubCommentProblem:()=>false,localReference:()=>false,gh(){},
  publishTestingComment:async opts=>{posts.push(opts.text);pr.testingPosted={head:opts.head};return {changed:true};},
  broadcast(){},event(){},logError:(_,m)=>assert.fail(m),cleanDiagnostic:String};
 vm.runInNewContext(src.slice(src.indexOf('async function postTesting('),src.indexOf('setInterval(() => { void postTesting();')),context);
 for(const [obj,key,value] of [[pr,'headRefOid','new'],[pr,'watch',{runsOn:'cloud'}],[run,'testingSettled',false],
  [context,'enabled',()=>false],[context,'projectAutomationHeld',()=>true],[context,'testingCommentAllowed',async()=>false],
  [proof,'at','2025-12-31'],[pr,'isDraft',true]]){
  const old=obj[key];obj[key]=value;await context.postTesting();obj[key]=old;
 }
 assert.deepEqual(posts,[]);
 await context.postTesting(pr.id);await context.postTesting();
 assert.deepEqual(posts,[proof.comment]);
 // The same head may already have a text-only comment from an earlier version.
 context.testingImageTarget=()=> 'me/tracker';
 pr.isDraft=true;
 run.finishedAt='2026-01-03';
 proof.commentAt='2025-12-30';
 await context.postTesting();
 assert.equal(posts.length,1,'fresh pictures cannot make old text current');
 proof.commentAt='2026-01-02';
 context.dataDir='original';
 context.prDataDir=()=> 'moved';
 context.testingDir=root=>root;
 context.readTesting=async dir=>dir==='original'?proof:{images:[],comment:''};
 context.publishTestingComment=async opts=>{
  assert.equal(typeof opts.imageForReport,'function');
  posts.push(opts.text);
  pr.testingPosted={head:opts.head,runId:opts.runId,imageStatus:'attached'};
  return {changed:true};
 };
 await context.postTesting();await context.postTesting();
 assert.deepEqual(posts,[proof.comment,proof.comment]);
});

test('the testing UI reports only the current comment image and copies a joined PNG directly',()=>{
 const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
 const ctx={};vm.runInNewContext(app.slice(app.indexOf('const PICTURE='),app.indexOf('const postedMark='))+';globalThis.posted=testPosted;',ctx);
 const image='![joined](https://github.com/user-attachments/assets/example)';
 const pr={author:{login:'me'},headRefOid:'a',testingPosted:{url:'url',head:'a'},comments:[{url:'other',author:{login:'me'},body:image}]};
 assert.equal(ctx.posted(pr).pictures,0);
 pr.comments.push({url:'url',author:{login:'me'},body:'<details>\n<summary>Earlier test images</summary>\n'+image+'</details>'});
 assert.equal(ctx.posted(pr).pictures,0);
 pr.comments[1].body=image;assert.equal(ctx.posted(pr).pictures,1);
 pr.headRefOid='b';assert.equal(ctx.posted(pr),null);
 assert.match(app,/data-do="copyTestingImage"/);
 assert.match(app,/await copyWorkspaceImage\(image\)/);
});

test('a rule against replies preserves standalone test reports unless comments are also restricted',async()=>{
 const src=readFileSync(new URL('../server.js',import.meta.url),'utf8');
 const {authorshipHolds}=await import('../public/authorship.js');
 const policy=[{id:'ai-no-replies',evidence:'Never send AI-generated community replies.'}],context={authorshipHolds,store:{state:{settings:{}}},prProject:()=>({policy}),
  personalReplies:p=>authorshipHolds(p.policy).some(l=>l.id==='ai-no-replies'),manualGitHubMessages:()=>false,quietKubernetes:()=>false,heldPolicy:()=>[]};
 vm.runInNewContext(src.slice(src.indexOf('async function testingCommentAllowed('),src.indexOf('async function postTesting(')),context);
 assert.equal(await context.testingCommentAllowed({},{report:true}),true);
 assert.equal(await context.testingCommentAllowed({}),false);
 policy[0].evidence='AI-generated comments and replies are prohibited.';
 assert.equal(await context.testingCommentAllowed({},{report:true}),false);
 delete policy[0].evidence;
 assert.equal(await context.testingCommentAllowed({},{report:true}),false);
});
