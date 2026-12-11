// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {readiness,tagE2E,hostedStation,headState} from '../public/readiness.js';
import {imageBuilds} from '../lib/projects.js';
import {journeyTrouble,readinessStation,stationApplies} from '../public/pr-status.js';

const check=(name,conclusion='SUCCESS',status='COMPLETED')=>({workflowName:'CI',name,status,conclusion,startedAt:'2026-10-27T05:00:00Z',completedAt:'2026-10-27T05:01:00Z'});
const facts=required=>({required,signaturesRequired:false,coderabbitConfig:false,readyWorkflows:[],commits:{total:1,unverified:0},threads:{unresolved:0,bots:0,humans:0,rabbit:0,rabbitItems:[]},rabbit:null,pullRef:'h'});
const pr=checks=>({state:'OPEN',isDraft:false,headRefOid:'h',mergeable:'MERGEABLE',reviewDecision:'',reviewRequests:[],statusCheckRollup:checks,evidence:{head:'h',dispatched:[]}});

test('a project whose adapter builds no images has no Images station: its Docker jobs are tests',async()=>{
 assert.equal(imageBuilds('## PR readiness categories\n\nWarp Speed image builds: none\n'),false);
 assert.equal(imageBuilds('No such line.'),undefined,'every other project keeps its Images station as before');
 const smoke=check('docker-smoke');
 assert.equal(hostedStation(smoke),'images');
 const [tagged]=tagE2E([smoke],{images:false});
 assert.equal(hostedStation(tagged),'ci');
 const rows=readiness(pr(tagE2E([check('lint'),smoke],{images:false})),facts(['lint'])).rows.map(r=>r.id);
 assert.ok(!rows.includes('checks:images')&&rows.includes('checks:ci'),rows.join(','));
 assert.deepEqual(tagE2E([smoke],{}),[smoke],'a project without the line keeps its checks untouched');
 const app=await readFile(new URL('../public/app.js',import.meta.url),'utf8');
 assert.equal(stationApplies({...pr([]),readiness:{head:'h',rows:[{id:'checks:images',kind:'checks',state:'failed'}]}},'images',{project:{images:false}}),false);
 const adapter=await readFile(new URL('../library/projects/skillspector/SKILL.md',import.meta.url),'utf8');
 assert.match(adapter,/^Warp Speed image builds: none$/m);
});

test('absent stations never become the repair target, including historical trouble labels',async()=>{
 const p={...pr([]),isDraft:true,readiness:{head:'h',rows:[{id:'merge',state:'passed'},{id:'promotion',state:'pending'},{id:'authorization',kind:'authorization',state:'blocked'}]}};
 assert.equal(journeyTrouble(p),'push','a draft with no checks has no Advisor failure');
 for(const station of ['review','rabbit','images','e2e'])assert.equal(stationApplies(p,station),false,station);
 assert.equal(readinessStation(p.readiness.rows[2]),'queue');
 assert.equal(readinessStation({id:'new-policy',kind:'policy'}),'queue','new row types never fall through to Advisor');
 const app=await readFile(new URL('../public/app.js',import.meta.url),'utf8');
 const JS={ci:4,images:5,review:6,ready:7,rabbit:8,e2e:9};
 const status=new Function('JS','JOURNEY_STATIONS','e2eFailedEarlier',/function stationStatus[\s\S]*?\n}\n/.exec(app)[0]+';return stationStatus;')(JS,{4:['','CI'],6:['','PR Advisor']},()=>false);
 assert.equal(status({station:JS.review,status:'preparing',tone:'ruby'}),'preparing','a repair color cannot invent a hosted failure');
 assert.equal(status({station:JS.review,status:'reading review feedback',tone:'ruby',subTones:{6:'fail'}}),'PR Advisor failed','an actual failed station still shows its failure');
 assert.match(app,/stationApplies\(pr,STATION_NAME\[named\]\|\|named/,'saved run labels are checked against current station evidence');
 const hidden=new Function('JS','projectPRs','stationApplies','readyRows',/function stationsUnused[\s\S]*?\n}\n/.exec(app)[0]+';return stationsUnused;')(JS,p=>p.prs,stationApplies,p=>p.readiness?.rows||[]);
 assert.deepEqual([...hidden({prs:[p]})],[JS.review,JS.rabbit,JS.images,JS.e2e]);
 const other={...p,readiness:{head:'h',rows:[{kind:'gate',id:'gate:advisor',state:'failed'}]}};
 assert.equal(hidden({prs:[other]}).has(JS.review),false,'a project that uses Advisor retains it');
 assert.equal(hidden({prs:[p]}).has(JS.review),true,'another project cannot inherit that Advisor station');
});

test('station applicability follows each project and current head, preserving pending and failed gates',()=>{
 const p=pr([]),withRows=rows=>({...p,readiness:{head:'h',rows}});
 for(const [station,row] of [['review',{kind:'gate',id:'gate:advisor'}],['images',{kind:'checks',id:'checks:images'}],['rabbit',{id:'coderabbit'}],['e2e',{id:'dispatch'}]]){
  for(const state of ['pending','running','failed','needs-assessment'])assert.equal(stationApplies(withRows([{...row,state}]),station),true,`${station} ${state}`);
  assert.equal(stationApplies(withRows([{...row,state:'n/a',applicability:'n/a'}]),station),false);
  assert.equal(stationApplies({...p,readiness:{head:'old',rows:[{...row,state:'failed'}]}},station),false,'a stale head cannot create a current station');
 }
 assert.equal(stationApplies({...p,evidence:{head:'h',expected:['Advisor after CI']}},'review'),true,'a configured gate remains visible before it runs');
 assert.equal(stationApplies({...p,evidence:{head:'old',linked:[{name:'Advisor',conclusion:'failure'}]}},'review'),false);
 assert.equal(journeyTrouble(withRows([{kind:'gate',id:'gate:advisor',state:'failed'}])),'review');
});

test('generic CI smoke checks never create an E2E station or a failed E2E label',async()=>{
 const p={...pr([check('smoke passed')]),readiness:{head:'h',rows:[{id:'checks:e2e',kind:'checks',state:'missing'}]},evidence:{head:'h',dispatched:[]}};
 assert.equal(stationApplies(p,'e2e'),false,'a generic smoke category is CI, not a configured E2E workflow');
 assert.equal(hostedStation(p.statusCheckRollup[0]),'ci');
 assert.equal(stationApplies({...p,statusCheckRollup:[{...check('suite'),workflowName:'E2E / qualification'}]},'e2e'),true,'real hosted E2E stays visible');
 const app=await readFile(new URL('../public/app.js',import.meta.url),'utf8'),JS={ci:4,ready:7,e2e:9};
 const failed=new Function('JS','JOURNEY_STATIONS','e2eFailedEarlier',/function failedStations[\s\S]*?\n}\n/.exec(app)[0]+';return failedStations;')(JS,{4:['','CI'],9:['','E2E']},()=>false);
 assert.deepEqual(failed({station:JS.ci,unused:[JS.e2e],subTones:{9:'fail'}}),[],'a cached failed category cannot render an absent station');
 assert.deepEqual(failed({station:JS.ci,unused:[],subTones:{9:'fail'}}),[JS.e2e]);
});

test('waiting frames select the actual pending station rather than defaulting to Advisor',async()=>{
 const app=await readFile(new URL('../public/app.js',import.meta.url),'utf8');
 const pendingJourneyStation=new Function('readinessStation',/function pendingJourneyStation[\s\S]*?\n}\n/.exec(app)[0]+';return pendingJourneyStation;')(readinessStation);
 assert.equal(pendingJourneyStation([{id:'coderabbit',state:'running'}]),'rabbit','CodeRabbit running is never an invented Advisor run');
 assert.equal(pendingJourneyStation([{id:'checks:static',kind:'checks',state:'pending'}]),'ci');
 assert.equal(pendingJourneyStation([{id:'human',state:'pending'}]),'queue');
 assert.equal(pendingJourneyStation([{id:'gate:removed',kind:'gate',state:'pending',applicability:'n/a'}]),'queue');
});

test('where branch rules require no check, a PR is not ready for review while its CI still runs',()=>{
 const running=pr([check('lint'),check('test-unit','','IN_PROGRESS')]);
 const held=readiness(running,facts([])).summary;
 assert.equal(held.state,'review-running');assert.match(held.detail,/^Waiting on Tests\./);
 assert.equal(readiness(pr([check('lint'),check('test-unit')]),facts([])).summary.state,'handoff','once CI finishes, the handoff is ready');
 // Approval bots that fail until someone approves stay advisory there, as before.
 assert.equal(readiness(pr([check('lint'),check('codeowners-approval','FAILURE')]),facts([])).summary.state,'handoff');
 // Repositories with required checks keep their rules: a non-required job still running does not hold the handoff.
 assert.equal(readiness(pr([check('lint'),check('docs-preview','','IN_PROGRESS')]),facts(['lint'])).summary.state,'handoff');
});

test('CPU architecture names are CI, not evidence of a container Images station',()=>{
 for(const name of ['macos-py3-arm64 / build','linux-jammy-aarch64-py3.11 / test (default, 1, 7, mt-l-arm64g4-16-62)','linux-amd64 / unit-test']){
  const c=check(name,'FAILURE');assert.equal(hostedStation(c),'ci');
  const p={...pr([c]),readiness:{head:'h',rows:[{id:'checks:images',kind:'checks',state:'failed'}]}};
  assert.equal(stationApplies(p,'images'),false,'a cached classification cannot invent a station');
 }
 assert.equal(hostedStation(check('build linux/arm64 image')),'images','actual image build jobs retain their station');
 assert.equal(hostedStation(check('managed startup (amd64)')),'images','the existing managed-image activation station remains intact');
});

test('an E2E suite that skipped or waits for approval is not a pass, whatever its summary status says',()=>{
 const e2e=(name,conclusion)=>({...check(name,conclusion),workflowName:'Branch E2E Checks'});
 const summary={__typename:'StatusContext',context:'Org / E2E',state:'SUCCESS',targetUrl:'https://github.com/o/r/pull/1'};
 const skipped=[check('lint'),e2e('Resolve PR metadata','SUCCESS'),e2e('kubernetes-e2e','SKIPPED'),e2e('Core E2E result','SKIPPED'),summary];
 const at=(p,f)=>readiness({url:'https://github.com/o/r/pull/1',...p},f).rows.find(r=>r.id==='checks:e2e');
 const row=at(pr(skipped),facts(['lint','Org / E2E']));
 assert.equal(row.state,'skipped','setup jobs and a summary status do not stand in for suites that never ran');
 assert.equal(at(pr(skipped.map(c=>c.name==='kubernetes-e2e'?{...c,conclusion:'SUCCESS'}:c)),facts(['lint','Org / E2E'])).state,'passed');
 const outside={__typename:'StatusContext',context:'jenkins e2e',state:'SUCCESS',targetUrl:'https://ci.example.com/job/1'};
 assert.equal(at(pr([...skipped,outside]),facts(['lint'])).state,'passed','an outside CI that reports its own E2E did run');
 const held={...pr(skipped),evidence:{head:'h',dispatched:[],workflows:[{name:'Branch E2E Checks',status:'completed',conclusion:'action_required',url:'https://github.com/o/r/actions/runs/9'}]}};
 const waiting=at(held,facts(['lint','Org / E2E']));
 assert.equal(waiting.state,'blocked');
 assert.equal(waiting.reason,'Branch E2E Checks awaits workflow approval');
 const r=readiness({url:'https://github.com/o/r/pull/1',...held},facts(['lint','Org / E2E']));
 const hs=headState({pr:{...held,readiness:{...r,head:'h'}},rows:r.rows,rabbit:null});
 assert.notEqual(hs.stations.e2e.state,'failed','a held suite waits on the approval');
 assert.notEqual(hs.stations.e2e.state,'passed');
});
