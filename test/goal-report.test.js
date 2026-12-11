// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {archiveRun} from '../lib/run-archive.js';
import {runReportText} from '../lib/run-log.js';

const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
function finalize(run,pr){
 const src=/function finalizeGoalReport\(run,pr\)\{[\s\S]*?\n}\n/.exec(server)?.[0];
 assert.ok(src,'the server rebuilds a terminal Goal report');
 return new Function(src+'return finalizeGoalReport;')()(run,pr);
}
const head='a'.repeat(40),url='https://github.com/o/r/actions/runs/42/attempts/1';
const fixture=()=>({
 run:{id:'goal-report',kind:'command',action:'launch',prIds:['p'],status:'completed',startedAt:'2026-10-31T00:00:00Z',
  report:'E2E is running for aaaaaaa: '+url,goal:{state:'done',end:{kind:'rfr',head,reason:'Every check is green on aaaaaaa and no new review activity.'}}},
 pr:{id:'p',repo:'o/r',number:7,url:'https://github.com/o/r/pull/7',headRefOid:head,baseRefOid:'b'.repeat(40),evidence:{head,linked:[{name:'PR Advisor',status:'completed',conclusion:'success',url:'https://github.com/o/r/actions/runs/41'}],dispatched:[{label:'Selected E2E',status:'completed',conclusion:'success',url}]}}
});

test('the final report and archive reflect verified readiness and retain historical observations',async()=>{
 const {run,pr}=fixture();finalize(run,pr);
 const text=runReportText(run);
 assert.match(text,/Ready for review/);assert.ok(text.includes(head),'the full evaluated commit is preserved');
 assert.match(text,/Selected E2E.*success/);assert.ok(text.includes(url));
 assert.match(text,/Earlier agent observations[\s\S]*E2E is running/);
 assert.ok(text.indexOf('Ready for review')<text.indexOf('Earlier agent observations'));
 const report=run.report;finalize(run,pr);assert.equal(run.report,report,'finalization is idempotent');
 const dataDir=await mkdtemp(join(tmpdir(),'warpspeed-goal-report-'));
 try{
  const [dir]=await archiveRun(run,{dataDir,root:dataDir,prs:[pr],projects:[{id:'o--r',repo:'o/r'}]});
  assert.equal(await readFile(join(dir,'report.md'),'utf8'),text);
 }finally{await rm(dataDir,{recursive:true,force:true});}
 assert.match(server,/run\.goal\.end=\{kind:d\.stop[^\n]+\n\s+finalizeGoalReport\(run,pr\);/,'the stop path refreshes the report before saving or archiving');
});

test('unfinished goals and stale evidence cannot become a verified ready report',()=>{
 const {run,pr}=fixture(),original=run.report;
 run.goal.state='waiting';finalize(run,pr);assert.equal(run.report,original);
 run.goal.state='done';pr.evidence.head='old';finalize(run,pr);
 assert.doesNotMatch(run.report.split('Earlier agent observations')[0],/Selected E2E/,'stale evidence is omitted');
 const blocked=fixture();blocked.run.goal.end={kind:'blocked',head,reason:'Required E2E coverage is unresolved.'};
 finalize(blocked.run,blocked.pr);assert.match(blocked.run.report,/Blocked/);assert.doesNotMatch(blocked.run.report,/Ready for review/);
});
