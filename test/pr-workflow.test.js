// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PR_WORKFLOW,prWorkflowStatus,maintainerApprovalRequired,campaignReady,agentStateKey} from '../public/pr-status.js';
import {readiness} from '../public/readiness.js';
import {executionRecord,dueExecutions} from '../lib/pr-execution.js';

const now=Date.parse('2026-12-01T18:00:00Z'),head='a'.repeat(40);
const base=()=>({id:'p',repo:'owner/repo',number:7,state:'OPEN',url:'https://github.com/owner/repo/pull/7',headRefOid:head,baseRefName:'main',baseRefOid:'b'.repeat(40),mergeable:'MERGEABLE',isDraft:false,observedAt:new Date(now).toISOString(),statusCheckRollup:[]});
const held=()=>({...base(),evidence:{head,workflows:[{name:'CI',status:'completed',conclusion:'action_required'}]}});
const green=()=>{const p=base();p.readiness={head,key:agentStateKey(p),state:'handoff',detail:'All applicable gates passed.'};return p;};

test('the agreed workflow is finite; an error is a reason, never another state',()=>{
 assert.deepEqual(PR_WORKFLOW.map(x=>x[1]),['Queued','Building','Repairing','Testing','Checks running','Maintainer Approval Required','Ready for review','Merged','Paused','Closed']);
 const p={...base(),error:'Both GitHub reads failed to connect.'};
 assert.equal(prWorkflowStatus(p).label,'Queued');assert.match(prWorkflowStatus(p).detail,/failed to connect/);
 assert.equal(prWorkflowStatus({...base(),state:'MERGED'}).key,'merged');
 assert.equal(prWorkflowStatus({...base(),state:'CLOSED'}).key,'closed');
 assert.equal(prWorkflowStatus({...base(),state:'CLOSED',acceptance:{reason:'Merged by bot'}}).key,'merged');
});

test('initial Build, later Repair and model-free preparation are accurately distinct',()=>{
 const p={...base(),createdAt:'2026-12-01T18:01:00Z'},run={status:'running',issueTask:'implement',startedAt:'2026-12-01T18:00:00Z',agentExecuting:true};
 assert.equal(prWorkflowStatus(p,{run}).key,'building');
 assert.equal(prWorkflowStatus({...p,createdAt:'2026-11-30T00:00:00Z'},{run}).key,'repairing');
 assert.equal(prWorkflowStatus(p,{run:{...run,agentExecuting:false,phase:'Starting Codex'}}).key,'queued');
 const repair={status:'running',action:'goal',agentExecuting:false,phase:'Starting Codex'};
 assert.equal(prWorkflowStatus(p,{run:repair}).key,'repairing');
 assert.equal(prWorkflowStatus(held(),{run:repair}).key,'repairing');
 assert.equal(prWorkflowStatus(p,{run:{...repair,providerRetryAt:new Date(now+60000).toISOString()}}).key,'queued');
 assert.equal(prWorkflowStatus(p,{run:{...run,agentExecuting:false,goal:{state:'waiting',waitingFor:'CI build is running'}}}).key,'checks');
 assert.equal(prWorkflowStatus(p,{run:{...run,kind:'nudge'},entry:{state:'stalled',reason:'Shepherd is diagnosing'}}).key,'queued');
 assert.equal(prWorkflowStatus(p,{paused:true}).key,'paused');
});

test('current-head CI approval and draft-promotion denials are stable approval stops',()=>{
 for(const p of [held(),{...base(),isDraft:true,draftExitTried:{head,permissionDenied:true,reason:'GitHub refused draft promotion.'}}]){
  assert.equal(prWorkflowStatus(p).label,'Maintainer Approval Required');
  const e=executionRecord({pr:p,now});
  assert.equal(e.state,'external');assert.equal(e.owner,'maintainer');assert.equal(e.action,'none');
  assert.equal(dueExecutions([{...p,execution:e}],now+864e5).length,0,'unchanged approval waits spend no more Repair turns');
  assert.equal(campaignReady(p),true,'a verified approval stop does not hold independent projects behind the campaign');
 }
 const p={...held(),readiness:{head,rows:[{kind:'checks',id:'checks:ci',state:'missing',reason:'CI jobs not reported'}]}};
 assert.equal(prWorkflowStatus(p).key,'approval','approval-gated jobs that GitHub never created are not code failures');
 assert.equal(prWorkflowStatus(p,{run:{status:'running',agentExecuting:false,goal:{state:'waiting'}}}).key,'approval','a model-free approval wait is not running checks');
 assert.equal(prWorkflowStatus(p,{run:{status:'running',agentExecuting:true,action:'goal'}}).key,'repairing','an executing worker remains visible');
 assert.equal(prWorkflowStatus(p,{run:{status:'running',agentExecuting:true,action:'repair',intent:'testing'}}).label,'Testing','a before and after test is not a repair');
 const vetting='No CI has started on this head. NVIDIA\'s runners run it only after a vetter comments /ok to test with this commit.';
 const vetted={...base(),readiness:{head,rows:[{id:'ok-to-test',kind:'authorization',state:'blocked',reason:vetting},{id:'checks:ci',kind:'checks',state:'skipped'},{id:'human',state:'pending'}]}};
 assert.deepEqual([prWorkflowStatus(vetted).key,prWorkflowStatus(vetted).detail],['approval',vetting],'a vetted-runner /ok to test wait is a maintainer approval stop');
 assert.equal(prWorkflowStatus({...vetted,readiness:{head,rows:[...vetted.readiness.rows,{id:'signatures',state:'failed'}]}}).key,'queued','contributor work still comes first');
 const unverified={...base(),agentNext:{head,next:'wait-maintainer',owner:'maintainer',reason:'Ask someone'}};
 assert.equal(maintainerApprovalRequired(unverified),null,'a model assertion is not approval evidence');
});

test('approval stops reopen when facts change and never hide independent contributor work',()=>{
 const p=held();p.execution=executionRecord({pr:p,now});
 const running={...p,evidence:{head,workflows:[]},statusCheckRollup:[{name:'unit',status:'IN_PROGRESS'}]};
 assert.equal(maintainerApprovalRequired(running),null);assert.equal(prWorkflowStatus(running).key,'checks');
 const failed={...running,statusCheckRollup:[{name:'unit',status:'COMPLETED',conclusion:'FAILURE'}]};
 assert.equal(prWorkflowStatus(failed).key,'queued');assert.equal(executionRecord({pr:failed,now}).state,'scheduled');
 assert.equal(prWorkflowStatus({...held(),mergeable:'CONFLICTING'}).key,'queued');
 const unsigned={...held(),readiness:{head,rows:[{id:'signatures',state:'failed',reason:'Unsigned candidate'}]}};
 assert.equal(prWorkflowStatus(unsigned).key,'queued');assert.equal(campaignReady(unsigned),false);
 const stale={...base(),isDraft:true,draftExitTried:{head:'old',permissionDenied:true}};
 assert.equal(prWorkflowStatus(stale).key,'queued');
 assert.equal(prWorkflowStatus(green()).key,'ready');
 assert.equal(prWorkflowStatus({...green(),isDraft:true}).key,'queued');
 assert.equal(prWorkflowStatus(green(),{entry:{state:'waiting',owner:'you',reason:'Complete the personal author declaration.'}}).key,'queued','a required personal declaration cannot be reported as RFR');
 assert.equal(prWorkflowStatus(green(),{entry:{state:'waiting',owner:'reviewers'}}).key,'ready');
 assert.equal(prWorkflowStatus(green(),{entry:{state:'held',reason:'Retry after the hold.'}}).key,'queued');
});

test('a previous-head tool review alone does not mask CI approval or excuse current work',()=>{
 const row={id:'coderabbit',kind:'review-tool',state:'stale'};
 const p={...held(),readiness:{head,rows:[row,{kind:'checks',state:'blocked'}]}};
 assert.equal(prWorkflowStatus(p).key,'approval');
 p.execution=executionRecord({pr:p,now});
 assert.equal(p.execution.state,'external');
 assert.equal(prWorkflowStatus({...p,mergeStateStatus:'DIRTY',mergeable:'UNKNOWN'}).key,'queued');
 assert.equal(executionRecord({pr:{...p,mergeStateStatus:'DIRTY',mergeable:'UNKNOWN'},now}).state,'scheduled');
 assert.equal(prWorkflowStatus({...p,readiness:{head,rows:[{...row,state:'failed'}]}}).key,'queued');
 assert.equal(prWorkflowStatus({...p,comments:[{author:{login:'reviewer'},body:'Please fix docs',createdAt:new Date(now).toISOString()}]}).key,'queued');
 assert.equal(prWorkflowStatus({...p,evidence:{head,workflows:[]}}).key,'queued');
});

test('missing required jobs await observed approval and become missing again after it clears',()=>{
 const p=held(),facts={required:['smoke passed'],commits:{total:1,unverified:0},threads:{unresolved:0},readyWorkflows:[]};
 assert.equal(readiness(p,facts).rows.find(r=>r.kind==='checks').state,'blocked');
 assert.equal(readiness({...p,evidence:{head,workflows:[]}},facts).rows.find(r=>r.kind==='checks').state,'missing');
});

test('dashboard, Shepherd, PR rows and native status all use the shared state resolver',()=>{
 const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
 for(const label of ['Stalled now',"['stalled','Stalled'",'Repair blocked','Publication blocked','Awaits approval'])assert.ok(!app.includes(label),label);
 assert.match(app,/const status=workflow.label/);
 assert.match(app,/const statuses=new Map\([\s\S]*?workflowOf\(p\).key/);
 assert.match(app,/const MONITOR_STATES=Object.fromEntries\(PR_WORKFLOW/);
 assert.match(app,/status:workflowOf\(pr\).label/);
});

test('workspace distinguishes active repair from a paused repair on the same conflicting head',async()=>{
 const {prStatus,currentExecution}=await import('../public/pr-status.js');
 const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
 const source=app.slice(app.indexOf('function tableStatus('),app.indexOf('function prTableCells('));
 const status=Function('workflowOf','prStatus','currentExecution',source+';return tableStatus;');
 const pr={...base(),mergeable:'CONFLICTING'};
 pr.execution={...executionRecord({pr,now}),state:'waiting',blocker:'repair-loop',reason:'No progress on this head.'};
 const row=run=>status(p=>prWorkflowStatus(p,{run}),prStatus,currentExecution)(pr);
 assert.equal(row().label,'Repair paused');
 assert.equal(row().secondary,'Merge conflict');
 const run={action:'goal',status:'running',agentExecuting:false,phase:'Starting Codex'};
 assert.equal(row(run).key,'repairing');
 assert.equal(row({...run,agentExecuting:true}).label,'Repairing');
 assert.match(app,/\['repairing','Repairing',repairing.length\]/);
});
