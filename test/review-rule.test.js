// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {addReviewers,checkReviewers,readyOnHead,reviewSteps,reviewersFor,launchCandidates,triageHead,markFired,inReview,inFlight,waitText,launchTurns,planSignal} from '../lib/review-rule.js';
import {checkSchedule,scheduleData,dueSchedules,setPaused,SCHEDULE_KINDS,liveTriage} from '../lib/schedules.js';
import {topUpSkip} from '../lib/top-up.js';
import {commandSpec} from '../lib/commands.js';

const projects=[{id:'NVIDIA--NemoClaw',name:'NemoClaw',repo:'NVIDIA/NemoClaw',adapter:'/a'}];
const repo='NVIDIA/NemoClaw';
const pr=(number,extra={})=>({id:`p${number}`,number,repo,state:'OPEN',isDraft:false,headRefOid:`h${number}`,author:{login:'me'},reviewRequests:[],...extra});
const rfr=(p,head=p.headRefOid,at='2026-11-10T10:00:00Z')=>({id:`r${p.number}${head}`,status:'completed',prIds:[p.id],finishedAt:at,goal:{end:{kind:'rfr',head}}});

test('reviewers are GitHub logins, written with commas or spaces',()=>{
 assert.deepEqual(checkReviewers('prekshivyas, @rsliter rsliter'),['prekshivyas','rsliter']);
 assert.deepEqual(checkReviewers(['a-b']),['a-b']);
 assert.throws(()=>checkReviewers(''),/at least one reviewer/);
 assert.throws(()=>checkReviewers('ok bad;name'),/"bad;name" is not a GitHub login/);
 assert.throws(()=>checkReviewers(Array.from({length:11},(_,i)=>`u${i}`)),/Keep to 10/);
});

test('the review rule is a schedule that fires on an event, one per project, and leaves PRs already in review alone',()=>{
 const s=checkSchedule({kind:'review',projectId:'NVIDIA--NemoClaw',reviewers:'prekshivyas, rsliter',publish:true},{projects,id:()=>'r1',now:Date.parse('2026-11-10T20:00:00Z'),inReview:[14251,14358]});
 assert.equal(s.label,'Launch next issue');assert.equal(s.when,'When a PR is ready for review');assert.equal(s.nextAt,null);assert.equal(s.cadence,undefined);
 assert.deepEqual(s.reviewers,['prekshivyas','rsliter']);assert.deepEqual(s.fired,[14251,14358]);assert.equal(s.publish,true);
 assert.throws(()=>checkSchedule({kind:'review',projectId:'NVIDIA--NemoClaw',reviewers:'x'},{projects,schedules:[s]}),/already has that rule/);
 const edited=checkSchedule({id:'r1',kind:'review',projectId:'NVIDIA--NemoClaw',reviewers:'rsliter',publish:false},{projects,schedules:[s]});
 assert.deepEqual(edited.reviewers,['rsliter']);assert.equal(edited.publish,true,'what it launches always pushes and races to ready for review');assert.deepEqual(edited.fired,[14251,14358]);
 assert.deepEqual(dueSchedules([s],Date.now()+1e12),[],'a time never makes it due');
 assert.equal(setPaused(s,false).nextAt,null,'resuming does not give it a time');
 const spec=commandSpec({...scheduleData(s),issueUrls:['https://github.com/NVIDIA/NemoClaw/issues/7']},projects,'',[]);
 assert.equal(spec.command,'launch');assert.equal(spec.issueTask,'implement');assert.equal(spec.merge,false);assert.equal(spec.publish,true);
 assert.ok(SCHEDULE_KINDS.review.trigger);
});

test('a PR fires once: reviewers asked when it is ready on its head, then the next issue once someone is asked',()=>{
 const a=pr(1),b=pr(2,{reviewRequests:[{login:'rsliter'}]}),c=pr(3),d=pr(4,{isDraft:true}),e=pr(5,{reviewRequests:[{login:'x'}]}),f=pr(6);
 const runs=[rfr(a),rfr(c,'old'),rfr(d),{status:'running',prIds:[e.id]},rfr(f)];
 const {ask,launch}=reviewSteps({fired:[6]},{prs:[a,b,c,d,e,f,pr(7,{repo:'other/repo'})],runs,repo});
 assert.deepEqual(ask.map(p=>p.number),[1],'ready on its current head and nobody asked yet');
 assert.deepEqual(launch.map(p=>p.number),[2],'reviewers already asked, by the rule or by hand');
 assert.equal(readyOnHead(c,runs),false,'ready on an older head is not ready now');
 assert.equal(readyOnHead(a,[...runs,{status:'completed',prIds:[a.id],finishedAt:'2026-11-10T11:00:00Z',goal:{end:{kind:'blocked'}}}]),false,'the latest word counts');
 assert.deepEqual(reviewersFor({reviewers:['me','rsliter']},a),['rsliter'],'never the author');
 assert.deepEqual(inReview([a,b,d,e],repo),[2,5]);
 assert.deepEqual(markFired({fired:[1]},1).fired,[1]);
});

test('launch candidates match Triage: research first, quick wins first, a failed triage hides nothing, age is no bar',()=>{
 const u=n=>`https://github.com/NVIDIA/NemoClaw/issues/${n}`,P=['NVIDIA--NemoClaw'],run=(o)=>({kind:'command',projectIds:P,status:'completed',...o});
 const triage=run({id:'t',issueTask:'discover',startedAt:'2026-10-21T00:00:00Z',issueShortlist:{issues:[{url:u(1),status:'ready'},{url:u(2),status:'blocked'},{url:u(3),status:'ready'},{url:u(4),status:'ready'},{url:u(5),status:'ready',quick:'small'},{url:u(6),status:'ready'},{url:u(7),status:'ready'}]}});
 const runs=[run({id:'f',issueTask:'discover',status:'failed',startedAt:'2026-11-11T04:45:00Z'}),run({issueTask:'implement',issueUrls:[u(1)],startedAt:'2026-10-22T00:00:00Z'}),
  run({issueTask:'assess',issueUrls:[u(6)],startedAt:'2026-10-23T00:00:00Z',issueShortlist:{issues:[{url:u(6),status:'blocked'}]}}),
  run({issueTask:'assess',issueUrls:[u(8)],startedAt:'2026-10-24T00:00:00Z',issueShortlist:{issues:[{url:u(8),status:'ready'}]}}),triage];
 const prs=[pr(9,{closingIssuesReferences:[{url:u(3)}]})];
 assert.deepEqual(launchCandidates(P[0],{runs,prs,dropped:{[u(7)]:{}}}).map(i=>i.url),[u(5),u(8),u(4)]);
 assert.equal(triageHead(runs).id,'t','the failed triage does not replace the finished one');
 assert.deepEqual(launchCandidates('other',{runs,prs}),[]);
 const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
 assert.match(app,/function currentIssueRuns\(p\)\{const runs=issueRuns\(p\),head=triageHead\(runs\);/,'Triage uses the same head');
 const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
 assert.match(server,/async function nextIssue\(project\)\{[\s\S]*?launchCandidates\([\s\S]*?issueTaken\(/,'GitHub is read again before launching');
});

test('the server asks the reviewers, then starts the next issue or a triage, and waits for a free PR slot',async()=>{
 const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
 const src=['reviewNote','reviewLaunch','reviewTick'].map(f=>new RegExp(`(?:async )?function ${f}\\([\\s\\S]*?\\n}\\n`).exec(server)[0]).join('');
 const make=state=>{const calls=[],started=[];
  const fns=new Function('store','gh','event','startCommand','topUpSkip','nextIssue','reviewSteps','reviewGate','recommendFor','markFired','scheduleData','inFlight','waitText','projectAutomationHeld','liveTriage','processes','launchTurns',src+';return {reviewTick,reviewLaunch};')(
   {state},async a=>{calls.push(a.join(' '));return '';},()=>{},async d=>{const r={id:`run${started.length}`,status:'running',...d,projectIds:[d.target]};started.push(d);state.runs.push(r);return r;},topUpSkip,async p=>launchCandidates(p.id,{runs:state.runs.map(r=>({kind:'command',...r})),prs:state.prs})[0]?.url||'',reviewSteps,()=>'',async(pr,list)=>reviewersFor({reviewers:list},pr),markFired,scheduleData,inFlight,waitText,()=>false,liveTriage,new Set(),launchTurns);
  return {...fns,calls,started};};
 const p={id:'NVIDIA--NemoClaw',repo,contributionLimit:5};
 const a=pr(1),state={projects:[p],prs:[a],runs:[rfr(a)]};
 const rule={id:'r',kind:'review',projectId:p.id,reviewers:['rsliter','me'],publish:true,history:[],fired:[]};
 const m=make(state);await m.reviewTick(rule);
 assert.deepEqual(m.calls,['pr edit 1 -R NVIDIA/NemoClaw --add-reviewer rsliter']);
 assert.deepEqual(m.started[0],{command:'status',target:p.id,issueTask:'discover',issueUrls:[]},'no fresh triage, so it triages first');
 assert.deepEqual(rule.fired,[1]);assert.equal(rule.pending.pr,1);
 await m.reviewTick(rule);assert.equal(m.started.length,1,'it waits for its triage');
 const stuck={...rule,pending:{...rule.pending},history:[]};state.runs.find(r=>r.id==='run0').status='interrupted';
 await m.reviewTick(stuck);assert.equal(stuck.pending,null,'an interrupted triage, which never gets a finish time, releases the rule');
 assert.equal(stuck.history.at(-1).error,'Triage interrupted.');state.runs.find(r=>r.id==='run0').status='running';
 const t=state.runs.find(r=>r.id==='run0');Object.assign(t,{status:'completed',finishedAt:new Date().toISOString(),startedAt:new Date().toISOString(),projectIds:[p.id],issueShortlist:{issues:[{url:'https://github.com/NVIDIA/NemoClaw/issues/8',status:'ready'}]}});
 await m.reviewTick(rule);
 assert.deepEqual(m.started[1],{command:'launch',issueTask:'implement',publish:true,merge:false,target:p.id,issueUrls:['https://github.com/NVIDIA/NemoClaw/issues/8']});
 assert.equal(rule.pending,null);assert.deepEqual(rule.history.map(h=>h.asked?'asked':h.triage?'triage':h.issue?'issue':h.error),['asked','triage','issue']);
 const launched=state.runs.find(r=>r.id==='run1'),b=pr(2,{reviewRequests:[{login:'x'}]});state.prs.push(b);
 await m.reviewTick(rule);await m.reviewTick(rule);
 assert.equal(m.started.length,2,'one at a time: #2 waits while the last launch has no PR at ready for review yet');
 assert.equal(rule.history.at(-1).error,'Waiting for #8 to reach ready for review');assert.equal(rule.history.filter(h=>h.waiting).length,1,'said once');
 const c=pr(3,{closingIssuesReferences:[{url:'https://github.com/NVIDIA/NemoClaw/issues/8'}]});state.prs.push(c);launched.finishedAt=new Date().toISOString();
 await m.reviewTick(rule);assert.equal(rule.history.at(-1).error,'Waiting for #3 to reach ready for review','the launch opened #3');
 c.reviewRequests=[{login:'rsliter'}];await m.reviewTick(rule);
 assert.equal(m.started.length,3,'#3 reached review, so the next issue starts');assert.ok(rule.fired.includes(2));
 const full={projects:[{...p,contributionLimit:1}],prs:[pr(2,{reviewRequests:[{login:'x'}]})],runs:[]},r2={...rule,history:[],fired:[],pending:null};
 const m2=make(full);await m2.reviewTick(r2);await m2.reviewTick(r2);
 assert.deepEqual(r2.fired,[],'no free PR slot: it tries again later');assert.equal(r2.history.length,1,'and says so once');assert.equal(r2.history[0].waiting,true);
 // A branch line takes turns with its main line; a line with nothing ready yields its turn.
 const v1={id:'NVIDIA--NemoClaw--v1',repo,branchOf:p.id,contributionLimit:5},u=n=>`https://github.com/NVIDIA/NemoClaw/issues/${n}`;
 const shortlist=(id,nums)=>({id:`t-${id}`,status:'completed',issueTask:'discover',startedAt:new Date().toISOString(),finishedAt:new Date().toISOString(),projectIds:[id],issueShortlist:{issues:nums.map(n=>({url:u(n),status:'ready'}))}});
 const lines={projects:[p,v1],prs:[],runs:[shortlist(p.id,[20,21]),shortlist(v1.id,[30])]},m3=make(lines),r3={id:'r3',history:[],fired:[],pending:null,publish:true,kind:'review',projectId:p.id};
 for(let i=0;i<3;i++)await m3.reviewLaunch(r3,p);
 assert.deepEqual(m3.started.map(s=>[s.target,s.issueUrls[0]]),[[p.id,u(20)],[v1.id,u(30)],[p.id,u(21)]],'classic, v1, then classic again once v1 has nothing ready');
 assert.deepEqual(launchTurns({lastLine:p.id},[p,v1]).map(l=>l.id),[v1.id,p.id]);
 assert.deepEqual(launchTurns({},[p,v1]).map(l=>l.id),[p.id,v1.id]);
});

test('a plan-fit project launches only issues with a public in-plan signal',()=>{
 const v1={issueLabel:'v1'};
 assert.equal(planSignal({labels:[{name:'area: cli'},{name:'NV QA'}],projectItems:[{status:{name:'No Status'}}]}),'label','a QA label');
 assert.equal(planSignal({labels:[{name:'v1'},{name:'area: ci'}]},v1),'label','the line label');
 assert.equal(planSignal({milestone:{title:'GTC DC 2026'}}),'milestone');
 assert.equal(planSignal({projectItems:[{status:{name:'In Progress'}}]}),'project status');
 assert.equal(planSignal({comments:[{authorAssociation:'MEMBER'}]}),'maintainer comment');
 assert.equal(planSignal({labels:[],projectItems:[],comments:[{authorAssociation:'NONE'}]}),'','a fresh report with no signal is not launched');
 assert.equal(planSignal({labels:[{name:'v1'}]}),'','another line\'s label is no signal');
 const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
 assert.match(server,/project\?\.planFit&&!planSignal\(i,project\)\?'no public in-plan signal'/);
 assert.match(server,/issueTaken\(project\.repo,[^\n]*,me,project\)/,'the launch rule reads the signal before starting');
 const adapter=readFileSync(new URL('../library/projects/nemoclaw/SKILL.md',import.meta.url),'utf8');
 assert.match(adapter,/\*\*Plan-fit gate\.\*\*/,'NemoClaw declares the gate the loader reads');
});

test('the Schedules tab offers the rule with a reviewers field instead of a time',()=>{
 const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
 assert.match(app,/\['review','Launch next issue'\]/);
 assert.doesNotMatch(app,/may push/,'a rule that always pushes says nothing about it');
 assert.match(app,/id="sched-reviewers"[^>]*data-input="schedReviewers"/);
 assert.match(app,/value="\$\{esc\(ui\.schedReviewers\?\?repoReviewers\(p\.repo\)\.join\(', '\)\)\}"/,'the project\'s reviewers fill the box');
 assert.match(app,/\?\.reviewers\|\|state\.settings\?\.reviewers\?\.\[String\(repo\)\.toLowerCase\(\)\]\|\|\[\]/,'they outlive a deleted rule');
 const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
 assert.match(server,/if\(next\.reviewers&&repo\)\(store\.state\.settings\.reviewers\|\|=\{\}\)\[repo\.toLowerCase\(\)\]=next\.reviewers;/,'saving the rule saves them');
 assert.doesNotMatch(server,/\[pr\.repo\.toLowerCase\(\)\]=reviewers/,'requesting review does not overwrite them');
 assert.match(app,/rule\?'Save reviewers':'Add rule'/,'a project has one rule, edited in place');
 assert.doesNotMatch(app,/'New PRs'/,'no question about pushing: the goal is ready for review');
 assert.match(app,/ruled=rec\.length\?\[\]:projectReviewers\(pr\)/,'Request review ticks the saved reviewers only when nothing is recommended');
});

test('a PR Warp Speed reads as ready for a first review is asked for even when no Repair round said so', ()=>{
 const head='abc1234';
 const ready={id:'r',number:41,repo:'o/r',state:'OPEN',isDraft:false,headRefOid:head,readiness:{head,state:'handoff'}};
 const again={...ready,id:'a',number:42,readiness:{head,state:'handoff',rereview:['x']}};
 const old={...ready,id:'o',number:43,readiness:{head:'old',state:'handoff'}};
 const {ask}=reviewSteps({},{prs:[ready,again,old],runs:[],repo:'o/r'});
 assert.deepEqual(ask.map(p=>p.number),[41]);
});

test('every project you can request reviewers on gets the review rule with its recommended reviewers', ()=>{
 const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
 assert.match(server,/p\.maintainer&&!own\.has\(p\.id\)/);
 assert.match(server,/for\(const rule of \[\.\.\.active,\.\.\.autoReviewRules\(active\)\]\)/);
 assert.match(server,/reviewers:\[\],history:\[\],fired:\[\],auto:true/);
});

test('a repository that denies reviewer requests leaves the review note to go out alone',async()=>{
 const calls=[],pr={number:7,repo:'NVIDIA/SkillSpector'},deny=async a=>{calls.push(a.join(' '));throw Object.assign(new Error('Command failed'),{stderr:'GraphQL: monalisa does not have the correct permissions to execute `RequestReviewsByLogin`'});};
 assert.deepEqual(await addReviewers(deny,pr,['rng1995']),[]);
 assert.deepEqual(calls,['pr edit 7 -R NVIDIA/SkillSpector --add-reviewer rng1995']);
 assert.deepEqual(await addReviewers(async()=>'',pr,['a','b']),['a','b']);
 assert.deepEqual(await addReviewers(deny,pr,[]),[]);assert.equal(calls.length,1,'no one to add, no call');
 await assert.rejects(addReviewers(async()=>{throw new Error('network down');},pr,['a']),/network down/);
 const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
 assert.match(server,/async function monitorReviewAction[\s\S]*?await addReviewers\(gh,pr,add\)[\s\S]*?reviewers=\[\.\.\.asked,\.\.\.added\]/,'Shepherd posts its note when it cannot request reviewers');
});
