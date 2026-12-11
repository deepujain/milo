// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {expectedJobs} from '../lib/ci-evidence.js';
import {rememberJobs} from '../public/pr-status.js';

const H='a'.repeat(40),OLD='b'.repeat(40);
const done=(workflowName,name,conclusion='SUCCESS',startedAt='2026-10-01T10:00:00Z')=>({__typename:'CheckRun',workflowName,name,status:'COMPLETED',conclusion,startedAt});

test('jobs not created yet are read from the newest finished run of the same workflow, branch and fork',async()=>{
 const fork={full_name:'me/repo'},calls=[];
 const gh=async([,path])=>{calls.push(path);
  if(path.includes('/workflows/9/runs'))return JSON.stringify({workflow_runs:[{id:5,head_sha:H,conclusion:'success',head_repository:fork},{id:6,head_sha:OLD,conclusion:'success',head_repository:{full_name:'other/repo'}},{id:7,head_sha:OLD,conclusion:'failure',head_repository:fork}]});
  if(path.endsWith('/workflows/9'))return JSON.stringify({name:'CI / Pull Request'});
  if(path.includes('/runs/7/jobs'))return JSON.stringify({jobs:[{name:'cli-tests',workflow_name:'CI PR #7 head b'},{name:'checks',workflow_name:'CI PR #7 head b'}]});
  throw new Error(path);};
 const head=[{workflow_id:9,status:'in_progress',head_branch:'fix/x',head_repository:fork,name:'CI PR #7'},{workflow_id:3,status:'completed',conclusion:'success'}];
 assert.deepEqual(await expectedJobs('repos/o/r',head,H,gh),[['CI / Pull Request','cli-tests'],['CI / Pull Request','checks']]);
 assert.equal(calls.length,3);assert.match(calls[0],/branch=fix%2Fx&status=completed/);
});

test('a PR remembers its jobs once every check on a head finished, keeping workflows that now wait for approval',()=>{
 const pr={headRefOid:OLD,statusCheckRollup:[done('CI / Pull Request','changes'),done('Governance / Lint PR Title','lint')]};
 assert.equal(rememberJobs(pr),true);assert.equal(pr.ciShape.jobs.length,2);
 pr.headRefOid=H;pr.statusCheckRollup=[{...done('CI / Pull Request','changes'),status:'IN_PROGRESS',conclusion:null}];
 assert.equal(rememberJobs(pr),false,'a head still running is not a complete job set');
 pr.statusCheckRollup=[done('CI / Pull Request','changes')];pr.evidence={head:H,workflows:[{name:'Governance / Lint PR Title',conclusion:'action_required'}]};
 assert.equal(rememberJobs(pr),true);
 assert.deepEqual(pr.ciShape,{head:H,jobs:[['CI / Pull Request','changes'],['Governance / Lint PR Title','lint']]});
});

test('the CI and Images stations draw lanes from workflows and jobs, not keyword categories',async()=>{
 const app=await readFile(new URL('../public/app.js',import.meta.url),'utf8');
 assert.match(app,/\[JS\.ci\]:\[\.\.\.hostedLanes\(pr,false\),\.\.\.gateLanes\(pr,JS\.ci\)\],\[JS\.images\]:hostedLanes\(pr,true\)/);
 assert.match(app,/'needs approval'/);assert.match(app,/\['run','waiting'\]/);
 assert.doesNotMatch(app,/IMAGE_LANES|imagesIsland/);
});

test('a pending dispatch reads as E2E not started, and sibling job labels keep the word that names the job', async () => {
  const app=await readFile(new URL('../public/app.js',import.meta.url),'utf8');
  assert.match(app,/status:e2e\?\(dispatch==='running'\?'E2E running':'E2E not started'\)/);
  const jl=/const jobLabel=[\s\S]*?\n(?=function hostedJobs|const |function )/.exec(app.slice(app.indexOf('// Long job names')))[0];
  const labels=new Function(jl+/function siblingLabels[\s\S]*?\n}\n/.exec(app)[0]+';return siblingLabels;')();
  const got=labels(['PR build and direct managed startup (Hermes)','PR build and direct managed startup (OpenClaw)','PR exact all-agent managed runtime activation','PR exact all-agent managed runtime activation on rootless Podman']);
  assert.deepEqual([...got.values()],['PR build… startup (Hermes)','PR build… startup (OpenClaw)','PR exact… runtime activation','PR… activation on rootless Podman']);
});

test('a merge conflict reads as a conflict on the card, the Push chip and its lane, not as a failed check', async () => {
  const {watchReport}=await import('../public/pr-status.js');
  const pr={number:1,url:'u',headRefOid:'h',baseRefName:'main',mergeable:'CONFLICTING',statusCheckRollup:[{name:'a',status:'COMPLETED',conclusion:'SUCCESS'},{name:'b',status:'IN_PROGRESS'}]};
  assert.equal(watchReport(pr).label,'Conflicts with main · 1 running');
  assert.equal(watchReport({...pr,mergeable:'MERGEABLE'}).label,'1/2 passed · 1 running');
  const app=await readFile(new URL('../public/app.js',import.meta.url),'utf8');
  const READY_STATE={failed:['Failed'],passed:['Passed']},READY_BAD=['failed','blocked','missing','stale'];
  const word=new Function('READY_STATE','READY_BAD',/function gateWord[\s\S]*?\n}\n/.exec(app)[0]+';return gateWord;')(READY_STATE,READY_BAD);
  assert.equal(word({id:'merge',state:'failed'}),'conflict with base');assert.equal(word({id:'merge',state:'passed'}),'no conflicts');
  assert.equal(word({id:'pull-ref',state:'stale'}),'stale pull ref');assert.equal(word({id:'signatures',state:'failed'}),'Failed');
  assert.match(app,/gone\.length===1&&gone\[0\]\.gate&&gone\[0\]\.word&&!cats\.some\(c=>c\.state==='run'\)\)return gone\[0\]\.word/,'one failed gate names itself at the station');
});

test('Related work at Issue skips other repositories and the epic, and is not counted as a check', async () => {
  const app=await readFile(new URL('../public/app.js',import.meta.url),'utf8');
  const src=[app.slice(app.indexOf('const plainLane=')).split('\n')[0],app.slice(app.indexOf('const BOT=l=>')).split('\n')[0],/function relatedLane[\s\S]*?\n}\n/.exec(app)[0]].join('\n');
  const {linkedIssues}=await import('../public/pr-status.js');
  const related=new Function('nameList','linkedIssues',src+';return relatedLane;')(xs=>xs.join(', '),linkedIssues);
  const pr={number:12889,repo:'NVIDIA/NemoClaw',author:{login:'me'},epic:{number:12558},closingIssuesReferences:[{number:12636}],comments:[],reviews:[
    {author:{login:'rev'},body:'stopped at [brevdev/nemoclaw-image #205](https://github.com/brevdev/nemoclaw-image/pull/205); scope in #12636 and epic #12558'},
    {author:{login:'rev2'},body:'Read the merged #12895 dependency.'}]};
  const [lane]=related(pr);
  assert.equal(lane.word,'#12895');assert.equal(lane.info,true);
  assert.deepEqual(related({...pr,reviews:pr.reviews.slice(0,1)}),[]);
  assert.match(app,/const laneSize=c=>c\.state==='skip'\|\|c\.info\?0/);
});

test('the PR Advisor station shows a lane per specialist saying what it found, setup only when it broke, and the verdict last', async () => {
  const app=await readFile(new URL('../public/app.js',import.meta.url),'utf8');
  const src=['const plural=','const plainLane=','const JOB_STATE='].map(s=>app.slice(app.indexOf(s)).split('\n')[0]).join('\n')+'\n'+/const blockedBy=[\s\S]*?\nfunction gateJobLanes[\s\S]*?\n}\n/.exec(app)[0];
  const make=mins=>new Function('clockMins',src+';return gateJobLanes;')(mins);
  const plumbing=[{name:'Require green PR checks',state:'success'},{name:'Discover review specialists',state:'success'},{name:'Publish advisor link',state:'skipped'}];
  const lanes=make(ms=>`${Math.round(ms/6e4)}m`)({id:'gate:advisor',name:'Advisor after CI'},{jobs:{list:[...plumbing,
    {name:'Specialist / Security',state:'success',startedAt:'2026-10-13T20:00:00Z',completedAt:'2026-10-13T20:04:00Z'},
    {name:'Specialist / Delivery',state:'failure'},{name:'Require no Advisor blockers',state:'in_progress'}]}});
  assert.deepEqual(lanes.map(l=>[l.label,l.state,l.word,l.mins]),[['Security','pass','passed','4m'],['Delivery','fail','did not finish',''],['Verdict','run','judging','']]);
  assert.equal(lanes.at(-1).last,true);
  // A broken setup job is the one plumbing lane shown, first, with the job that broke on the lane itself.
  const broke=make(()=>'')({id:'gate:advisor',name:'Advisor after CI'},{jobs:{list:[{name:'Build trusted advisor runtime',state:'failure'},{name:'Require no Advisor blockers',state:'skipped'}]}});
  assert.deepEqual(broke.map(l=>[l.label,l.state,l.note]),[['Setup','fail','Build trusted advisor runtime failure'],['Verdict','skip',undefined]]);
  // Without artifacts, a specialist that reported a blocking area shows the finding, matched by the area's first word.
  const found=make(()=>'')({id:'gate:advisor',name:'Advisor after CI',tally:{blocking:2,areas:['operability-recovery','verification-mistake-proofing']}},{jobs:{list:[
    {name:'Specialist / Operability and recovery',state:'success'},{name:'Specialist / Verification evidence',state:'success'},
    {name:'Specialist / Documentation drift',state:'success'},{name:'Require no Advisor blockers',state:'failure'}]}});
  const texts=l=>l.slots?.map(x=>x.run?`${x.text} [${x.run.text}]`:x.text)||[];
  assert.deepEqual(found.map(l=>[l.state,l.word,texts(l)]),[['fail','blocking finding',['findings']],['fail','blocking finding',['findings']],['pass','passed',[]],['fail','blocked',['2 findings','no extra E2E','no blocked E2E']]]);
  assert.match(app,/blocking>0&&subs\[JS\.review\]\)\{subs\[JS\.review\]=`\$\{blocking\} blocking/);
  // With artifacts each specialist states its own output inline: findings, recommended E2E, or an E2E it asked for that
  // the Advisor cannot select, with whether the E2E dispatched for this head ran anyway.
  const out={'operability-recovery':{findings:[],recommended:[],unresolved:[{job:'common-egress-agent',text:'Run `common-egress-agent`.'}]},
    'verification-mistake-proofing':{findings:[{title:'Test asserts nothing'}],recommended:[],unresolved:[]},
    'documentation-drift':{findings:[],recommended:['network-policy'],unresolved:[]},'delivery-flow':{findings:[],recommended:[],unresolved:[]}};
  const pr={headRefOid:'h',evidence:{head:'h',dispatched:[{name:'E2E #1',workflow:'e2e.yaml',status:'completed',conclusion:'success'}]}};
  const said=make(()=>'')({id:'gate:advisor',name:'Advisor after CI',tally:{blocking:1,areas:['verification-mistake-proofing'],e2e:1}},{specialists:{outputs:out},jobs:{list:[
    {name:'Specialist / Operability and recovery',state:'success'},{name:'Specialist / Verification evidence',state:'success'},
    {name:'Specialist / Documentation drift',state:'success'},{name:'Specialist / Delivery flow',state:'success'},{name:'Require no Advisor blockers',state:'failure'}]}},pr);
  // Three slots in the same order on every lane: findings, recommended E2E, E2E it could not select (with the head's E2E).
  assert.deepEqual(said.map(l=>[l.label,l.state,l.word,texts(l)]),[
    ['Operability and recovery','warn','E2E ask unresolved',['0 findings','no extra E2E','blocked: common-egress-agent [passed]']],
    ['Verification evidence','fail','1 blocking finding',['1 finding','no extra E2E','no blocked E2E']],
    ['Documentation drift','pass','clear',['0 findings','extra E2E: network-policy','no blocked E2E']],
    ['Delivery flow','pass','clear',['0 findings','no extra E2E','no blocked E2E']],
    ['Verdict','fail','blocked',['1 finding','extra E2E: network-policy','1 blocked E2E [passed]']]]);
  assert.equal(said[0].reason,'Advisor specialist Operability and recovery: 0 findings; recommends no E2E; asked for common-egress-agent, which it cannot select, E2E on this head passed.');
  assert.deepEqual(said.map(l=>l.slots.map(x=>x.tone)),[['pass','dim','warn'],['fail','dim','dim'],['pass','info','dim'],['pass','dim','dim'],['fail','info','warn']]);
  assert.ok(said.every(l=>!l.where&&!l.whereNote),'no lane carries a where note beside its name');
  assert.doesNotMatch(app,/SLOT_LEGEND/,'each slot names what it counts, so no legend floats over another lane');
  assert.match(app,/<span class="jl-slot is-\$\{x\.k\} is-\$\{x\.tone\}">\$\{icon\(SLOT_ICON\[x\.k\]\)\}<b>\$\{esc\(x\.text\)\}<\/b>/,'what a lane found is on the lane, not in a tooltip');
  const css=await readFile(new URL('../public/styles.css',import.meta.url),'utf8');
  assert.match(app,/<small><\/small>\$\{c\.slots\?\.length\?`<span class="jl-slots"/,'the slots sit under the specialist name');
  assert.match(css,/\.jl-lane\.has-slots small\{display:none\}/,'the slots replace the chip, so nothing is added below a lane to run into the next');
  assert.doesNotMatch(css,/has-slots:not\(\.on\) \.jl-slots/,'they show from the moment the lanes open');
  assert.doesNotMatch(css,/jl-lane-says/);
  assert.match(app,/const room=cats\.some\(c=>c\.slots\?\.length\)\?370:laneRoom\(cats\),W=[^;]*frac=step===JL_STEP\?jlFrac\(station\):station\*step\/100,right=W\*\(1-frac\)-room/,'the room is measured from where the island really sits');
  assert.match(css,/\.jl-island-pill\{[^}]*width:calc\(var\(--room,210px\) \+ 66px \+ var\(--tw,300px\)\)/,'the island pill grows with the room its labels take');
  assert.match(app,/else if\(gate\?\.tally\?\.e2e>0&&!blocking&&gate\.state==='failed'\)\{subs\[JS\.review\]=`no findings · \$\{plural\(gate\.tally\.e2e,'E2E ask'\)\} unresolved`;subTones\[JS\.review\]='fail';\}/,'the station never reads passed while its gate is red');
});

test('open CodeRabbit threads show at CodeRabbit and put the trouble there; other threads stay at Review', async () => {
  const app=await readFile(new URL('../public/app.js',import.meta.url),'utf8');
  const fn=new Function(/function rabbitThreads[\s\S]*?\n}\n/.exec(app)[0]+';return rabbitThreads;')();
  const check={id:'coderabbit',name:'CodeRabbit',kind:'review-tool',state:'passed',reason:'Reviewed this head.'};
  const row={id:'findings',name:'Open inline threads',state:'failed',owner:'You',reason:'2 open inline threads (2 from bots).',tally:{rabbit:2,others:0}};
  // One CodeRabbit lane counts its open threads, and Review drops the threads lane when none are left there.
  const [own,...rest]=fn([check,row]);
  assert.equal(own.id,'coderabbit');assert.equal(own.name,'Actionable findings');assert.equal(own.state,'failed');assert.deepEqual(own.tally,{open:2});
  assert.equal(rest.length,0);
  const mixed=fn([check,{...row,tally:{rabbit:1,others:2}}]);
  assert.deepEqual(mixed.map(x=>[x.id,x.state,x.tally]),[['coderabbit','failed',{open:1}],['findings','failed',{open:2}]]);
  assert.deepEqual(fn([check,{id:'findings',state:'passed'}]).map(x=>[x.id,x.state,x.tally]),[['coderabbit','passed',{open:0}]]);
  assert.equal(fn([{...check,state:'running'},row])[0].state,'running');
  // No CodeRabbit lane is made up for a repository without CodeRabbit, and an unknown count leaves the rows as read.
  assert.deepEqual(fn([{id:'findings',state:'passed'}]),[]);
  assert.deepEqual(fn([check,{...row,tally:null}]),[check,{...row,tally:null}]);
  const {readinessStation}=await import('../public/pr-status.js');
  assert.equal(readinessStation({id:'coderabbit'}),'rabbit');
  assert.match(app,/gate==='findings'&&journeyTrouble\(pr\)==='rabbit'\?JS\.rabbit/);
  // Push with a pre-push hooks lane that has no record, and CI with jobs skipped by design, are green once the rest passed.
  const src=['laneAside','laneTone'].map(n=>new RegExp(`const ${n}=[\\s\\S]*?\\};\\n`).exec(app)[0]).join('');
  const laneTone=new Function(src+'return laneTone;')();
  assert.equal(laneTone([{state:'pass'},{gate:true,state:'skip',word:'no record'}]),'pass');
  assert.equal(laneTone([{state:'pass'},{state:'skip'}]),'pass');
  assert.equal(laneTone([{gate:true,state:'skip',word:'no record'}]),'warn');
  assert.equal(laneTone([{state:'pass'},{gate:true,state:'skip',word:'not run yet'}]),'pass','every lane that ran passed');
  assert.equal(laneTone([{state:'pass'},{state:'fail'}]),'fail');
  const {journeyTrouble}=await import('../public/pr-status.js');
  const pr={headRefOid:'h',statusCheckRollup:[],readiness:{head:'h',state:'blocked',gate:'findings',rows:[{id:'findings',state:'failed',tally:{rabbit:1,others:0}}]}};
  assert.equal(journeyTrouble(pr),'rabbit');
  assert.equal(journeyTrouble({...pr,readiness:{...pr.readiness,rows:[{id:'findings',state:'failed',tally:{rabbit:1,others:1}}]}}),'queue','threads from people sit at Approval, not at the Advisor');
});

test('a failed review gate after CI is captioned by its findings, not as a failing GitHub check',async()=>{
 const app=await readFile(new URL('../public/app.js',import.meta.url),'utf8');
 assert.match(app,/own\.failed\?`\$\{plural\(own\.failed,'GitHub check'\)\} failing`:checks\.failed\?gateCaption\(pr\)/);
 assert.match(app,/const gateCaption=pr=>/);
});

test('closing a station\'s lanes restores the caption the frame gave it',async()=>{
 const app=await readFile(new URL('../public/app.js',import.meta.url),'utf8');
 assert.match(app,/prev:islandPrev\(root,station,cats,t\)/);
 assert.match(app,/return \{text:own\|\|laneCaption\(cats\),where:true,cls\}/);
});

test('the status line counts failing checks without the review gate, which the next step already names',async()=>{
 const app=await readFile(new URL('../public/app.js',import.meta.url),'utf8');
 assert.match(app,/const ci=prSignals\(pr\)\.ci,failed=ci\.failed-\(ci\.gates\?\.failed\|\|0\);/);
});

test('a failed Advisor alone puts the trouble at the PR Advisor, a failing check still at CI',async()=>{
 const {journeyTrouble}=await import('../public/pr-status.js');
 const pr={state:'OPEN',headRefOid:'h',statusCheckRollup:[{__typename:'CheckRun',name:'unit',status:'COMPLETED',conclusion:'SUCCESS'}],evidence:{head:'h',linked:[{name:'Advisor after CI PR #1 head h',status:'completed',conclusion:'failure'}]}};
 assert.equal(journeyTrouble(pr),'review');
 pr.statusCheckRollup.push({__typename:'CheckRun',name:'lint',status:'COMPLETED',conclusion:'FAILURE'});
 assert.equal(journeyTrouble(pr),'ci');
});

test('the readiness matrix is a flow of stations in the order they happen, with no draft columns',async()=>{
  const app=await (await import('node:fs/promises')).readFile(new URL('../public/app.js',import.meta.url),'utf8');
  assert.match(app,/const MATRIX_STATIONS=\(\)=>\[JS\.local,JS\.commit,JS\.push,JS\.ci,JS\.images,JS\.review,JS\.ready,JS\.rabbit,JS\.e2e,JS\.queue\];/);
  assert.doesNotMatch(app,/<th>Draft exit<\/th>|<th>After promotion<\/th>/);
  assert.match(app,/\$\{readinessFlow\(grouped\)\}/);
  assert.match(app,/\['green','skipped'\]\.includes\(tone\)\?`<details class="rflow-fold"/,'passed and skipped steps fold to one line');
});

test('a round ends passed or failed, and the open fix the Goal waits on is the next step beside it',async()=>{
  const app=await (await import('node:fs/promises')).readFile(new URL('../public/app.js',import.meta.url),'utf8');
  assert.doesNotMatch(app,/'Handed back'/);
  assert.doesNotMatch(app,/`Waiting on \$\{end\.dependsOn/,'waiting is not a round result');
  assert.match(app,/if\(PASSED_END\.has\(end\.kind\)\)return \['pass','Passed'\];/);
  assert.match(app,/return \['fail','Failed'\];/);
  assert.match(app,/:deps\?`Waiting for \$\{deps\} to land`/);
  assert.match(app,/href="https:\/\/github\.com\/\$\{esc\(ref\.repo\)\}\/pull\/\$\{esc\(ref\.number\)\}"/,'the row links the fix');
  assert.equal((app.match(/goalEndBox\(run\.goal\.end\)/g)||[]).length,2,'timeline and row use the same words');
});

test('while a Goal round repairs without pushing, the matrix shows only that round and nothing judged on the old head',async()=>{
  const app=await (await import('node:fs/promises')).readFile(new URL('../public/app.js',import.meta.url),'utf8');
  assert.match(app,/if\(!run\|\|run\.goal\.state!=='working'\)return null;\n const r=run\.goal\.rounds\?\.at\(-1\);if\(r\?\.head&&r\.head!==pr\.headRefOid\)return null;/,'a round that pushed shows the new head');
  assert.match(app,/\{\.\.\.r,state:'not-run',reason:'Runs after the repair is pushed\.',members:null,url:'',at:''\}/);
  assert.match(app,/<strong>Repair in progress<\/strong>/);
});

test('the timeline records its last round box only after the helpers that box reads exist',async()=>{
  const app=await (await import('node:fs/promises')).readFile(new URL('../public/app.js',import.meta.url),'utf8');
  const helper=app.indexOf("const ciTone=l=>({SUCCESS:'pass'"),record=app.indexOf('if(!pr.issue&&rows.at(-1)?.round)tlHeads.set(');
  assert.ok(helper>0&&record>helper,'a running round reads head(), so recording earlier throws and hides the timeline');
  assert.match(app,/headLap\(pr,lapsFor\(pr\)\)/,'rounds on a head pushed before the window still draw');
});

test('each project shows only the stations its PRs pass through',async()=>{
  const app=await (await import('node:fs/promises')).readFile(new URL('../public/app.js',import.meta.url),'utf8');
  assert.match(app,/\['review',JS\.review\],\['rabbit',JS\.rabbit\],\['images',JS\.images\],\['e2e',JS\.e2e\]/);
  assert.match(app,/stationApplies\(pr,name,\{project:p,rows:readyRows\(pr\)\}\)/);
  assert.match(app,/jlHidden=new Set\(\[JS\.ready,\.\.\.\(isLive\?\[\.\.\.stationsUnused\(compact\?project:/,'the single-PR journey too, not only the compact one');
  assert.match(app,/entry\?\.frame.unused/,'the selected PR cannot inherit another PR station');
  assert.match(app,/const g=ids\.filter\(i=>!jlHidden\.has\(i\)\);return g\.length<2\?'':`<i class="jl-par"/,'no run-together frame around one station');
  assert.match(app,/TL_ROWS\.filter\(\(\[i,k\]\)=>k!=='ready'&&\(k==='agent'\|\|!jlHidden\.has\(i\)\)\)/,'the timeline key lists only shown stations');
});

test('a CI approval wait says once who acts, without the next step and the last run repeating it',async()=>{
  const app=await (await import('node:fs/promises')).readFile(new URL('../public/app.js',import.meta.url),'utf8');
  assert.match(app,/caption:`CI is waiting for a maintainer to approve the workflow runs\.\$\{n\.owner==='You'\?` Next: \$\{n\.label\}\.`:''\}`,detail:since,/);
  assert.doesNotMatch(app,/blocked:'handed back'/);
});

test('a round that outwaited a maintainer gate is not failed, a run that never started its agent is not a failed repair, and long idle folds in Rounds',async()=>{
  const app=await (await import('node:fs/promises')).readFile(new URL('../public/app.js',import.meta.url),'utf8');
  const box=new Function(`${app.slice(app.indexOf('const PASSED_END='),app.indexOf('const STOP_OWNER='))};return goalEndBox;`)();
  assert.deepEqual(box({kind:'blocked',reason:'Waiting for tide on d33108c for more than 3 hours.'}),['wait','Wait timed out']);
  assert.deepEqual(box({kind:'blocked',reason:'The agent session cannot be resumed.'}),['fail','Failed']);
  assert.match(app,/const none=!s\.wait&&!s\.r\.agentStartedAt&&s\.r\.status!=='running'&&s\.r\.issueTask!=='implement';/);
  assert.match(app,/tone=s\.wait\?'wait':none\?'warn':/);
  assert.match(app,/TL_IDLE_FOLD=30\*6e4/);
  assert.match(app,/const fold=\(r,t\)=>t-r\.idle\.reduce/);
  assert.match(app,/jl-rg-idle\$\{b-a>TL_IDLE_FOLD\?' folded':''\}/);
});

test('each round header reads Repair Round, what the repair fixed, and its status with each failure count and its change',async()=>{
  const app=await (await import('node:fs/promises')).readFile(new URL('../public/app.js',import.meta.url),'utf8');
  assert.match(app,/\$\{roundHead\(r,end\)\}<\/div>`/);
  assert.match(app,/`Repair Round: \$\{r\.round\.no\}\$\{r\.round\.cont\?', continued':''\}`/);
  assert.match(app,/\$\{r\.round\.cont\?'Checks':'Repair'\}: \$\{esc\(repair\|\|'no failures to fix'\)\}/);
  assert.match(app,/Status: <em class="end-\$\{st\[0\]\}">/);
  assert.match(app,/const change=f=>\{const was=f\.n-f\.d;return !f\.d\?'':was\?`\$\{f\.d>0\?'▲':'▼'\}\$\{Math\.round\(Math\.abs\(f\.d\)\/was\*100\)\}%`:'new';\};/,'the change is a percentage of the round before');
  assert.match(app,/const n=k==='rabbit'\?\(l\?\.stations\?\.rabbit==='partial'\?0:l\?\.findings\):k==='e2e'\?l\?\.e2e\?\.failed:k==='advisor'\?failed:l\?\.fails\?\.\[k\];/);
  assert.match(app,/!\/\^\\s\*\(\?:#\|\\\|\|\[-\*\] \|```\|Queue:\|Observed:\)\//);
  assert.match(app,/own=ps\.filter\(p=>!\/\^\(\?:Waiting for\|Warp Speed \|Checkout ready\)\//);
});

test('the PR author\'s own replies are not review comments a round is fixing',async()=>{
  const app=await (await import('node:fs/promises')).readFile(new URL('../public/app.js',import.meta.url),'utf8');
  assert.match(app,/const self=String\(pr\.author\?\.login\|\|''\)\.toLowerCase\(\),rv=\(pr\.reviews\|\|\[\]\)\.filter\([^\n]*String\(v\.author\?\.login\|\|''\)\.toLowerCase\(\)!==self;\}\);/);
});

test('a push 15 minutes or more after the last opens its own round, and an agent stretch is cut at each round it crosses',async()=>{
  const app=await (await import('node:fs/promises')).readFile(new URL('../public/app.js',import.meta.url),'utf8');
  assert.match(app,/return pr\.issue\?base:\[\.\.\.base,\.\.\.pushRounds\(pr,base\)\]\.sort\(\(p,q\)=>p\.a-q\.a\);/);
  assert.match(app,/const PUSH_ROUND_GAP=15\*6e4;/);
  assert.match(app,/out\.push\(\{a:Math\.min\(ends\.length\?Math\.max\(\.\.\.ends\):prev\.t\+6e4,cur\.t-6e4\),run:owner\.run,n:owner\.n,inferred:true\}\);/,'from when the checks on the push before it finished');
  assert.match(app,/const cuts=rows\.slice\(1\)\.map\(r=>r\.from\),pieces=agent\.flatMap/);
});

test('a round header lists the stations that passed and the ones still running, not only the failures',async()=>{
  const app=await (await import('node:fs/promises')).readFile(new URL('../public/app.js',import.meta.url),'utf8');
  assert.match(app,/<span class="ok">Passed: \$\{esc\(clear\.passed\.join\(', '\)\)\}<\/span>/);
  assert.match(app,/<span class="run">Running: \$\{esc\(clear\.running\.join\(', '\)\)\}<\/span>/);
  assert.match(app,/\|The agent is paused\)\|\\\(restored from the agent log\\\)/,'a restored pause marker is never shown as the repair');
});

test('a round is counted once however often the local review sends its fix back, and its header says what its prompt asked to fix',async()=>{
  const app=await (await import('node:fs/promises')).readFile(new URL('../public/app.js',import.meta.url),'utf8');
  assert.match(app,/filter\(\(\[t\],i,a\)=>Number\.isFinite\(t\)&&\(!i\|\|a\[i\]\[1\]!==a\[i-1\]\[1\]\)\)/);
  assert.match(app,/fixed=r\.round\?roundAsked\(r\)\|\|roundFixed\(r\):''/);
  assert.match(app,/return `<strong>\$\{r\.round\?`Repair Round: \$\{r\.round\.no\}\$\{r\.round\.cont\?', continued':''\}`:esc\(roundName\(r\)\)\}<\/strong>/,'a round is a repair round, with no Goal turn count');
});

test('a review gate job that starts after its verdict, such as posting its link, does not fail the gate\'s setup',async()=>{
  const app=await (await import('node:fs/promises')).readFile(new URL('../public/app.js',import.meta.url),'utf8');
  assert.match(app,/const setup=list\.filter\(j=>!SPECIALIST\.test\(j\.name\)&&!VERDICT\.test\(j\.name\)&&!after\(j\)\)/);
  assert.match(app,/after=j=>ruled\?\.completedAt&&Date\.parse\(j\.startedAt\)>=Date\.parse\(ruled\.completedAt\)/);
});
