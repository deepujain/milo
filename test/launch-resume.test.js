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
 assert.match(app,/Timed out after 60 minutes':run\.status==='stopped'\?'Stopped':'Stopped on an error'/);
});

test('a stopped launch offers Resume and Restart on Live and in the launches table',()=>{
 assert.match(app,/if\(entry\.halted\)return \{kind:'resumeLaunch',run:entry\.run\.id,resume:canResumeLaunch\(entry\.run\)/);
 assert.match(app,/const main=a\.kind==='resumeLaunch'\?launchRecovery\(a\.run,a\.resume,'dock-action'\)/);
 assert.match(app,/launch&&canRelaunch\(r\)&&!hold\?`<div class="run-recover">\$\{launchRecovery\(r\.id,canResumeLaunch\(r\),'button small'\)\}<\/div>`/,'the buttons sit in the row, not only in its menu');
 const can=new Function(/const canResumeLaunch=[^\n]*\n/.exec(app)[0]+';return canResumeLaunch;')();
 assert.ok(can({threadId:'t',agent:'codex',status:'failed'}));
 assert.ok(!can({agent:'codex',status:'failed'}),'Resume needs the conversation the stopped run recorded');
 assert.match(app,/startCommand\(\{command:'launch',target:p\.id,resumeRunId:run\.id,resumeConversation:true\}/);
});

test('Resume continues the stopped launch\'s own agent conversation with the same agent',()=>{
 assert.match(server,/const resumed=data\.resumeRunId&&data\.resumeConversation&&previous\?\.threadId&&previous\.agent\?previous:null;/);
 assert.match(server,/:resumed\?\{agent:resumed\.agent,label:agentLabels\[resumed\.agent\]/,'the conversation belongs to the agent that started it');
 assert.match(server,/if\(resumed\)\{run\.threadId=resumed\.threadId;[^\n]*run\.conversationFrom=resumed\.id;/);
 assert.match(server,/:resumed\?agentResumeCommand\(\{[^\n]*prompt:resumeLaunchPrompt\(resumed\)\}\):cmd;/);
 const make=new Function(/function resumeLaunchPrompt[\s\S]*?\n}\n/.exec(server)[0]+';return resumeLaunchPrompt;')();
 const said=make({issueUrls:['https://github.com/o/r/issues/1'],error:'Run timed out after 60 minutes.'});
 assert.match(said,/stopped before it finished: Run timed out after 60 minutes\./);
 assert.match(said,/do not open a duplicate PR/);
 assert.doesNotMatch(said,/\u2014/);
});
