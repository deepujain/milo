// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const source=await readFile(new URL('../public/app.js',import.meta.url),'utf8');

test('issue runs use one result status and an agent report, with the agent log left to Activity',()=>{
 assert.match(source,/<th>Started<\/th><th>Run<\/th><th>Result<\/th>\$\{ruled\?'<th>Ruled out<\/th>':''\}<th>Harness<\/th><th><span class="sr-only">Actions<\/span><\/th>/);
 assert.match(source,/\$\{issueRunTable\(triage,p,\{key:p\.id,title:'Triages',first:true,all:true,ruled:true\}\)\}/,'the Triages table lists every run, with no fold around it');
 assert.match(source,/extra=!discover&&\(why\|\|/,'triage rows have no Details');
 assert.doesNotMatch(source,/class="triage-history"|with the agent log<\/span>/,'no fold around it');
 assert.match(source,/<tr class="issue-run-row\$\{expanded\?' open':''\}" data-run-row data-id=/,'a click on a run row opens or closes it');
 assert.match(source,/const runRow=!t&&e\.target\.closest\('\[data-run-row\]'\);/);
 assert.match(source,/data-do="ruledOutDrawer" data-id=/,'the ruled-out count opens them in a side drawer');
 assert.match(source,/const why=i\.reason&&!i\.skipped,extra=!discover&&\(why\|\|launch\?\.note\|\|i\.brief\?\.explain/,'a skipped issue repeats its gate and badge, so it gets no Details');
 assert.match(source,/<td class="issue-more-toggle">\$\{go\}\$\{extra\?`<button/);
 assert.match(source,/go=discover&&!handed\?startButton\(i\):''/,'a triage row starts its issue from the row');
 assert.match(source,/data-do="launchGood" data-urls="\$\{esc\(i\.url\)\}" \$\{dis\}>\$\{icon\('rocket'\)\}Launch<\/button>/);
 assert.match(source,/const triageVerdicts=\(r,p\)=>r\.issueTask!=='discover'\?\[\]:r\.issueShortlist\?\.issues\|\|\(r\.status==='running'\?liveIssues\(/,'a running triage verdict is launchable as soon as it lands');
 assert.match(source,/function eligibleIssues\(p\)\{[^\n]*verdictRuns\(p\)\.flatMap\(r=>triageVerdicts\(r,p\)\)/);
 assert.match(source,/issueGroups\(issues\)\.filter\(\(\[title\]\)=>!ruled\|\|title!=='Ruled out'\)/,'the expanded row leaves ruled-out issues to the drawer');
 assert.doesNotMatch(source,/<th>Outcome<\/th>/);
 assert.match(source,/\$\{gated\?`<td class="lt-checks">\$\{gateSum\(i\)\}<\/td>`:''\}<td class="lt-state">\$\{chip\}/,'a launch row shows its checks, when any row has them, then its state');
 assert.match(source,/run\.status==='running'\)return \{label:run\.issueTask==='assess'\?'Researching':run\.userCommitMessage\?'Committing':'Launching',running:true/);
 assert.doesNotMatch(source,/<\/i>Implementing<\/span>/);
 assert.match(source,/run-status-running[^>]*[\s\S]*In progress/);
 assert.match(source,/<h4>Agent report<\/h4>/);
 assert.doesNotMatch(source,/data-key="ilog-/,'launch and research runs show no agent log');
 assert.doesNotMatch(source,/<summary>Technical log<\/summary>/);
});

test('the research board lists each issue once, from its latest run, and folds commit runs into their launch',()=>{
 const src=source.slice(source.indexOf('const commitOf='),source.indexOf('function launchBoard('));
 const u=n=>`https://github.com/o/r/issues/${n}`;
 const runs=[
  {id:'c',issueTask:'implement',userCommitMessage:'m',resumeRunId:'l',status:'running',startedAt:'2026-12-09T03:00:00Z',issueUrls:[u(1)]},
  {id:'l',issueTask:'implement',status:'completed',startedAt:'2026-12-09T02:00:00Z',issueUrls:[u(1),u(2)]},
  {id:'a',issueTask:'assess',status:'completed',startedAt:'2026-12-09T01:00:00Z',issueUrls:[u(1),u(3)]}];
 const launchRows=new Function('issueLine','launchPRs','launchBlocked','launchNews','issueBlocker','issueLaunchBlock','state',`${src};return launchRows;`)(
  r=>({label:r.status,running:r.status==='running'}),()=>[],()=>false,new Map(),()=>'',()=>'',{runs});
 const {rows}=launchRows(runs,{repo:'o/r'});
 assert.deepEqual(rows.map(x=>[x.url.split('/').pop(),x.run.id]),[['1','l'],['2','l'],['3','a']],'one row per issue, the commit run never takes its own');
 assert.deepEqual(rows[0].earlier.map(r=>r.id),['a'],'the older research folds into the issue');
 assert.equal(rows[0].can.stop,'c','the running commit is what Stop stops');
 assert.equal(rows[2].can.retry,u(3),'retry research names only the ticked issue');
 assert.deepEqual(rows.map(x=>x.first),[true,false,true]);
});

test('issue discovery has no duplicate progress banner or footer',()=>{
 assert.doesNotMatch(source,/Searching for eligible issues/);
 assert.doesNotMatch(source,/Results will appear when this run finishes/);
 assert.doesNotMatch(source,/milo · Every step in sight/);
 assert.match(source,/class="button amber compact" data-command-stop/);
});

test('issue results render only inside each run as a table',()=>{
 assert.match(source,/class="data-table issue-result-table\$\{gated\?' has-gates':''\}"/);
 assert.match(source,/<th>Issue<\/th><th>Title<\/th>\$\{gated\?'<th>Checks<\/th>':''\}<th>Status<\/th><th><span class="sr-only">Details<\/span><\/th>/);
 assert.match(source,/data-do="toggleDetails"/);
 assert.doesNotMatch(source,/Not available to pick/);
 assert.doesNotMatch(source,/Available to pick/);
 assert.doesNotMatch(source,/rows\.length\+' available to pick'/);
 assert.doesNotMatch(source,/<th>Issue discussed<\/th><th>Why it cannot be picked<\/th>/);
});

test('finished triage, research and launch runs can be deleted from the row menu after a confirmation',async()=>{
 assert.match(source,/const canDelete=r=>r\.status!=='running'&&\(r\.issueTask==='discover'\|\|r\.issueTask==='assess'\|\|r\.issueTask==='implement'&&!\(r\.savedWork&&!r\.abandonedAt\)&&!launchPRs\(r,p\)\.length\)/);
 assert.match(source,/data-do="deleteTriage" data-ids="\$\{esc\(deletable\.join\(' '\)\)\}">\$\{icon\('trash'\)\}Delete all<\/button>/);
 assert.match(source,/if\(canDelete\(r\)\)items\.push\(`<button type="button" role="menuitem" class="danger" data-do="deleteTriage" data-ids="\$\{esc\(r\.id\)\}">/);
 assert.match(source,/<details class="row-menu" data-key="rmenu-/);
 assert.match(source,/<form id="triage-delete-form"[\s\S]*?Nothing on GitHub changes\./);
 assert.match(source,/'triage-delete-form':form=>submitForm\(form,async\(\)=>\{.*?api\('\/api\/runs\/delete',\{ids\}\)/);
 const server=await readFile(new URL('../server.js',import.meta.url),'utf8');
 assert.match(server,/r\.issueTask==='implement'&&!\(r\.savedWork&&!r\.abandonedAt\)\)&&!processes\.has\(r\.id\)/);
});

test('a running launch says its stage in one plain line, not the agent narration',()=>{
 assert.match(source,/repair:n=>`Implementing #\$\{n\}`/);
 assert.match(source,/:\(ISSUE_SAY\[stage\]\|\|ISSUE_SAY\.review\)\(number\);/);
 assert.doesNotMatch(source,/last activity \$\{relative/);
});

test('uncommitted leftovers with nothing running do not pull the orb back to Repair',()=>{
 assert.match(source,/if\(local&&\(local\.ahead>0\|\|local\.dirty>0&&fresh\)\)\{/);
});

test('on a draft, CodeRabbit says it waits for ready for review instead of not started',()=>{
 assert.match(source,/const parLine=\(cats,draftRabbit\)=>\{if\(!cats\?\.length\)return \[draftRabbit\?'waits for ready for review':'not started','none'\];/);
 assert.match(source,/parLine\(f\.islands\?\.\[i\],i===JS\.rabbit&&Boolean\(f\.draft\)\)/);
});

test('Triage offers one list of what is good to launch, research verdicts first, launched one at a time or together', async ()=>{
  const app=await readFile(new URL('../public/app.js',import.meta.url),'utf8');
  const src=app.slice(app.indexOf('function launchCandidates('),app.indexOf('const issueChecks='));
  const url=n=>`https://github.com/o/r/issues/${n}`,iss=(n,status)=>({url:url(n),number:n,status});
  const runs=[
    {issueTask:'assess',status:'running',issueUrls:[url(5)],issueShortlist:null},
    {issueTask:'assess',status:'completed',issueUrls:[url(1),url(2)],issueShortlist:{issues:[iss(1,'ready'),iss(2,'blocked')]}},
    {id:'old',issueTask:'assess',status:'completed',issueUrls:[url(2)],issueShortlist:{issues:[iss(2,'ready')]}},
    {issueTask:'implement',status:'completed',issueUrls:[url(3)]},
    {issueTask:'assess',status:'completed',issueUrls:[url(3)],issueShortlist:{issues:[iss(3,'ready')]}},
  ];
  runs[1].id='new';
  const all=[...runs,{issueTask:'assess',status:'completed',issueUrls:[url(5)],issueShortlist:{issues:[iss(5,'ready')]}}];
  const launchCandidates=new Function('issueLaunchBlock','droppedIssue','issuePR','issueRuns','eligibleIssues','issueWork',`${src};return launchCandidates;`)(
    ()=>'',u=>u===url(9),()=>null,()=>all,()=>[iss(4,'ready'),iss(1,'ready')],(p,u)=>all.filter(r=>r.issueUrls?.includes(u)));
  const got=launchCandidates({repo:'o/r'});
  assert.deepEqual(got.map(i=>[i.number,i.plan||null]),[[1,'new'],[4,null]],'the newest research verdict wins; launched, running and blocked issues drop out; triage-ready ones follow');
  assert.match(app,/data-do="launchGood"/);
  assert.doesNotMatch(app,/Nothing is good to launch right now/);
  assert.match(app,/const fold=title==='Ruled out',k=`igrp-\$\{run\.id\}-ruled`,open=!fold\|\|isOpen\(k\)/,'ruled-out issues stay folded until asked for');
  assert.doesNotMatch(app,/triage-dock|triagePick|data-do="tickIssue"|data-change="selectIssue"/,'no second way to launch from Triage');
  assert.match(app,/data-do="launchGood" data-urls="\$\{esc\(i\.url\)\}"/,'each candidate row launches just that issue');
  const pick=new Function(`${app.slice(app.indexOf('const launchPick='),app.indexOf('function triageWorkspace('))};return launchPick;`)();
  const good=[{url:'a'},{url:'b'},{url:'c'}];
  assert.deepEqual(pick(good,'b').map(i=>i.url),['b']);assert.deepEqual(pick(good,'a c').map(i=>i.url),['a','c']);assert.equal(pick(good,'').length,3,'no names launches every candidate');
  assert.match(app,/good=launchPick\(goodToLaunch\(p\)\.good,form\.dataset\.urls\)/,'the dialog launches only what its button named');
  assert.match(app,/good\.filter\(i=>!issueCheck\(i\.url\)\?\.taken\)/,'Launch reads GitHub again and skips taken issues');
});

test('a triage row says where a handed-on issue went instead of a blanket In Launch', async ()=>{
  const app=await readFile(new URL('../public/app.js',import.meta.url),'utf8');
  assert.doesNotMatch(app,/'In Launch'/);
  assert.match(app,/\['Researched · good to launch','green'\]/);
  assert.match(app,/`Researched · \$\{failedGate\(v,p\.repo\)\|\|triageReasonLabel\(v\.reason\)\}`/);
  const server=await readFile(new URL('../server.js',import.meta.url),'utf8');
  assert.match(server,/url\.pathname==='\/api\/issues\/recheck'/);
  assert.match(server,/const blocker=issueBlocker\(i,me,\{assignmentRequired\}\);\s*return blocker\|\| \(pr\?`PR #\$\{pr\.number\} is open for it`/);
  assert.match(server,/issues\.push\(\{number:n,taken:await issueTaken\(p\.repo,n,me\)\}\)/);
});

test('Candidates offers Triage Anyway only after a full-pool response for the same scan',async()=>{
 const app=source;
 const src=app.slice(app.indexOf('let triageAttempt='),app.indexOf('/* ── Triage journey:'));
 const ui={projectId:'ice'},requests=[],errors=[];
 let failure={workerCapacity:true},runs=[];
 const deps={ui,activeRuns:()=>Array(8).fill({status:'running'}),reservedWorkers:()=>8,occupiesWorker:r=>r.status==='running',maxAgents:()=>8,batchHolds:()=>false,holdsWork:()=>false,
  issueRuns:()=>runs,issueLaunchBlock:()=>'',goodToLaunch:()=>({good:[]}),launchCandidates:()=>[],researchableIssues:()=>[],
  icon:()=>'',esc:String,TRIAGE_READY:5,triageLeft:()=>3,triageJourney:()=>'',issueRunTable:()=>'',render(){},
  toast:m=>errors.push(m),expandedIssueRuns:new Set(),startCommand:async data=>{
   requests.push(data);if(failure)throw Object.assign(Error('refused'),{data:failure});return {id:'started'};
  }};
 deps.agentExecuting=r=>r.agentExecuting;
 const blocker=app.slice(app.indexOf('function capacityMessage('),app.indexOf('function agentBlocker('))+app.slice(app.indexOf('function issueBlocker('),app.indexOf('const busyText='));
 const {view,start}=Function(...Object.keys(deps),blocker+src+';return {view:triageWorkspace,start:startTriage};')(...Object.values(deps));
 const draw=()=>view({id:ui.projectId,repo:'apache/iceberg'});
 const click=()=>start({dataset:Object.fromEntries([...draw().matchAll(/data-(\w+)="([^"]*)"/g)].map(m=>[m[1],m[2]]))});
 assert.match(draw(),/>Triage<\/button>/);assert.doesNotMatch(draw(),/disabled|Anyway|agents are running|role="alert"/);
 await click();assert.equal(requests[0].overrideCapacity,undefined);
 assert.match(draw(),/>Triage Anyway<\/button>/);assert.match(draw(),/role="alert">Worker pool full/);
 failure=null;await click();assert.equal(requests[1].overrideCapacity,true);assert.equal(requests[1].target,'ice');
 assert.doesNotMatch(draw(),/Anyway|role="alert"/);
 failure={quotaHold:true};await click();assert.deepEqual(errors,['refused']);assert.doesNotMatch(draw(),/Anyway/);
 runs=[{issueTask:'discover',id:'earlier',status:'completed'}];
 failure={workerCapacity:true};await click();assert.match(draw(),/>Triage Anyway</);
 failure=null;await click();assert.equal(requests.at(-1).continueRunId,'earlier');assert.equal(requests.at(-1).overrideCapacity,true);
 failure={workerCapacity:true};await click();ui.projectId='another';
 assert.doesNotMatch(draw(),/Anyway/);assert.match(draw(),/Find 5 more/);
});

test('a project another place runs shows none of its triage, research or launches here, so none is resumed in two places',()=>{
 const src=source.slice(source.indexOf('function issueRuns('),source.indexOf('function issueLaunchBlock('));
 const runs=[{kind:'command',issueTask:'implement',status:'stopped'},{kind:'command',issueTask:'assess'},{kind:'command',action:'launch'}];
 const issueRuns=remote=>new Function('state','runsThere','runInProject',`${src};return issueRuns;`)({runs},()=>remote,()=>true);
 assert.equal(issueRuns('')({id:'apache--iceberg'}).length,3,'the place that runs it shows them');
 assert.deepEqual(issueRuns('cloud-nemoclaw-v1')({id:'apache--iceberg'}),[],'another place shows none');
 assert.match(source,/if\(runsThere\(p\|\|projectByRepo\(repo\)\)\)continue;/,'stopped launches leave the live track too');
});

test('a later triage shows current launch outcomes without claiming the same issues are ready again',()=>{
 const view=source.slice(source.indexOf('function triageWithLaunches('),source.indexOf('function triageWorkspace('));
 const group=source.slice(source.indexOf('function issueGroups('),source.indexOf('// A ruled-out issue is named'));
 const summary=source.slice(source.indexOf('function issueRunResult('),source.indexOf('// The PRs a launch opened'));
 const [project,groups,result]=new Function('issueLine','issuePR','triageLeft','landed',view+group+summary+'return [triageWithLaunches,issueGroups,issueRunResult];')(
  r=>({label:r.status,note:r.error}),url=>url==='published'?{number:11,execution:{label:'Maintainer Approval Required'}}:null,()=>0,()=>false);
 const launch=(url,status,startedAt,error)=>({issueTask:'implement',issueUrls:[url],status,startedAt,error});
 const triage={issueTask:'discover',status:'completed',issueShortlist:{issues:['blocked','published','fresh'].map(url=>({url,status:'ready',gates:{upstream:'pass'}}))}};
 const [run]=project([triage,launch('blocked','blocked','2026-01-02','Prerequisite still open'),launch('blocked','failed','2026-01-01','older'),launch('published','completed','2026-01-02')],{repo:'o/r'});
 const rows=run.issueShortlist.issues;
 assert.equal(rows[0].launchOutcome.note,'Prerequisite still open');
 assert.equal(rows[0].gates,undefined);
 assert.equal(rows[1].launchOutcome.note,'Maintainer Approval Required');
 assert.deepEqual(groups(rows).map(([k,list])=>[k,list.length]),[['Shortlisted',1],['Sent to Launch',2]]);
 assert.equal(result(run),'1 shortlisted · 2 sent to Launch · 0 ruled out');
 assert.equal(triage.issueShortlist.issues[0].gates.upstream,'pass');
});

test('assigned issues skipped at scan do not consume remaining screening slots',()=>{
 const left=new Function(source.match(/const triageLeft=[^\n]+/)[0]+'return triageLeft;')();
 const issues=[...Array(110).fill({skipped:true}),...Array(3).fill({status:'ready'})];
 assert.equal(left({issuePool:{candidates:124},issueShortlist:{issues}}),121);
});
