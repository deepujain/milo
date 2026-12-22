// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {prWorkflowStatus,agentStateKey,landed,landedAt} from '../public/pr-status.js';

const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
const nudgeReady=pr=>prWorkflowStatus(pr).key==='ready';
const pr=(over={})=>{const p={state:'OPEN',isDraft:false,headRefOid:'h',statusCheckRollup:[{status:'COMPLETED',conclusion:'SUCCESS'}],...over};if(p.readiness?.head==='h')p.readiness.key=agentStateKey(p);return p;};

test('Shepherd files a PR under ready for review only when its gates passed',()=>{
 assert.equal(nudgeReady(pr()),false,'a green rollup alone has not assessed all project gates');
 assert.equal(nudgeReady(pr({statusCheckRollup:[{context:'Workflow approval',state:'PENDING'},{status:'COMPLETED',conclusion:'SUCCESS'}]})),false,'a pending status context has not finished');
 assert.equal(nudgeReady(pr({statusCheckRollup:[{context:'ci',state:'EXPECTED'}]})),false);
 assert.equal(nudgeReady(pr({statusCheckRollup:[{context:'ci',state:'SUCCESS'}]})),false);
 assert.equal(nudgeReady(pr({readiness:{head:'h',state:'blocked',detail:'A required check needs attention.'}})),false,'a readiness read of this head that is blocked decides, whatever the rollup says');
 assert.equal(nudgeReady(pr({readiness:{head:'h',state:'handoff'},statusCheckRollup:[]})),true);
 assert.equal(nudgeReady(pr({readiness:{head:'old',state:'blocked',detail:'A required check needs attention.'}})),false,'an older assessment cannot assert readiness');
 assert.equal(nudgeReady(pr({isDraft:true})),false);
});

test('the Rounds view moves to a round added since it was scrolled back',()=>{
 assert.match(app,/data-rg="\$\{esc\(pr\.id\)\}" data-cols="\$\{rows\.length\}"/);
 assert.match(app,/fresh=!s\|\|s\.cols!==v\.dataset\.cols;if\(fresh\)rgScroll\.delete\(v\.dataset\.rg\);v\.scrollLeft=fresh\?v\.scrollWidth:s\.left;/);
});

test('Shepherd honors global automation controls before checking PRs',()=>{
 const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
 assert.doesNotMatch(app,/monitorPr\b|monitorRepo|monitorSet|mon-projects/);
 assert.doesNotMatch(/function monitorWorkspace\(\)\{[\s\S]*?\n\}/.exec(app)[0],/Turn off/);
 assert.doesNotMatch(server,/data\.prOn|data\.repoOn|typeof data\.on==='boolean'/);
 assert.match(server,/async function monitorTick[^\n]*\n\s*if\(!enabled\('shepherd'\)\|\|!enabled\('repairs'\)\)return;/);
 assert.match(server,/if\(shuttingDown\|\|monitorBusy\|\|devDraining\('repair'\)\)return;[\s\S]{0,120}delete m\.offRepos;/);
 assert.match(server,/delete e\.paused;delete e\.off;/);
});

test('the points board is charts, not lists: points over time and the funnel',()=>{
 const board=/function nudgeBoard\(m,p\)\{[\s\S]*?\n\}\n/.exec(app)[0];
 assert.match(board,/const timeline=cols\(slots\.map/);
 assert.match(board,/const steps=\[\[all\.length,'Agents'\],\[moved\.length,'Moved'\],\[rfr\.length,'Ready for review'\],\[landed\.length,'Landed'\]\]/);
 assert.doesNotMatch(board,/By project/);
 assert.doesNotMatch(board,/<ol|<li|nudge-list|nb-ranks/,'no list on the board');
});

test('Activity opens the Shepherd page without advertising the hidden points board',()=>{
 const page=/function activityPage\(\)\{[\s\S]*?\n\}\n/.exec(app)[0];
 assert.match(page,/data-do="nav" data-page="nudge" title="Open Shepherd"/);
 assert.doesNotMatch(app,/nudgeFeed/,'no second scoreboard in Activity');
 assert.doesNotMatch(app,/\$\{nudgeBoard\(m,p\)\}/,'the points board is hidden');
 assert.doesNotMatch(app,/win\$\{m\.wins>1/,'points are the one reward: no separate win count');
});

test('a project journey uses per-project station applicability',()=>{
 assert.match(app,/projectPRs\(p\)\.some\(pr=>stationApplies\(pr,name/);
 assert.match(app,/jlHidden=new Set\(\[JS\.ready,/);
 assert.match(app,/entry\?\.frame.unused/);
});

test('the home page shows the range: PRs opened, under repair, ready for review and landed, then its cost',()=>{
 assert.match(app,/class="hero-copy".*greeting\(\).*\$\{flow.controls\}<\/div>\n  <div class="hero-gems">/);
 assert.match(app,/ <\/section>\n \$\{flow.cards\}\n <div class="toolbar">/);
 const f=/function prFlow\(\)\{[\s\S]*?\n\}\n/.exec(app)[0];
 assert.match(f,/handoffReceipt\(run,p\)/);
 assert.match(f,/receipt\.head===p\.headRefOid/);
 assert.match(f,/first!==Infinity&&first>=from/);
 assert.match(f,/repaired=ready\.filter\(reached\),approval=waiting\.filter\(reached\)/);
 assert.doesNotMatch(f,/\['stuck',/,'stuck PRs are on the Shepherd page');
 assert.match(f,/\['approval','topaz','clock','Maintainer approval',approval,/,'PRs waiting on a maintainer sit in the first row beside ready for review');
 assert.doesNotMatch(app,/heroGem\('(violet|topaz)'/,'ready and approval counts live in the first row, not the top right');assert.doesNotMatch(app,/Stalled now/);
 const states=/function openPRStates\(prs=state.prs\)\{[\s\S]*?\n\}/.exec(app)[0];
 assert.match(states,/workflowOf\(p\)\.key/,'the canonical workflow partitions every open PR');
 assert.match(app,/r\.issueTask&&r\.issueTask!=='implement'\?r\.prId===p\.id\|\|\(r\.prIds\|\|\[\]\)\.includes\(p\.id\):runCoversPR\(r,p\)/,'a launch that opened the PR counts as its running repair');
 assert.match(app,/const prState=openPRStates\(\)/,'the lanes colour each project\'s open PRs by the same states');
 assert.match(f,/\['open','sapphire','pr','Opened',opened[\s\S]*\['repair','amethyst','wrench','Under repair',underRepair[\s\S]*\['ready','violet','check','Ready for review',repaired[\s\S]*\['landed','emerald','merge','Merged',merged,'',null\],\n  \['cost','topaz','gauge','Cost',null,/,'the range\'s cost follows Landed');
 assert.match(f,/testing\.length\?\[\['testing'[\s\S]*\$\{flowRow\(tiles,tiles\.length\)\}/);
 const pins=Function('projectOf',`${/const FLOW_PINS=\d+;\nfunction flowPins[\s\S]*?\n\}/.exec(app)[0]};return flowPins;`)(p=>({id:p.repo}));
 const prs=[...Array.from({length:12},(_,i)=>({repo:'a',number:i})),{repo:'b',number:100},{repo:'c',number:200}];
 assert.deepEqual(pins(prs).map(p=>`${p.repo}${p.number}`),['a0','b100','c200','a1','a2','a3','a4','a5','a6','a7'],'a tile pins at most 10 PRs, every project first');
 assert.match(f,/const shown=costShown\(\),hide=v=>shown\?v:'•••';/,'spend is hidden until shown');
 assert.match(app,/const costShown=\(\)=>ui\.showCost\?\?\/\^cloud\(-\|\$\)\/\.test\(herePlace\(\)\);/,'a cloud place shows the spend from the start');
 assert.match(f,/data-do="toggleCost"/,'the eye in the cost box shows it');
 assert.match(f,/spent\?hide\(usd\(spent\.usd\?\?0\)\):'…'/);
 assert.match(app,/toggleCost:\(\)=>\{ui\.showCost=!costShown\(\);render\(\);\},/);
 assert.match(f,/factoryData\(`\/api\/usage\?from=\$\{Math\.floor\(from\/6e5\)\*6e5\}`\)/,'priced on the server, cached per ten minutes');
 assert.match(app,/<div class="on-chips">\$\{flowPins\(prs\)\.map\(p=>flowChip\(p,w\)\)/,'each tile shows its PRs');
 assert.match(app,/const flowChip=\(p,w\)=>\{const q=projectOf\(p\);return `<button type="button" class="on-chip" data-do="workOnPR" data-id="\$\{esc\(p\.id\)\}"/,'a PR opens in its project\'s PR tab');
 assert.match(app,/ui\.prFilter=pr\.state!=='OPEN'\?'closed':t\.closest\('\[data-flow="stalled"\]'\)\?'stalled':'open';/,'a landed or closed PR opens under Closed, and a stalled one under Stalled');
 assert.match(app,/ui\.prFilter=PR_FILTERS\.includes\(q\.get\('filter'\)\)/,'the PR filter is read from the URL');
 assert.match(app,/ui\.prFilter!=='open'&&PR_FILTERS\.includes\(ui\.prFilter\)\)url\.searchParams\.set\('filter',ui\.prFilter\)/,'the PR filter is written to the URL');
});

test('the Shepherd page uses current workflow cards directly above drafts',()=>{
 const f=/function shepherdTiles\(p\)\{[\s\S]*?\n\}\n/.exec(app)[0];
 assert.match(f,/PR_WORKFLOW\.filter/);
 assert.match(f,/openPRStates\(open\)/);
 assert.doesNotMatch(f,/Stalled now/);
 assert.match(app,/\$\{shepherdTiles\(p\)\}\$\{drafts\}/);
});

test('borrowed repairs stand out in cards and lanes from setup until Shepherd restores the pause',()=>{
 const p={id:'a',repo:'org/a',name:'A',repairOnly:true},state={projects:[p],runs:[],borrowedPaused:{a:{repairs:true}}};
 const empty=()=>'',id=x=>x;
 const ctx={state,ui:{batch:{ids:new Set()}},openPRs:()=>[],projectRepairing:()=>0,projectBuilding:()=>0,
  projectViewHealth:empty,runsThere:empty,herePlace:empty,placeText:id,quotaBlock:empty,selectedAgent:empty,
  shepherdPaused:()=>!state.borrowedPaused.a,slotPeers:()=>[],dashboardHidden:empty,projectLogo:empty,modelMark:empty,
  esc:id,icon:empty,badge:id,relative:empty,reducedMotion:()=>true,projectPriority:()=>({tier:'cold'}),dashboardVisible:()=>true,
  lanesCache:{at:1,data:[{...p,open:0,cap:1,auto:false,next:{wait:'Contributions paused'}}]}};
 const render=name=>runInNewContext('('+app.match(new RegExp('function '+name+'\\([^]*?\\n\\}'))[0]+')',ctx);
 ctx.laneState=render('laneState');
 const card=render('projectCard'),lanes=render('swimLanes');
 for(const html of [card(p),lanes()]){
  assert.match(html,/is-borrowed/);
  assert.match(html,/Borrowed for repairs/);
  assert.doesNotMatch(html,/is-paused|Contributions paused/);
 }
 ctx.projectRepairing=()=>1;
 assert.match(card(p),/project-card is-running is-borrowed/);
 assert.doesNotMatch(card({...p,id:'b'}),/is-borrowed|Borrowed for repairs/);
 delete state.borrowedPaused.a;
 ctx.projectRepairing=()=>0;
 assert.match(card(p),/is-paused/);
 assert.match(lanes(),/Contributions paused/);
 for(const html of [card(p),lanes()])assert.doesNotMatch(html,/is-borrowed|Borrowed for repairs/);
});

test('the dashboard Lanes view shows each lane\'s room, what it is doing, and lanes that found no ready issue', ()=>{
  const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8'),server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
  assert.match(app,/\{group:'Sort',value:'merged',label:'Most merged'\},\{group:'Sort',value:'repairing',label:'Repair'\},\{group:'Sort',value:'lanes',label:'Lanes'\}/);
  assert.match(app,/list\.sort\(\(a,b\)=>\(repairs\.get\(b\.id\)\|\|0\)-\(repairs\.get\(a\.id\)\|\|0\)\|\|/,'Repair puts projects with PRs under repair first');
  assert.match(app,/if\(\/found no\/\.test\(w\)\)return \['empty','No ready issues','ruby','','triage'\]/);
  const fn=app.slice(app.indexOf('function laneState('),app.indexOf('function swimLanes('));
  const order=['Triaging','Opening a PR','Repairing','Testing','Idle'].map(w=>fn.indexOf(w));
  assert.ok(order.every(i=>i>0));
  assert.deepEqual([...order].sort((a,b)=>a-b),order);
  assert.match(app,/ui\.tab=t\.dataset\.tab\|\|'prs'/);
  const header=app.match(/<header class="swim-head">[^\n]+/)[0];
  assert.doesNotMatch(header,/found no ready issue|<\/strong> working/,'lane activity remains in its row, not heading counters');
  assert.match(server,/url\.pathname==='\/api\/lanes' && req\.method==='GET'/);
});

test('an old draft-exit refusal never opens later PRs as ready to bypass promotion', ()=>{
  const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
  assert.doesNotMatch(server,/draftDenied\(repo\)/);
  assert.match(server,/'pr','create','-R',repo,'--draft'/);
  assert.match(server,/prepared,policy,draft:true/);
});

test('every run records whether you or Milo started it', ()=>{
  const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
  assert.match(server,/run\.origin=data\.origin==='page'\|\|waited\?\.origin==='page'\?'page':'auto';/);
  assert.match(server,/resumeCommand\(\{\.\.\.await body\(req\),origin:fromPage\(req\)\?'page':'auto'\}\)/,'only the browser is you; deduplicated Resume preserves the API origin');
  assert.equal((server.match(/startCommand\(\{origin:batch\.origin,/g)||[]).length,3,'batch runs follow who started the batch');
  assert.match(server,/note\.by=fromPage\(req\)\?'page':'agent';/);
  assert.match(server,/if\(fromPage\(req\)\)for\(const id of \[data\.check,data\.release\]/,'Check now and Hand back are a person nudging');
  assert.match(server,/fromPage\(req\)&&\/\^\\\/api\\\/prs\\\/\(\[\\w-\]\+\)\\\/\(ready\|request-review\|rerun-gate\|comment\|testing\|mode\|watch\)/);
});

test('CI a maintainer has to approve reads as waiting at CI, in amber, not as a failure', ()=>{
  const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8'),status=readFileSync(new URL('../public/pr-status.js',import.meta.url),'utf8');
  assert.match(status,/label:'CI awaits approval'.*action:null,approval:true\}/);
  assert.match(app,/if\(ready\.approval&&!checks\.failed\)return \{\.\.\.base,station:JS\.ci,status:'awaits approval',tone:'topaz',approval:true,/);
  assert.match(app,/if\(checks\.approvalRequired\)\{const n=nextAction\(pr\);return \{\.\.\.base,station:JS\.ci,status:'awaits approval',tone:'topaz',approval:true,/);
  assert.match(app,/if\(f\.approval&&f\.station===JS\.ci\)return `\$\{name\(JS\.ci\)\} awaits approval`;/);
  assert.match(app,/gate\.startsWith\('checks:'\)\?'ci':'push'/,'a check that never reported sits at CI');
  assert.match(status,/if\(held\.length&&ran\.length\)return \{owner:'You',/,'checks that ran and failed are yours even while the rest await approval');
});

test('a Goal waiting on a failure outside the PR reads as waiting on what the Goal polls, in amber', ()=>{
  const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
  assert.match(app,/on=outside&&\(\/#\(\\d\+\)\/\.exec\(w\)\?\.\[0\]\|\|\/Waiting for E2E on \(\\S\+\) to pass\/\.exec\(w\)\?\.\[1\]\|\|'main'\);/);
  assert.doesNotMatch(app,/exec\(run\.agentStatus\?\.blocked/,'the agent\'s aging note does not name the wait');
  assert.match(app,/status:`waiting on \$\{on\}`,tone:'topaz',upstream:true,/);
  assert.match(app,/if\(f\.upstream\|\|!\(f\.station>=JS\.ci&&f\.station<=JS\.e2e\)\)return f\.status;/,'its station result does not turn it red');
});

test('a timeline round label stays on its two lines, so it never spills into the next round', ()=>{
  const css=readFileSync(new URL('../public/styles.css',import.meta.url),'utf8');
  assert.match(css,/\.jl-tl-commit,\.jl-tl-lane\{height:calc\(var\(--lanes,1\) \* var\(--tl-lane\) \+ 22px\)/,'a label is as tall as its lanes');
  assert.match(css,/\.jl-tl-commit span\{[^}]*white-space:nowrap;overflow:hidden;text-overflow:ellipsis\}/,'its name and agent badge are one line');
  assert.match(css,/\.jl-tl-commit small\{display:block;[^}]*white-space:nowrap/,'its time and status are the second');
});

test('the Overnight section picks its range: overnight by default, now, 1 week or 1 month, remembered', ()=>{
  const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
  assert.match(app,/const OVERNIGHT_RANGES=\[\['now','Now'\],\['night','Overnight'\],\['week','1 week'\],\['month','1 month'\]\];/);
  assert.match(app,/localStorage\.getItem\('milo-overnight-range'\)\|\|'night'/);
  assert.match(app,/const from=range==='now'\?new Date\(\)\.setHours\(0,0,0,0\):range==='week'\?Date\.now\(\)-7\*864e5:range==='month'\?Date\.now\(\)-30\*864e5:d\.getTime\(\);/);
  assert.match(app,/themedPick\(\{id:'overnight-range',change:'overnightRange',/);
});

test('Shepherd closes a PR without a closing comment', ()=>{
  const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
  assert.match(server,/await gh\(\['pr','close',String\(pr\.number\),'-R',pr\.repo\]\);/);
  assert.doesNotMatch(server,/Closing this PR:/);
});

test('the dashboard shows AGI for PRs: PRs opened since counting began that reached ready for review or landed with no step from a person', ()=>{
  const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
  assert.match(app,/heroGem\('emerald','gauge',a\.total\?`\$\{a\.pct\}%`:'–','AGI for PRs'/);
  assert.match(app,/\$\{SHOW_AGI\?\(a=>heroGem\('emerald','gauge'/);
  assert.match(app,/const SHOW_AGI=false;/,'hidden for now, still measured');
  assert.match(app,/const yours=r=>r\.origin==='page'\|\|\(r\.notes\|\|\[\]\)\.some\(n=>n\.by==='page'\);/);
  assert.match(app,/const AGI_SINCE=new Date\(2026,10,17\)\.getTime\(\)/,'counting starts on Nov 17');
  assert.match(app,/recent\(p\.createdAt\)\);/,'every PR opened since then is in the total');
  assert.match(app,/const reached=p=>landed\(p\)&&recent\(landedAt\(p\)\)\|\|rfr\.has\(p\.id\)\|\|prReady\(p\);/,'only PRs that reached ready for review or landed count as done');
  assert.match(app,/const touched=pr=>pr\.humanTouches\?\.length\|\|pr\.chatTouches\?\.length\|\|on\(pr\)\.some\(yours\);/,'one step of yours, from the page or in chat, takes the whole PR out');
  assert.match(app,/const auto=prs\.filter\(pr=>reached\(pr\)&&!touched\(pr\)\)\.length/);
  const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
  assert.match(server,/setInterval\(\(\)=>void readChatTouches\(\),600000\)/,'chat steps are read every ten minutes');
});

test('the Next column follows Shepherd: a step is yours only when it hands it to you, and its own repairs and review asks show no button',()=>{
 const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
 const shepherdNext=new Function('state','needsYou','shepherdOwner',app.match(/function shepherdNext\(pr,n\)\{[\s\S]*?\n\}/)[0]+';return shepherdNext;');
 const entry={state:'waiting',owner:'you',reason:'Complete the personal readiness declaration.'};
 const state={monitor:{prs:{p:entry}}},pr={id:'p',state:'OPEN'};
 const next=shepherdNext(state,()=>entry.owner==='you',()=>entry.owner);
 assert.equal(next(pr,{owner:'Reviewer / maintainer',label:'Await a reviewer'}).label,'Needs your action');
 entry.owner='reviewers';assert.equal(next(pr,{owner:'You',action:'request-review'}).owner,'Reviewers');
 assert.match(app,/if\(!run\)return shepherdNext\(pr,nextAction\(pr\)\);/);
 assert.match(app,/const n=shepherdNext\(pr,nextAction\(pr\)\);\n if\(n\.action==='repair'/,'the live caption offers the same step');
});

test('a mergeable UNKNOWN read while GitHub recomputes keeps the readiness and verdict recorded for the head',async()=>{
 const {currentReadiness,currentAgentNext,agentStateKey}=await import('../public/pr-status.js');
 const pr={state:'OPEN',headRefOid:'abc',mergeable:'MERGEABLE',statusCheckRollup:[]};const key=agentStateKey(pr);
 const live={...pr,mergeable:'UNKNOWN',readiness:{head:'abc',key,state:'handoff'},agentNext:{head:'abc',key,next:'wait-review'}};
 assert.equal(currentReadiness(live)?.state,'handoff');
 assert.equal(currentAgentNext(live)?.next,'wait-review');
 assert.equal(currentReadiness({...live,mergeable:'CONFLICTING'}),null,'a real change still drops it');
});

test('the merge banner shows project and number for new events and older saved events only once',()=>{
 const code=app.slice(app.indexOf('function landingMessage('),app.indexOf('/* ─',app.indexOf('function celebrateNew(')));
 const messages=[],state={prs:[{id:'p',number:7,repo:'org/repo'}],celebrations:[
  {id:'live',prId:'p',title:'Fix startup'}, {id:'archived',project:'PyTorch',number:8,title:'Fix export'}]};
 let saved;
 runInNewContext(code+';celebrateNew();celebrateNew();',{state,projectOf:()=>({name:'Project v1'}),
  localStorage:{getItem:()=>saved,setItem:(_,s)=>{saved=s;}},celebrate:m=>messages.push(m)});
 assert.deepEqual(messages,['Project v1 #7 landed. Fix startup','PyTorch #8 landed. Fix export']);
});

test('the merged tile shows only its PR count and Merged',()=>{
 const code=app.slice(app.indexOf('const flowRow='),app.indexOf('// Who holds a stalled PR'));
 const row=runInNewContext(code+';flowRow',{esc:String,icon:()=>'',flowPins:()=>[],FLOW_PINS:10,ui:{}});
 const html=row([['landed','emerald','merge','Merged',Array(50)],['open','sapphire','pr','Opened',[]]]);
 assert.match(html,/<strong>50<\/strong><small>Merged<\/small>/);
 assert.match(html,/<strong>0<\/strong><small>Opened<\/small>/);
});

test('dashboard totals include cloud landings but exclude external watches and ordinary closures',()=>{
 const f=/function prFlow\(\)\{[\s\S]*?\n\}\n/.exec(app)[0];
 const at=new Date().toISOString(),cloud={runsOn:'remote'};
 const closed={repo:'one',state:'CLOSED',createdAt:at,closedAt:at,author:{login:'me'},watch:cloud};
 const prs=[{...closed,acceptance:{kind:'closing-commit'}},{...closed,state:'MERGED',mergedAt:at},closed,
  {...closed,watch:{},acceptance:{}},{...closed,author:{login:'another'},acceptance:{}},{...closed,state:'OPEN'}];
 let tiles;
 const render=()=>runInNewContext(f+';prFlow()',{state:{prs},connections:{github:{login:'Me'}},projectOf:p=>({id:p.repo}),landed,landedAt,
  plural:(n,word)=>n+' '+word+(n===1?'':'s'),
  OVERNIGHT_RANGES:[['week','Week']],ui:{overnightRange:'week'},openPRStates:()=>new Map(),factoryData:()=>null,
  costShown:()=>false,icon:()=>'',repairStorageMessage:()=>'',themedPick:()=>'',esc:String,flowRow:t=>{tiles=t;}});
 const mergedCount=()=>{render();const tile=tiles.find(t=>t[0]==='landed');assert.equal(tile[3],'Merged');return tile[4].length;};
 assert.equal(mergedCount(),2);
 assert.deepEqual(Array.from(tiles.find(t=>t[0]==='landed')[4]),prs.slice(0,2));
 assert.deepEqual(Array.from(tiles.find(t=>t[0]==='open')[4]),[prs[0],prs[1],prs[5]]);
 prs.push({...prs[1],repo:'old',mergedAt:'2000-01-01T00:00:00Z'});
 assert.equal(mergedCount(),2);
 for(let i=0;i<12;i++)prs.push({...prs[1],repo:'project-'+i});
 assert.equal(mergedCount(),14);
 prs.length=0;
 assert.equal(mergedCount(),0);
});

test('an idle dashboard refreshes for landings without polling for every agent update',async()=>{
 let timer,loads=0;
 const stream={};
 runInNewContext(app.slice(app.indexOf('stream.onmessage=event=>')),{
  stream,ui:{page:'projects'},homeRefreshing:null,actedAt:0,burstStart:0,backgroundLoading:false,
  backgroundTimer:null,clearTimeout(){},setTimeout(fn){timer=fn;},load:async()=>{loads++;}});
 stream.onmessage({data:'{"type":"update"}'});
 assert.equal(timer,undefined);
 stream.onmessage({data:'{"type":"update","landings":true}'});
 await timer();
 assert.equal(loads,1);
});
