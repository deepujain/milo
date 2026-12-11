// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {dirname,basename} from 'node:path';
const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
function fixture({scan,remove,loose=false}={}){
 const pr={id:'p',repo:'o/r',number:7,state:'MERGED',updatedAt:'2026-11-27'},offer={repo:'o/r',path:'/fixture/pr-7',number:7,state:'MERGED'};let scans=0,removes=0;
 const store={state:{settings:loose?{workspaces:{'o/r':'/fixture/checkout'}}:{},prs:[pr],runs:loose?[{id:'agent',workspace:'/fixture/pr-7-before'}]:[]}},processes=new Map(loose?[['agent',{}]]:[]),source=server.slice(server.indexOf('let finishedSeen='),server.indexOf('setInterval(()=>{void finishedCleanup'));
 const run=new Function('shuttingDown','store','processes','findCleanup','removeWorktrees','cleanupLookup','gh','writeBusy','worktreeBase','dataDir','tidyExec','diskForget','dirname','basename','readdir','dropLeftovers','event','devReload',source+'return finishedCleanup;')(
  false,store,processes,async()=>{scans++;return scan?scan(scans,offer):{offers:[offer]};},async opts=>{removes++;return remove?remove(removes,opts):{removed:[offer],failed:[],freed:10};},()=>()=>{},async()=>'{"state":"MERGED"}',()=>false,()=>'/fixture','/data',()=>{},async()=>{},dirname,basename,async()=>loose?['pr-7-before']:[],async opts=>{if(loose)opts.inUse('/fixture/pr-7-before');return [];},()=>{},{pending:()=>false});
 return {run,pr,processes,counts:()=>({scans,removes})};
}
test('finished cleanup retries failed deletion and scan errors, then stops rescanning completed work',async()=>{
 const f=fixture({remove:(n)=>n===1?{removed:[],failed:[{error:'busy'}],freed:0}:{removed:[],failed:[],freed:0}});
 await f.run();await f.run();await f.run();assert.deepEqual(f.counts(),{scans:2,removes:2});
 const broken=fixture({scan:(n,o)=>{if(n===1)throw Error('scan failed');return {offers:[o]};}});await assert.rejects(broken.run(),/scan failed/);await broken.run();assert.equal(broken.counts().removes,1);
 f.pr.updatedAt='2026-11-28';await f.run();assert.equal(f.counts().scans,3,'reclosed PRs with new activity are scanned again');
});
test('overlapping finished-cleanup triggers share ownership of the deletion',async()=>{
 let release;const wait=new Promise(r=>release=r);const f=fixture({remove:async()=>{await wait;return {removed:[],failed:[],freed:0};}});
 const first=f.run();await new Promise(r=>setImmediate(r));await f.run();assert.equal(f.counts().removes,1);release();await first;
});
test('busy loose scratch files are retried after the agent releases them',async()=>{
 const f=fixture({loose:true});await f.run();f.processes.clear();await f.run();await f.run();assert.equal(f.counts().scans,2);
});
