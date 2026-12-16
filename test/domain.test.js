// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import { parsePR, summarizePR, canCelebrate, mergePR } from '../lib/domain.js';
import { createStore } from '../lib/store.js';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
test('PR URLs are canonicalized and reject non-GitHub targets',()=>{
 assert.deepEqual(parsePR('https://github.com/NVIDIA/NemoClaw/pull/123/'),{repo:'NVIDIA/NemoClaw',number:123,url:'https://github.com/NVIDIA/NemoClaw/pull/123'});
 for(const url of ['https://evil.com/a/b/pull/1','https://github.com/a/b/pull/1;whoami','file:///etc/passwd','https://github.com/a/b/pull/1?x=2'])assert.throws(()=>parsePR(url));
});
test('only a verified open-to-merged transition celebrates',()=>{
 assert.equal(canCelebrate({state:'OPEN'},{state:'MERGED',mergedAt:'2026-09-27'}),true);
 assert.equal(canCelebrate({state:'OPEN'},{state:'MERGED'}),false);
 assert.equal(canCelebrate({state:'MERGED'},{state:'MERGED',mergedAt:'2026-09-27'}),false);
 assert.equal(canCelebrate(null,{state:'MERGED',mergedAt:'2026-09-27'}),false);
 assert.equal(canCelebrate({state:'OPEN'},{state:'CLOSED',mergedAt:null}),false);
});
test('mixed checks preserve skipped and pending evidence',()=>{
 const s=summarizePR({state:'OPEN',statusCheckRollup:[{status:'COMPLETED',conclusion:'SUCCESS'},{status:'COMPLETED',conclusion:'SKIPPED'},{status:'IN_PROGRESS'},{state:'PENDING'}]});
 assert.deepEqual(s.checks,{total:4,passed:1,failed:0,pending:2,skipped:1});assert.equal(s.stage,'checks');
});
test('approval is not presented as merge authorization',()=>{
 const s=summarizePR({state:'OPEN',reviewDecision:'APPROVED'});assert.equal(s.merged,false);assert.match(s.status,/gates to verify/);
});
test('closed unmerged PR is not a success',()=>{assert.equal(summarizePR({state:'CLOSED'}).stage,'closed');});
test('an old GitHub snapshot cannot resurrect a hold, replace an owner or forget an RFR announcement',()=>{
 const current={state:'OPEN',lastRfrHead:'h',execution:{state:'running',runId:'new'}};
 const merged=mergePR(current,{state:'OPEN',title:'refreshed',execution:{state:'scheduled'},executionHold:{kind:'storage'},lastRfrHead:'old'});
 assert.deepEqual(merged,{...current,title:'refreshed'});
});

test('cached snapshots cannot reopen a merge or replace a newer head, while real reopen and CI updates still apply',()=>{
 const merged={state:'MERGED',updatedAt:'2026-11-27T18:01:10Z',mergedAt:'2026-11-27T18:01:10Z',headRefOid:'final'};
 for(const state of ['OPEN','CLOSED'])assert.equal(mergePR(merged,{state,mergedAt:null,headRefOid:'old',observedAt:'2099-01-01'}),merged);
 assert.equal(mergePR(merged,{state:'MERGED',mergedAt:null}).mergedAt,merged.mergedAt);
 const current={state:'OPEN',updatedAt:'2026-11-27T18:00:00Z',headRefOid:'new'};
 assert.equal(mergePR(current,{state:'OPEN',updatedAt:'2026-11-27T17:00:00Z',headRefOid:'old'}),current);
 const closed={state:'CLOSED',updatedAt:'2026-11-27T18:00:00Z'};
 assert.equal(mergePR(closed,{state:'OPEN',updatedAt:closed.updatedAt}),closed);
 assert.equal(mergePR(closed,{state:'OPEN',updatedAt:'2026-11-27T18:01:00Z'}).state,'OPEN');
 assert.equal(mergePR({state:'CLOSED'},{state:'OPEN',updatedAt:'2026-11-27T18:01:00Z'}).state,'OPEN');
 assert.equal(mergePR(current,{state:'OPEN',updatedAt:current.updatedAt,statusCheckRollup:[{conclusion:'SUCCESS'}]}).statusCheckRollup[0].conclusion,'SUCCESS');
});
test('restart persists events and interrupts orphaned agent runs',()=>{
 const dir=mkdtempSync(join(tmpdir(),'warpspeed-test-'));
 try{let store=createStore(dir);store.state.runs.push({id:'one',status:'running'});store.event('test','recorded');store=createStore(dir);assert.equal(store.state.runs[0].status,'interrupted');assert.equal(store.state.events[0].message,'recorded');}finally{rmSync(dir,{recursive:true,force:true});}
});
