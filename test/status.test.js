// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import {attachEvidence,parseEvidence} from '../lib/evidence.js';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {agentStatus,stripStage,STATUS_NOTE,reportTracker,agentProgress} from '../public/run-progress.js';
import {resumePrompt} from '../lib/goal.js';

const line=v=>`[WARPSPEED_STATUS] ${JSON.stringify(v)}`;

test('the latest well-formed status line wins; quoted instructions and broken lines do not count',()=>{
 const text=[`[WARPSPEED_STAGE:repair] Fixed the lint failure.`,line({station:'repair',done:'Fixed lint',next:'Push',roundsLeft:3}),
  'I will write [WARPSPEED_STATUS] {"done":"quoted mid-sentence"} as asked.','[WARPSPEED_STATUS] {"done": broken',
  line({station:'checks',done:'Pushed 1a2b3c4',next:'Wait for CI and CodeRabbit',roundsLeft:1}),'Waiting now.'].join('\n');
 assert.deepEqual(agentStatus(text),{station:'checks',done:'Pushed 1a2b3c4',next:'Wait for CI and CodeRabbit',blocked:'',roundsLeft:1});
 assert.equal(agentStatus('no status here'),null);
 assert.equal(agentStatus(line({station:'checks'})),null,'a line that says nothing is not a status');
 const odd=agentStatus(line({station:'x'.repeat(90),done:'d '.repeat(200),roundsLeft:-1,blocked:42}));
 assert.equal(odd.station.length,40);assert.equal(odd.done.length,160);assert.equal(odd.roundsLeft,null);assert.equal(odd.blocked,'');
 assert.equal(agentStatus(line({next:'n',roundsLeft:2.5})).roundsLeft,null);
});

test('status lines never show as message text, in reports or in progress',()=>{
 const text=`Pushed the fix.\n${line({done:'Pushed',next:'Wait'})}\nCI is running.`;
 assert.equal(stripStage(text),'Pushed the fix.\n\nCI is running.');
 assert.equal(stripStage(line({done:'only a status'})),'');
 const track=reportTracker();assert.equal(track({kind:'message',text:line({done:'x'})}),null);
 const run={progress:[]};agentProgress(run,`[WARPSPEED_STAGE:checks]\n${line({done:'Pushed',next:'Wait'})}\nWaiting for CI.`);
 assert.deepEqual(run.progress.map(e=>[e.stage,e.text]),[['checks','Waiting for CI.']]);
});

test('every command run and every Goal round asks for status lines',()=>{
 assert.match(STATUS_NOTE,/\[WARPSPEED_STATUS\] \{"station"/);assert.match(STATUS_NOTE,/roundsLeft/);
 assert.match(resumePrompt({round:2,max:12,message:'CI failed'}),/\[WARPSPEED_STATUS\] lines/);
});

const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
test('the server pins the latest status to the run and keeps the last thirty',()=>{
 const i=server.indexOf('\nfunction noteStatus(')+1,src=server.slice(i,server.indexOf('\n}\n',i)+3);
 const {noteStatus}=new Function('agentStatus','attachEvidence','parseEvidence',src+'return {noteStatus};')(agentStatus,attachEvidence,parseEvidence);
 const run={};noteStatus(run,'nothing');assert.equal(run.agentStatus,undefined);
 for(let n=0;n<35;n++)noteStatus(run,line({done:`step ${n}`,next:'more',roundsLeft:2}));
 assert.equal(run.agentStatus.done,'step 34');assert.ok(run.agentStatus.at);
 assert.equal(run.statusLog.length,30);assert.equal(run.statusLog[0].done,'step 5');
 assert.match(server,/if\(e\.kind==='message'\)\{noteStatus\(run,e\.text\);/);
});

const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
test('the status is pinned under the agent header and shown on the run and PR lines',()=>{
 const i=app.indexOf('\nfunction statusPin(')+1,src=app.slice(i,app.indexOf('\n}\n',i)+3);
 const esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/"/g,'&quot;');
 const {statusPin}=new Function('esc','plural','relative','AGENT_NAMES',src+'return {statusPin};')(esc,(n,w)=>`${n} ${n===1?w:w+'s'}`,()=>'2m ago',{cursor:'Cursor'});
 assert.equal(statusPin({}),'');
 const run={status:'running',agent:'cursor',goal:{round:2,max:12},agentStatus:{station:'checks',done:'Pushed 1a2b3c4',next:'Wait for <CI>',blocked:'',roundsLeft:1,at:'x'}};
 const pin=statusPin(run);
 assert.doesNotMatch(pin,/<li /,'no second station line under the step row');
 assert.match(pin,/<strong>Latest from Cursor<\/strong><span class="metro-rounds" title="Round 2 of 12">10 rounds left<\/span><small>updated 2m ago<\/small>/,'rounds left are the Goal\'s own count, not the agent\'s guess');
 assert.match(pin,/<p class="metro-done"><b>Done<\/b>Pushed 1a2b3c4<\/p><p class="metro-next"><b>Next<\/b>Wait for &lt;CI><\/p>/);assert.doesNotMatch(pin,/metro-block/);
 const blocked=statusPin({...run,agentStatus:{...run.agentStatus,blocked:'Needs a maintainer label'}});
 assert.match(blocked,/class="metro is-blocked"/);assert.match(blocked,/<strong>Blocked<\/strong>/);assert.match(blocked,/<p class="metro-block"><b>Blocked<\/b>Needs a maintainer label<\/p>/);assert.doesNotMatch(blocked,/metro-next/,'a blocker replaces the next step');
 assert.match(statusPin({...run,status:'completed'}),/last update 2m ago/);
 assert.match(statusPin({...run,goal:{round:12,max:12}}),/>last round<\/span>/);
 assert.doesNotMatch(statusPin({...run,goal:undefined}),/metro-rounds/,'no Goal, no rounds');
 const mini=statusPin(run,{compact:true});
 assert.match(mini,/^<span class="metro-mini" title="Done: Pushed 1a2b3c4\nNext: Wait for &lt;CI>"><small><b>Next<\/b> Wait for &lt;CI><\/small><\/span>$/);
 const wait={...run,prNext:{7:{outcome:'upstream',owner:'maintainer'}},agentStatus:{...run.agentStatus,blocked:'Four workflows on 301e47a wait for a maintainer to approve them, so CI has not run yet.'}};
 assert.match(statusPin(wait,{compact:true}),/^<span class="metro-mini" title="[^"]*"><small><b>Waiting on maintainer<\/b> Four workflows on 301e47a wait for a maintainer to approve them<\/small><\/span>$/,'a maintainer wait is not a block, and the row keeps one short clause');
 assert.doesNotMatch(statusPin(wait),/is-blocked/);
 assert.match(app,/const cards=`\$\{spendGauge\(run\)\}\$\{statusPin\(run\)\}\$\{doneCard\(run\)\}\$\{evidenceCard\(run\)\}`;/,'spend, status, done and evidence together');assert.match(app,/aria-label=\"Agent terminal\">\$\{runInstruments\(run\)\}<div class=\"row-between\">/,'above the log, not inside it');assert.match(app,/\$\{live\?runInstruments\(live\):''\}/,'in the PR panel while it runs');assert.match(app,/<\/dl>`;/);
 assert.match(app,/Watch live log<\/button>\$\{statusPin\(run,\{compact:true\}\)\}/,'on the PR row');
 assert.match(app,/\$\{contextButton\(run\)\}<\/p>\$\{statusPin\(run,\{compact:true\}\)\}/,'on the live run line');
});
test('the Pull requests row and PR Journey show the run without opening it',()=>{
 assert.match(app,/<div class="pr-meta">[\s\S]*?\n   \$\{pr\.state==='OPEN'\?prPulse\(pr\):''\}\n  <\/div>/,'a thin line under the PR title');
 assert.match(app,/const bits=`\$\{i\.status\?statusPin\(i\.status,\{compact:true\}\):''\}\$\{i\.meter\?spendChip\(i\.meter\):''\}\$\{i\.done\?doneCard\(i\.done,\{compact:true\}\):''\}`;/,'spend is a chip under the title');
 assert.doesNotMatch(app,/mc-cost/,'no Cost column');
 assert.match(app,/extra:isLive&&entry&&!entry\.issue\?jlDoneBadge\(entry\.pr,entry\.run\):''/,'the definition of done rides the Approval stop');
 assert.match(app,/style="left:\$\{stationX\(JS\.queue\)\};top:\$\{JL_Y\}px"/);
 assert.match(app,/<div class="jl-caption" aria-live="polite"><h3><\/h3><p><\/p><\/div>[\s\S]*?\$\{isLive&&entry&&!entry\.issue\?jlInstruments\(entry\.pr,entry\.run\):''\}\n  \$\{tl\}/,'spend and the agent\'s notes under the journey\'s status sentence');
 const k=app.indexOf('\nfunction prInstruments(')+1,isrc=app.slice(k,app.indexOf('\n}\n',k)+3),cover=(r,pr)=>r.prIds?.includes(pr.id);
 const inst=(runs,run)=>new Function('sideRun','runsForPR','prRunning',isrc+'return prInstruments;')(()=>false,pr=>runs.filter(r=>cover(r,pr)),()=>run)({id:'p'});
 const meter={kind:'command',prIds:['p'],status:'completed',spendMeter:{usd:3}},status={kind:'command',prIds:['p'],status:'completed',agentStatus:{done:'x'}},goal={kind:'command',prIds:['p'],status:'completed',goal:{done:{rubric:['a']}}};
 assert.deepEqual(inst([meter,status,goal]),{meter,status:undefined,done:goal},'idle: spend and done keep the last run that had them; the agent\'s Next would be stale');
 const live={kind:'command',prIds:['p'],status:'running'};
 assert.deepEqual(inst([live,meter,status,goal],live),{meter:undefined,status:undefined,done:undefined},'running: only the live run, nothing stale');
});
