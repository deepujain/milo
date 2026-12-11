// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
import {parseShortlist} from '../lib/issue-shortlist.js';
import {commandSpec,commandPrompt} from '../lib/commands.js';
const projects=[{id:'p',name:'Project',repo:'owner/repo'}];
const issue={url:'https://github.com/owner/repo/issues/1',title:'Fix bug',status:'blocked',reason:'Already claimed'};
const block=issues=>'```warpspeed-issues\n'+JSON.stringify({summary:'No ready issues',issues})+'\n```';
test('triage reads no source outside GitHub, so Warp Speed adds no gap for one',()=>{
 const p=commandPrompt(commandSpec({command:'status',target:'p',issueTask:'discover'},projects),'/lib');
 assert.doesNotMatch(p,/outside GitHub|Slack tool|chat channel|"sources":/);
 assert.doesNotMatch(readFileSync(new URL('../server.js',import.meta.url),'utf8'),/requirePrioritySource/);
});
test('shortlist preserves blockers and rejects PR or other repository links',()=>{
 assert.equal(parseShortlist(block([issue]),'owner/repo').issues[0].status,'blocked');
 for(const url of ['https://github.com/owner/repo/pull/1','https://github.com/other/repo/issues/1','javascript:alert(1)','not a url'])assert.deepEqual(parseShortlist(block([{...issue,url},{...issue,url:'https://github.com/owner/repo/issues/9'}]),'owner/repo').issues.map(i=>i.number),[9],'a bad entry is dropped; the rest of the triage stands');
 assert.deepEqual(parseShortlist(block([{...issue,url:'https://github.com/New/Name/issues/4'}]),['owner/repo','new/name']).issues.map(i=>i.number),[4],'issues under the name GitHub redirects a renamed repository to count');
 assert.deepEqual(parseShortlist(block([{...issue,status:'maybe'}]),'owner/repo').issues,[]);
 assert.equal(parseShortlist('No report','owner/repo'),null);
});
test('discovery and assessment are read-only; implementation is restricted to selected issues',()=>{
 const discover=commandSpec({command:'status',target:'p',issueTask:'discover',publish:true},projects);
 assert.equal(discover.readOnly,true);assert.equal(discover.publish,false);assert.match(commandPrompt(discover,'/root'),/Do not implement anything/);
 const implement=commandSpec({command:'launch',target:'p',issueTask:'implement',issueUrls:[issue.url]},projects);
 assert.match(commandPrompt(implement,'/root'),/Only these selected issues/);assert.match(commandPrompt(implement,'/root'),/Local implementation only/);
 assert.match(commandPrompt(implement,'/root'),/A missing development environment is not a reason to stop either: set up the one the repository documents inside the worktree[\s\S]*the user has answered yes for Warp Speed runs\. Never install globally\./);
 assert.doesNotMatch(commandPrompt(discover,'/root'),/A missing development environment/,'triage stays read-only');
 assert.throws(()=>commandSpec({command:'launch',target:'p',issueTask:'implement',issueUrls:[]},projects),/Select issues/);
 assert.throws(()=>commandSpec({command:'launch',target:'p',issueTask:'implement',issueUrls:['https://github.com/other/repo/issues/1']},projects),/this project/);
});
test('a publishing Launch carries the Goal from its first prompt',()=>{
 const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
 assert.match(server,/if\(spec\.issueTask==='implement'&&spec\.publish\)prompt\+=LAUNCH_GOAL;/);
});
test('the Launch goal names every station and the one batched push, and leaves E2E to Warp Speed',async()=>{
 const {LAUNCH_GOAL}=await import('../lib/goal.js');
 assert.match(LAUNCH_GOAL,/THE GOAL: fix the issue/);assert.match(LAUNCH_GOAL,/one repair, one commit and one push/);
 assert.match(LAUNCH_GOAL,/carries that PR on as a Goal in this conversation/);assert.match(LAUNCH_GOAL,/do not dispatch E2E/);
});
test('runs that write PR text use the explain and humanizer skills; read-only runs do not',()=>{
 const implement=commandPrompt(commandSpec({command:'launch',target:'p',issueTask:'implement',issueUrls:[issue.url],publish:true},projects),'/root');
 assert.match(implement,/explain-product-impact skill at \/root\/library\/skills\/explain-product-impact\/SKILL\.md/);
 assert.match(implement,/humanizer skill at \/root\/library\/skills\/humanizer\/SKILL\.md/);
 assert.match(commandPrompt(commandSpec({command:'repair',target:'p',publish:true},projects),'/root'),/humanizer skill/);
 assert.doesNotMatch(commandPrompt(commandSpec({command:'repair',target:'p'},projects),'/root'),/humanizer skill/);
 assert.doesNotMatch(commandPrompt(commandSpec({command:'status',target:'p',issueTask:'discover'},projects),'/root'),/humanizer skill/);
 assert.match(readFileSync('library/skills/humanizer/SKILL.md','utf8'),/^---\nname: humanizer\n/);
});
test('a user-picked issue counts as the user\'s own claim but waives no gate',()=>{
 const implement=commandSpec({command:'launch',target:'p',issueTask:'implement',issueUrls:[issue.url]},projects);
 const prompt=commandPrompt(implement,'/root',{author:'me'});
 assert.match(prompt,/assigned to me is the user's own claimed work/);assert.match(prompt,/does not waive any hard gate/);
 assert.doesNotMatch(commandPrompt(implement,'/root'),/own claimed work/);
});
test('a verified maintainer settles decisions and prerequisite PRs but never review or merge gates',()=>{
 const publish=commandSpec({command:'launch',target:'p',issueTask:'implement',issueUrls:[issue.url],publish:true},projects);
 const prompt=commandPrompt(publish,'/root',{author:'me',maintainer:'maintain'});
 assert.match(prompt,/MAINTAINER DIRECTION: the user \(@me\) holds maintain permission/);
 assert.match(prompt,/write the record \(Decision, Reason, Placement and Validation plan[^)]*\) in your report and in the PR description/);assert.match(prompt,/Keep that write-up out of issue and PR comments\./);assert.match(prompt,/approval command posted on the PR[\s\S]*@me authorizes it for this run's own PRs[\s\S]*post exactly the command the repository documents as its own comment on the PR, read back that the gate accepted it, then push and continue/);assert.doesNotMatch(prompt,/post one issue comment/);assert.match(prompt,/its own branch and PR/);
 assert.match(prompt,/never authorizes approving your own PRs as a code review, merging, skipping required human review or CI \(an approval command a gate defines for itself is how that gate passes, not a skip\)/);
 assert.doesNotMatch(commandPrompt(publish,'/root',{author:'me'}),/MAINTAINER/);
 const local=commandPrompt(commandSpec({command:'launch',target:'p',issueTask:'implement',issueUrls:[issue.url]},projects),'/root',{author:'me',maintainer:'admin'});
 assert.match(local,/write the record [^.]*in your report, then proceed/);assert.doesNotMatch(local,/post one issue comment/);
 const research=commandPrompt(commandSpec({command:'status',target:'p',issueTask:'assess',issueUrls:[issue.url]},projects),'/root',{author:'me',maintainer:'maintain'});
 assert.match(research,/only needs a maintainer decision or record is not a blocker/);assert.match(research,/already fixed on main still blocks/);
 const triage=commandPrompt(commandSpec({command:'status',target:'p',issueTask:'discover'},projects),'/root',{author:'me',maintainer:'maintain'});
 assert.match(triage,/MAINTAINER TRIAGE/);assert.doesNotMatch(triage,/MAINTAINER DIRECTION/,'triage never gets write direction');
});
test('a checked issue blocked before implementation is a result, not an access failure',()=>{
 const text='```warpspeed-issues\n'+JSON.stringify({error:null,summary:'Checked selected issue #1; blocked before implementation.',issues:[issue]})+'\n```';
 assert.equal(parseShortlist(text,'owner/repo').error,null);
 assert.match(parseShortlist('```warpspeed-issues\n'+JSON.stringify({summary:'Blocked before screening: token is invalid',issues:[]})+'\n```','owner/repo').error,/token is invalid/);
});
test('research pauses read-only with a brief that a later Launch must re-verify',()=>{
 const assess=commandSpec({command:'status',target:'p',issueTask:'assess',issueUrls:[issue.url]},projects);
 assert.equal(assess.readOnly,true);
 const prompt=commandPrompt(assess,'/root',{author:'me'});
 assert.match(prompt,/research station of a Launch the user will approve/);assert.match(prompt,/"brief":\{"explain"/);assert.match(prompt,/no file edits/);
 assert.match(prompt,/"gates":\{"ownership":"pass\|fail\|unsure"/,'research reports the same gates as triage');assert.match(prompt,/all eight issue-triage gates in gates/);
 assert.match(prompt,/reason starts with one sentence that names the failed gate's evidence/);assert.doesNotMatch(prompt,/"lane":/,'lanes are triage only');
 const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8'),fn=/function blockedWhy\(i,repo\)\{[\s\S]*?\n\}\n/.exec(app)[0];
 const why=new Function('failedGate',fn+'return blockedWhy;')(i=>i.gates?.competing==='fail'?'Competing PR':'');
 assert.deepEqual(why({reason:`Competing work: open main PR #12603, head ${'651cdd30b9b0a08c95cc9bdbedf2fd18bc374781'}, implements it. A separate implementation would duplicate that work.`},'o/r'),{gate:'Competing work',why:'Open main PR #12603, head 651cdd3, implements it.'},'an old run without gates is named by its reason\'s label');
 assert.equal(why({gates:{competing:'fail'},reason:'PR #9 already does it. More detail.'},'o/r').gate,'Competing PR');
 assert.match(app,/`Research blocked\$\{gate\?` · \$\{gate\}`:''\}`/);assert.match(app,/gated=discover\|\|run\.issueTask==='assess'/,'research rows show the Checks column');
 assert.doesNotMatch(commandPrompt(commandSpec({command:'status',target:'p',issueTask:'discover'},projects),'/root'),/"brief"/);
 const brief={explain:'Admin scope is granted without approval.',checklist:['Reproduce on main','Add a failing test'],questions:['Contain in NemoClaw or wait for OpenClaw?']};
 const parsed=parseShortlist('```warpspeed-issues\n'+JSON.stringify({summary:'s',issues:[{...issue,brief}]})+'\n```','owner/repo').issues[0];
 assert.deepEqual(parsed.brief,brief);
 assert.equal(parseShortlist(block([issue]),'owner/repo').issues[0].brief,undefined);
 const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
 assert.match(server,/r\.issueTask==='assess'&&r\.status==='completed'&&r\.scope\?\.\[0\]===spec\.scope\[0\]\?\.repo/,'only a finished research run in this project can be the plan');
 assert.match(server,/It is evidence, not authority: re-verify each fact and gate/);
});
test('self-assignment refuses issues someone else holds and, once the PR lands, verifies GitHub applied it',()=>{
 const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
 assert.match(server,/already assigned to \$\{issue\.assignees\.join/);
 assert.match(server,/const after=await liveIssue\(x\.repo,x\.number\);\n\s*event\('comment',after\.mine\?/);
 assert.match(server,/if\(raw\.pr\)throw/,'pull requests are not issues');
});

test('access failures are errors rather than successful empty shortlists',()=>{
 const result=parseShortlist('```warpspeed-issues\n'+JSON.stringify({error:'GitHub unavailable',summary:'Could not screen',issues:[]})+'\n```','owner/repo');assert.equal(result.error,'GitHub unavailable');
 const legacy=parseShortlist('```warpspeed-issues\n'+JSON.stringify({summary:'Blocked before issue screening: token is invalid',issues:[]})+'\n```','owner/repo');assert.match(legacy.error,/token is invalid/);
 assert.equal(parseShortlist(block([]),'owner/repo').error,null);
});

test('triage screens the adapter priority lanes first and shows each issue lane',async()=>{
 const spec=commandSpec({command:'status',target:'p',issueTask:'discover'},projects);
 const prompt=commandPrompt(spec,'/root',{});
 assert.match(prompt,/Screen the issues in the adapter's priority lanes first, in lane order, applying every gate; give each issue the lane it came from\./);
 assert.match(prompt,/"lane":"priority lane it came from, or omit"/);
 const {poolPrompt}=await import('../lib/issue-pool.js');
 assert.match(poolPrompt({listed:3,assigned:0,candidates:[]}),/except that the issues in the project adapter's priority lanes are screened first/);
 const parsed=parseShortlist(block([{...issue,status:'ready',lane:' Test blocker '},{...issue,url:'https://github.com/owner/repo/issues/2'}]),'owner/repo');
 assert.equal(parsed.issues[0].lane,'Test blocker');assert.equal('lane' in parsed.issues[1],false);
 const {triageFrames}=await import('../public/review-journey.js');
 const run={status:'completed',issueShortlist:{summary:'40 open issues listed',issues:[{...parsed.issues[0]},{...parsed.issues[0],number:3,lane:'Release blocker'},{...parsed.issues[0],number:4},{...parsed.issues[0],number:5,lane:'QA bug'},{...parsed.issues[0],number:6,lane:'QA bug'}]}};
 assert.match(triageFrames(run)[0][2],/^Screened first: 2 test blockers, 1 release blocker, 2 QA bugs\./);
 const adapter=readFileSync(new URL('../library/projects/nemoclaw/SKILL.md',import.meta.url),'utf8').replace(/\s+/g,' ');
 assert.match(adapter,/QA blockers are the highest priority\.\*\* QA marks them on GitHub with labels: `QA Test Blocker`[\s\S]*?then `Recommended Blocker`[\s\S]*?then `NV QA`/);
 assert.match(adapter,/The labels are the only QA source: do not read Slack or the bug tracker for it\./);
 assert.doesNotMatch(adapter,/situation-room|C0ALN454EH4|go\/no-go/);
});

test('a branch project triage, such as v1, ranks by its own branch rules; saved Slack QA gaps are dropped',async()=>{
 const {dropStaleSourceGaps}=await import('../lib/issue-shortlist.js');
 const p={id:'v',repo:'NVIDIA/NemoClaw',branch:'v1',branchOf:'m'},t=commandPrompt({issueTask:'discover',scope:[p]},'/r');
 assert.match(t,/v1 branch project: rank by the adapter's rules for this branch and its issue label\./);assert.doesNotMatch(t,/priority lanes first/);
 const gap=w=>({what:w,reason:'r',fix:'f'}),state={runs:[{projectIds:['v'],issueShortlist:{accessGaps:[gap('Daily NemoClaw SWQA status post in Slack'),gap('Project fields')]}},{projectIds:['m'],issueShortlist:{accessGaps:[gap('Daily NemoClaw SWQA status post in Slack')]}}]};
 dropStaleSourceGaps(state);
 assert.deepEqual(state.runs.map(r=>r.issueShortlist.accessGaps.map(g=>g.what)),[['Project fields'],[]],'NemoClaw retired the Slack post for its QA labels, so no saved triage still misses it');
});

test('triage keeps screening until enough are ready, never stopping at a number screened',async()=>{
 const {poolPrompt,READY_TARGET}=await import('../lib/issue-pool.js');
 const pool={listed:700,assigned:660,hasPR:0,checkedBefore:0,candidates:Array.from({length:40},(_,i)=>({number:i+1,linked:[]})),blank:[],skipped:[]};
 assert.match(poolPrompt(pool),new RegExp(`until ${READY_TARGET} are ready or the candidates run out; never stop at a number screened. Once ${READY_TARGET} are ready, stop screening`));
 assert.doesNotMatch(poolPrompt(pool),/are screened or/);
 assert.doesNotMatch(commandPrompt(commandSpec({command:'status',target:'p',issueTask:'discover'},projects),'/lib'),/are screened or/);
 const many=Array.from({length:120},(_,i)=>({...issue,url:`https://github.com/owner/repo/issues/${i+1}`}));
 assert.equal(parseShortlist(block(many),'owner/repo').issues.length,120,'a long screening still returns its shortlist');
 const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
 assert.match(app,/\$\{done\?'Scanned':'Screening'\} \$\{plural\(pool\?\.listed\|\|own\.length,'issue'\)\}`,ruled\?`\$\{ruled\} ruled out as taken`:'',`\$\{deep\} checked in depth, \$\{picked\} of \$\{TRIAGE_READY\} \$\{done\?'shortlisted':'ready'\}`/,'Screening … ready while it runs, Scanned … shortlisted once done');
});
test('a finished Research run can be ticked and retried on the same issues',()=>{
 const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
 assert.match(app,/canRetry=r=>r\.issueTask==='assess'&&r\.status!=='running'&&r\.issueUrls\?\.length/);
 assert.match(app,/data-change="pickRetry"/);assert.match(app,/data-do="retryResearch" data-urls="\$\{ids\(retry,'retry'\)\}" \$\{off\}>\$\{icon\('refresh'\)\}<span>Retry research/,'the action bar retries the ticked issues');
 assert.match(app,/retry:canRetry\(r\)&&u/,'a run shared with other rows retries only the ticked issue');
 assert.match(app,/retryResearch:async t=>\{[^]*?urls=t\.dataset\.urls\?[^]*?new Set\([^]*?flatMap\(r=>r\.issueUrls\|\|\[\]\)[^]*?startCommand\(\{command:'status',target:p\.id,issueTask:'assess',issueUrls:urls\}/);
});
test('a launch that judged its issue blocked says Blocked with the reason, and offers a retry only when it is worth one',async()=>{
 const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8'),server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
 assert.match(app,/return i\?\.status==='blocked'\?\{label:'Blocked',tone:'amber',note:why,cat:'blocked'\}/);
 assert.match(app,/why=i\?\.status==='blocked'\?blockedWhy\(i,p\.repo\)\.why:''/);
 assert.match(app,/const canRelaunch=r=>[^\n]*\(\['failed','stopped','interrupted'\]\.includes\(r\.status\)\|\|launchBlocked\(r\)&&launchNews\.get\(r\.id\)\?\.data\?\.comments>0\)/);
 assert.match(app,/data-do="resumeLaunch"/);
 assert.doesNotMatch(app,/data-do="retryLaunch"/,'saved work has a single Resume action');
 assert.match(server,/url\.pathname==='\/api\/issues\/since'[^]*?!c\.bot&&c\.login\.toLowerCase\(\)!==me/);
});

test('triage stops at five ready issues and marks the quick wins among them',async()=>{
 const {poolPrompt,READY_TARGET}=await import('../lib/issue-pool.js');
 assert.equal(READY_TARGET,5);
 const pool={listed:10,assigned:0,hasPR:0,checkedBefore:0,candidates:[{number:1,linked:[]}],blank:[],skipped:[]};
 for(const p of [poolPrompt(pool),commandPrompt(commandSpec({command:'status',target:'p',issueTask:'discover'},projects),'/lib')]){
  assert.match(p,/Mark each ready issue that is a quick win: one you expect to reach ready for review in one or two repair rounds/);
  assert.match(p,/never keep screening to find quick wins/);
  assert.match(p,/no GPU, DGX, Jetson or other physical hardware/,'hardware-only E2E is what kept earlier PRs going');
  assert.match(p,/Never mark an issue quick to fill a count/);
 }
 assert.match(commandPrompt(commandSpec({command:'status',target:'p',issueTask:'discover'},projects),'/lib'),/"quick":\{"rounds":1,"why":"only for a quick win, else omit"\}/);
 const pass={ownership:'pass',competing:'pass',accepted:'pass',design:'pass',fixed:'pass',fits:'pass',test:'pass',upstream:'pass'};
 const ready={...issue,status:'ready',reason:'Small parser fix',gates:pass};
 const out=parseShortlist(block([{...ready,quick:{rounds:1,why:'One function and its unit test.'}},{...ready,url:'https://github.com/owner/repo/issues/2',quick:{rounds:3}},{...issue,url:'https://github.com/owner/repo/issues/3',quick:{rounds:1}}]),'owner/repo').issues;
 assert.deepEqual(out[0].quick,{rounds:1,why:'One function and its unit test.'});
 assert.equal(out[1].quick,undefined,'three rounds is not quick');assert.equal(out[2].quick,undefined,'a blocked issue is never quick');
 const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
 assert.match(app,/const TRIAGE_READY=5;/);
 assert.match(app,/badge\(`Quick win · \$\{i\.quick\.rounds===1\?'1 round':'1–2 rounds'\}`,'green'\)/);
 assert.match(app,/return out\.sort\(\(a,b\)=>Boolean\(b\.quick\)-Boolean\(a\.quick\)\);/,'quick wins are listed first');
});

test('a triage stopped early keeps the issues it reported live, the last report of each',async()=>{
 const {liveShortlist,liveReady}=await import('../lib/issue-shortlist.js');
 const pass={ownership:'pass',competing:'pass',accepted:'pass',design:'pass',fixed:'pass',fits:'pass',test:'pass',upstream:'pass'};
 const line=(n,status,extra={})=>'[WARPSPEED_ISSUE] '+JSON.stringify({url:`https://github.com/owner/repo/issues/${n}`,title:`T${n}`,status,reason:'r',gates:pass,...extra});
 const out=[line(1,'ready',{quick:{rounds:1,why:'One parser and its test.'}}),'noise [WARPSPEED_ISSUE] {bad',line(2,'ready'),line(2,'blocked',{gates:{...pass,competing:'fail'}}),line(3,'ready'),'[WARPSPEED_ISSUE] '+JSON.stringify({url:'https://github.com/other/repo/issues/4',status:'ready'})].join('\n');
 const s=liveShortlist(out,'owner/repo','You stopped screening');
 assert.deepEqual(s.issues.map(i=>[i.number,i.status]),[[1,'ready'],[2,'blocked'],[3,'ready']]);
 assert.equal(s.summary,'You stopped screening');assert.equal(s.error,null);
 assert.deepEqual(s.issues[0].quick,{rounds:1,why:'One parser and its test.'},'quick survives from the live line');
 assert.equal(liveReady(out,'owner/repo').length,2);
 const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
 assert.match(server,/liveReady\(run\.output,spec\.scope\[0\]\.repo\)\.length>=READY_TARGET\)endScreening\(run,'target'\)/,'Warp Speed ends a triage that keeps screening past the target');
 assert.match(server,/parseShortlist\(run\.output,issueRepo\)\|\|\(run\.screenEnough\|\|/,"the agent's own block wins when it returned one");
 const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
 assert.match(app,/data-do="stopScreening"/);assert.match(app,/api\(`\/api\/runs\/\$\{t\.dataset\.id\}\/enough`/);
});

test('a triage cut off by a restart keeps the issues it reported live',async()=>{
 const {keepScreened}=await import('../lib/issue-shortlist.js');
 const pass={ownership:'pass',competing:'pass',accepted:'pass',design:'pass',fixed:'pass',fits:'pass',test:'pass',upstream:'pass'};
 const out='[WARPSPEED_ISSUE] '+JSON.stringify({url:'https://github.com/o/r/issues/1',title:'One',status:'ready',reason:'r',gates:pass,quick:{rounds:2,why:'w'}});
 const run={issueTask:'discover',status:'interrupted',error:'Warp Speed restarted.',scope:['o/r'],output:out,startedAt:'2026-11-05T00:00:00Z'};
 keepScreened(run);
 assert.equal(run.status,'completed');assert.equal(run.error,undefined);assert.equal(run.issueShortlist.issues[0].number,1);
 assert.match(run.issueShortlist.summary,/kept the 1 issue checked: 1 ready, 1 of them quick wins/);
 const bare={issueTask:'discover',status:'interrupted',scope:['o/r'],output:'nothing'};keepScreened(bare);assert.equal(bare.status,'interrupted','nothing reported, nothing kept');
});

test('a final report with a broken string keeps the issues reported while screening', ()=>{
 const live='[WARPSPEED_ISSUE] '+JSON.stringify({url:'https://github.com/owner/repo/issues/3',status:'ready',title:'t',reason:'r'});
 const r=parseShortlist(live+'\n```warpspeed-issues\n{"summary":"cut \n```','owner/repo');
 assert.deepEqual(r.issues.map(i=>i.number),[3]);
 assert.throws(()=>parseShortlist('```warpspeed-issues\n{"summary":"cut \n```','owner/repo'),'with nothing reported live the error stands');
});
test('a resumed launch that reports a bare list of decisions is read as its shortlist, not failed',()=>{
 const text='```warpspeed-issues\n'+JSON.stringify([{issue:'https://github.com/owner/repo/issues/7',decision:'skip',reason:'Open PRs already cover it.'}])+'\n```';
 const list=parseShortlist(text,'owner/repo');
 assert.equal(list.issues.length,1);
 assert.equal(list.issues[0].url,'https://github.com/owner/repo/issues/7');
 assert.equal(list.issues[0].status,'blocked');
 assert.equal(list.issues[0].reason,'Open PRs already cover it.');
 assert.throws(()=>parseShortlist('```warpspeed-issues\n{"summary":"x"}\n```','owner/repo'),/Invalid issue shortlist/);
});
