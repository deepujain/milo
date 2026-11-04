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
 assert.match(app,/if\(run\.abandonedAt\|\|run\.status!=='running'&&!run\.savedWork&&!launchHalted\(run\)\)continue;/);
 assert.match(app,/find\(x=>x\.stage&&x\.stage!=='result'\)/,'it stays at the stage it reached, not at the stop line');
 assert.match(app,/Stopped after an hour of silence':run\.status==='stopped'\?'Stopped':'Stopped on an error'/);
});

test('a stopped launch offers Resume and Restart on Live and in the launches table',()=>{
 assert.match(app,/if\(entry\.halted\)return \{kind:'resumeLaunch',run:entry\.run\.id,resume:canResumeLaunch\(entry\.run\)/);
 assert.match(app,/const main=a\.kind==='testing'\?testBtn:a\.kind==='resumeLaunch'\?launchRecovery\(a\.run,a\.resume,'dock-action'\)/);
 assert.match(app,/canRelaunch\(r\)&&!hold\?`<div class="run-recover">\$\{launchRecovery\(r\.id,canResumeLaunch\(r\),'button small'\)\}<\/div>`/,'the buttons sit in the row, not only in its menu');
 const can=new Function(/const canResumeLaunch=[^\n]*\n/.exec(app)[0]+';return canResumeLaunch;')();
 assert.ok(can({threadId:'t',agent:'codex',status:'failed'}));
 assert.ok(!can({agent:'codex',status:'failed'}),'Resume needs the conversation the stopped run recorded');
 assert.match(app,/startCommand\(\{command:'launch',target:p\.id,resumeRunId:run\.id,resumeConversation:true\}/);
});

test('Resume continues the stopped launch\'s own agent conversation with the same agent',()=>{
 assert.match(server,/const resumed=data\.resumeRunId&&data\.resumeConversation&&previous\?\.threadId&&previous\.agent\?previous:null;/);
 assert.match(server,/:resumed\?\{agent:resumed\.agent,label:agentLabels\[resumed\.agent\]/,'the conversation belongs to the agent that started it');
 assert.match(server,/if\(resumed\)\{run\.threadId=resumed\.threadId;[^\n]*run\.conversationFrom=resumed\.id;/);
 assert.match(server,/:resumed\?agentResumeCommand\(\{[^\n]*prompt:resumeLaunchPrompt\(resumed,run\.issueUrls\)\+\(run\.userCommitMessage\?commitMessageBrief\(run,spec\.publish\):''\)\}\):cmd;/);
 const make=new Function(/function resumeLaunchPrompt[\s\S]*?\n}\n/.exec(server)[0]+';return resumeLaunchPrompt;')();
 const said=make({issueUrls:['https://github.com/o/r/issues/1'],error:'Run timed out after 60 minutes.'});
 assert.match(said,/stopped before it finished: Run timed out after 60 minutes\./);
 assert.match(said,/do not open a duplicate PR/);
 assert.match(make({issueUrls:['https://github.com/o/r/issues/1','https://github.com/o/r/issues/2'],error:'x'},['https://github.com/o/r/issues/2']),/Continue the same launch for https:\/\/github\.com\/o\/r\/issues\/2 with/,'a commit turn names only its issue');
 assert.doesNotMatch(said,/\u2014/);
});

test('a later PR on a launched issue is not the launch\'s, so its journey is not drawn as before Warp Speed',async()=>{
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
 assert.match(server,/if\(resumed\.openedPRs\?\.length\)run\.openedPRs=\[\.\.\.new Set\(\[\.\.\.\(run\.openedPRs\|\|\[\]\),\.\.\.resumed\.openedPRs\]\)\];/);
 assert.match(server,/r\.issueTask==='implement'&&r\.scope\?\.\[0\]===pr\.repo&&r\.openedPRs\?\.includes\(pr\.number\)/);
 assert.match(server,/is already being worked on by its running/);
});
