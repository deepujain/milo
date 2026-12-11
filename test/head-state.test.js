// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {failingChecks,upstreamWait,savedRepairCommit,savedPublicationBlocker,publicationHookBlocker,reviewGateHandoff} from '../public/live-journey.js';
import {headState,headSignature,rowStation} from '../public/readiness.js';
import {prSignals,currentPRStatus,nextAction,prWorkflowStatus} from '../public/pr-status.js';

const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
const check=(name,conclusion,status='COMPLETED')=>({__typename:'CheckRun',name,workflowName:'CI',conclusion,status,startedAt:'2026-11-06T10:00:00Z'});
const pr=(rows,{checks=[check('build','SUCCESS')],state='handoff',evidence}={})=>({id:'p',state:'OPEN',headRefOid:'h',statusCheckRollup:checks,evidence,readiness:{head:'h',state,at:'2026-11-06T10:05:00Z',rows}});
const rabbit=(state,n=0,advice=0)=>state==null?{state:null,failed:0,advice:0,reviewed:false}:{state,failed:n,advice,reviewed:state!=='running'};
const ROWS={ci:{id:'checks:ci',kind:'checks',state:'passed'},img:{id:'checks:images',kind:'checks',state:'passed'},cr:{id:'coderabbit',kind:'review',state:'passed'},human:{id:'human',kind:'review',state:'pending'}};
const green=[ROWS.ci,ROWS.img,ROWS.cr,ROWS.human];

test('the PR row names its current dependency and keeps independent new failures visible',()=>{
 const run={action:'goal',status:'completed',finishedAt:'2026-11-27T10:00:00Z',goal:{end:{kind:'blocked',owner:'upstream',head:'h',dependsOn:[42],jobs:['images'],reason:'Images need #42 to land.'}}};
 const box={no:2,text:'blocked'},frame={roundBox:box,station:0,tone:'red'};
 const target={id:'p',number:7,repo:'o/r',state:'OPEN',headRefOid:'h',statusCheckRollup:[check('images','FAILURE')]};
 let active=[];
 const context={state:{monitor:{prs:{}}},PASSED_END:new Set(),PR_NEXT_COL:{idle:'Others'},MOTION_TONE:{red:'red'},JOURNEY_STATIONS:[['images','Images']],
  failingChecks,upstreamWait,savedRepairCommit,savedPublicationBlocker,publicationHookBlocker,reviewGateHandoff,
  livePRFrame:()=>frame,roundBox:()=>box,prStarts:()=>[{run,a:'2026-11-27T09:00:00Z'}],headNow:()=>({verdict:{kind:'fail'},blockers:[]}),
  runsForPR:()=>[...active,run],sideRun:()=>false,prNext:()=>({}),failedStations:()=>[0],stationStatus:()=> 'Images failed',nextAction:()=>({label:''}),
  headWhy:()=> 'Images failed',testCell:()=>({rank:-1,html:''}),workflowOf:p=>prWorkflowStatus(p,{run:active[0]}),
  badge:text=>`<b>${text}</b>`,esc:s=>String(s),clipText:s=>String(s||''),icon:()=>'',plural:(n,s)=>`${n} ${s}`,duration:()=>'',nextActs:()=>'',
  // The sort key is the workflow state's rank; naming the state keeps the assertions readable.
  STATUS_RANK:new Proxy({},{get:(_,k)=>k})};
 vm.runInNewContext(/function prColumns[\s\S]*?\n}\n/.exec(app)[0]+'\nglobalThis.render=prColumns;',context);
 const row=context.render(target,'idle',0);
 assert.equal(row.keys.status,'queued');assert.match(row.html,/https:\/\/github.com\/o\/r\/pull\/42/);
 assert.match(row.html,/Waiting for .*#42.* to land/);
 assert.equal(target.statusCheckRollup[0].conclusion,'FAILURE','the GitHub check remains failed');
 const independent={...target,statusCheckRollup:[...target.statusCheckRollup,check('unit','FAILURE')]};
 assert.equal(context.render(independent,'idle',0).keys.status,'queued','a new failure remains queued for repair');
 assert.doesNotMatch(context.render(independent,'idle',0).html,/Waiting for .*#42.* to land/,'a new failure cannot hide behind the dependency');
 const older={...target,headRefOid:'new'};
 assert.equal(context.render(older,'idle',0).keys.status,'queued','a dependency receipt cannot outlive its head');
 assert.doesNotMatch(context.render(older,'idle',0).html,/Waiting for .*#42.* to land/);
 active=[{status:'running',action:'goal'}];assert.equal(context.render(target,'idle',0).keys.status,'repairing');
 active=[];run.permissions={publish:true};run.goal.end={kind:'blocked',head:'h',publication:'b'.repeat(40)};
 run.prNext={7:{outcome:'local',next:'wait-maintainer',owner:'maintainer',reason:'The push failed before the hook: zsh expanded :r in the source refspec.'}};
 assert.equal(context.render(target,'idle',0).keys.status,'queued');
 assert.match(context.render(target,'idle',0).html,/corrected publication command/);
 context.workflowOf=()=>({key:'ready',label:'Ready for review',tone:'green',owner:'Reviewer / maintainer',detail:'All current technical gates passed.'});
 run.goal.end={kind:'blocked',head:'h',reason:'An old run was waiting for approval.'};
 const readyRow=context.render(target,'idle',0);
 assert.match(readyRow.html,/All current technical gates passed/);
 assert.doesNotMatch(readyRow.html,/>An old run was waiting for approval/,'an old run cannot contradict current readiness');
});

/* Every state a head can be in, read once. Each view (station, Clock and Rounds headers, chart column, chip) takes its
   head status and counts from this reading, so the views agree in every case below by construction. */
const CASES=[
 ['all green, only a person left',pr(green),rabbit('passed'),{kind:'pass',text:'Passed'},{rabbit:'passed',ci:'passed'}],
 ['a goal that stopped waiting on CodeRabbit, reviewed since',pr(green),rabbit('passed'),{kind:'pass',text:'Passed'},{}],
 ['CodeRabbit has not reviewed this head',pr([ROWS.ci,{...ROWS.cr,state:'stale'},ROWS.human],{state:'blocked'}),rabbit(null),{kind:'wait',text:'Waiting on CodeRabbit'},{rabbit:'unreviewed'}],
 ['CodeRabbit review running',pr([ROWS.ci,{...ROWS.cr,state:'running'},ROWS.human],{state:'blocked'}),rabbit('running'),{kind:'wait',text:'Waiting on CodeRabbit'},{}],
 ['CodeRabbit findings open',pr([ROWS.ci,{...ROWS.cr,state:'failed',tally:{open:2}},ROWS.human],{state:'blocked'}),rabbit('failed',2),{kind:'fail',text:'Failed'},{rabbit:'failed'}],
 ['minor CodeRabbit advice is not a failure',pr([ROWS.ci,{...ROWS.cr,state:'advisory'},ROWS.human]),rabbit('partial',0,3),{kind:'pass',text:'Passed'},{rabbit:'partial'}],
 ['a CI check failed',pr(green,{checks:[check('build','FAILURE'),check('lint','FAILURE'),check('unit','SUCCESS')],state:'blocked'}),rabbit('passed'),{kind:'fail',text:'Failed'},{ci:'failed'}],
 ['CI still running',pr(green,{checks:[check('build',null,'IN_PROGRESS')],state:'blocked'}),rabbit('passed'),{kind:'run',text:'Checks running'},{ci:'running'}],
 ['PR Advisor blocking findings',pr([...green,{id:'gate:Advisor after CI',kind:'gate',state:'failed',tally:{blocking:3}}],{state:'blocked'}),rabbit('passed'),{kind:'fail',text:'Failed'},{advisor:'failed'}],
 ['changes requested by a reviewer',pr([ROWS.ci,ROWS.cr,{...ROWS.human,state:'failed'}],{state:'blocked'}),rabbit('passed'),{kind:'fail',text:'Changes requested'},{}],
 ['changes requested on an earlier commit, every other gate green',{...pr([ROWS.ci,ROWS.cr,{...ROWS.human,state:'failed'}]),readiness:{head:'h',state:'handoff',label:'Re-review needed',rereview:['rng1995'],rows:[ROWS.ci,ROWS.cr,{...ROWS.human,state:'failed'}]}},rabbit('passed'),{kind:'wait',text:'Re-review needed'},{}],
 ['open human review threads',pr([ROWS.ci,ROWS.cr,{id:'findings',kind:'review',state:'failed'},ROWS.human],{state:'blocked'}),rabbit('passed'),{kind:'fail',text:'Open threads'},{}],
 ['workflows held for approval wait, they have not failed',pr([{...ROWS.ci,state:'missing'},ROWS.cr,ROWS.human],{checks:[{__typename:'StatusContext',context:'Workflow approval',state:'PENDING'}],state:'blocked',evidence:{head:'h',workflows:[{name:'Tests',conclusion:'action_required'}]}}),rabbit('passed'),{kind:'wait',text:'Approval required'},{ci:'running'}],
 ['held checks on the rollup are not failures',pr([ROWS.ci,ROWS.cr,ROWS.human],{checks:[check('CodeQL','ACTION_REQUIRED')],state:'blocked',evidence:{head:'h',workflows:[{name:'CodeQL',conclusion:'action_required'}]}}),rabbit('passed'),{kind:'wait',text:'Approval required'},{ci:'running'}],
 ['an E2E check not reported because its workflow is held waits on the approval too',pr([{...ROWS.ci,state:'missing'},{id:'checks:e2e',kind:'checks',state:'missing'},ROWS.cr,ROWS.human],{checks:[],state:'blocked',evidence:{head:'h',workflows:[{name:'smoke',conclusion:'action_required'}]}}),rabbit('passed'),{kind:'wait',text:'Approval required'},{}],
 ['a real failure beside a held workflow still fails',pr([ROWS.ci,ROWS.cr,ROWS.human],{checks:[check('build','FAILURE'),check('CodeQL','ACTION_REQUIRED')],state:'blocked',evidence:{head:'h',workflows:[{name:'CodeQL',conclusion:'action_required'}]}}),rabbit('passed'),{kind:'fail',text:'Failed'},{ci:'failed'}],
 ['conflict with base',pr([ROWS.ci,ROWS.cr,{id:'merge',kind:'mergeability',state:'failed'},ROWS.human],{state:'blocked'}),rabbit('passed'),{kind:'fail',text:'Conflict with base'},{}],
 ['branch protection restating the conflict is the same blocker',pr([ROWS.ci,ROWS.cr,{id:'merge',kind:'mergeability',state:'failed',reason:'Conflicts with the base branch.'},{id:'protection',kind:'protection',state:'failed',reason:'Conflicts with the base branch.'},ROWS.human],{state:'blocked'}),rabbit('passed'),{kind:'fail',text:'Conflict with base'},{}],
 ['two different blockers still read as failed',pr([ROWS.ci,ROWS.cr,{id:'merge',kind:'mergeability',state:'failed',reason:'Conflicts with the base branch.'},{id:'findings',kind:'review',state:'failed',reason:'2 open threads'},ROWS.human],{state:'blocked'}),rabbit('passed'),{kind:'fail',text:'Failed'},{}],
];
test('a test authorization a vetter has not given is a wait at CI, not a failure',()=>{
 assert.match(app,/const state=x\.kind==='authorization'&&x\.state==='blocked'\?'warn':GATE_STATE\[x\.state\]/);
});

test('one reading of the head gives every view the same status in every head state',()=>{
 for(const [name,p,cr,verdict,stations] of CASES){
  const h=headState({pr:p,rows:p.readiness.rows,rabbit:cr});
  assert.deepEqual(h.verdict,verdict,name);
  for(const [k,v] of Object.entries(stations))assert.equal(h.stations[k].state,v,`${name}: ${k}`);
  // A failed verdict from a station always names the station, so the round header and the chart column count it.
  if(h.failedAt.length)assert.ok(h.failedAt.every(k=>h.stations[k].state==='failed'),name);
 }
 const rev=headState({pr:pr([ROWS.ci,ROWS.cr,{...ROWS.human,state:'failed',reason:'cv requested changes'},{id:'findings',kind:'review',state:'failed'}],{state:'blocked'}),rows:[ROWS.ci,ROWS.cr,{...ROWS.human,state:'failed',reason:'cv requested changes'},{id:'findings',kind:'review',state:'failed'}],rabbit:rabbit('passed')});
 assert.deepEqual(rev.blockers.map(b=>b.text),['Changes requested','Open threads'],'review blockers are part of the reading, so the chart and the round count them');
 assert.equal(rev.verdict.text,'Failed');
 const ci=headState({pr:pr(green,{checks:[check('build','FAILURE'),check('lint','FAILURE')]}),rows:green,rabbit:rabbit('passed')});
 assert.equal(ci.stations.ci.n,2,'the round header and chart count each failed check');
 assert.equal(headState({pr:{...pr(green),readiness:{...pr(green).readiness,head:'old'}},rows:green,rabbit:rabbit('passed')}),null,'no reading for a head the record has not read');
 assert.equal(headState({pr:{...pr(green),state:'MERGED'},rows:green,rabbit:rabbit('passed')}),null,'a landed PR keeps its rounds as they ended');
});

test('rows map onto the five stations a round counts, and the signature moves with any station',()=>{
 assert.equal(rowStation({id:'checks:governance',kind:'checks'}),'ci');
 assert.equal(rowStation({id:'checks:images',kind:'checks'}),'images');
 assert.equal(rowStation({id:'checks:e2e',kind:'checks'}),'e2e');
 assert.equal(rowStation({id:'dispatch',kind:'e2e'}),'e2e');
 assert.equal(rowStation({id:'gate:Advisor after CI',kind:'gate'}),'advisor');
 assert.equal(rowStation({id:'coderabbit',kind:'review'}),'rabbit');
 assert.equal(rowStation({id:'human',kind:'review'}),null);
 const a=pr(green),b=pr([ROWS.ci,ROWS.img,{...ROWS.cr,state:'stale'},ROWS.human]);
 assert.notEqual(headSignature(a),headSignature(b),'push history read before CodeRabbit reviewed is read again after');
});

test('every view of the head draws the one reading, none its own',()=>{
 assert.match(app,/function headNow\(pr\)\{return pr&&!pr\.issue&&pr\.state==='OPEN'\?headState\(\{pr,rows:readyRows\(pr\),rabbit:rabbitNow\(pr\)\}\):null;\}/,'one reading, from the rows the stations show');
 assert.match(app,/head\(r\)&&hs\?\[hs\.verdict\.kind,hs\.verdict\.text\]/,'Clock and Rounds headers');
 assert.match(app,/const tallies=new Map\(rows\.map\(r=>\[r,head\(r\)&&hs\?headTally\(r\):tally\(r\)\]\)\);/,'the head round counts what the stations count');
 assert.match(app,/const hs=headNow\(pr\);if\(hs\)return \{no,\.\.\.\(outside&&\{outside:true\}\),kind:hs\.verdict\.kind,text:hs\.verdict\.text\};/,'the chip');
 assert.match(app,/function frRounds\(pr\)\{\n const rs=findingsFor\(pr\)\?\.rounds\|\|\[\],i=rs\.findLastIndex\(r=>r\.oid===pr\.headRefOid\),hs=i>=0\?headNow\(pr\):null;/,'the failures chart head column');
 assert.match(app,/const reviews=hs\.blockers\.map\(b=>kind\(\{source:'Reviews'/,'the chart head column counts review blockers, so it never says cleared while the round says failed');
 assert.match(app,/head\(r\)&&hs\?hs\.blockers\.map\(b=>\(\{k:`gate:\$\{b\.id\}`,n:1,d:0,name:b\.text\}\)\):\[\]/,'the round header names them');
 assert.match(app,/tlHeadLap\(pr,l\)\)\.sort\(/,'the timeline head push takes the reading at every station');
 assert.match(app,/:\$\{headSignature\(pr\)\}`;\};/,'push history is read again when a station changes');
 assert.doesNotMatch(app,/function headClear|const headFailing|function tlHeadRabbit/,'no second set of head rules');
 const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
 assert.match(server,/lapsMemo\(`\$\{pr\.id\}:\$\{pr\.state\}:\$\{all\}:\$\{headSignature\(pr\)\}`/,'the server reads history again when the stations change');
});

test('the line under the round chip explains the chip from this head when the last round ended on another verdict', async ()=>{
  const app=(await import('node:fs')).readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
  const cells=/function prColumns[\s\S]*?\n}\n/.exec(app)[0];
  assert.match(cells,/stale=hs&&\(hs\.verdict\.kind==='pass'\|\|PASSED_END\.has\(run\.goal\?\.end\?\.kind\)\|\|run\.goal\?\.end\?\.head!==pr\.headRefOid\)/,'a passed ending or one on an older head is not the reason a head fails');
  assert.match(cells,/hs&&hs\.verdict\.kind!=='pass'\?headWhy\(hs\)/);
  assert.match(app,/const headWhy=hs=>\[\.\.\.HEAD_STATIONS\.filter\(k=>hs\.stations\[k\]\?\.state==='failed'\)\.map\(k=>`\$\{HEAD_NAMES\[k\]\} failed`\),\.\.\.hs\.blockers\.map\(b=>b\.text\)\]/);
});

test('approval-only check failures wait on code owners; real failures retain priority',()=>{
 const approvals=[check('codeowners-approval','FAILURE'),check('multi-approval-bot-summary','FAILURE')];
 const make=(checks=approvals,rows=green)=>({...pr(rows,{checks,state:'blocked'}),reviewDecision:'REVIEW_REQUIRED'});
 const p=make(),before=JSON.stringify(p),h=headState({pr:p,rows:green,rabbit:rabbit('passed')});
 assert.deepEqual(h.verdict,{kind:'wait',text:'Waiting for code-owner approval'});assert.equal(h.reviewApproval,true);assert.deepEqual(h.failedAt,[]);assert.equal(JSON.stringify(p),before,'raw GitHub failures remain intact');
 assert.equal(prSignals(p).ci.failed,0);assert.equal(prSignals(p).ci.reviewApprovalRequired,true);assert.equal(currentPRStatus(p).label,'Maintainer Approval Required');assert.notEqual(nextAction(p).action,'repair');
 for(const [checks,rows] of [[approvals.concat(check('unit tests','FAILURE')),green],[approvals,[...green,{id:'findings',kind:'review',state:'failed'}]],[approvals,[...green,{id:'merge',kind:'mergeability',state:'failed'}]]]){
  const result=headState({pr:make(checks,rows),rows,rabbit:rabbit('passed')});assert.equal(result.verdict.kind,'fail');assert.equal(result.reviewApproval,undefined);
  if(checks.some(c=>c.name==='unit tests'))assert.equal(prSignals(make(checks,rows)).ci.failed,1);
 }
 const approved={...p,reviewDecision:'APPROVED'};assert.equal(headState({pr:approved,rows:green,rabbit:rabbit('passed')}).verdict.kind,'fail','an approval-bot failure after approval still needs investigation');
});
