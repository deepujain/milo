// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import {readFileSync} from 'node:fs';
import test from 'node:test';import assert from 'node:assert/strict';
import {readiness} from '../public/readiness.js';
import {readyWorkflows,branchRules,readinessFacts,rabbitFinding,reviewThreads} from '../lib/readiness-facts.js';

const H='a'.repeat(40);
const run=(name,conclusion='SUCCESS',extra={})=>({__typename:'CheckRun',name,workflowName:extra.workflow||'CI',status:conclusion==='RUNNING'?'IN_PROGRESS':'COMPLETED',conclusion:conclusion==='RUNNING'?null:conclusion,startedAt:extra.at||'2026-10-01T10:00:00Z',detailsUrl:`https://ci/${name}`});
const basePR=o=>({state:'OPEN',isDraft:true,number:1,headRefOid:H,baseRefName:'main',baseRefOid:'b'.repeat(40),mergeable:'MERGEABLE',statusCheckRollup:[run('unit'),run('dco-check',undefined,{workflow:'Governance'})],reviews:[],evidence:{head:H,linked:[],workflows:[]},...o});
const facts=o=>({required:['unit','dco-check'],signaturesRequired:true,coderabbitConfig:false,readyWorkflows:[],commits:{total:2,unverified:0},threads:{unresolved:0,bots:0,humans:0},rabbit:null,gateNames:[],fetchedAt:'2026-10-01T10:05:00Z',...o});
const row=(x,id)=>x.rows.find(r=>r.id===id);

test('a gate blocked on E2E coverage or a crashed reviewer is not a code repair',async ()=>{
 const {nextAction}=await import('../public/pr-status.js');
 const g={name:`Advisor after CI PR #1 head ${H} base x gate true`,status:'completed',conclusion:'failure',url:'https://run/1',id:7};
 const coverage=readiness(basePR({evidence:{head:H,linked:[{...g,jobs:{total:15,passed:14,failed:1,failedNames:['Require no Advisor blockers']},blockers:{count:0,areas:[],e2e:{count:2,areas:['a','b']}}}],workflows:[]}}),facts());
 assert.match(row(coverage,'gate:Advisor after CI').reason,/^No code findings\. E2E coverage unresolved in 2 areas \(a, b\); it stays red until it judges this head again after the E2E that covers them passes/);
 // A red gate is red: unresolved E2E blocks the handoff like a finding, and the summary says it is coverage.
 assert.equal(row(coverage,'gate:Advisor after CI').state,'failed');assert.equal(row(coverage,'gate:Advisor after CI').owner,'You');
 assert.equal(coverage.summary.state,'blocked');assert.equal(coverage.summary.coverage,true);
 assert.deepEqual(row(coverage,'gate:Advisor after CI').tally.e2eAreas,['a','b']);
 const crashed=readiness(basePR({evidence:{head:H,linked:[{...g,incomplete:true,jobs:{total:15,passed:11,failed:1,failedNames:['Specialist / Delivery']}}],workflows:[]}}),facts());
 assert.equal(crashed.summary.incomplete,true);assert.equal(crashed.summary.runId,7);
 const at=(pr,x)=>({...pr,readiness:{...x.summary,head:H,key:'k',at:'2026-10-01T10:06:00Z'}});
 const {agentStateKey}=await import('../public/pr-status.js');
 const keyed=(pr,x)=>{const p=at(pr,x);p.readiness.key=agentStateKey(p);return p;};
 const covered=nextAction(keyed(basePR({statusCheckRollup:[]}),coverage));
 assert.notEqual(covered.owner,'Maintainer','recommended E2E needs no maintainer');
 const {prSignals}=await import('../public/pr-status.js'),withGate=basePR({evidence:{head:H,linked:[{...g,blockers:{count:0,areas:[],e2e:{count:2,areas:['a','b']}}}],workflows:[]}});
 assert.equal(prSignals(withGate).ci.failed,1,'an Advisor red on E2E is a failed check like any other');
 // The step follows the E2E: covering E2E first, then the Advisor rerun on this head once it passed after the Advisor ran, then a repair.
 const step=dispatch=>nextAction(keyed(basePR({statusCheckRollup:[]}),{...coverage,summary:{...coverage.summary,rows:[...coverage.rows.map(r=>r.id==='gate:Advisor after CI'?{...r,at:'2026-10-01T10:00:00Z'}:r),...dispatch?[{id:'dispatch',...dispatch}]:[]]}}));
 assert.equal(step({state:'running'}).label,'E2E running');
 assert.equal(step({state:'passed',at:'2026-10-01T10:30:00Z'}).label,'Rerun Advisor');
 assert.equal(step({state:'passed',at:'2026-10-01T09:30:00Z'}).label,'Clear Advisor E2E coverage');
 assert.doesNotMatch(row(coverage,'gate:Advisor after CI').reason,/no supported E2E/);
 assert.equal(nextAction(keyed(basePR({statusCheckRollup:[],maintainer:'maintain'}),crashed)).action,'rerun-gate');
 assert.equal(nextAction(keyed(basePR({statusCheckRollup:[]}),crashed)).action,null,'only a maintainer can rerun the gate');
});
test('review tools and gates appear only where the project uses them',()=>{
 const plain=readiness(basePR(),facts());
 assert.equal(row(plain,'coderabbit').applicability,'n/a');assert.ok(!plain.rows.some(r=>r.kind==='gate'));
 assert.equal(plain.summary.state,'eligible');
 const linked=[{name:`Advisor after CI PR #1 head ${H} base x gate true`,status:'completed',conclusion:'success',url:'https://run/1'}];
 const full=readiness(basePR({evidence:{head:H,linked,workflows:[]}}),facts({coderabbitConfig:true,rabbit:{state:'success',description:'Review completed'}}));
 assert.equal(row(full,'coderabbit').applicability,'required');assert.equal(row(full,'gate:Advisor after CI').state,'passed');
 const skipped=readiness(basePR({evidence:{head:H,linked:[{...linked[0],conclusion:'skipped'}],workflows:[]}}),facts());
 assert.equal(row(skipped,'gate:Advisor after CI').state,'pending');assert.equal(skipped.canMarkReady,false,'a skipped gate has not evaluated the head');
});

test('a review skipped on a draft is skipped and deferred, never passed',()=>{
 const x=readiness(basePR(),facts({coderabbitConfig:true,rabbit:{state:'success',description:'Review skipped: draft pull request'}}));
 const r=row(x,'coderabbit');
 assert.equal(r.state,'skipped');assert.equal(r.draft,'deferred');assert.match(r.reason,/after promotion/);
 assert.equal(x.summary.state,'eligible');assert.ok(x.deferred.includes('CodeRabbit'));
 const promoted=readiness(basePR({isDraft:false}),facts({coderabbitConfig:true,rabbit:{state:'success',description:'Review skipped: draft pull request'}}));
 assert.equal(promoted.summary.state,'review-running','a skipped review does not complete the handoff');
});

test('draft exit can pass while post-promotion work stays pending',()=>{
 const f=facts({readyWorkflows:[{name:'Review gate',file:'.github/workflows/gate.yml'}]});
 const draft=readiness(basePR(),f);
 assert.equal(draft.summary.state,'eligible');assert.equal(row(draft,'promotion').state,'pending');assert.ok(draft.deferred.includes('Runs on ready for review'));
 const promoted=readiness(basePR({isDraft:false}),f);
 assert.equal(promoted.summary.label,'Not ready yet');assert.match(row(promoted,'promotion').reason,/Not started yet: Review gate/);
 const done=readiness(basePR({isDraft:false,evidence:{head:H,linked:[],workflows:[{name:'Review gate',status:'completed',conclusion:'success'}]}}),f);
 assert.equal(done.summary.state,'handoff');assert.equal(done.summary.label,'Human-review handoff ready');
 const asked=readiness(basePR({isDraft:false,reviewRequests:[{login:'ericksoa'},{login:'cv'}],evidence:{head:H,linked:[],workflows:[{name:'Review gate',status:'completed',conclusion:'success'}]}}),f);
 assert.equal(asked.summary.state,'handoff');assert.equal(asked.summary.label,'Review requested');assert.deepEqual(asked.summary.asked,['ericksoa','cv']);assert.match(asked.summary.detail,/Waiting on ericksoa, cv\./);
 // A workflow that runs only on promotion ran then: a later head out of draft does not wait on it.
 const once=readiness(basePR({isDraft:false}),facts({readyWorkflows:[{name:'Assign',file:'a.yml',pushes:false}]}));
 assert.equal(row(once,'promotion').state,'n/a');assert.equal(once.summary.state,'handoff');
 assert.equal(row(readiness(basePR(),facts({readyWorkflows:[{name:'Assign',file:'a.yml',pushes:false}]})),'promotion').state,'pending','a draft still waits for it');
});

test('a promotion run GitHub could not start is the repository\'s to fix and does not hold the PR, unless the PR changes workflows',()=>{
 const f=facts({readyWorkflows:[{name:'PR readiness',file:'.github/workflows/pr-readiness.yml'}]});
 const pr=files=>basePR({isDraft:false,files,changedFiles:files.length,evidence:{head:H,linked:[],workflows:[{name:'PR readiness',status:'completed',conclusion:'startup_failure'}]}});
 const held=row(readiness(pr(['src/a.ts']),f),'promotion');
 assert.equal(held.state,'n/a','branch protection, not this station, holds the merge if the workflow is required');assert.match(held.reason,/GitHub could not start PR readiness, and this PR does not change its workflows/);
 assert.equal(row(readiness(pr(['.github/workflows/pr-readiness.yml']),f),'promotion').state,'failed','a PR that edits the workflow broke it');
 assert.equal(row(readiness(basePR({isDraft:false,evidence:{head:H,linked:[],workflows:[{name:'PR readiness',status:'completed',conclusion:'failure'}]}}),f),'promotion').state,'failed','a run that started and failed is a failure');
});

test('out of draft, promotion skips workflows whose path filters or GitHub never started them',async()=>{
 const {prPathFilters}=await import('../lib/readiness-facts.js');
 const yml=`name: Docs Testing\non:\n  pull_request:\n    paths:\n      - "docs/**"\n      - "superset/db_engine_specs/**" # engines\n    types: [synchronize, opened, reopened, ready_for_review]\n  push:\n    paths:\n      - "other/**"\njobs:\n`;
 assert.deepEqual(prPathFilters(yml),{paths:['docs/**','superset/db_engine_specs/**']});
 assert.deepEqual(prPathFilters('on:\n  pull_request_target:\n    paths-ignore: [ "*.md", docs/** ]\n'),{pathsIgnore:['*.md','docs/**']});
 assert.deepEqual(prPathFilters('on:\n  pull_request:\n    types: [ready_for_review]\n'),{});
 const wf=[{name:'Migrations',file:'m.yml',pushes:true,target:false,paths:['superset/migrations/**']},{name:'Docs',file:'d.yml',pushes:true,target:false,paths:['docs/**','!docs/drafts/**']},{name:'Lint',file:'l.yml',pushes:true,target:false,pathsIgnore:['**/*.md']},{name:'Admission',file:'a.yml',pushes:true,target:true}];
 const pr=(files,o={})=>basePR({isDraft:false,files:files.map(path=>({path})),...o});
 const front=readiness(pr(['superset-frontend/src/a.tsx']),facts({readyWorkflows:wf}));
 assert.equal(row(front,'promotion').state,'pending');assert.match(row(front,'promotion').reason,/^Not started yet: Lint, Admission\. Path filters skip these files: Migrations, Docs\.$/);
 const draftDocs=readiness(pr(['docs/drafts/x.md']),facts({readyWorkflows:wf}));
 assert.deepEqual(row(draftDocs,'promotion').members.map(m=>m.name),['Admission'],'a negated path and an ignored file both skip');
 assert.equal(row(readiness(pr(['docs/a/b.mdx']),facts({readyWorkflows:wf})),'promotion').tally.total,3,'** crosses directories');
 const partial=readiness(pr(['superset-frontend/a.tsx'],{changedFiles:300}),facts({readyWorkflows:wf}));
 assert.equal(row(partial,'promotion').tally.total,4,'a truncated file list cannot rule a workflow out');
 const ran=at=>({head:H,linked:[],observedAt:at,workflows:[{name:'CI',status:'completed',conclusion:'success',startedAt:'2026-10-01T10:00:00Z'}]});
 const late=readiness(pr(['docs/a.mdx'],{evidence:ran('2026-10-01T10:30:00Z')}),facts({readyWorkflows:wf}));
 assert.match(row(late,'promotion').reason,/^Not started yet: Admission\. Path filters skip these files: Migrations\. GitHub did not start these on this head: Docs, Lint\.$/,'a pull_request_target run carries the base commit, so its absence on the head proves nothing');
 const plain=readiness(pr(['docs/a.mdx'],{evidence:ran('2026-10-01T10:30:00Z')}),facts({readyWorkflows:wf.slice(0,3)}));
 assert.equal(row(plain,'promotion').state,'n/a');assert.equal(plain.summary.state,'handoff');
 assert.equal(row(readiness(pr(['docs/a.mdx'],{evidence:ran('2026-10-01T10:04:00Z')}),facts({readyWorkflows:wf})),'promotion').state,'pending','soon after the head, they may still start');
 const sibling=[...wf,{name:'Assign',file:'s.yml',pushes:true,target:true}];
 const listed=at=>({...ran(at),workflows:[...ran(at).workflows,{name:'Assign',status:'completed',conclusion:'startup_failure',startedAt:'2026-10-01T10:00:00Z'}]});
 const fork=readiness(pr(['docs/a.mdx'],{evidence:listed('2026-10-01T10:30:00Z')}),facts({readyWorkflows:sibling}));
 assert.equal(row(fork,'promotion').state,'n/a','a pull_request_target sibling listed on this head shows Admission would be there too, had its job condition matched');
 assert.match(row(fork,'promotion').reason,/GitHub did not start these on this head: Docs, Lint, Admission\./);
 assert.equal(fork.summary.state,'handoff');
 assert.equal(row(readiness(pr(['docs/a.mdx'],{evidence:listed('2026-10-01T10:04:00Z')}),facts({readyWorkflows:sibling})),'promotion').state,'pending','within the grace it may still start');
});

test('only workflows that list ready_for_review are expected to start on promotion',async()=>{
 const files={'.github/workflows/ci.yml':'name: CI\non:\n  pull_request:\n','.github/workflows/gate.yml':'name: "Review gate"\non:\n  pull_request:\n    types: [opened, synchronize, ready_for_review]\n'};
 const gh=async args=>{const path=args.at(-1);if(path.includes('/contents/.github/workflows?'))return JSON.stringify(Object.keys(files).map(p=>({name:p.split('/').pop(),path:p})));const f=Object.keys(files).find(p=>path.includes(p));if(f)return files[f];throw new Error('HTTP 404');};
 assert.deepEqual(await readyWorkflows(gh,'o/r','main'),[{name:'Review gate',file:'.github/workflows/gate.yml',pushes:true,target:false}]);
 files['.github/workflows/assign.yml']='name: Assign\non:\n  pull_request_target:\n    types: [opened, edited, reopened, ready_for_review]\n';
 assert.deepEqual((await readyWorkflows(gh,'o/r','main')).find(w=>w.name==='Assign').pushes,false,'one without synchronize runs only on promotion');
 assert.equal(await readyWorkflows(async()=>{throw new Error('HTTP 500');},'o/r','main'),null,'unreadable is unknown, not none');
});

test('evidence from an older head cannot make the PR green',()=>{
 const linked=[{name:`Advisor after CI PR #1 head ${'c'.repeat(40)}`,status:'completed',conclusion:'success'}];
 const x=readiness(basePR({evidence:{head:'c'.repeat(40),linked,workflows:[]}}),facts());
 assert.equal(row(x,'gate:Advisor after CI').state,'stale');assert.equal(x.summary.state,'blocked');assert.equal(x.canMarkReady,false);
 const old=readiness(basePR({reviews:[{author:{login:'coderabbitai'},state:'COMMENTED',commit:{oid:'c'.repeat(40)},submittedAt:'2026-09-30T00:00:00Z'}]}),facts({coderabbitConfig:true}));
 assert.equal(row(old,'coderabbit').state,'stale');
 const rabbitCheck=(conclusion,description)=>({__typename:'CheckRun',name:'CodeRabbit',status:'COMPLETED',conclusion,description});
 const green=readiness(basePR({reviews:[{author:{login:'coderabbitai'},state:'COMMENTED',commit:{oid:'c'.repeat(40)},submittedAt:'2026-09-30T00:00:00Z'}],statusCheckRollup:[rabbitCheck('SUCCESS',null)]}),facts({coderabbitConfig:true}));
 assert.equal(row(green,'coderabbit').state,'passed','a green CodeRabbit check on the head is a pass even without a new written review');
 assert.match(row(green,'coderabbit').reason,/no new written review since ccccccc/);
 const pausedCheck=readiness(basePR({reviews:[{author:{login:'coderabbitai'},state:'COMMENTED',commit:{oid:'c'.repeat(40)},submittedAt:'2026-09-30T00:00:00Z'}],statusCheckRollup:[rabbitCheck('SUCCESS','Review paused')]}),facts({coderabbitConfig:true}));
 assert.equal(row(pausedCheck,'coderabbit').state,'advisory','a paused review is not a pass, and not a blocker');
});

test('optional, not applicable and unknown are distinct',async()=>{
 const x=readiness(basePR({statusCheckRollup:[run('unit'),run('dco-check',undefined,{workflow:'Governance'}),run('docs preview','FAILURE',{workflow:'Docs'})]}),facts({signaturesRequired:null,coderabbitConfig:null}));
 assert.equal(row(x,'checks:docs').applicability,'advisory');assert.equal(row(x,'checks:docs').state,'failed');
 assert.equal(row(x,'signatures').applicability,'unknown');assert.equal(row(x,'coderabbit').state,'needs-assessment');
 assert.equal(row(readiness(basePR(),facts()),'coderabbit').state,'n/a');
 assert.equal(x.summary.state,'eligible','an advisory failure does not block');assert.match(x.summary.detail,/Could not assess: CodeRabbit/);
 const unknownRules=readiness(basePR(),facts({required:null}));
 assert.equal(row(unknownRules,'checks:ci').applicability,'assumed');
 assert.deepEqual(await branchRules(async()=>{throw new Error('HTTP 403');},'o/r','main'),{required:null,signaturesRequired:null,threadsRequired:null});
 const gh=(rules,protection)=>async args=>{if(args[1].endsWith('/protection')){if(!protection)throw new Error('HTTP 404 Not Found');return JSON.stringify(protection);}return JSON.stringify(rules);};
 assert.equal((await branchRules(gh([{type:'pull_request',parameters:{required_review_thread_resolution:true}}]),'o/r','main')).threadsRequired,true,'a ruleset can require resolved conversations');
 assert.equal((await branchRules(gh([],{required_conversation_resolution:{enabled:true}}),'o/r','main')).threadsRequired,true,'so can classic protection');
 assert.equal((await branchRules(gh([{type:'pull_request',parameters:{required_review_thread_resolution:false}}]),'o/r','main')).threadsRequired,false);
});

test('a retried check appears once with its earlier attempts as history',()=>{
 const x=readiness(basePR({statusCheckRollup:[run('unit','FAILURE',{at:'2026-10-01T09:00:00Z'}),run('unit','SUCCESS',{at:'2026-10-01T10:00:00Z'}),run('dco-check',undefined,{workflow:'Governance'})]}),facts());
 const ci=row(x,'checks:ci');
 assert.equal(ci.members.length,1);assert.equal(ci.members[0].state,'passed');assert.equal(ci.members[0].history.length,1);assert.equal(ci.members[0].history[0].state,'failed');
});

test('mark ready stays off while a required draft-exit gate fails, is stale, missing or running',()=>{
 for(const [why,pr,f] of [
  ['failed',basePR({statusCheckRollup:[run('unit','FAILURE'),run('dco-check',undefined,{workflow:'Governance'})]}),facts()],
  ['missing',basePR({statusCheckRollup:[run('unit')]}),facts()],
  ['running',basePR({statusCheckRollup:[run('unit','RUNNING'),run('dco-check',undefined,{workflow:'Governance'})]}),facts()],
  ['stale',basePR({evidence:{head:'c'.repeat(40),linked:[{name:'Gate PR #1 head x',status:'completed',conclusion:'success'}],workflows:[]}}),facts()],
  ['threads',basePR(),facts({threads:{unresolved:1,bots:1,humans:0}})],
  ['unsigned',basePR(),facts({commits:{total:2,unverified:1}})],
  ['conflict',basePR({mergeable:'CONFLICTING'}),facts()],
 ])assert.equal(readiness(pr,f).canMarkReady,false,why);
 assert.equal(readiness(basePR(),facts()).canMarkReady,true);
 assert.equal(readiness(basePR({isDraft:false}),facts()).canMarkReady,false,'only drafts');
});

test('facts report unreadable sources as null',async()=>{
 const f=await readinessFacts({repo:'o/r',number:1,headRefOid:H,baseRefName:'main'},async()=>{throw new Error('HTTP 500');},{workflows:async()=>null});
 for(const k of ['required','signaturesRequired','coderabbitConfig','readyWorkflows','commits','threads','rabbit'])assert.equal(f[k],null,k);
});

test('a skipped CodeRabbit check without a title has its title read from GitHub, and only then',async()=>{
 const calls=[],gh=async args=>{calls.push(args.join(' '));if(/check-runs\?check_name=CodeRabbit/.test(args[1]||''))return JSON.stringify({check_runs:[{completed_at:'2026-11-03T23:10:58Z',output:{title:'No files to review'}}]});throw new Error('HTTP 404');};
 const skipped={repo:'o/r',number:1,headRefOid:H,baseRefName:'main',isDraft:false,statusCheckRollup:[{name:'CodeRabbit',conclusion:'SKIPPED'}]};
 const f=await readinessFacts(skipped,gh,{workflows:async()=>null,reviewers:async()=>[],suggest:async()=>[]});
 assert.equal(f.rabbitCheckTitle,'No files to review');
 assert.equal(readiness(skipped,{...f,coderabbitConfig:true}).rows.find(r=>r.id==='coderabbit').state,'n/a','the PR list carries no check titles, so readiness uses the fetched one');
 calls.length=0;await readinessFacts({...skipped,statusCheckRollup:[{name:'CodeRabbit',conclusion:'SUCCESS'}]},gh,{workflows:async()=>null,reviewers:async()=>[],suggest:async()=>[]});
 assert.ok(!calls.some(c=>c.includes('check-runs')),'no extra call unless CodeRabbit skipped');
});

test('a pull ref GitHub did not move blocks readiness with its own fix',async()=>{
 const {nextAction}=await import('../public/pr-status.js');
 const x=readiness(basePR(),facts({pullRef:'c'.repeat(40)}));
 assert.equal(row(x,'pull-ref').state,'blocked');assert.equal(x.summary.gate,'pull-ref');assert.match(x.summary.detail,/Close and reopen the PR/);
 assert.equal(readiness(basePR(),facts({pullRef:H})).summary.state,'eligible');
 const pr=basePR({repo:'o/r',statusCheckRollup:[run('unit','FAILURE')]});
 const {agentStateKey}=await import('../public/pr-status.js');
 const step=nextAction({...pr,readiness:{...readiness(pr,facts({pullRef:'c'.repeat(40)})).summary,head:H,key:agentStateKey(pr),at:new Date().toISOString()}});
 assert.equal(step.label,'Refresh the PR on GitHub');
 const other=nextAction({...pr,readiness:{state:'blocked',gate:'merge',detail:'x',head:H,key:agentStateKey(pr),at:new Date().toISOString()}});
 assert.notEqual(other.label,'Refresh the PR on GitHub','other blocked readiness falls through to the CI rules');
});

test('blocked findings drive the next step, and the human row suggests recent approvers',async()=>{
 const {nextAction,agentStateKey}=await import('../public/pr-status.js');
 const pr=basePR({isDraft:false,repo:'o/r',author:{login:'me'}});
 const x=readiness(pr,facts({threads:{unresolved:1,bots:1,humans:0,url:'u'},recentReviewers:[{login:'me',approvals:9},{login:'ann',approvals:4},{login:'bo',approvals:2}]}));
 assert.equal(x.summary.gate,'findings');
 const step=nextAction({...pr,readiness:{...x.summary,head:H,key:agentStateKey(pr),at:new Date().toISOString()}});
 assert.equal(step.label,'Resolve review findings');assert.equal(step.action,'repair');
 assert.deepEqual(row(x,'human').suggested,['ann','bo'],'the author is never suggested');assert.match(row(x,'human').reason,/ann \(4\)/);
});

test('recent reviewers count members once per PR and skip bots, authors and outsiders',async()=>{
 const {recentReviewers}=await import('../lib/readiness-facts.js');
 const rv=(login,a='MEMBER')=>({author:{login},authorAssociation:a});
 const nodes=[{author:{login:'x'},reviews:{nodes:[rv('ann'),rv('ann'),rv('x'),rv('bot[bot]'),rv('out','CONTRIBUTOR')]}},{author:{login:'y'},reviews:{nodes:[rv('ann'),rv('bo','COLLABORATOR')]}}];
 const got=await recentReviewers(async()=>JSON.stringify({data:{search:{nodes}}}),'o/r');
 assert.deepEqual(got,[{login:'ann',approvals:2},{login:'bo',approvals:1}]);
});

test('human review suggests the reviewers GitHub suggests, falling back to recent approvers only when it has none',async()=>{
 const {githubSuggested}=await import('../lib/readiness-facts.js');
 const pr=basePR({isDraft:false,repo:'o/r',author:{login:'me'}});
 const recent=[{login:'rsliter',approvals:9},{login:'hunglp6d',approvals:4}];
 const x=readiness(pr,facts({githubSuggested:['cv','me','ericksoa'],recentReviewers:recent}));
 assert.deepEqual(row(x,'human').suggested,['cv','ericksoa']);assert.equal(row(x,'human').suggestedBy,'github');assert.match(row(x,'human').reason,/GitHub suggests: cv, ericksoa/);
 assert.deepEqual(row(readiness(pr,facts({githubSuggested:[],recentReviewers:recent})),'human').suggested,['rsliter','hunglp6d']);
 const out={data:{repository:{pullRequest:{author:{login:'me'},suggestedReviewers:[{reviewer:{login:'cv'}},{reviewer:{login:'me'}},{reviewer:{login:'coderabbitai[bot]'}},{reviewer:{login:'ericksoa'}}]}}}};
 let asked;assert.deepEqual(await githubSuggested(async a=>{asked=a.join(' ');return JSON.stringify(out);},{repo:'o/r',number:7}),['cv','ericksoa']);
 assert.match(asked,/pullRequest\(number:7\).*suggestedReviewers/);
});

test('a review-thread blocker outlives CI progress on the same head, but not a conflict or a new head',async()=>{
 const {currentReadiness,agentStateKey}=await import('../public/pr-status.js');
 const pr=basePR({isDraft:false,statusCheckRollup:[run('unit','RUNNING')]});
 const stored={state:'blocked',gate:'findings',detail:'x',head:H,key:agentStateKey(pr),at:new Date().toISOString()};
 const later=basePR({isDraft:false,readiness:stored});
 assert.notEqual(agentStateKey(later),stored.key,'CI finished, so the key moved');
 assert.ok(currentReadiness(later));
 assert.equal(currentReadiness({...later,mergeable:'CONFLICTING'}),null);
 assert.equal(currentReadiness({...later,headRefOid:'d'.repeat(40)}),null);
 assert.equal(currentReadiness({...later,readiness:{...stored,state:'draft-running',gate:undefined}}),null,'waiting states still need the exact key');
});

test('a green CodeRabbit status with a paused review is not a pass',()=>{
 const paused=readiness(basePR({isDraft:false}),facts({coderabbitConfig:true,rabbit:{state:'success',description:'Review paused'}}));
 assert.equal(row(paused,'coderabbit').state,'advisory');assert.match(row(paused,'coderabbit').reason,/Review paused/);
 const older={author:{login:'coderabbitai'},state:'COMMENTED',commit:{oid:'c'.repeat(40)},submittedAt:'2026-10-01T09:00:00Z'};
 const stale=readiness(basePR({isDraft:false,reviews:[older]}),facts({coderabbitConfig:true,rabbit:{state:'success',description:'Review paused'}}));
 assert.equal(row(stale,'coderabbit').state,'advisory');assert.match(row(stale,'coderabbit').reason,/last review was on cccccc/);
 assert.notEqual(stale.summary.gate,'coderabbit','a paused review never becomes the failing station');
});

test('a gate seen on other PRs is expected only on PRs into the same base',async()=>{
 const {expectedGates}=await import('../public/readiness.js');
 const advisor={evidence:{linked:[{name:'Advisor after CI PR #1'}]}};
 const prs=[{id:'a',repo:'NVIDIA/NemoClaw',baseRefName:'main',...advisor},{id:'b',repo:'NVIDIA/NemoClaw',baseRefName:'v1',evidence:{linked:[]}},{id:'c',repo:'other/repo',baseRefName:'v1',...advisor}];
 assert.deepEqual(expectedGates(prs,{id:'x',repo:'nvidia/nemoclaw',baseRefName:'v1'}),[]);
 assert.deepEqual(expectedGates(prs,{id:'y',repo:'NVIDIA/NemoClaw',baseRefName:'main'}),['Advisor after CI']);
});

test('CodeRabbit with no files to review on a ready PR is final, not a review still to come',()=>{
 const rolled={name:'CodeRabbit',conclusion:'SKIPPED',title:'No files to review',detailsUrl:'https://coderabbit.ai/r/1',completedAt:'2026-11-03T23:10:58Z'};
 const never=readiness(basePR({isDraft:false,statusCheckRollup:[rolled],reviewRequests:[{login:'rs'}]}),facts({coderabbitConfig:true}));
 const r=row(never,'coderabbit');
 assert.equal(r.state,'n/a');assert.match(r.reason,/leave out every file this PR changes/);
 assert.notEqual(never.summary.state,'review-running','nothing waits on a review that is not coming');
 const before={author:{login:'coderabbitai'},state:'COMMENTED',body:'Looks fine.',commit:{oid:'b'.repeat(40)},submittedAt:'2026-11-03T10:00:00Z',url:'https://x/r'};
 const later=readiness(basePR({isDraft:false,statusCheckRollup:[rolled],reviews:[before]}),facts({coderabbitConfig:true}));
 assert.equal(row(later,'coderabbit').state,'advisory');assert.match(row(later,'coderabbit').reason,/No files to review on this head; its last review was on bbbbbbb/);
 const draft=readiness(basePR({isDraft:true,statusCheckRollup:[rolled]}),facts({coderabbitConfig:true}));
 assert.notEqual(row(draft,'coderabbit').state,'n/a','a draft skip still waits for promotion');
 const other=readiness(basePR({isDraft:false,statusCheckRollup:[{...rolled,title:'Review skipped'}]}),facts({coderabbitConfig:true}));
 assert.equal(row(other,'coderabbit').state,'pending','any other skip still waits');
});

test('CodeRabbit skipping a stacked PR is not a pending review, and requested reviewers show while checks run',()=>{
 const skip={coderabbitConfig:true,defaultBranch:'main',rabbit:{state:'success',description:'Review skipped'}};
 const stacked=readiness(basePR({isDraft:false,baseRefName:'codex/native',reviewRequests:[{login:'ericksoa'},{login:'rsliter'}]}),facts(skip));
 const rabbit=stacked.rows.find(r=>r.id==='coderabbit');
 assert.equal(rabbit.state,'n/a');assert.match(rabbit.reason,/Does not review PRs into codex\/native/);
 assert.equal(stacked.summary.label,'Review requested');assert.deepEqual(stacked.summary.asked,['ericksoa','rsliter']);
 const onMain=readiness(basePR({isDraft:false,reviewRequests:[{login:'cv'}]}),facts(skip));
 assert.equal(onMain.rows.find(r=>r.id==='coderabbit').state,'skipped');
 assert.equal(onMain.summary.state,'review-running');assert.deepEqual(onMain.summary.asked,['cv']);
 assert.match(onMain.summary.detail,/Review requested from cv\./);
});

test('a CodeRabbit comment yields its title, category, severity and effort, past any analysis block',()=>{
 assert.deepEqual(rabbitFinding('**🎯 Functional Correctness** | **🟠 Major** | **⚡ Quick win**\n\n<details>\n<summary>🔎 Supported by static analysis</summary>\n\n**Not this**\n</details>\n\n**Preserve endpoint-specific authority during DCode rebuild.**\n\nMore text.'),
  {title:'Preserve endpoint-specific authority during DCode rebuild',category:'Functional Correctness',severity:'Major',effort:'Quick win'});
 assert.equal(rabbitFinding('Plain note without a header.').title,'Plain note without a header');
 assert.equal(rabbitFinding('').title,'CodeRabbit finding');
});

test('open CodeRabbit threads carry where each finding is into the findings row',()=>{
 const items=[{title:'Fix the route',severity:'Major',path:'src/a.ts',line:9,url:'u'}];
 const x=readiness(basePR(),{...facts(),threads:{unresolved:2,bots:2,humans:0,rabbit:1,rabbitItems:items,url:'f'}});
 assert.deepEqual(row(x,'findings').rabbitItems,items);
 assert.equal(row(readiness(basePR(),facts()),'findings').rabbitItems,undefined);
});

test('review threads past the first hundred are read, so newer open threads count',async()=>{
 const t=(open,who='coderabbitai')=>({isResolved:!open,isOutdated:false,path:'a.ts',line:1,comments:{nodes:[{author:{login:who},url:'u',body:'**Fix it.**'}]}});
 const pages=[{nodes:Array.from({length:100},()=>t(false)),pageInfo:{hasNextPage:true,endCursor:'c1'}},{nodes:[t(true),t(true,'rsliter')],pageInfo:{hasNextPage:false,endCursor:'c2'}}];
 const seen=[];
 const gh=async args=>{seen.push(args.includes('after=c1'));return JSON.stringify({data:{repository:{pullRequest:{url:'p',reviewThreads:pages[seen.length-1]}}}});};
 const x=await reviewThreads(gh,'o/r',1);
 assert.deepEqual(seen,[false,true]);
 assert.equal(x.unresolved,2);assert.equal(x.rabbit,1);assert.equal(x.humans,1);
});

test('threads from a review bot gh names without [bot] count as bot threads, not people',async()=>{
 const t=who=>({isResolved:false,isOutdated:false,path:'a.ts',line:1,comments:{nodes:[{author:{login:who},url:'u',body:'Non-blocking'}]}});
 const gh=async()=>JSON.stringify({data:{repository:{pullRequest:{url:'p',reviewThreads:{nodes:[t('pytorch-pr-review'),t('albanD')],pageInfo:{hasNextPage:false}}}}}});
 const x=await reviewThreads(gh,'o/r',1);
 assert.equal(x.bots,1);assert.equal(x.humans,1);
});

test('open CodeRabbit threads it rates minor are advice, so they never become the blocking gate',()=>{
 const minor=[{title:'Limit the 404 rule',severity:'Minor',path:'docs/a.mdx',line:3,url:'u'}];
 const x=readiness(basePR(),{...facts(),threads:{unresolved:1,bots:1,humans:0,rabbit:1,rabbitItems:minor,url:'f'}});
 assert.equal(row(x,'findings').state,'advisory');assert.equal(row(x,'findings').owner,null);
 assert.ok(x.summary);assert.notEqual(x.summary.gate,'findings');assert.doesNotMatch(x.summary.detail,/Open inline threads/,'nothing waits on advice');
 const major=[{...minor[0],severity:'Major'}];
 assert.equal(row(readiness(basePR(),{...facts(),threads:{unresolved:1,bots:1,humans:0,rabbit:1,rabbitItems:major,url:'f'}}),'findings').state,'failed');
 assert.equal(row(readiness(basePR(),{...facts(),threads:{unresolved:2,bots:1,humans:1,rabbit:1,rabbitItems:minor,url:'f'}}),'findings').state,'failed','a person\'s open thread still blocks');
});

test('an empty CodeRabbit review on the head is a thread reply, so a pending review reads running, not passed',()=>{
 const rabbit=login=>({author:{login},state:'COMMENTED',submittedAt:'2026-10-14T01:27:47Z'});
 const reviews=[{...rabbit('coderabbitai'),body:'',commit:{oid:H}},{...rabbit('coderabbitai'),submittedAt:'2026-10-14T00:38:56Z',body:'**Actionable comments posted: 5**',commit:{oid:'c'.repeat(40)}}];
 const pending={__typename:'StatusContext',context:'CodeRabbit',state:'PENDING',targetUrl:''};
 const pr=o=>({...basePR(),reviews,...o});
 const busy=row(readiness(pr({statusCheckRollup:[...basePR().statusCheckRollup,pending]}),{...facts(),coderabbitConfig:true}),'coderabbit');
 assert.equal(busy.state,'running');
 const quiet=row(readiness(pr(),{...facts(),coderabbitConfig:true}),'coderabbit');
 assert.equal(quiet.state,'stale');assert.match(quiet.reason,/^Last review was on c{7}/);
});

test('the handoff names every green station, not just CI, and says what is not green by leaving it out',async()=>{
 const {handoffStatus}=await import('../public/readiness.js');
 const r=(id,kind,state,name=id)=>({id,kind,state,name,applicability:'required'});
 const all=[r('checks:ci','checks','passed'),r('checks:static','checks','passed'),r('checks:images','checks','passed'),r('checks:e2e','checks','passed'),r('dispatch','dispatch','passed'),
  r('gate:advisor','gate','passed','PR Review Advisor after CI'),r('coderabbit','coderabbit','passed'),r('signatures','signatures','passed'),r('findings','findings','passed'),r('human','human','pending')];
 assert.equal(handoffStatus(all),'CI, the container images, E2E, the PR Review Advisor and CodeRabbit are green on this head, all commits are verified and no review threads are open.');
 assert.equal(handoffStatus(all.map(x=>x.id==='dispatch'?{...x,state:'running'}:x.id==='checks:images'?{...x,applicability:'n/a'}:x)).split(' are green')[0],'CI, the PR Review Advisor and CodeRabbit');
 assert.equal(handoffStatus([r('checks:ci','checks','passed')]),'CI is green on this head.');
 assert.match(handoffStatus(all.map(x=>x.id==='gate:advisor'?{...x,state:'advisory'}:x)),/E2E, the PR Review Advisor and CodeRabbit are green/);
 const noE2E=handoffStatus([r('checks:ci','checks','passed'),r('checks:images','checks','passed'),r('checks:e2e','checks','skipped'),r('signatures','signatures','passed'),r('findings','findings','passed')]);
 assert.equal(noE2E,'CI and the container images are green on this head, all commits are verified and no review threads are open. E2E did not run on this head: its checks were skipped.','a station whose every check was skipped is not called green');
 assert.doesNotMatch(handoffStatus([r('checks:ci','checks','passed'),r('findings','findings','skipped')]),/no review threads/,'threads are claimed closed only when that was checked');
});

test('the handoff comment lists no advisory gate or merge-time row as unpassed and says it waits on a review',()=>{
 const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
 assert.match(app,/open=rows\.filter\(r=>r\.after!=='merge'&&!\['passed','skipped','advisory','n\/a'\]\.includes\(r\.state\)\)/);
 assert.match(app,/lines\.push\('','Waiting on a review\.'\);/);
});

test('CodeRabbit\'s newer comment form, an HTML marker and an icon before the severity, still yields a plain title',async()=>{
  const {rabbitFinding}=await import('../lib/readiness-facts.js');
  assert.deepEqual(rabbitFinding('<!-- coderabbit-ai-generated:v1 -->\n\n**<picture><img src="https://x/major-16.svg" width="16" alt=""></picture> Major** · **Functional Correctness** · **Heavy lift**\n\n**Narrow the question rule.**\n\nbody'),
    {title:'Narrow the question rule',category:'Functional Correctness',severity:'Major',effort:'Heavy lift'});
});

test('checks that never finish by themselves are neutral, so no Goal waits on them and no station runs',async()=>{
 const {idleCheck,latestChecks}=await import('../public/pr-status.js');const {pendingChecks}=await import('../lib/goal.js');
 const now=Date.parse('2026-10-29T15:00:00Z'),old='2026-10-27T07:36:00Z',fresh='2026-10-29T14:00:00Z';
 const app=(name,url,at=old)=>({__typename:'CheckRun',name,status:'IN_PROGRESS',conclusion:'',startedAt:at,completedAt:'0001-01-01T00:00:00Z',detailsUrl:url,workflowName:''});
 const wip=app('WIP','https://github.com/marketplace/wip',fresh),mergeable=app('Mergeable','https://github.com/jusx/mergeable');
 const approval={__typename:'StatusContext',context:'Workflow approval',state:'PENDING',startedAt:fresh,targetUrl:'https://github.com/apache/airflow/blob/main/contributing-docs/05_pull_requests.rst'};
 assert.match(idleCheck(wip,now),/WIP app/);assert.match(idleCheck(mergeable,now),/stopped reporting/);assert.match(idleCheck(approval,now),/maintainer/);
 // A live app check, an Actions job, a check-run link, CodeRabbit and a long Jenkins status still count as running.
 assert.equal(idleCheck(app('Mergeable','https://github.com/jusx/mergeable',fresh),now),'');
 assert.equal(idleCheck({...app('build','https://github.com/o/r/actions/runs/1/job/2'),workflowName:'CI'},now),'');
 assert.equal(idleCheck(app('CodeQL','https://github.com/NVIDIA/NemoClaw/runs/1235268041'),now),'');
 assert.equal(idleCheck(app('CodeRabbit','https://coderabbit.ai'),now),'');
 assert.equal(idleCheck({__typename:'StatusContext',context:'continuous-integration/jenkins/pr-merge',state:'PENDING',startedAt:fresh,targetUrl:'https://ci-hadoop.apache.org/job/x'},now),'');
 const pr={statusCheckRollup:[wip,approval,{...app('Tests','https://github.com/o/r/actions/runs/1/job/2',fresh),workflowName:'Tests'}]};
 assert.deepEqual(pendingChecks(pr),['Tests']);
 assert.ok(latestChecks([wip]).every(c=>c.conclusion==='NEUTRAL'&&c.status==='COMPLETED'&&c.idle));
});

test('a Prow PR waiting for /ok-to-test reads as not started, not as CI running',async()=>{
 const {prSignals,nextAction,idleCheck,READINESS_STATION}=await import('../public/pr-status.js');
 const tide={__typename:'StatusContext',context:'tide',state:'PENDING',targetUrl:'https://prow.k8s.io/pr?query=x'};
 const cla={__typename:'StatusContext',context:'EasyCLA',state:'SUCCESS',targetUrl:'https://easycla.lfx.linuxfoundation.org/'};
 const pr={state:'OPEN',headRefOid:'h',mergeable:'MERGEABLE',baseRefName:'master',labels:[{name:'needs-ok-to-test'},{name:'cncf-cla: yes'}],statusCheckRollup:[tide,cla],reviewRequests:[{login:'r'}]};
 assert.match(idleCheck(tide),/waits on people, not tests/);
 const ci=prSignals(pr).ci;
 assert.equal(ci.pending,0,'tide is the merge pool, not a running check');
 assert.equal(ci.label,'Not started');
 assert.equal(nextAction(pr).label,'Waiting for /ok-to-test');
 const r=readiness(pr,{});
 assert.equal(r.summary.state,'blocked');assert.equal(r.summary.gate,'ok-to-test');
 assert.ok(!r.rows.some(x=>x.id==='checks:ci'),'neither tide nor EasyCLA is a test');
 assert.equal(r.rows.find(x=>x.id==='checks:governance')?.state,'passed');
 assert.equal(r.summary.owner,'Maintainer');assert.equal(READINESS_STATION['ok-to-test'],'ci','the Live orb waits at CI');
 // Once a member comments /ok-to-test the label goes, and pending tests read as running again.
 const tested={...pr,labels:[],statusCheckRollup:[tide,cla,{__typename:'StatusContext',context:'pull-kubernetes-unit',state:'PENDING',targetUrl:'https://prow.k8s.io/view/x'}]};
 assert.equal(prSignals(tested).ci.label,'Running');
 assert.ok(!readiness(tested,{}).rows.some(x=>x.id==='ok-to-test'));
});

test('a promotion workflow whose jobs all skip on a PR finished, so the PR does not wait on it',()=>{
 const f=facts({readyWorkflows:[{name:'Publish GitHub Release',file:'release.yml',pushes:true,target:false}]});
 const x=readiness(basePR({isDraft:false,evidence:{head:H,linked:[],workflows:[{name:'Publish GitHub Release',status:'completed',conclusion:'skipped'}]}}),f);
 assert.equal(row(x,'promotion').state,'skipped');assert.equal(x.summary.state,'handoff');
 assert.equal(readiness(basePR({isDraft:false}),f).summary.state,'review-running','one that never started still waits');
});
