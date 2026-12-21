// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import {test} from 'node:test';import assert from 'node:assert/strict';
import {TRIAGE_GATES,dependencyLabel,skippedEntries,liveIssues,triageFrames,triageLanes,triageReason,triageReasonLabel,TJ_STATIONS,BLANK_REASON,TJ_RULED} from '../public/review-journey.js';
import {readFile as readSource} from 'node:fs/promises';
import {parseShortlist} from '../lib/issue-shortlist.js';
import {commandPrompt,maintainerDirection} from '../lib/commands.js';

const issue=(number,status,reason='')=>({number,url:`https://github.com/o/r/issues/${number}`,title:`Issue ${number}`,status,reason});
const run={status:'completed',issueTask:'discover',issueShortlist:{summary:'50 open issues listed; 0 skipped as assigned; 4 screened, 46 not reached; 1 ready.',issues:[
 issue(1,'blocked','Claimed by @a with an active open PR #749.'),
 issue(2,'blocked','Active open PR #725 covers this; competing work.'),
 issue(3,'needs-assessment','Needs a look on current main.'),
 issue(4,'ready'),
]}};

test('triage reasons sort into one category each, claims before competing PRs',()=>{
 assert.equal(triageReason('Claimed by @a with an active open PR #749.'),'claimed');
 assert.equal(triageReason('Active open PR #725 covers this; competing work.'),'overlap');
 assert.equal(triageReason('Needs maintainer agreement on the design.'),'decision');
 assert.equal(triageReason('Already fixed on main by #700.'),'fixed');
 assert.equal(triageReason('No details: the issue has no description.'),'blank');
 assert.equal(triageReason('Something else entirely.'),'other');
});

test('ruled-out lanes count the blocked issues by reason',()=>{
 const lanes=triageLanes(run.issueShortlist.issues);
 assert.deepEqual(lanes.map(l=>[l.label,l.word]),[['Claimed','1 issue'],['Competing PR','1 issue']]);
 assert.ok(lanes.every(l=>l.gate&&l.state==='warn'));
 assert.match(lanes[0].reason,/#1 Issue 1/);
});

test('a finished triage walks every station it reached and ends with its shortlist',()=>{
 const f=triageFrames(run);
 assert.deepEqual(TJ_STATIONS.map(x=>x[1]),['Scan','Screen','Shortlist'],'each station names the step, not its outcome');
 assert.equal(TJ_RULED,1,'ruled-out reasons hang off Screen');
 assert.deepEqual(f.map(x=>x[0]),[0,1,TJ_STATIONS.length-1]);
 assert.equal(f[1][1],'4 screened, 2 ruled out');
 assert.equal(f[0][1],'50 issues scanned');
 assert.equal(f[1][3],'4 screened');
 assert.match(f[1][2],/46 candidates not reached once enough were ready/);
 assert.equal(f.at(-1)[1],'2 shortlisted');assert.equal(f.at(-1)[3],'1 ready · 1 to research');assert.equal(f.at(-1)[4],'emerald');
});

test('Scan says what it discarded at a glance and Screen counts only the candidates checked in depth',()=>{
 const pool={listed:674,assigned:650,hasPR:8,checkedBefore:0,blank:[{number:9,title:'x'}],candidates:Array.from({length:15},(_,i)=>({number:100+i,linked:[]}))};
 const live=triageFrames({status:'running',issuePool:pool,progress:[]});
 assert.deepEqual(live[0],[0,'674 issues scanned',"659 discarded: 650 claimed by others, 8 covered by another contributor's PR, 1 with no details. 15 left to screen.",'659 discarded']);
 const u=n=>`https://github.com/o/r/issues/${n}`;
 const done=triageFrames({status:'completed',issuePool:pool,issueShortlist:{summary:'s',issues:[{url:u(100),number:100,status:'ready'},{url:u(101),number:101,status:'blocked',reason:'Waits on #5'},{url:u(1),number:1,status:'blocked',skipped:true},{url:u(9),number:9,status:'blocked',reason:BLANK_REASON}]}});
 assert.equal(done[0][1],'674 issues scanned');assert.equal(done[1][1],'2 screened, 1 ruled out','discarded issues are not counted as screened');
});

test('no candidates says what to do next, and a running triage shows where it is',()=>{
 const none=triageFrames({...run,issueShortlist:{...run.issueShortlist,issues:run.issueShortlist.issues.filter(i=>i.status!=='ready')}});
 assert.equal(none.at(-1)[3],'1 to research');assert.match(none.at(-1)[2],/Research first: #3/);
 const live=triageFrames({status:'running',progress:[{kind:'message',text:'Checking #12'}]});
 assert.equal(live.at(-1)[1],'Screening…');assert.equal(live.at(-1)[2],'Checking #12');
 const line=JSON.stringify({url:'https://github.com/o/r/issues/7',title:'Seven',status:'blocked',reason:'x'});
 const counted=triageFrames({status:'running',scope:['o/r'],output:`[MILO_ISSUE] ${line}\n`,progress:[{kind:'message',text:`[MILO_ISSUE] ${line}`}]});
 assert.equal(counted.at(-1)[2],'1 screened so far. Latest: #7 Seven','raw issue lines never show as the caption');
});

test('the ruled-out caption breaks the count down by reason',()=>{
 assert.match(triageFrames(run)[1][2],/Failed: Claimed 1 · Competing PR 1\.$/);
});

test('with recorded gates the Screen island has one lane per gate, counting the issues that failed it',()=>{
 const pass=Object.fromEntries(TRIAGE_GATES.map(([k])=>[k,'pass']));
 const issues=[{number:1,title:'One',status:'blocked',gates:{...pass,upstream:'fail'}},{number:2,title:'Two',status:'blocked',gates:{...pass,upstream:'fail',fixed:'fail'}},{number:3,title:'Three',status:'needs-assessment',gates:{...pass,test:'unsure'}}];
 const lanes=triageLanes(issues);
 assert.deepEqual(lanes.map(l=>l.label),TRIAGE_GATES.map(g=>g[1]));
 const at=k=>lanes.find(l=>l.id===`gate-${k}`);
 assert.deepEqual([at('upstream').state,at('upstream').word],['fail','2 failed']);assert.match(at('upstream').reason,/#1 One\n#2 Two/);
 assert.deepEqual([at('test').state,at('test').word],['warn','1 unsure']);
 assert.deepEqual([at('ownership').state,at('ownership').word],['pass','3 passed']);
 const f=triageFrames({status:'completed',issueShortlist:{summary:'3 open issues listed.',issues}});
 assert.match(f[1][2],/Failed: External dependency 2 · Already fixed 1\.$/);
});

test('the triage table groups issues the way the journey counts them, and says why each was ruled out',async()=>{
 assert.equal(triageReasonLabel('Assigned to someone else.'),'Claimed');
 assert.equal(triageReasonLabel('Needs maintainer decision on the design.'),'Needs a decision');
 assert.equal(triageReasonLabel('Waiting on Fabric v0.5.0.'),'Other');
 assert.equal(triageReasonLabel('Upstream NVIDIA/NeMo-Fabric#430 remains open.'),'Waiting upstream');
 assert.notEqual(triageReasonLabel('Requires Fabric adapter support first; no competing restoration PR found.'),'Competing PR','a PR that does not exist is not competing work');
 assert.equal(triageReasonLabel('Open PR #13427 by @cv explicitly closes this issue.'),'Competing PR');
 assert.equal(triageReasonLabel('The rehearsals depend on interfaces removed by merged #13369.'),'Waiting upstream');
 assert.equal(triageReasonLabel('Implementation is already substantially delivered by merged v1 PR #13369.'),'Already fixed');
 assert.equal(triageReasonLabel('The docs require coordinating the publisher first.'),'Other');
 assert.equal(triageReasonLabel('Current docs requires coordinating main first.'),'Needs a decision');
 const app=await readSource(new URL('../public/app.js',import.meta.url),'utf8');
 assert.match(app,/\['Shortlisted',handed\],\['Sent to Launch',own\.filter\(i=>i\.launchOutcome\)\],\['Ruled out',own\.filter\(i=>i\.status==='blocked'\)\]/);
 assert.match(app,/`Ruled out · \$\{failedGate\(i,p\.repo\)\|\|triageReasonLabel\(i\.reason\)\}`/);
 assert.match(app,/'needs-assessment':\['To research','amber'\]/);
 assert.match(app,/handed=discover&&i\.status!=='blocked'&&handedOff/,'a ruled-out issue says why, even when a PR mentions it');
 assert.match(app,/landed\(linked\)\?'merged':'in Live'/);
 assert.match(app,/landed\(pr\)\?'merged':'launched','emerald'/,'the Launch station says launched once its PR is out');
 assert.match(app,/r\.issueTask!=='discover'&&!\(r\.issueTask==='implement'&&r\.prIds\?\.length\)/,'a Launch with its PR out no longer marks Research launching');
});

test('triage reports every gate per issue, and a failed gate rules the issue out',()=>{
 const all=v=>({ownership:v,competing:v,accepted:v,design:v,fixed:v,test:v,fits:v,upstream:v});
 const out=(issues)=>'```milo-issues\n'+JSON.stringify({error:null,summary:'s',issues})+'\n```';
 const I=(n,status,gates)=>({url:`https://github.com/o/r/issues/${n}`,title:'t',status,reason:'r',gates});
 const r=parseShortlist(out([I(1,'needs-assessment',{...all('pass'),design:'fail'}),I(2,'ready',{...all('pass'),fixed:'unsure'}),I(3,'ready',all('pass')),I(4,'ready',{ownership:'pass'}),I(5,'blocked',undefined),I(6,'ready',{...all('pass'),fits:'maybe'})]),'o/r');
 assert.deepEqual(r.issues.map(i=>i.status),['blocked','needs-assessment','ready','needs-assessment','blocked','needs-assessment']);
 assert.equal(r.issues[0].gates.design,'fail');assert.equal(r.issues[4].gates,undefined);assert.equal(r.issues[5].gates.fits,undefined,'an unknown result is dropped');
 const spec={issueTask:'discover',scope:[{repo:'o/r'}],issueUrls:[],prs:[],excluded:[]};
 const prompt=commandPrompt(spec,'/root');
 assert.match(prompt,/"gates":\{"ownership":"pass\|fail\|unsure"[^}]*"upstream":"\.\.\."\}/);
 assert.match(prompt,/all eight gates/);
 assert.match(prompt,/fails gate 3 or 4 and is blocked, never needs-assessment/);
 assert.doesNotMatch(maintainerDirection(spec,'me','maintain'),/blocked or needs-assessment/);
});

test('the triage table shows each issue\'s gate checks in the fourth column',async()=>{
 const app=await readSource(new URL('../public/app.js',import.meta.url),'utf8');
 assert.match(app,/<th>Title<\/th>\$\{gated\?'<th>Checks<\/th>':''\}<th>Status<\/th>/);
 assert.match(app,/Not recorded/);
 assert.match(app,/legacy=k==='fits'&&!i\.gates\.upstream/);
 assert.match(app,/dependencyLabel\(i\.reason,repo\)\|\|'External dependency':'Outside the guide'/);
 assert.doesNotMatch(app,/PR limit \(old check\)/);
});

test('while triage runs, each issue appears as the agent reports it, with its gates',async()=>{
 const g={ownership:'pass',competing:'pass',accepted:'fail',design:'pass',fixed:'pass',fits:'pass',test:'pass'};
 const out=['[MILO_STAGE:review] Screening.',
  '[MILO_ISSUE] '+JSON.stringify({url:'https://github.com/O/R/issues/7',title:'Seven',status:'ready',reason:'r',gates:g}),
  'noise [MILO_ISSUE] {bad json',
  '[MILO_ISSUE] '+JSON.stringify({url:'https://github.com/x/y/issues/8',title:'Other repo',status:'ready'}),
  '[MILO_ISSUE] '+JSON.stringify({url:'https://github.com/o/r/issues/9',title:'Nine',status:'needs-assessment',reason:'first'}),
  '[MILO_ISSUE] '+JSON.stringify({url:'https://github.com/o/r/issues/9',title:'Nine',status:'blocked',reason:'second'})].join('\n');
 const live=liveIssues(out,'o/r');
 assert.deepEqual(live.map(i=>[i.number,i.status,i.reason]),[[7,'blocked','r'],[9,'blocked','second']]);
 assert.equal(live[0].gates.accepted,'fail');
 const {commandPrompt}=await import('../lib/commands.js');
 assert.match(commandPrompt({issueTask:'discover',scope:[{repo:'o/r'}],issueUrls:[],prs:[],excluded:[]},'/root'),/\[MILO_ISSUE\] followed by that issue's entry as single-line JSON/);
 const app=await readSource(new URL('../public/app.js',import.meta.url),'utf8');
 assert.match(app,/run\.issueShortlist\?\.issues\|\|\(live\?\[\.\.\.liveIssues\(out,p\.repo\),\.\.\.skippedEntries\(run\.issuePool\?\.skipped,p\.repo\)\]:\[\]\)/);
 assert.match(app,/\$\{results\}\$\{report\}\$\{log\}/,'results first; report and log fold below, and the harness lives in its column');
 assert.doesNotMatch(app,/issueHarness|data-key="iharn-/);assert.match(app,/data-key="irep-/);
});

test('a triage result reads in screening order: listed, screened, shortlisted, ruled out, skipped',async()=>{
 const app=await readSource(new URL('../public/app.js',import.meta.url),'utf8');
 assert.match(app,/`\$\{short\} shortlisted`,handed&&`\$\{handed\} sent to Launch`,`\$\{out\} ruled out`/);
});

test('the triage gates leave the open-PR limit to Launch and name upstream blockers on their own',()=>{
 assert.deepEqual(TRIAGE_GATES.map(([k])=>k),['ownership','competing','accepted','design','fixed','fits','test','upstream']);
 assert.ok(!TRIAGE_GATES.some(([,l])=>/limit/i.test(l)));
 const fixed=TRIAGE_GATES.find(([k])=>k==='fixed');
 assert.deepEqual(fixed.slice(2),['Still broken','Already fixed'],'each result is said plainly, never as a negated gate name');
 assert.ok(TRIAGE_GATES.every(g=>g.length===4&&!/^Not /.test(g[3])));
 assert.deepEqual(TRIAGE_GATES.find(([k])=>k==='accepted').slice(2),['Maintainer go-ahead','No maintainer go-ahead']);
});

test('a dependency names the project or issue it waits on',()=>{
 const R='NVIDIA/NemoClaw';
 assert.equal(dependencyLabel('Upstream dependency: Fabric #430 remains open.',R),'External dependency: Fabric');
 assert.equal(dependencyLabel('Requires Fabric adapter support first.',R),'External dependency: Fabric');
 assert.equal(dependencyLabel('Blocked on NVIDIA/NeMo-Fabric#430 and NVIDIA/NemoClaw#1.',R),'External dependency: NVIDIA/NeMo-Fabric');
 assert.equal(dependencyLabel('External dependency: OpenShell gateway. More text.',R),'External dependency: OpenShell gateway');
 assert.equal(dependencyLabel('needs: design remains, which also depend on #12638. Linked #12301 targets main.',R),'Waits on #12638');
 assert.equal(dependencyLabel('NemoClaw support is missing.',R),'');
 assert.equal(dependencyLabel('Needs agreement.',R),'');
});

test('issues skipped before screening still get a ruled-out row that says who has them',async()=>{
 const {issuePool,withSkipped}=await import('../lib/issue-pool.js');
 const list=[{number:1,title:'Mine',assignees:[{login:'me'}],createdAt:'2026-10-01'},{number:2,title:'Taken',assignees:[{login:'cv'},{login:'ax'}]},{number:3,title:'Has PR',assignees:[]},{number:4,title:'Free',assignees:[],body:'A long enough description of the bug.'}];
 const prs=[{number:9,author:{login:'gaveezy'},closingIssuesReferences:[{number:3}]}];
 const pool=issuePool(list,'me','o/r',[],prs);
 assert.deepEqual(pool.skipped,[{number:2,title:'Taken',why:'assigned',who:['cv','ax']},{number:3,title:'Has PR',why:'pr',prs:[{number:9,author:'gaveezy'}]}]);
 const rows=skippedEntries(pool.skipped,'o/r');
 assert.deepEqual(rows.map(r=>[r.number,r.status,Object.keys(r.gates)[0]]),[[2,'blocked','ownership'],[3,'blocked','competing']]);
 assert.match(rows[0].reason,/^Claimed by @cv, @ax\./);assert.match(rows[1].reason,/#9 by @gaveezy/);
 const merged=withSkipped({summary:'',issues:[{number:4,url:'https://github.com/o/r/issues/4',status:'blocked'}]},pool.skipped,'o/r');
 assert.deepEqual(merged.issues.map(i=>i.number),[4,2,3]);
 const app=await readSource(new URL('../public/app.js',import.meta.url),'utf8');
 assert.match(app,/return \[pool\?\.listed&&`\$\{pool\.listed\} listed`,`\$\{short\} shortlisted`,handed&&`\$\{handed\} sent to Launch`,`\$\{out\} ruled out`/);
 const server=await readSource(new URL('../server.js',import.meta.url),'utf8');
 assert.match(server,/withSkipped\(withBlank\(/);assert.match(server,/skipped:pool\.skipped/);
});
