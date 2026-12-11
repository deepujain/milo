// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {e2eChecks} from '../lib/projects.js';
import {tagE2E,category,readiness} from '../public/readiness.js';
import {stationApplies} from '../public/pr-status.js';

const run=(workflowName,name,conclusion='SUCCESS')=>({__typename:'CheckRun',workflowName,name,status:'COMPLETED',conclusion,startedAt:'2026-10-01T10:00:00Z',completedAt:'2026-10-01T10:05:00Z'});
const project={e2e:e2eChecks('Warp Speed E2E checks: Lifecycle, `Live / Kind`\nwarpspeed E2E selection: Rust / plan / Select checks\n')};

test('an adapter names its E2E checks and the job that selects them; without the lines there is none',()=>{
 assert.deepEqual(project.e2e,{suites:['Lifecycle','Live / Kind'],select:['Rust / plan / Select checks']});
 assert.equal(e2eChecks('# Adapter\nNo E2E lines here.'),null);
});

test('checks an adapter names are E2E, not Images, and other projects keep their categories',()=>{
 const checks=[run('Rust','plan / Select checks'),run('Rust','linux_arm64 / Lifecycle / 1'),run('Rust','linux_amd64 / Live / Kind','SKIPPED'),run('Rust','linux_arm64 / Build live images')];
 const tagged=tagE2E(checks,project);
 assert.deepEqual(tagged.map(c=>c.e2e),['select','Lifecycle','Live / Kind',undefined]);
 assert.deepEqual(tagged.map(c=>category(c)[0]),['e2e','e2e','e2e','images']);
 assert.equal(checks[1].e2e,undefined,'the stored checks are not changed');
 assert.deepEqual(tagE2E(tagged,{}).map(c=>c.e2e),[undefined,undefined,undefined,undefined],'a project without the lines clears old marks');
 const rows=readiness({number:1,repo:'o/r',headRefOid:'a'.repeat(40),baseRefName:'v1',statusCheckRollup:tagged},{dispatchElsewhere:false}).rows;
 assert.equal(rows.find(r=>r.id==='checks:e2e')?.state,'passed');
 assert.ok(!rows.some(r=>r.id==='dispatch'),'E2E inside CI is not a missing dispatched run');
});

test('a station a project does not use leaves the journey and the others keep their order',async()=>{
 const app=await readFile(new URL('../public/app.js',import.meta.url),'utf8');
 const src=/function jlFrac\(u\)\{[\s\S]*?\n\}/.exec(app)[0];
 const frac=new Function('JL_SPAN','hidden',`let jlHidden=hidden;${src};return jlFrac;`);
 const all=frac(10,new Set());
 assert.deepEqual([0,3,7.5,10].map(all),[0,.3,.75,1]);
 const less=frac(10,new Set([7]));
 assert.deepEqual([0,6,8,10].map(u=>+less(u).toFixed(4)),[0,+(6/9).toFixed(4),+(7/9).toFixed(4),1]);
 assert.equal(less(7),less(8),'a hidden station sits where the next shown one is');
 assert.ok(less(6.5)>less(6)&&less(6.5)<less(8),'travel between shown stations stays in order');
 assert.match(app,/jlHidden=new Set\(\[JS\.ready,\.\.\.\(isLive\?\[\.\.\.stationsUnused\(/,'leaving draft is an event on the line, never a station');
 const p=rows=>({headRefOid:'h',readiness:{head:'h',rows}});
 assert.equal(stationApplies(p([{id:'checks:images',state:'skipped'}]),'images'),false,'a station whose checks every PR skipped is not shown');
 assert.equal(stationApplies(p([]),'rabbit'),false,'CodeRabbit leaves a project whose PRs show no CodeRabbit');
 assert.equal(stationApplies(p([{id:'coderabbit',state:'needs-assessment'}]),'rabbit'),true,'a gate Warp Speed could not assess still counts');
 assert.match(app,/const parShown=\(\)=>PARALLEL\.filter\(i=>!jlHidden\.has\(i\)\)/);
 assert.match(app,/\[JS\.e2e\]:planCaption\(byArea\(e2eLanes\(pr\)\?\?\(h=>h\.length&&!dispatchMembers\(pr\)\.length\?h:\[\.\.\.h,\.\.\.dispatchLanes\(pr\)\]\)\(hostedE2ELanes\(pr\)\)\)\)/);
 assert.match(app,/caption:"Dispatched tests: chosen by the PR's risk plan"/,'the E2E station says who picked the dispatched tests');
 const plan=new Function(/const planCaption=[\s\S]*?\n \S[^\n]*\n/.exec(app)[0]+';return planCaption;')();
 const lanes=plan([{id:'e2e:E2E / Self-Hosted PR Qualification'},{id:'dispatch-1:0'},{id:'dispatch-1:1'}]);
 assert.deepEqual(lanes.map(c=>[c.id,c.caption||'']),[['dispatch-1:0',"Dispatched tests: chosen by the PR's risk plan"],['dispatch-1:1',''],['e2e:E2E / Self-Hosted PR Qualification','']],'the caption heads the dispatched tests, never a push-started workflow');
 assert.match(app,/where:lane\.where\|\|'on push'/,'a hosted E2E workflow says it starts on every push');
 assert.match(app,/w\.replace\(\/\^E2E\\s\*\\\/\\s\*\/,''\)/,'a hosted E2E lane is named for its workflow, not the E2E family');
 assert.match(app,/own:all,at\}=checkTimes\(pr,now\),own=all\.filter\(x=>!x\.c\.e2e\)/);
});
