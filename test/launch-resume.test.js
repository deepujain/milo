// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const app=await readFile(new URL('../public/app.js',import.meta.url),'utf8');
const server=await readFile(new URL('../server.js',import.meta.url),'utf8');

test('a launch that stopped before saving anything stays on Live where it was working',()=>{
 const halted=new Function(/const launchHalted=[^\n]*\n/.exec(app)[0]+';return launchHalted;')();
 const run={issueTask:'implement',status:'failed',error:'Run timed out after 60 minutes.'};
 assert.ok(halted(run));
 assert.ok(halted({...run,status:'stopped'})&&halted({...run,status:'interrupted'}));
 assert.ok(!halted({...run,status:'running'}),'a running launch already shows as running');
 assert.ok(!halted({...run,savedWork:{commit:'abc'}}),'saved work shows as saved, ready to publish');
 assert.ok(!halted({...run,abandonedAt:'now'}),'a dropped launch leaves Live');
 assert.ok(!halted({...run,issueTask:'assess'}),'research stays in the Research tab');
 assert.match(app,/if\(run\.abandonedAt\|\|run\.status!=='running'&&!saved&&!halted\)continue;/);
 assert.match(app,/find\(x=>x\.stage&&x\.stage!=='result'\)/,'it stays at the stage it reached, not at the stop line');
 assert.match(app,/Stopped after an hour of silence':run\.status==='stopped'\?'Stopped':'Stopped on an error'/);
});

test('a stopped launch offers only Resume, including when its old session is missing',()=>{
 assert.match(app,/if\(entry\.halted\)return \{kind:'resumeLaunch',run:entry\.run\.id,resume:canResumeLaunch\(entry\.run\)/);
 assert.match(app,/const main=a\.kind==='testing'\?testBtn:a\.kind==='resumeLaunch'\?launchRecovery\(a\.run,a\.resume,'dock-action'\)/);
 assert.match(app,/relaunch\.length&&`<button class="dock-action primary" data-do="resumeLaunch" data-ids="\$\{ids\(relaunch,'relaunch'\)\}"/,'a ticked stopped launch offers Resume in the action bar');
 const can=new Function(/const canResumeLaunch=[^\n]*\n/.exec(app)[0]+';return canResumeLaunch;')();
 assert.ok(can({threadId:'t',agent:'codex',status:'failed'}));
 assert.ok(!can({agent:'codex',status:'failed'}),'Resume needs the conversation the stopped run recorded');
 assert.match(app,/resumeQueue\.enqueue\(\{target:p\.id,resumeRunId:run\.id\}/);
 const recovery=new Function('esc','icon','resumeQueue',/const launchRecovery=[^\n]*\n/.exec(app)[0]+';return launchRecovery;')(String,()=> '',{has:()=>false});
 for(const available of [true,false]){
  const html=recovery('saved',available,'button');
  assert.equal((html.match(/<button/g)||[]).length,1);
  assert.match(html,/data-do="resumeLaunch"/);assert.doesNotMatch(html,/Restart|retryLaunch/);
 }
});

test('Resume continues the stopped launch\'s own agent conversation with the same agent',()=>{
 const resume=new Function('data','previous','worker','scopedCodex=false',/const resumed=!scopedCodex&&data\.resumeConversation[^\n]+/.exec(server)[0]+'return resumed;');
 const previous={agent:'cursor',threadId:'old'},data={resumeConversation:true};
 assert.equal(resume(data,previous,{agent:'cursor'}),previous);
 assert.equal(resume(data,previous,{agent:'codex'}),null,'never pass a Cursor thread to Codex');
 assert.equal(resume({},previous,{agent:'cursor'}),null);
 assert.equal(resume(data,{agent:'codex',threadId:'old'},{agent:'codex'},true),null,'a scoped workspace starts a fresh conversation');
 assert.match(server,/if\(resumed\)\{run\.threadId=resumed\.threadId;[^\n]*run\.conversationFrom=resumed\.id;/);
 assert.match(server,/:resumed\?agentResumeCommand\(\{[^\n]*prompt:withYou\(resumeLaunchPrompt\(resumed,run\.issueUrls\)\)\+\(run\.userCommitMessage\?commitMessageBrief\(run,spec\.publish\):''\)\+resumeOpening\}\):previous\|\|data\.continueTest\?freshLaunch\(\):cmd;/);
 const make=new Function(/function resumeLaunchPrompt[\s\S]*?\n}\n/.exec(server)[0]+';return resumeLaunchPrompt;')();
 const said=make({issueUrls:['https://github.com/o/r/issues/1'],error:'Run timed out after 60 minutes.'});
 assert.match(said,/stopped before it finished: Run timed out after 60 minutes\./);
 assert.match(said,/do not open a duplicate PR/);
 assert.match(make({issueUrls:['https://github.com/o/r/issues/1','https://github.com/o/r/issues/2'],error:'x'},['https://github.com/o/r/issues/2']),/Continue the same launch for https:\/\/github\.com\/o\/r\/issues\/2 with/,'a commit turn names only its issue');
 assert.doesNotMatch(said,/\u2014/);
});

test('missing session detection distinguishes a fresh-session recovery from quota, disk, and validation failures',async()=>{
 const {missingAgentSession}=await import('../lib/agent-runtime.js');
 for(const message of ['no rollout found for thread id abc','Session abc not found','No conversation found with id abc','The session has expired','Error: thread/resume: thread/resume failed: list_turns is not supported yet (code -32601)'])assert.equal(missingAgentSession(message),true,message);
 for(const message of ['Monthly usage limit reached','No space left on device','Permission denied','Regression test failed'])assert.equal(missingAgentSession(message),false,message);
 assert.match(server,/const lostThread=resumed\?\.threadId\|\|\(data\.continueTest&&continued\?run\.threadId:''\)\|\|carried\?\.threadId;/,'a resumed test conversation recovers like a resumed launch');
 assert.match(server,/code!==0&&lostThread&&run\.status!=='stopped'&&!shuttingDown&&missingAgentSession/);
 assert.match(server,/code=await once\(carried\?command\(prompt\):freshLaunch\(\),'The previous session is unavailable/);
});

test('a later PR on a launched issue is not the launch\'s, so its journey is not drawn as before Milo',async()=>{
 const {launchOwnsPR,launchPRNumbers}=await import('../public/run-progress.js');
 const src=/function launchedFrom\(pr\)\{[\s\S]*?\n\}/.exec(app)[0];
 const issue='https://github.com/o/r/issues/9',linkedIssues=()=>[{number:9,url:issue}];
 const make=runs=>new Function('state','linkedIssues','launchOwnsPR','launchPRNumbers',`${src};return launchedFrom;`)({runs},linkedIssues,launchOwnsPR,launchPRNumbers);
 const pr=(number,createdAt)=>({number,repo:'o/r',state:'OPEN',createdAt});
 const opened={issueTask:'implement',issueUrls:[issue],scope:['o/r'],status:'failed',startedAt:'2026-10-27T20:00:00Z',finishedAt:'2026-10-27T22:50:00Z',openedPRs:[1]};
 const empty={issueTask:'implement',issueUrls:[issue],scope:['o/r'],status:'failed',startedAt:'2026-10-27T16:00:00Z',finishedAt:'2026-10-27T17:00:00Z'};
 assert.equal(make([opened])(pr(1,'2026-10-27T21:00:00Z'))?.number,9,'the PR the launch opened');
 assert.equal(make([opened])(pr(2,'2026-10-27T22:55:00Z')),null,'a PR a Goal split off later');
 assert.equal(make([empty])(pr(2,'2026-10-27T22:55:00Z')),null,'a PR opened hours after a launch that opened none');
 assert.equal(make([{...empty,status:'running',finishedAt:undefined}])(pr(2,'2026-10-27T16:30:00Z'))?.number,9,'a PR a running launch opened before naming it');
});

test('a resumed launch keeps the PRs it opened, and no Repair is started on a PR a running run already works on',()=>{
 assert.match(server,/if\(previous\?\.openedPRs\?\.length\)run\.openedPRs=\[\.\.\.new Set\(previous\.openedPRs\)\];/);
 assert.match(server,/r\.issueTask==='implement'&&r\.scope\?\.\[0\]===pr\.repo&&r\.openedPRs\?\.includes\(pr\.number\)/);
 assert.match(server,/is already being worked on by its running/);
});

test('Journey shows the automatic retry reason and hides the manual Resume prompt while queued',()=>{
 const makeEntry=new Function('state','JS','relative',app.slice(app.indexOf('const ISSUE_SAY='),app.indexOf('/* The one next step the Live caption'))+';return issueLiveEntry;')({runs:[]},{issue:'issue'},()=> '1h ago');
 const action=new Function('canResumeLaunch',app.slice(app.indexOf('function liveAct(entry)'),app.indexOf('function liveDock(entry,'))+';return liveAct;')(()=>false);
 const url='https://github.com/o/r/issues/23453',run={id:'failed',status:'failed',error:'GitHub connection failed: gh is not signed in.',launchRetry:{reason:'Waiting for GitHub access',until:Date.now()+60000}};
 const entry=()=>makeEntry(run,url,'o/r',false,true);
 assert.match(entry().frame.caption,/Waiting for GitHub access.*retries #23453 automatically/);
 assert.equal(entry().frame.status,'Retry queued');
 assert.equal(action(entry()),null);
 run.launchRetry.until=0;
 assert.equal(action(entry()).kind,'resumeLaunch');
 assert.match(entry().frame.caption,/GitHub access failed/);
});

test('Live distinguishes validation timeouts from a silent agent and shows the queued recovery',()=>{
 const make=Function('state','JS','relative',app.slice(app.indexOf('const ISSUE_SAY='),app.indexOf('/* The one next step the Live caption'))+';return issueLiveEntry;')({runs:[]},{issue:'issue'},()=> '1h ago');
 const url='https://github.com/o/r/issues/23453',run={id:'saved',issueTask:'implement',status:'blocked',validationTimeout:true,phase:'Validation timed out'};
 const halted=Function(app.match(/const launchHalted=[^\n]*/)[0]+'return launchHalted;')();
 assert.ok(halted(run));
 const frame=()=>make(run,url,'o/r',false,halted(run)).frame;
 assert.match(frame().caption,/Validation timed out/);assert.doesNotMatch(frame().caption,/silence|Ready to publish/);
 run.launchRetry={reason:'Waiting for a worker',until:Date.now()+60000};
 assert.equal(frame().status,'Retry queued');assert.match(frame().caption,/automatically/);
});

test('confirmed issue ineligibility outranks validation timeouts and keeps saved work',async()=>{
 const {screenLaunch,recordLaunchBlock,pendingLaunch}=await import('../lib/launch-handoff.js');
 const url='https://github.com/org/repo/issues/11';
 const make=()=>({issueTask:'implement',issueUrls:[url],status:'completed',permissions:{publish:true},
  issueShortlist:{issues:[{url,number:11,status:'blocked',reason:'Assigned elsewhere. Validation timed out. Signed commit abcdef1234'}]}});
 for(const reason of ['assigned to another contributor','closed','PR #12 is open for it']){
  const r=make();r.savedWork={commit:'abcdef1234'};r.validationTimeout=true;r.launchRetry={until:Date.now()+100000};
  assert.ok(await screenLaunch(r,async()=>reason));
  assert.equal(recordLaunchBlock(r),false);
  assert.ok(r.abandonedAt);assert.equal(r.ruledOut[url],reason);assert.equal(r.status,'blocked');
  assert.equal(r.savedWork.commit,'abcdef1234');assert.equal(r.validationTimeout,undefined);assert.equal(pendingLaunch(r),false);
  assert.ok(!await screenLaunch(r,async()=>reason));
 }
 for(const check of [async()=>'',async()=>'waiting for assignment',async()=>{throw Error('network');}]){
  const r=make();assert.ok(!await screenLaunch(r,check));recordLaunchBlock(r);
  assert.equal(r.validationTimeout,true);assert.equal(r.abandonedAt,undefined);
 }
 for(const patch of [{openedPRs:[13]},{prIds:['real']},{goal:{}}]){
  const r={...make(),...patch};assert.ok(!await screenLaunch(r,async()=>'closed'));assert.equal(r.abandonedAt,undefined);
 }
 const stopped={...make(),status:'stopped',issueShortlist:undefined};
 assert.ok(await screenLaunch(stopped,async()=>'assigned to another contributor',{resume:true}));
 assert.ok(stopped.abandonedAt);
});

test('Journey suppresses only ruled-out issues, including older attempts, while keeping real PRs',async()=>{
 const {screenLaunch}=await import('../lib/launch-handoff.js');
 const [a,b,c]=[1,2,3].map(n=>'https://github.com/o/r/issues/'+n);
 const run={id:'latest',scope:['o/r'],issueTask:'implement',issueUrls:[a,b,c],savedWork:{path:'kept'},status:'completed',
  issueShortlist:{issues:[{url:a,status:'blocked',gates:{competing:'fail'}},{url:b,status:'ready'}]}};
 assert.ok(await screenLaunch(run,async()=>''));assert.equal(run.abandonedAt,undefined);
 const pr={id:'real',state:'OPEN',repo:'o/r',number:42};
 const deps={renderReads:{},liveLocal:{items:[]},state:{prs:[pr],runs:[run,{...run,id:'old',issueUrls:[a],ruledOut:undefined}],droppedIssues:{[c]:{}}},
  inProject:()=>true,prRun:()=>null,landedThisWeek:()=>false,localInMotion:()=>false,runInProject:()=>true,runsThere:()=>false,issuePR:()=>null};
 const read=Function(...Object.keys(deps),app.match(/const launchHalted=[^\n]+/)[0]+'\n'+app.slice(app.indexOf('function readLiveTargets('),app.indexOf('function liveList('))+';return readLiveTargets;')(...Object.values(deps));
 const show=()=>read({id:'p'},true).map(t=>t.pr.id);
 assert.deepEqual(show(),['real','issue:'+b]);
 deps.state.runs.unshift({issueTask:'implement',scope:['o/r'],issueUrls:[b],status:'blocked',validationTimeout:true});
 const legacy=taken=>{
  deps.renderReads.liveTargets.clear();
  return Function(...Object.keys(deps),'issueCheck',app.match(/const launchHalted=[^\n]+/)[0]+'\n'+app.slice(app.indexOf('function readLiveTargets('),app.indexOf('function liveList('))+';return readLiveTargets;')(...Object.values(deps),()=>({taken}))({id:'p'},true).map(t=>t.pr.id);
 };
 assert.deepEqual(legacy('assigned to another contributor'),['real']);
 assert.deepEqual(legacy('waiting for assignment'),['real','issue:'+b]);
 assert.deepEqual(legacy(''),['real','issue:'+b]);
});
