import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {agentStatus,stripStage,STATUS_NOTE,reportTracker,agentProgress} from '../public/run-progress.js';
import {resumePrompt} from '../lib/goal.js';

const line=v=>`[WARPSPEED_STATUS] ${JSON.stringify(v)}`;

test('the latest well-formed status line wins; quoted instructions and broken lines do not count',()=>{
 const text=[`[WARPSPEED_STAGE:repair] Fixed the lint failure.`,line({station:'repair',done:'Fixed lint',next:'Push',roundsLeft:3}),
  'I will write [WARPSPEED_STATUS] {"done":"quoted mid-sentence"} as asked.','[WARPSPEED_STATUS] {"done": broken',
  line({station:'checks',done:'Pushed 1a2b3c4',next:'Wait for CI and CodeRabbit',roundsLeft:1}),'Waiting now.'].join('\n');
 assert.deepEqual(agentStatus(text),{station:'checks',done:'Pushed 1a2b3c4',next:'Wait for CI and CodeRabbit',blocked:'',roundsLeft:1});
 assert.equal(agentStatus('no status here'),null);
 assert.equal(agentStatus(line({station:'checks'})),null,'a line that says nothing is not a status');
 const odd=agentStatus(line({station:'x'.repeat(90),done:'d '.repeat(200),roundsLeft:-1,blocked:42}));
 assert.equal(odd.station.length,40);assert.equal(odd.done.length,160);assert.equal(odd.roundsLeft,null);assert.equal(odd.blocked,'');
 assert.equal(agentStatus(line({next:'n',roundsLeft:2.5})).roundsLeft,null);
});

test('status lines never show as message text, in reports or in progress',()=>{
 const text=`Pushed the fix.\n${line({done:'Pushed',next:'Wait'})}\nCI is running.`;
 assert.equal(stripStage(text),'Pushed the fix.\n\nCI is running.');
 assert.equal(stripStage(line({done:'only a status'})),'');
 const track=reportTracker();assert.equal(track({kind:'message',text:line({done:'x'})}),null);
 const run={progress:[]};agentProgress(run,`[WARPSPEED_STAGE:checks]\n${line({done:'Pushed',next:'Wait'})}\nWaiting for CI.`);
 assert.deepEqual(run.progress.map(e=>[e.stage,e.text]),[['checks','Waiting for CI.']]);
});

test('every command run and every Goal round asks for status lines',()=>{
 assert.match(STATUS_NOTE,/\[WARPSPEED_STATUS\] \{"station"/);assert.match(STATUS_NOTE,/roundsLeft/);
 assert.match(resumePrompt({round:2,max:12,message:'CI failed'}),/\[WARPSPEED_STATUS\] lines/);
});

const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
test('the server pins the latest status to the run and keeps the last thirty',()=>{
 const i=server.indexOf('\nfunction noteStatus(')+1,src=server.slice(i,server.indexOf('\n}\n',i)+3);
 const {noteStatus}=new Function('agentStatus',src+'return {noteStatus};')(agentStatus);
 const run={};noteStatus(run,'nothing');assert.equal(run.agentStatus,undefined);
 for(let n=0;n<35;n++)noteStatus(run,line({done:`step ${n}`,next:'more',roundsLeft:2}));
 assert.equal(run.agentStatus.done,'step 34');assert.ok(run.agentStatus.at);
 assert.equal(run.statusLog.length,30);assert.equal(run.statusLog[0].done,'step 5');
 assert.match(server,/if\(e\.kind==='message'\)\{noteStatus\(run,e\.text\);/);
});

const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
test('the status is pinned under the agent header and shown on the run and PR lines',()=>{
 const line=n=>{const i=app.indexOf(`\nconst ${n}=`)+1;return app.slice(i,app.indexOf('\n',i)+1);};
 const i=app.indexOf('\nfunction statusPin(')+1,src=line('METRO_LINES')+line('METRO_NAMES')+app.slice(i,app.indexOf('\n}\n',i)+3);
 const esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/"/g,'&quot;');
 const {statusPin}=new Function('esc','plural','relative','STAGE_STATUS',src+'return {statusPin};')(esc,(n,w)=>`${n} ${n===1?w:w+'s'}`,()=>'2m ago',{checks:'Checking CI and reviews',implement:'Implementing',bootstrap:'Setting up'});
 const stops=h=>[...h.matchAll(/<li class="is-(\w+)"><i aria-hidden="true"><\/i><span>(\w+)<\/span>/g)].map(m=>`${m[2]}:${m[1]}`);
 assert.equal(statusPin({}),'');
 const run={status:'running',agentStatus:{station:'checks',done:'Pushed 1a2b3c4',next:'Wait for <CI>',blocked:'',roundsLeft:1,at:'x'},statusLog:[{station:'review'},{station:'checks'}]};
 const pin=statusPin(run);
 assert.deepEqual(stops(pin),['Review:past','Repair:past','Checks:now','Delivery:next'],'the train is at the agent\'s station, the line behind it travelled');
 assert.match(pin,/<strong>Checking CI and reviews<\/strong><span class="metro-rounds"[^>]*><i><\/i><small>1 round left<\/small><\/span><small>updated 2m ago<\/small>/);
 assert.match(pin,/<p class="metro-done"><b>Done<\/b>Pushed 1a2b3c4<\/p><p class="metro-next"><b>Next<\/b>Wait for &lt;CI><\/p>/);assert.doesNotMatch(pin,/metro-block/);
 const blocked=statusPin({...run,agentStatus:{...run.agentStatus,blocked:'Needs a maintainer label'}});
 assert.match(blocked,/class="metro is-blocked"/);assert.match(blocked,/<strong>Blocked<\/strong>/);assert.match(blocked,/<p class="metro-block"><b>Blocked<\/b>Needs a maintainer label<\/p>/);assert.doesNotMatch(blocked,/metro-next/,'a blocker replaces the next step');
 assert.match(statusPin({...run,status:'completed'}),/last update 2m ago/);
 assert.match(statusPin({...run,agentStatus:{...run.agentStatus,roundsLeft:0}}),/<small>last round<\/small>/);
 assert.deepEqual(stops(statusPin({status:'running',agentStatus:{station:'implement',at:'x'}})),['Research:past','Implement:now','Checks:next','Delivery:next'],'issue work rides its own line');
 assert.match(statusPin({status:'running',agentStatus:{station:'bootstrap',at:'x',next:'n'}}),/<p class="metro-off">Setting up<\/p>/,'a station off the line is still named');
 const mini=statusPin(run,{compact:true});
 assert.match(mini,/^<span class="metro-mini" title="Done: Pushed 1a2b3c4\nNext: Wait for &lt;CI>">/);assert.match(mini,/<i class="is-past"><\/i><i class="is-past"><\/i><i class="is-now"><\/i><i class="is-next"><\/i>/);assert.match(mini,/<small>Next: Wait for &lt;CI><\/small><\/span>$/);
 assert.match(app,/const cards=`\$\{spendGauge\(run\)\}\$\{statusPin\(run\)\}\$\{doneCard\(run\)\}`;/,'spend, status and done together');assert.match(app,/aria-label=\"Agent terminal\">\$\{runInstruments\(run\)\}<div class=\"row-between\">/,'above the log, not inside it');assert.match(app,/\$\{live\?runInstruments\(live\):''\}/,'in the PR panel while it runs');assert.match(app,/<\/dl>`;/);
 assert.match(app,/Watch live log<\/button>\$\{statusPin\(run,\{compact:true\}\)\}/,'on the PR row');
 assert.match(app,/\$\{contextButton\(run\)\}<\/p>\$\{statusPin\(run,\{compact:true\}\)\}/,'on the live run line');
});
