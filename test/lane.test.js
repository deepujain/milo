// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {LANE_DEFAULT,LANE_TRIAGE_MS,laneCap,laneConfig,laneNext,laneOf,readyToday} from '../lib/lane.js';
import {checkFactory} from '../lib/factory.js';

const read=p=>readFileSync(new URL(`../${p}`,import.meta.url),'utf8');
const now=Date.parse('2026-11-14T15:00:00Z'),since=Date.parse('2026-11-14T00:00:00Z'),ago=ms=>new Date(now-ms).toISOString();
const project={id:'ws',name:'Warp Speed',repo:'me/warpspeed'};
const cfg={...LANE_DEFAULT.own,auto:true};
const triage=(issues,at=ago(36e5))=>({id:'t',scope:['me/warpspeed'],issueTask:'discover',status:'completed',startedAt:at,finishedAt:at,issueShortlist:{issues}});
const base={project,cfg,prs:[],now,since,free:1};

test('a repository is the own lane when the account owns or maintains it',()=>{
 assert.equal(laneOf({repo:'MonaLisa/warpspeed',login:'monalisa'}),'own');
 assert.equal(laneOf({repo:'org/ts-mono',login:'monalisa',role:'maintain'}),'own');
 assert.equal(laneOf({repo:'org/ts-mono',login:'monalisa',role:'admin'}),'own');
 assert.equal(laneOf({repo:'NVIDIA/NemoClaw',login:'monalisa',role:''}),'upstream');
 assert.deepEqual(laneConfig({lane:{own:{auto:true}}}).own,{auto:true,rfrPerDay:20,open:10});
 assert.equal(laneConfig({lane:{own:{auto:false}}}).own.auto,false,'a project file can still turn it off');
});

test('ready today counts each PR once whose Goal reached ready for review since midnight',()=>{
 const runs=[{scope:['me/warpspeed'],prIds:['a'],goal:{end:{kind:'rfr'}},finishedAt:ago(36e5)},{scope:['me/warpspeed'],prIds:['a'],goal:{end:{kind:'rfr'}},finishedAt:ago(2e6)},
  {scope:['me/warpspeed'],prIds:['b'],goal:{end:{kind:'rfr'}},finishedAt:ago(20*36e5)},{scope:['me/warpspeed'],prIds:['c'],goal:{end:{kind:'blocked'}},finishedAt:ago(1e5)},{scope:['o/x'],prIds:['d'],goal:{end:{kind:'rfr'}},finishedAt:ago(1e5)}];
 assert.equal(readyToday(runs,'ME/warpspeed',since),1);
});

test('the own lane launches a ready issue, skips one already taken, closed by a PR or dropped, and triages when none is left',()=>{
 const issues=[{url:'https://github.com/me/warpspeed/issues/1',status:'ready'},{url:'https://github.com/me/warpspeed/issues/2',status:'ready'},{url:'https://github.com/me/warpspeed/issues/3',status:'ready'},{url:'https://github.com/me/warpspeed/issues/4',status:'needs-assessment'},{url:'https://github.com/me/warpspeed/issues/5',status:'ready'}];
 const taken={scope:['me/warpspeed'],issueTask:'implement',status:'completed',issueUrls:[issues[0].url]};
 const prs=[{repo:'me/warpspeed',state:'MERGED',closingIssuesReferences:[{number:2}]}];
 assert.deepEqual(laneNext({...base,prs,runs:[triage(issues),taken],dropped:{[issues[2].url]:{}}}),{launch:issues[4].url});
 assert.deepEqual(laneNext({...base,runs:[triage([issues[3]])]}),{wait:'The last triage found no ready issue; it triages again within 2 hours'});
 assert.deepEqual(laneNext({...base,runs:[triage([issues[3]],ago(LANE_TRIAGE_MS.own+1))]}),{triage:true});
 assert.deepEqual(laneNext({...base,runs:[triage(issues,ago(13*36e5))]}),{triage:true},'a shortlist from yesterday is triaged again');
 assert.deepEqual(laneNext({...base,runs:[]}),{triage:true});
});

test('the own lane waits when it is off, paused, busy, full or at the day\'s target',()=>{
 const runs=[triage([{url:'u/1',status:'ready'}])];
 assert.match(laneNext({...base,runs,cfg:{...cfg,auto:false}}).wait,/off/);
 assert.match(laneNext({...base,runs,project:{...project,contributionPaused:true}}).wait,/paused/);
 assert.match(laneNext({...base,runs,project:{...project,repairOnly:true}}).wait,/Repair only/);
 assert.match(laneNext({...base,runs,free:0}).wait,/agent slot/);
 assert.match(laneNext({...base,runs:[...runs,{scope:['me/warpspeed'],issueTask:'implement',status:'running'}],onePR:true}).wait,/running/);
 assert.match(laneNext({...base,runs:[...runs,{scope:['me/warpspeed'],issueTask:'discover',status:'running'}]}).wait,/running/);
 // When One PR at a time is off, a running launch does not block launching the next ready candidate while slots remain.
 const two=[triage([{url:'u/1',status:'ready'},{url:'u/2',status:'ready'}]),{scope:['me/warpspeed'],issueTask:'implement',status:'running',issueUrls:['u/1']}];
 assert.deepEqual(laneNext({...base,project:{...project,contributionLimit:5},lane:'upstream',cfg:{...LANE_DEFAULT.upstream,quickOnly:false},runs:two,prs:Array.from({length:3},()=>({repo:'me/warpspeed',state:'OPEN'}))}),{launch:'u/2'});
 assert.match(laneNext({...base,project:{...project,contributionLimit:4},lane:'upstream',cfg:{...LANE_DEFAULT.upstream,quickOnly:false},runs:two,prs:Array.from({length:3},()=>({repo:'me/warpspeed',state:'OPEN'}))}).wait,/3 open PRs and 1 launching, the lane's cap of 4/);
 assert.match(laneNext({...base,runs,prs:Array.from({length:10},()=>({repo:'me/warpspeed',state:'OPEN'}))}).wait,/10 open PRs, the lane's cap of 10/);
 assert.match(laneNext({...base,runs:[...runs,...Array.from({length:20},(_,i)=>({scope:['me/warpspeed'],prIds:[`p${i}`],goal:{end:{kind:'rfr'}},finishedAt:ago(1000)}))]}).wait,/20 ready for review today/);
});

test('the factory checks lane settings, and the server ticks the own lane and reports both lanes on Tokenomics',()=>{
 assert.deepEqual(checkFactory(JSON.parse(read('factory/default.json'))),[]);
 assert.deepEqual(checkFactory({version:1,lane:{own:{auto:'yes',open:0,x:1},upstream:{rfrPerDay:9999,exclude:'kubernetes'}}}),['lane.own.x: unknown key','lane.own.auto: true or false','lane.own.open: a whole number from 1 to 100','lane.upstream.rfrPerDay: a whole number from 1 to 500','lane.upstream.exclude: a list of owners or owner/repo names']);
 const shipped=JSON.parse(read('factory/default.json')).lane;
 assert.equal(shipped.own.auto,true,'on for the repos the account owns or maintains');
 assert.deepEqual(laneConfig({lane:shipped}).upstream,{auto:true,rfrPerDay:20,quickOnly:false,exclude:[]},'every contributed repository launches any ready issue, quick wins first');
 assert.equal(laneConfig({}).own.auto&&laneConfig({}).upstream.auto,true,'auto launch is on with no settings at all');
 const server=read('server.js'),app=read('public/app.js');
 assert.match(server,/free:launchSlots\(\)/);
 assert.match(server,/issueTask:'implement',issueUrls:\[next\.launch\],publish:true,merge:false/);
 assert.match(server,/setInterval\(\(\)=>\{void laneTick\(\)\.catch\(\(\)=>\{\}\);\},LANE_EVERY_MS\)/);
 assert.match(server,/previous:factoryMetrics\(\{\.\.\.args,now:now-days\*864e5\}\)\.totals,usage:usage\(now\),previousUsage:usage\(now-days\*864e5\),trial:trialSummary\([^)]*\),lanes\}/);
 assert.match(app,/\$\{qualityCard\}\$\{lanesCard\}<\/div>/);
 assert.match(read('docs/factory.md'),/\| `lane\.own` \|/);
});

test('the upstream lane launches only quick wins, quickest first, within the project\'s contribution limit, and never on excluded owners',()=>{
 const up={id:'nc',name:'NemoClaw',repo:'NVIDIA/NemoClaw',contributionLimit:3},ucfg={...LANE_DEFAULT.upstream,auto:true,exclude:['kubernetes']};
 const u=n=>`https://github.com/NVIDIA/NemoClaw/issues/${n}`;
 const t={id:'t',scope:['NVIDIA/NemoClaw'],issueTask:'discover',status:'completed',startedAt:ago(36e5),finishedAt:ago(36e5),issueShortlist:{issues:[{url:u(1),status:'ready'},{url:u(2),status:'ready',quick:{rounds:2}},{url:u(3),status:'ready',quick:{rounds:1}}]}};
 const args={project:up,lane:'upstream',cfg:ucfg,prs:[],now,since,free:1};
 assert.deepEqual(laneNext({...args,runs:[t]}),{launch:u(3),quick:1});
 const both=[t,{scope:['NVIDIA/NemoClaw'],issueTask:'implement',status:'completed',issueUrls:[u(3)]},{scope:['NVIDIA/NemoClaw'],issueTask:'implement',status:'completed',issueUrls:[u(2)]}];
 assert.deepEqual(laneNext({...args,runs:both}),{wait:'The last triage found no quick win; it triages again within 6 hours'},'an issue that is ready but not quick waits');
 assert.deepEqual(laneNext({...args,runs:both,cfg:{...ucfg,quickOnly:false}}),{launch:u(1)});
 assert.deepEqual(laneNext({...args,runs:[{...t,startedAt:ago(LANE_TRIAGE_MS.upstream+1),finishedAt:ago(13*36e5)}]}),{triage:true});
 assert.match(laneNext({...args,runs:[t],prs:Array.from({length:3},()=>({repo:'nvidia/nemoclaw',state:'OPEN'}))}).wait,/the lane's cap of 3/);
 assert.match(laneNext({...args,project:{...up,repo:'kubernetes/kubernetes'},runs:[]}).wait,/Excluded from automatic contributions by lane settings/);
 assert.match(laneNext({...args,project:{...up,repo:'kubernetes-sigs/gateway-api'},cfg:{...ucfg,exclude:['kubernetes-sigs/gateway-api']},runs:[]}).wait,/Excluded from automatic contributions by lane settings/);
 assert.equal(laneCap('upstream',ucfg,{contributionLimit:2}),2);assert.equal(laneCap('own',{open:10},{contributionLimit:2}),2);
 assert.equal(laneCap('own',{open:15},{contributionLimit:10,upstreamCap:4}),4);
 assert.equal(laneCap('upstream',ucfg,{contributionLimit:10,upstreamCap:4}),4);
 const own=laneNext({...base,runs:[{...t,scope:['me/warpspeed'],issueShortlist:{issues:[{url:'a',status:'ready'},{url:'b',status:'ready',quick:{rounds:1}}]}}]});
 assert.deepEqual(own,{launch:'b',quick:1},'the own lane takes any ready issue, quick wins first');
 const server=read('server.js');
 assert.match(server,/\|\|String\(lane\[a\.id\]\?\.startedAt\|\|''\)\.localeCompare/,'the project that started least recently goes first');
 assert.match(server,/laneConfig\(\(await loadFactory\(root,project\.id\)\)\.config\)\[kind\]/);
});

test('each lane pass reads every project, own lane first, and starts while slots last',()=>{
 const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
 const tick=/async function runLanePass\(\)\{[\s\S]*?\n\}\n/.exec(server)[0];
 assert.match(tick,/projects\.sort\(\(a,b\)=>projectPriority\(a,store\.state\)\.rank-projectPriority\(b,store\.state\)\.rank\|\|\(kinds\.get\(a\.id\)==='own'\?0:1\)-\(kinds\.get\(b\.id\)==='own'\?0:1\)\|\|/,'own lane first, then least recently started');
 assert.doesNotMatch(tick,/break;\n  \}/,'a start does not end the pass');
 assert.match(tick,/free:launchSlots\(\)/,'each start is checked against the slots left');
});

test('a branch project such as NemoClaw v1 runs its own lane on its own runs and PRs',()=>{
 const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
 const tick=/async function runLanePass\(\)\{[\s\S]*?\n\}\n/.exec(server)[0];
 assert.match(tick,/filter\(p=>!projectAutomationHeld\(p\)&&p\.queueTracked!==false&&\(!p\.branchOf\|\|/,'branch projects are in the pass');
 assert.match(tick,/runs:store\.state\.runs\.filter\(r=>sameLine\(r,project\)\),prs:store\.state\.prs\.filter\(pr=>inProject\(pr,project\)\)/);
});

test('a branch project counts the whole repository against the per-author limit',()=>{
 assert.match(laneNext({...base,runs:[],prs:[],repoOpen:10}).wait||'',/10 open PRs/);
});

test('a failed triage waits a day instead of failing again every pass',()=>{
 const failed={issueTask:'discover',status:'failed',scope:[project.repo],startedAt:new Date(now-36e5).toISOString(),error:'GitHub issues are disabled on the repository'};
 assert.match(laneNext({...base,runs:[failed]}).wait,/last triage failed.*issues are disabled/);
 assert.deepEqual(laneNext({...base,runs:[{...failed,startedAt:new Date(now-25*36e5).toISOString()}]}),{triage:true},'it tries again after a day');
 const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
 assert.match(server,/run\.screenEnough\|\|\/\\\[WARPSPEED_ISSUE\\\]\\s\*\\\{\/\.test\(run\.output\|\|''\)\?liveShortlist/,'issues the agent reported one by one count when the final list is missing');
});

test('lines sharing one repository split its cap: a line at its share leaves the next slot to a sibling that wants one',()=>{
 const open=n=>Array.from({length:n},(_,i)=>({repo:'me/warpspeed',state:'OPEN',number:i+1}));
 const issues=[{url:'https://github.com/me/warpspeed/issues/1',status:'ready'}],runs=[triage(issues)];
 assert.deepEqual(laneNext({...base,runs,prs:open(5),repoOpen:6,shared:{share:5,waiting:'NemoClaw v1'}}),{wait:"5 open PRs, this line's share of the 10 it shares; the next free slot goes to NemoClaw v1"});
 assert.deepEqual(laneNext({...base,runs,prs:open(5),repoOpen:6,shared:{share:5,waiting:''}}),{launch:issues[0].url},'a sibling with nothing to launch leaves the slot to use');
 assert.deepEqual(laneNext({...base,runs,prs:open(1),repoOpen:9,shared:{share:5,waiting:''}}),{launch:issues[0].url},'the line below its share takes the free slot');
 assert.match(laneNext({...base,runs,prs:open(1),repoOpen:10,shared:{share:5,waiting:''}}).wait,/10 open PRs, the lane's cap of 10/);
});

test('a line whose siblings also found nothing re-screens earlier verdicts once a day', async()=>{
 const {readFileSync}=await import('node:fs');
 const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
 assert.match(server,/const earlier=!prior&&spec\.issueTask==='discover'&&!spec\.rescreen\?/);
 assert.match(server,/const rescreen=Boolean\(next\.triage&&wasIdle&&Date\.now\(\)-\(Date\.parse\(rescreenAt\)\|\|0\)>864e5\);/,'a line that found nothing re-screens daily whatever its siblings found');
 const {commandSpec}=await import('../lib/commands.js');
 assert.equal(typeof commandSpec,'function');
});


test('Kubernetes with stale November 2 triage replenishes toward five using shipped settings',()=>{
 const now=Date.parse('2026-11-22T23:00:00Z'),since=Date.parse('2026-11-22T00:00:00Z');
 const cfg=laneConfig(JSON.parse(read('factory/default.json'))).upstream;
 for(const repo of ['kubernetes/kubernetes','kubernetes-sigs/gateway-api']){
  const project={id:repo.replace('/','--'),repo,contributionLimit:5};
  const open=n=>Array.from({length:n},(_,i)=>({repo,state:'OPEN',number:i+1}));
  const url=`https://github.com/${repo}/issues/100`;
  const old={scope:[repo],issueTask:'discover',status:'completed',startedAt:'2026-11-02T10:00:00Z',finishedAt:'2026-11-02T11:00:00Z',issueShortlist:{issues:[{url,status:'ready'}]}};
  const args={project,lane:'upstream',cfg,prs:open(2),runs:[old],now,since,free:1};
  assert.deepEqual(laneNext(args),{triage:true},`${repo}: stale triage must refresh at 2/5`);
  const fresh={...old,startedAt:new Date(now-36e5).toISOString(),finishedAt:new Date(now-36e5).toISOString()};
  assert.deepEqual(laneNext({...args,runs:[fresh]}),{launch:url});
  assert.match(laneNext({...args,prs:open(5)}).wait,/5 open PRs, the lane's cap of 5/);
  assert.match(laneNext({...args,project:{...project,contributionPaused:true}}).wait,/paused/);
  assert.match(laneNext({...args,project:{...project,repairOnly:true}}).wait,/Repair only/);
  assert.match(laneNext({...args,free:0}).wait,/agent slot/);
 }
});

test('a triage that failed on the network or a certificate tries again on the usual schedule, other failures wait a day',async()=>{
 const {laneNext,LANE_DEFAULT}=await import('../lib/lane.js');
 const now=Date.parse('2026-12-08T17:00:00Z'),startedAt='2026-12-08T13:00:00Z',project={repo:'o/r',contributionLimit:5};
 const run=error=>({issueTask:'discover',status:'failed',startedAt,scope:['o/r'],error});
 const next=error=>laneNext({project,lane:'own',cfg:LANE_DEFAULT.own,runs:[run(error)],prs:[],now,since:0,free:5});
 assert.deepEqual(next("gh failed with 'tls: failed to verify certificate: x509: OSStatus -26276'"),{triage:true});
 assert.match(next('The tracker refused the agent').wait,/tries again within 24 hours/);
});

test('a full worker pool does not reserve a launch for an already full project',()=>{
 const project={repo:'me/example',contributionLimit:1};
 const cfg={...LANE_DEFAULT.own,auto:true,open:1};
 const args={project,cfg,free:0,prs:[{repo:project.repo,state:'OPEN'}],runs:[],since:0};
 assert.match(laneNext(args).wait,/lane's cap/);
 assert.match(laneNext({...args,prs:[]}).wait,/agent slot/);
});
