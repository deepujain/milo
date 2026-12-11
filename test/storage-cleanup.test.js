// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,writeFileSync,existsSync,realpathSync,rmSync} from 'node:fs';
import {execFile,execFileSync} from 'node:child_process';
import {promisify} from 'node:util';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {cleanupLookup,findCleanup,removeWorktrees} from '../lib/worktree-tidy.js';

const env={...process.env,GIT_CONFIG_GLOBAL:'/dev/null',GIT_AUTHOR_NAME:'t',GIT_AUTHOR_EMAIL:'t@t',GIT_COMMITTER_NAME:'t',GIT_COMMITTER_EMAIL:'t@t'};
const run=promisify(execFile),exec=(c,a,o={})=>run(c,a,{...o,env});
const git=(dir,...a)=>execFileSync('git',['-C',dir,...a],{encoding:'utf8',env}).trim();
function fixture(t){
 const root=realpathSync(mkdtempSync(join(tmpdir(),'ws-storage-'))),checkout=join(root,'checkout');mkdirSync(checkout);
 t.after(()=>rmSync(root,{recursive:true,force:true}));
 git(checkout,'init','-q','-b','main');git(checkout,'remote','add','origin','https://github.com/o/r');
 writeFileSync(join(checkout,'a'),'a');git(checkout,'add','a');git(checkout,'commit','-qm','initial');
 const add=(name,branch=name)=>{const path=join(root,name);git(checkout,'worktree','add','-q',...(branch?['-b',branch]:['--detach']),path);return path;};
 return {root,checkout,add,scan:lookup=>findCleanup({checkouts:[checkout],folders:[root],lookup,exec})};
}

test('cleanup verifies PRs live, retains open PR copies and fails closed on a GitHub error',async t=>{
 const f=fixture(t),closed=f.add('pr-12','fix-12'),open=f.add('pr-13','fix-13'),copy=f.add('pr-13-copy','old-fix-13'),unknown=f.add('issue-8');
 const lookup=cleanupLookup(async a=>{
  if(a[1]==='view')return JSON.stringify({number:Number(a[2]),state:a[2]==='12'?'CLOSED':'OPEN'});
  if(a.includes('issue-8'))throw new Error('GitHub unavailable');
  return '[]';
 });
 const scan=await findCleanup({checkouts:[f.checkout],prs:[{repo:'o/r',number:12,state:'OPEN',headRefName:'fix-12'},{repo:'o/r',number:13,state:'OPEN',headRefName:'fix-13'}],lookup,exec});
 assert.deepEqual(scan.offers.map(o=>o.path),[closed]);
 assert.equal(scan.offers[0].state,'CLOSED');assert.equal(scan.offers[0].verified,true);
 assert.deepEqual(scan.errors.map(e=>e.path),[unknown]);assert.ok(scan.checkedAt);
 assert.ok(existsSync(open)&&existsSync(copy));
});

test('verified no-PR worktrees can go while branch and detached commits remain recoverable',async t=>{
 const f=fixture(t),branched=f.add('issue-7'),detached=f.add('baseline',null);
 for(const path of [branched,detached]){writeFileSync(join(path,'local'),'saved');git(path,'add','local');git(path,'commit','-qm','unpublished');}
 const head=git(detached,'rev-parse','HEAD'),lookup=async()=>null;
 const scan=await f.scan(lookup);assert.equal(scan.offers.length,2);assert.ok(scan.offers.every(o=>!o.keep));
 const result=await removeWorktrees({remove:scan.offers.map(o=>o.path),offers:scan.offers,lookup,exec});
 assert.deepEqual(result.failed,[]);assert.equal(result.removed.length,2);
 assert.equal(existsSync(branched)||existsSync(detached),false);assert.equal(existsSync(f.checkout),true);
 assert.equal(git(f.checkout,'show','issue-7:local'),'saved');
 assert.equal(git(f.checkout,'rev-parse',`refs/recovery/${head}`),head);
 assert.equal(git(f.checkout,'show',`refs/recovery/${head}:local`),'saved');
});

test('deletion rechecks GitHub and refuses a new open PR, changed head, new local changes and active work',async t=>{
 const f=fixture(t),path=f.add('issue-9');let open=false;
 const lookup=async()=>open?{number:9,state:'OPEN'}:null;
 const scan=await f.scan(lookup),args={remove:[path],offers:scan.offers,exec,lookup};
 open=true;assert.match((await removeWorktrees(args)).failed[0].error,/open PR/);open=false;
 const unavailable=await removeWorktrees({...args,lookup:async()=>{throw new Error('GitHub unavailable');}});
 assert.match(unavailable.failed[0].error,/GitHub unavailable/);assert.ok(existsSync(path));
 assert.match((await removeWorktrees({...args,busy:()=>true})).failed[0].error,/agent/);
 writeFileSync(join(path,'scratch'),'new');
 assert.match((await removeWorktrees({...args,discardChanges:true})).failed[0].error,/local changes/,'new changes require a fresh scan even with discard selected');
 git(path,'add','scratch');git(path,'commit','-qm','new head');
 assert.match((await removeWorktrees(args)).failed[0].error,/changed since/);assert.ok(existsSync(path));
});

test('deletion preserves the checkout and locked folders, and requires explicit consent to discard scanned changes',async t=>{
 const f=fixture(t),dirty=f.add('dirty'),locked=f.add('locked'),lookup=async()=>null;
 writeFileSync(join(dirty,'scratch'),'saved');const scan=await f.scan(lookup),offer=scan.offers.find(o=>o.path===dirty);
 assert.equal(offer.keep,'Has uncommitted changes');
 assert.match((await removeWorktrees({remove:[dirty],offers:[offer],lookup,exec})).failed[0].error,/local changes/);
 git(f.checkout,'worktree','lock',locked);
 const lockedOffer=scan.offers.find(o=>o.path===locked);
 assert.match((await removeWorktrees({remove:[locked],offers:[lockedOffer],lookup,exec})).failed[0].error,/no longer eligible/);
 const main={path:f.checkout,checkout:f.checkout,repo:'o/r',branch:'main'};
 assert.match((await removeWorktrees({remove:[f.checkout],offers:[main],lookup,exec})).failed[0].error,/no longer eligible/);
 const removed=await removeWorktrees({remove:[dirty],offers:[offer],lookup,exec,discardChanges:true});assert.equal(removed.removed.length,1);
 assert.ok(existsSync(f.checkout)&&existsSync(locked));
});

test('cleanup lookup checks new PRs on reused branches and rejects truncated or invalid responses',async()=>{
 const lookup=cleanupLookup(async a=>JSON.stringify(a[1]==='view'?{number:7,state:'MERGED'}:[{number:8,state:'OPEN'}]));
 assert.equal((await lookup('o/r',{branch:'reused'},{number:7})).number,8);
 await assert.rejects(cleanupLookup(async()=>JSON.stringify(Array(100).fill({state:'CLOSED'})))('o/r',{branch:'too-many'}),/every PR/);
 await assert.rejects(cleanupLookup(async()=>'[{"state":"UNKNOWN"}]')('o/r',{branch:'bad'}),/unknown PR state/);
 const detached=cleanupLookup(async a=>{assert.ok(a.includes('--paginate')&&a.includes('--slurp')&&!a.includes('--jq'));return '[[{"number":10,"state":"closed","merged_at":"2026-11-26","head":{"ref":"old","sha":"a"}}],[{"number":11,"state":"open"}]]';});
 assert.equal((await detached('o/r',{head:'a'})).number,11,'an open PR on a later page protects the detached worktree');
 const reused=cleanupLookup(async a=>JSON.stringify(a[1]==='view'?{number:10,state:'CLOSED'}:[[{number:11,state:'open'}]]));
 assert.equal((await reused('o/r',{head:'a'},{number:10})).number,11,'a closed PR association does not hide another open PR on this commit');
});
