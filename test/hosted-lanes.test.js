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

test('the PR Advisor station shows one lane per job its run created, with how each ended', async () => {
  const app=await readFile(new URL('../public/app.js',import.meta.url),'utf8');
  const src=['const plural=','const plainLane=','const JOB_STATE='].map(s=>app.slice(app.indexOf(s)).split('\n')[0]).join('\n')+'\n'+/const blockedBy=[\s\S]*?\nfunction gateJobLanes[\s\S]*?\n}\n/.exec(app)[0];
  const lanes=new Function('clockMins',src+';return gateJobLanes;')(ms=>`${Math.round(ms/6e4)}m`)({id:'gate:advisor',name:'Advisor after CI'},{jobs:{list:[
    {name:'Specialist / Security',state:'success',startedAt:'2026-10-13T20:00:00Z',completedAt:'2026-10-13T20:04:00Z'},
    {name:'Specialist / Delivery',state:'failure'},{name:'Publish report',state:'skipped'},{name:'Require no Advisor blockers',state:'in_progress'}]}});
  assert.deepEqual(lanes.map(l=>[l.label,l.state,l.word]),[['Specialist / Security','pass','passed'],['Specialist / Delivery','fail','failure'],['Publish report','skip','skipped'],['Require no Advisor blockers','run','running']]);
  // A specialist that finished but reported a blocking area shows the finding, matched by the area's first word.
  const found=new Function('clockMins',src+';return gateJobLanes;')(()=>'')({id:'gate:advisor',name:'Advisor after CI',tally:{blocking:2,areas:['operability-recovery','verification-mistake-proofing']}},{jobs:{list:[
    {name:'Specialist / Operability and recovery',state:'success'},{name:'Specialist / Verification evidence',state:'success'},
    {name:'Specialist / Documentation drift',state:'success'},{name:'Require no Advisor blockers',state:'failure'}]}});
  assert.deepEqual(found.map(l=>[l.state,l.word]),[['fail','blocking finding'],['fail','blocking finding'],['pass','passed'],['fail','failure']]);
  assert.match(app,/blocking>0&&subs\[JS\.review\]\)\{subs\[JS\.review\]=`\$\{blocking\} blocking/);
  // No code findings, only unresolved E2E: the specialists that left it and the blocker job read as failed, as the gate is red.
  const asked=new Function('clockMins',src+';return gateJobLanes;')(()=>'')({id:'gate:advisor',name:'Advisor after CI',tally:{blocking:0,areas:[],e2e:2}},{blockers:{count:0,e2e:{count:2,areas:['operability-recovery','verification-mistake-proofing']}},jobs:{list:[
    {name:'Specialist / Operability and recovery',state:'success'},{name:'Specialist / Verification evidence',state:'success'},
    {name:'Specialist / Documentation drift',state:'success'},{name:'Require no Advisor blockers',state:'failure'}]}});
  assert.deepEqual(asked.map(l=>[l.state,l.word]),[['fail','E2E unresolved'],['fail','E2E unresolved'],['pass','passed'],['fail','no findings · 2 E2E areas unresolved']]);
  assert.match(asked[3].reason,/found no code problems.*the Goal dispatches that E2E, then reruns Advisor on this head/);
  assert.match(app,/else if\(gate\?\.tally\?\.e2e>0&&!blocking&&gate\.state==='failed'\)\{subs\[JS\.review\]=`\$\{plural\(gate\.tally\.e2e,'E2E area'\)\} unresolved`;subTones\[JS\.review\]='fail';\}/,'the station never reads passed while its gate is red');
  // The orb stops at the Advisor only on findings; E2E recommendations alone move it on to what runs next.
  assert.match(app,/if\(gate\?\.state==='failed'\)return \{\.\.\.base,\.\.\.lap,station:JS\.review,status:`\$\{JOURNEY_STATIONS\[JS\.review\]\[1\]\} failed`,tone:'ruby'/);
  const chipSrc=/function chipStatus\(f\)\{[\s\S]*?\n\}\n/.exec(app)[0];
  const earlierSrc=/const e2eFailedEarlier=[^\n]*\n/.exec(app)[0];
  const chip=new Function('JS','JOURNEY_STATIONS',earlierSrc+chipSrc+'return chipStatus;')({ci:4,images:5,review:6,ready:7,e2e:9},Object.assign([],{4:['','CI'],5:['','Images'],6:['','PR Advisor'],7:['','Exit draft'],9:['','E2E']}));
  const run=[{state:'pass'},{state:'run'}];
  assert.equal(chip({station:5,tone:'ruby',subTones:{5:'fail'},islands:{5:[{state:'fail'}],7:[{state:'run'}]},status:'x'}),'Images failed','leaving draft is a step, never a running check');
  assert.equal(chip({station:4,tone:'ruby',subTones:{5:'fail'},islands:{4:run,5:[{state:'fail'}],6:run},status:'Investigate CI failures'}),'Images failed · CI, PR Advisor running','a failure names every station still running beside it');
  assert.equal(chip({station:4,tone:'ruby',subTones:{4:'fail'},islands:{6:[{state:'run',stale:true}]},status:'x'}),'CI failed','a stale lane is not running');
  const oldE2E=[{id:'dispatch-a',state:'stale',stale:true,lastState:'failed'}];
  assert.equal(chip({station:9,tone:'ruby',subTones:{9:'fail'},islands:{4:run,5:run,9:oldE2E},status:'x'}),'CI, Images running','the chip reports this head, not an E2E failure on an earlier head');
  assert.equal(chip({station:9,tone:'ruby',subTones:{9:'fail'},islands:{4:run,9:oldE2E},status:'x'}),'CI running');
  assert.equal(chip({station:9,tone:'ruby',idle:true,subTones:{9:'fail'},islands:{9:oldE2E},status:'x'}),'E2E waiting','E2E not yet rerun on this head waits');
  assert.equal(chip({station:4,tone:'amethyst',islands:{4:run,6:run},status:'x'}),'CI, PR Advisor running');
  assert.equal(chip({station:4,tone:'ruby',status:'Investigate CI failures'}),'CI failed');
  assert.equal(chip({station:6,tone:'ruby',status:'Goal to E2E'}),'PR Advisor failed');
  assert.equal(chip({station:4,tone:'amethyst',idle:false,status:'waiting on GitHub'}),'CI running');
  assert.equal(chip({station:4,tone:'amethyst',idle:true,subTones:{4:'pass'},status:'draft · mark ready'}),'CI passed');
  assert.equal(chip({station:10,tone:'emerald',status:'landed'}),'landed');
  assert.equal(chip({station:4,tone:'ruby',subTones:{4:'fail'},roundBox:{no:10,text:'Running'},status:'x'}),'R10 Running','a PR with rounds shows its latest round box');
  assert.equal(chip({station:2,roundBox:{no:7,text:'CI failed'},status:'x'}),'R7 CI failed');
  assert.match(app,/if\(!pr\.issue&&rows\.at\(-1\)\?\.round\)tlHeads\.set\(pr\.id,\{no:rows\.at\(-1\)\.round\.no,/,'the timeline records the box the chip repeats');
  assert.match(app,/\$\{round\|\|`<div class="pr-signals">/,'a PR row with rounds shows only its round cells');
  assert.match(app,/<small>\$\{live\?'Time in round':'Round took'\}<\/small><span>\$\{esc\(duration\(last\.a,live\?null:run\.finishedAt\|\|run\.updatedAt\)\)\}<\/span>/,'the row shows time in the latest round');
  assert.match(app,/data-do="followLive" data-id="\$\{esc\(pr\.id\)\}">\$\{icon\('activity'\)\}PR journey<\/button>\$\{readinessLink\(pr\)\}/,'journey link, then the readiness matrix on the right');
  assert.match(app,/title="Readiness matrix for this head">\$\{icon\('layers'\)\}Readiness<\/button>`;/,'the readiness link carries no verdict that could contradict the round');
  assert.match(app,/\$\{pr\.state==='OPEN'&&!round\?readinessChip\(pr\):''\}/,'readiness is not repeated under the title');
  assert.match(app,/class="link-button round-chip" data-do="followLive" data-id="\$\{esc\(pr\.id\)\}"/,'the round box opens that PR in Live');
  assert.equal(lanes[0].mins,'4m');assert.equal(lanes[0].where,'GitHub Actions');assert.equal(lanes[1].where,undefined);
  assert.equal(lanes[0].icon,'sparkles');assert.equal(lanes[2].icon,'check');
  assert.match(app,/gateLanes\(pr,JS\.review,\{jobs:false\}\)/,'the Review tab keeps one lane per gate');
  const ev=await readFile(new URL('../lib/ci-evidence.js',import.meta.url),'utf8');
  assert.match(ev,/w\.status!=='completed'\|\|\['failure','success'\]\.includes\(w\.conclusion\)\?gateDetail/,'a running gate lists its jobs too');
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
  assert.match(app,/r\.id==='coderabbit'\?JS\.rabbit/);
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
  assert.match(app,/const next=deps\?`Next round when \$\{deps\} lands`/);
  assert.match(app,/href="https:\/\/github\.com\/\$\{esc\(pr\.repo\)\}\/pull\/\$\{esc\(n\)\}"/,'the row links the fix');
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
  assert.match(app,/if\(!has\(r=>IMAGE_ROWS\.includes\(r\.id\)\)\)out\.add\(JS\.images\);/);
  assert.match(app,/if\(!has\(r=>r\.id==='dispatch'\|\|r\.id==='checks:e2e'\)\)out\.add\(JS\.e2e\);/);
  assert.match(app,/jlHidden=new Set\(\[JS\.ready,\.\.\.\(isLive\?stationsUnused\(compact\?project:project\|\|\(entry&&!entry\.issue\?projectOf\(entry\.pr\):null\)\):\[\]\)\]\);/,'the single-PR journey too, not only the compact one');
  assert.match(app,/\$\{parShown\(\)\.length<2\?'':`<i class="jl-par"/,'no run-together frame around one station');
  assert.match(app,/TL_ROWS\.filter\(\(\[i,k\]\)=>k!=='ready'&&\(k==='agent'\|\|!jlHidden\.has\(i\)\)\)/,'the timeline key lists only shown stations');
});

test('a CI approval wait says once who acts, without the next step and the last run repeating it',async()=>{
  const app=await (await import('node:fs/promises')).readFile(new URL('../public/app.js',import.meta.url),'utf8');
  assert.match(app,/caption:`CI is waiting for a maintainer to approve the workflow runs\.\$\{n\.owner==='You'\?` Next: \$\{n\.label\}\.`:''\}`,detail:since,/);
  assert.doesNotMatch(app,/blocked:'handed back'/);
});
