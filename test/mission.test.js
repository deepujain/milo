// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
import {missionActivity,missionAnswer,missionCommand,missionSnapshot,roleOf,briefing} from '../public/mission.js';
import {createMission} from '../public/mission-view.js';
import {missionPrompt,missionArgs,setPriorities} from '../lib/mission.js';

const project={id:'ai-dynamo--grove',name:'Grove',repo:'ai-dynamo/grove'};
const now=Date.parse('2026-12-19T10:00:00Z');
const at=new Date(now-300000).toISOString();
const fixture=()=>({
 projects:[project],settings:{automation:{repairs:true,contributions:true},secret:'never copy'},
 prs:['queued','ready','approval','testing','paused','checks','merged'].map((key,i)=>({id:String(i),repo:project.repo,headRefOid:'head',number:10+i,state:key==='merged'?'MERGED':'OPEN',mergedAt:key==='merged'?at:null,key,title:'Example'})),
 runs:[{id:'a',action:'goal',status:'running',agentExecuting:false,goal:{state:'waiting'}},{id:'b',issueTask:'discover',status:'running',agentExecuting:true,output:'never copy'}]
});
const helpers={workflowOf:p=>({key:p.key,label:p.key,detail:'current status'}),projectOf:()=>project,needsYou:p=>['approval','queued'].includes(p.key),runScopeName:()=>project.name};
const snap=s=>missionSnapshot(s,helpers,now);

test('one PR per workflow group, approval is external, and hosted waits do not count as agents',()=>{
 const s=fixture(),view=snap(s);
 assert.equal(view.open.length,6);
 assert.equal(view.active.length,1);assert.equal(view.active[0].role,'triage');
 assert.equal(view.groups.you.length,1);assert.equal(view.groups.approval[0].pr.number,12);
 assert.equal(view.groups.working[0].pr.number,13);assert.equal(view.groups.merged.length,1);
 assert.equal(new Set(Object.values(view.groups).flat().map(x=>x.pr.id)).size,7);
 assert.equal(roleOf({issueTask:'implement',action:'goal'}),'build');
 assert.equal(roleOf({intent:'testing',action:'repair'}),'testing');
 assert.equal(roleOf({kind:'nudge'}),'shepherd');
 assert.equal(roleOf({intent:'self-apply'}),'rsi');
});

test('the report counts a current handoff once and skips stale heads and successful commands without evidence',()=>{
 const s=fixture(),receipt={at,head:'head'};
 const answer=missionAnswer('Last 24 hours',s,snap(s),pr=>[{status:'completed'},...Array(2).fill({healthTargets:{[pr.id]:{...receipt,head:pr.key==='ready'?'old':'head'}}})]);
 assert.match(answer.text,/1 merged.*0 reached RFR and 1 reached Maintainer/);
 const info=briefing(s,snap(s),'repair');
 assert.doesNotMatch(JSON.stringify(info),/never copy/);
 assert.match(missionPrompt({input:'Check',snapshot:info}),/Grove/);
 assert.throws(()=>missionPrompt({input:'?',chat:Array(7),snapshot:info}));
});

test('idle explanations group matching lane waits and reflect global pauses',()=>{
 const s=fixture();
 s.lane={[project.id]:{wait:'Last triage found no ready issue'}};
 const answer=()=>missionAnswer('Why are workers idle?',s,snap(s)).text;
 assert.match(answer(),/Grove .*no ready issue/);
 s.settings.automation.monitorOnly=true;
 assert.match(answer(),/Monitor Only/);
 assert.doesNotMatch(answer(),/no ready issue/);
});

test('only explicit, scoped requests produce changes, and Monitor Only stays in force',()=>{
 const s=fixture(),cmd=q=>missionCommand(q,s,snap(s))?.proposal;
 assert.deepEqual(cmd('pause new contributions and focus on repairs').data.automation,{contributions:false,repairs:true});
 assert.equal(cmd('should I pause new contributions?'),undefined);
 assert.equal(cmd('repair Grove #12'),undefined);
 assert.equal(cmd('repair Grove and unknown #10'),undefined);
 assert.equal(cmd('Repair Grove #10').data.publish,false);
 assert.equal(cmd('triage Grove').data.target,project.id);
 assert.equal(cmd('prioritize an unknown project'),undefined);
 s.settings.automation.monitorOnly=true;
 for(const q of ['resume repairs','triage Grove','repair Grove #10','run RSI'])assert.equal(cmd(q),undefined);
 assert.deepEqual(cmd('turn off Monitor Only').data.automation,{monitorOnly:false});
});

test('all priorities validate before a batch applies and individual settings remain compatible',()=>{
 const s=fixture();
 s.projects.push({id:'foo',repo:'a/foo',name:'Foo'});
 const patch=missionCommand('Prioritize Foo and Grove',s,snap(s)).proposal.data.projectPriority;
 assert.throws(()=>setPriorities(s.settings,s.projects,{...patch,ids:['foo','missing']}));
 assert.equal(s.settings.projectPriorities,undefined);
 setPriorities(s.settings,s.projects,patch);
 assert.deepEqual(s.settings.projectPriorities,{foo:'hot',[project.id]:'hot'});
 setPriorities(s.settings,s.projects,{id:'foo',tier:'auto'});
 assert.deepEqual(s.settings.projectPriorities,{[project.id]:'hot'});
});

test('chat requires a single confirmation, rechecks the head and treats agent text as inert',async()=>{
 const s=fixture(),calls=[];
 s.capabilities={mission:true};
 const view=createMission({...helpers,getState:()=>s,withRenderReads:f=>f(),render(){},load:async()=>{},runsForPR:()=>[],
  api:async(url,data)=>{calls.push(url);return url==='/api/settings'?data:{text:'Resume repairs <script>bad</script>',model:'test'};},
  icon:()=>'',esc:x=>String(x||'').replaceAll('<','&lt;'),pageHeader:()=>'',relative:()=>''});
 await view.ask('pause repairs');assert.equal(calls.length,0);
 view.actions.missionCancel();await view.actions.missionConfirm();assert.equal(calls.length,0);
 await view.ask('repair Grove #10');s.prs[0].headRefOid='new';
 await view.actions.missionConfirm();assert.equal(calls.length,0);
 await view.ask('pause repairs');
 await Promise.all([view.actions.missionConfirm(),view.actions.missionConfirm()]);
 assert.deepEqual(calls,['/api/settings']);
 await view.ask('Explain the options');
 await view.actions.missionConfirm();
 assert.deepEqual(calls,['/api/settings','/api/mission/ask']);
 assert.doesNotMatch(view.page(),/<script>|class="mc-confirm"/);
});

test('analysis respects capacity, runs read-only in a disposable directory and always releases the slot',async()=>{
 const src=await readFile(new URL('../server.js',import.meta.url),'utf8');
 const active=new Map(),s=fixture();let releases=0,full=true;
 const ctx={missionPrompt,missionArgs,runAgent:()=>({agent:'codex',model:'gpt-6.3-astra'}),assertRunStartAllowed(){},assertAutomation(){},quotaAssert(){},
  workerCount:()=>Number(full),maxAgents:()=>1,capacityError:()=>Error('full'),roundPool:{busy:0,queue:[]},agentSlots:()=>1,
  store:{state:s,save(){}},processes:active,crypto,broadcast(){},monitorOnly:()=>false,shuttingDown:false,exec(){},agentSlot:async()=>()=>{releases++;},
  agentRuntime:async(_a,_b,_c,opts)=>{assert.equal(opts.localOnly,true);return {binary:'test'};},
  mkdtemp:async()=>'/temp',tmpdir:()=>'/tmp',join:()=>'',priorityCommand:(binary,args)=>({binary,args}),localPriority(){},rmdir:async()=>{},cleanDiagnostic:String,
  readAgentReply:async({args,onStart})=>{assert.ok(args.includes('read-only'));assert.ok(args.includes('features.shell_tool=false'));assert.ok(args.includes('--ephemeral'));onStart({});return 'answer';}};
 runInNewContext(src.slice(src.indexOf('async function missionAnswer('),src.indexOf('async function body(')),ctx);
 const ask=()=>ctx.missionAnswer({input:'Test',snapshot:{open:[]}},{});await assert.rejects(ask(),/full/);
 full=false;assert.equal((await ask()).text,'answer');assert.equal(releases,1);assert.equal(active.size,0);
 ctx.readAgentReply=async()=>{throw Error('offline');};await assert.rejects(ask(),/offline/);
 assert.equal(active.size,0);assert.equal(releases,2);assert.equal(s.runs[0].status,'failed');
});

test('PR activity counts commands and repeat checks while attributing only confirmed Milo pushes',()=>{
 const s=fixture(),pr=s.prs[0];
 const run={id:'worker',prIds:[pr.id],action:'goal',status:'running',startedAt:at,spendMeter:{tokens:178},
  permissions:{publish:true},evidence:{old:{repo:pr.repo,pr:pr.number,pushed:at},head:{repo:'other',pr:pr.number,pushed:at}},
  goal:{round:4,rounds:[{head:'old'},{head:'head'},{head:'head',interrupted:true},{head:'head'}],savedPublication:{head:'head',commit:'abc1234'}},
  progress:[{kind:'command',text:'$ go test ./...\nExit: 1'},{kind:'command',text:'$ go test ./...\nExit: 0'}]};
 const commands={checkCommands:()=>[{cmd:'go test ./...',exit:'1'},{cmd:'go test ./...',exit:'0'},{cmd:'git push',exit:'0'}],
  localKinds:cmd=>[[cmd==='git push'?'l-push':'l-tests']]};
 pr.statusCheckRollup=[{name:'Unit',conclusion:'FAILURE'},{name:'Unit',conclusion:'SUCCESS'}];
 const read=()=>missionActivity(pr,[run],commands,now);
 const g=read();
 assert.equal(g.push.sha,'old');
 assert.equal(g.commands,2);
 assert.equal(g.rounds,2);
 assert.equal(g.elapsed,300000);
 assert.equal(g.tokens,178);
 assert.equal(g.repeats,1);
 run.prIds.push('other');
 delete run.evidence.old;
 pr.headRefOid='new';
 assert.equal(read().tokens,null);
 assert.equal(read().push,undefined);
 assert.equal(read().rounds,0);
});

test('PR activity opens the shared workspace Agent Graph for the selected PR and preserves the chat draft',()=>{
 const s=fixture(),pr=s.prs[0];
 const run={id:'worker',action:'goal',status:'running',prIds:[pr.id],phase:'<script>not markup</script>'};
 const view=createMission({...helpers,getState:()=>s,render(){},runsForPR:()=>[run],checkCommands:()=>[],localKinds:()=>[],
  icon:()=>'',esc:x=>String(x??'').replaceAll('<','&lt;'),pageHeader:()=>'',relative:()=>''});
 view.draft('Keep this');
 assert.match(view.page(),/data-do="missionActivity" data-id="0"/);
 view.actions.missionActivity({dataset:{id:pr.id}});
 const html=view.page();
 assert.match(html,/PR activity/);
 assert.match(html,/data-do="nudgeJourney" data-id="0"[^>]*>Open Agent Graph/);
 assert.doesNotMatch(html,/mc-flow|No attempt recorded/);
 assert.match(html,/data-do="prDetail" data-id="0"/);
 assert.match(html,/data-do="missionRun" data-id="worker"/);
 assert.match(html,/&lt;script>/);
 assert.doesNotMatch(html,/<script>|Merged on GitHub/);
 run.phase='Testing the latest head';
 assert.match(view.page(),/Testing the latest head/);
 pr.state='MERGED';pr.mergedAt=new Date().toISOString();
 assert.match(view.page(),/data-do="nudgeJourney" data-id="0"/);
 view.actions.missionBack();
 assert.match(view.page(),/value="Keep this"/);
});
