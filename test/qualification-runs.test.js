// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {reportedQualificationRuns,readQualificationRuns,qualificationState,qualificationDecision} from '../lib/qualification-runs.js';
import {goalDecision} from '../lib/goal.js';
import {classify,monitorWait,nudgePlan,lookHold} from '../lib/monitor.js';

const head='a'.repeat(40),pr={id:'p',repo:'org/repo',headRefOid:head,state:'OPEN',isDraft:false,mergeable:'MERGEABLE',statusCheckRollup:[]};
const run={id:'worker',action:'goal',status:'completed',finishedAt:'2026-11-28T20:00:00Z',goal:{headRepo:'author/repo',end:{head,kind:'blocked',owner:'maintainer',reason:'Approval pending'}},agentReport:'[Fork qualification run 123](https://github.com/author/repo/actions/runs/123) is **in progress** for the reviewed tree. No result is claimed.'};
const response=(patch={})=>({id:123,status:'in_progress',conclusion:null,run_attempt:1,head_sha:'b'.repeat(40),...patch});

test('an active Goal observes its own proof after the worker returns, on the recorded PR head only',async()=>{
 const active={...run,status:'running',goal:{headRepo:'author/repo',headOid:head,state:'waiting'},report:run.agentReport};
 assert.equal(reportedQualificationRuns(pr,active).length,0,'Shepherd must not take ownership away from an active Goal');
 assert.equal(reportedQualificationRuns(pr,active,{active:true}).length,1);
 for(const patch of [{agentExecuting:true},{spendStop:{text:'cap'}},{status:'stopped'},{goal:{...active.goal,headOid:'old'}},{report:'No proof pending',agentReport:run.agentReport}])assert.equal(reportedQualificationRuns(pr,{...active,...patch},{active:true}).length,0);
 const qualification=await readQualificationRuns({pr,run:active,entry:{},active:true,gh:async()=>JSON.stringify(response({status:'completed',conclusion:'failure'}))});
 const wait={wait:true,reason:'Waiting for PR checks on the unchanged head'};
 const args={pr,qualification,round:2,max:12,rounds:[]},next=qualificationDecision(args,wait);
 assert.equal(next.resume,true);assert.match(next.message,/complete failed-job logs/);assert.match(next.message,/same Goal/);
 assert.deepEqual(qualificationDecision({...args,rounds:[{signature:next.signature}]},wait),wait,'the exact completed result resumes only once');
 const retry={...qualification,runs:qualification.runs.map(r=>({...r,attempt:r.attempt+1}))};
 assert.equal(qualificationDecision({...args,qualification:retry,rounds:[{signature:next.signature}]},wait).resume,true,'a new hosted attempt supplies new evidence');
 for(const stop of ['rfr','draft','merged','closed','cap','budget','spend','stuck'])assert.deepEqual(qualificationDecision(args,{stop}),{stop});
 assert.equal(qualificationDecision({...args,round:12},wait).stop,'cap');
 assert.equal(qualificationDecision({...args,pr:{...pr,state:'CLOSED'}},wait),wait);
 const pending={runs:qualification.runs.map(r=>({...r,status:'in_progress',conclusion:''}))};
 assert.match(qualificationDecision({...args,qualification:pending},wait).reason,/author\/repo\/actions\/runs\/123/);
 const normal={pr,round:2,max:12,entry:{outcome:'blocked',next:'wait-maintainer',owner:'maintainer',reason:'External authorization is pending'},qualification,rounds:[],publish:true};
 assert.equal(goalDecision(normal).resume,true,'completed independent proof can be read without waiving an external gate');
 assert.equal(goalDecision({...normal,perDay:1,earlier:1}).stop,'budget','proof follow-up uses the ordinary daily round budget');
});

test('only current-head outstanding proof references in this project are read',()=>{
 assert.deepEqual(reportedQualificationRuns(pr,run),[{repo:'author/repo',id:123,url:'https://github.com/author/repo/actions/runs/123'}]);
 assert.equal(reportedQualificationRuns({...pr,headRefOid:'new'},run).length,0);
 assert.equal(reportedQualificationRuns(pr,{...run,status:'running'}).length,0);
 for(const kind of ['spend','rfr','merged'])assert.equal(reportedQualificationRuns(pr,{...run,goal:{...run.goal,end:{head,kind}}}).length,0,kind+' cannot be overridden by a stale proof report');
 assert.equal(reportedQualificationRuns(pr,{...run,status:'stopped'}).length,0,'a manual stop retains authority');
 assert.equal(reportedQualificationRuns(pr,{...run,agentReport:'Earlier fork proof failed: https://github.com/author/repo/actions/runs/123'}).length,0);
 assert.equal(reportedQualificationRuns(pr,{...run,agentReport:run.agentReport.replaceAll('author/repo','unrelated/private')}).length,0,'a report cannot expand repository access');
 const numeric={...run,agentReport:'Fork simulator run **123** is in progress on a signed proof commit.'};
 assert.equal(reportedQualificationRuns(pr,numeric)[0].id,123);
 assert.equal(reportedQualificationRuns(pr,{...numeric,goal:{end:{head}}}).length,0,'a missing fork is not guessed');
});

test('live completion invalidates a stale wait without a new PR head or an RFR claim',async()=>{
 const entry={},now=Date.parse('2026-11-29T16:00:00Z');let data=response(),calls=0;
 const gh=async args=>{calls++;assert.deepEqual(args,['api','repos/author/repo/actions/runs/123']);return JSON.stringify(data);};
 const cls=classify({pr,runs:[run]}),pending=qualificationState(cls,await readQualificationRuns({pr,run,entry,gh,now}));
 assert.equal(pending.state,'waiting');assert.equal(pending.owner,'ci');assert.equal(nudgePlan({cls:pending}).act,'skip');
 await readQualificationRuns({pr,run,entry,gh,now:now+30000});assert.equal(calls,1,'bounded metadata polling uses a short cache');
 data=response({status:'completed',conclusion:'failure'});
 const finished=qualificationState(cls,await readQualificationRuns({pr,run,entry,gh,now:now+60001}));
 assert.equal(finished.state,'stalled');assert.match(finished.reason,/failure/);assert.notEqual(finished.key,pending.key);
 const wait={waitKey:pending.key,diagnosis:{action:'wait',direction:'Wait for the fork job.'}};
 assert.equal(monitorWait(wait,finished),false);assert.equal(nudgePlan({entry:wait,cls:finished,now}).act,'diagnose');
 const looks=Array.from({length:4},()=>({head,key:pending.key,at:new Date(now).toISOString()}));
 assert.equal(lookHold({looks},head,now,finished.key),null,'new terminal evidence is a new problem under the existing limit');
 for(const conclusion of ['success','cancelled','skipped']){
  const result=qualificationState(cls,{runs:[{...entry.qualification.runs[0],conclusion}]});
  assert.equal(result.state,'stalled',conclusion+' still requires current-head evaluation');
 }
});

test('unavailable or malformed proof results cannot be treated as running or passed',async()=>{
 for(const gh of [async()=>{throw Error('HTTP 404');},async()=>JSON.stringify(response({id:999})),async()=>JSON.stringify(response({head_sha:'not-a-sha'}))]){
  const result=await readQualificationRuns({pr,run,entry:{},gh});
  assert.equal(result.runs[0].status,'unavailable');
  assert.equal(qualificationState({key:'k'},result).state,'stalled');
 }
 const source=readFileSync(new URL('../server.js',import.meta.url),'utf8');
 assert.match(source,/if\(!busy&&pr\.state==='OPEN'&&!cls\.last\?\.goal\?\.approvalWait&&backgroundReads\(store\.state\.rateLimit\)\)cls=qualificationState\(cls,await readQualificationRuns/);
});
