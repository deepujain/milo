// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {goalReadDue,evidenceMoving,pollSignature,assignedToAuthor} from '../lib/goal.js';

const pr={headRefOid:'a'.repeat(40),statusCheckRollup:[{name:'ci',status:'COMPLETED',conclusion:'FAILURE'}],evidence:{head:'a'.repeat(40),workflows:[{status:'completed'}],linked:[],dispatched:[]}};
const t0=Date.parse('2026-01-01T00:00:00Z');

test('an unchanged, finished PR skips the Actions reads until the last read is old',()=>{
 const g={readSig:pollSignature(pr),readSigAt:t0,readAt:t0+11*60000};
 assert.equal(goalReadDue(pr,g,t0+15*60000),false);
 assert.equal(goalReadDue(pr,g,t0+22*60000),true,'reread after ten minutes');
});
test('a moved check, a new head, a recent change or a running gate reads every poll',()=>{
 const g={readSig:pollSignature(pr),readSigAt:t0,readAt:t0+11*60000},later=t0+15*60000;
 assert.equal(goalReadDue({...pr,statusCheckRollup:[{name:'ci',status:'IN_PROGRESS'}]},g,later),true);
 assert.equal(goalReadDue({...pr,evidence:{...pr.evidence,head:'b'.repeat(40)}},g,later),true);
 assert.equal(goalReadDue(pr,{...g,readSigAt:later-60000},later),true,'a review gate may yet start');
 assert.equal(goalReadDue({...pr,evidence:{...pr.evidence,linked:[{status:'in_progress'}]}},g,later),true);
 assert.equal(goalReadDue(pr,{},later),true,'nothing read yet');
});
test('a dispatched E2E with a running job is still moving',()=>{
 assert.equal(evidenceMoving({dispatched:[{list:[{state:'passed'},{state:'running'}]}]}),true);
 assert.equal(evidenceMoving({dispatched:[{list:[{state:'passed'}]}],linked:[{status:'completed'}]}),false);
});
test('a draft leaves draft only when every issue it closes is assigned to its author',async()=>{
 const gh=who=>async args=>JSON.stringify(who[/issues\/(\d+)/.exec(args[1])[1]]||'').slice(1,-1);
 const pr={repo:'o/r',author:{login:'Me'},closingIssuesReferences:[{number:1},{number:2}]};
 assert.equal(await assignedToAuthor(pr,gh({1:'me',2:'other,me'})),true);
 assert.equal(await assignedToAuthor(pr,gh({1:'me',2:''})),false);
 assert.equal(await assignedToAuthor({...pr,closingIssuesReferences:[]},gh({})),false,'no closing issue');
 const src=readFileSync(new URL('../server.js',import.meta.url),'utf8');
 assert.match(src,/if\(d\.promote&&prProject\(pr\)\?\.draftExitAssigned&&!await assignedToAuthor\(pr,gh\)\)\{/);
 assert.match(readFileSync(new URL('../lib/projects.js',import.meta.url),'utf8'),/draftExitAssigned:\/\^\[-\*\]\?\\s\*Draft exit: assigned\\b\/mi\.test\(text\)/);
});
test('another contributor\'s PR for the launch\'s issue is never the launch\'s own',async()=>{
 const {launchOwnsPR}=await import('../public/run-progress.js');
 const run={scope:['o/r'],startedAt:'2026-01-01T01:00:00Z'};
 const theirs={repo:'o/r',createdAt:'2026-01-01T01:04:00Z',state:'OPEN',author:{login:'someone'}};
 assert.equal(launchOwnsPR(run,theirs,'me'),false);
 assert.equal(launchOwnsPR(run,{...theirs,author:{login:'Me'}},'me'),true);
 const src=readFileSync(new URL('../server.js',import.meta.url),'utf8');
 assert.match(src,/const login=await githubIdentity\(\),role=await maintainerRole\(project\.repo\);\n    dropAdopted\(project\.repo,login\);/);
 assert.match(src,/function dropAdopted\(repo,me\)\{/);
});
test('the Goal loop gates its Actions reads and keeps the corrected rollup when it skips',()=>{
 const src=readFileSync(new URL('../server.js',import.meta.url),'utf8');
 assert.match(src,/if\(goalReadDue\(pr,read\)\)\{/);
 assert.match(src,/\}else if\(read\.rollup\)pr\.statusCheckRollup=read\.rollup;/);
 assert.match(src,/if\(!recent\)pr\.evidence=await fetchEvidence\(pr,gh\);/);
});
