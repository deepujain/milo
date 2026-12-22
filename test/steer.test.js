// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pendingNotes,steerBlock,addNote,takeNotes,steerResume,NOTE_MAX,NOTES_WAITING,GOAL_RESTART_NOTE,resumedDirection,recoverRestartDirection} from '../lib/steer.js';

test('a note goes only to a live run that can resume its conversation',()=>{
 const run={status:'running',kind:'command',permissions:{publish:true}};
 assert.equal(steerBlock(run,true),'');
 assert.match(steerBlock(run,false),/finished/);
 assert.match(steerBlock({...run,status:'completed'},true),/finished/);
 assert.match(steerBlock({...run,readOnly:true},true),/only reads/);
 assert.match(steerBlock({...run,kind:'review'},true),/only reads/);
 const full={...run,notes:Array.from({length:NOTES_WAITING},(_,i)=>({id:String(i),state:'waiting'}))};
 assert.match(steerBlock(full,true),/already waiting/);
 assert.equal(steerBlock({...full,notes:full.notes.map(n=>({...n,state:'sent'}))},true),'');
});

test('notes are checked, kept in order, and every waiting one goes with the next turn once',()=>{
 const run={};
 assert.throws(()=>addNote(run,'   '),/Write the note first/);
 assert.throws(()=>addNote(run,'x'.repeat(NOTE_MAX+1)),/under 2000/);
 addNote(run,'  Leave the docs job, it is broken on main.\r\n',{id:'a',at:'t1'});
 addNote(run,'Fix lint first.\nThen the test.',{id:'b',at:'t2',now:1});
 assert.deepEqual(run.notes.map(n=>[n.id,n.text,n.now,n.state]),[['a','Leave the docs job, it is broken on main.',false,'waiting'],['b','Fix lint first.\nThen the test.',true,'waiting']]);
 const text=takeNotes(run,'t3');
 assert.match(text,/^\nNOTES FROM THE PERSON WHO STARTED THIS RUN/);
 assert.match(text,/never widens what this run may do/);
 assert.match(text,/- Leave the docs job, it is broken on main\.\n- Fix lint first\.\n  Then the test\.\n$/);
 assert.deepEqual(run.notes.map(n=>[n.state,n.sentAt]),[['sent','t3'],['sent','t3']]);
 assert.equal(takeNotes(run),'','a note is read once');assert.deepEqual(pendingNotes(run),[]);
 addNote(run,'One more.',{id:'c'});assert.match(takeNotes(run),/^\nNOTE FROM .* It comes from them/);
 assert.match(steerResume(true),/stopped your last turn.*check the state of your work/i);
 assert.doesNotMatch(steerResume(false),/stopped/);
});

const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
test('the server attaches notes to the next turn, resumes for one, and can interrupt a turn for it',()=>{
 assert.match(server,/const notes=takeNotes\(run\);\n\s+if\(notes\)\{if\(worker\.agent==='cursor'\)c\.args\[c\.args\.length-1\]\+=notes;else c\.input\+=notes;/,'every turn carries the waiting notes');
 assert.match(server,/const code=await turn\(c,label\);\n\s+\/\/[^\n]*\n\s+if\(automaticRSI\)return code;\n\s+if\(run\.status!=='stopped'&&!shuttingDown&&run\.threadId&&\(run\.steerCut\|\|code===0&&pendingNotes\(run\)\.length\)\)\{/,'a finished or interrupted turn resumes for a note');
 assert.match(server,/prompt:steerResume\(cut\)\}\);\n\s+label=`Resumed \$\{worker\.label\} in the same conversation with your note`;n--;continue;/,'and does not use up a model-error retry');
 assert.match(server,/const why=steerBlock\(run,processes\.has\(run\.id\)\);if\(why\)return json\(res,409,\{error:why\}\);/);
 assert.match(server,/if\(cut\)\{run\.steerCut=true;try\{child\.kill\('SIGTERM'\);\}catch\{\}\}/);
 assert.match(server,/const nap=async ms=>\{for\(let t=0;t<ms&&!stopped\(\)&&!pendingNotes\(run\)\.length;/,'a note wakes a waiting Goal');
 assert.match(server,/t<GOAL_POLL_MS&&run\.status!=='stopped'&&!shuttingDown&&!pendingNotes\(run\)\.length;/,'and the wait before the first round');
});

test('the turn loop resumes the same conversation for a note, after a finished turn or an interrupted one',async()=>{
 const body=server.slice(server.indexOf('   const once=async(c,label)=>{'),server.indexOf('   const turn=async(c,label)=>{'));
 const {agentResumeCommand,NO_SLACK_MESSAGES}=await import('../lib/agent-runtime.js');const {transientAgentError}=await import('../lib/agent-runtime.js');
 for(const agent of ['codex','cursor']){
  const run={threadId:'sess-1',status:'running',notes:[]},calls=[],labels=[];
  const turn=async(c,label)=>{calls.push(c);labels.push(label);
   if(calls.length===1){addNote(run,'Fix lint first.',{id:'a'});return 0;}
   if(calls.length===2){takeNotes(run);addNote(run,'Now stop.',{id:'b',now:true});run.steerCut=true;run.error='killed';return null;}
   takeNotes(run);return 0;};
  const once=new Function('turn','run','shuttingDown','transientAgentError','AGENT_RETRY_MINUTES','addProgress','worker','store','broadcast','Date','setTimeout','agentResumeCommand','spec','dirs','root','saved','homes','gitDirs','pendingNotes','steerResume','cursorHome','outs','automaticRSI=false','allowRouting=false',body+'return once;')(
   turn,run,false,transientAgentError,[1],()=>{},{agent,label:agent},{save(){}},()=>{},Date,setTimeout,agentResumeCommand,{},[],'/p',[],[],[],pendingNotes,steerResume,'/p',[]);
  assert.equal(await once({args:['first'],input:'initial'},'start'),0);
  assert.equal(calls.length,3,`${agent}: the first turn, one for the note after it, one for the interrupting note`);
  const prompt=c=>agent==='cursor'?c.args.at(-1).slice(NO_SLACK_MESSAGES.length+2):c.input;
  assert.equal(prompt(calls[1]),steerResume(false));assert.equal(prompt(calls[2]),steerResume(true));
  assert.ok(calls.slice(1).every(c=>agent==='cursor'?c.args.includes('--resume')&&c.args.includes('sess-1'):c.args.includes('resume')&&c.args.includes('sess-1')),'the same conversation');
  assert.deepEqual(labels.slice(1),[`Resumed ${agent} in the same conversation with your note`,`Resumed ${agent} in the same conversation with your note`]);
  assert.equal(run.error,undefined,'an interrupted turn is not an error');assert.equal(run.steerCut,false);
 }
 const stopped={threadId:'s',status:'stopped',notes:[{id:'x',state:'waiting'}]};let n=0;
 const once=new Function('turn','run','shuttingDown','transientAgentError','AGENT_RETRY_MINUTES','addProgress','worker','store','broadcast','Date','setTimeout','agentResumeCommand','spec','dirs','root','saved','homes','gitDirs','pendingNotes','steerResume','cursorHome','outs','automaticRSI=false','allowRouting=false',body+'return once;')(
  async()=>{n++;return 0;},stopped,false,()=>false,[1],()=>{},{agent:'codex',label:'Codex'},{save(){}},()=>{},Date,setTimeout,agentResumeCommand,{},[],'/p',[],[],[],pendingNotes,steerResume,'/p',[]);
 await once({args:[],input:''},'x');assert.equal(n,1,'a stopped run does not resume for a note');
});

test('a note turns a waiting or finishing Goal into a round that acts on it, not a merged or closed one',()=>{
 const i=server.indexOf('  {const notes=pendingNotes(run);'),src=server.slice(i,server.indexOf('\n',i));
 const decide=(d,run,authority=false)=>new Function('pendingNotes','run','d','authority',`${src}\nreturn d;`)(pendingNotes,run,d,authority);
 const run={threadId:'t',notes:[{id:'n1',state:'waiting'}]};
 for(const d of [{wait:true,reason:'CI running'},{stop:'rfr',reason:'ready'},{rerun:[{id:1}]}])
  assert.deepEqual(decide(d,run),{signature:'note n1',message:'The person who started this Goal sent a note, attached below. Act on it first, then carry on toward the Goal.'});
 for(const d of [{stop:'merged'},{stop:'closed'},{promote:true}])assert.equal(decide(d,run),d);
 const denied={stop:'blocked',owner:'maintainer'};
 assert.equal(decide(denied,run,true),denied,'a note does not replace an explicit publication refusal');
 assert.deepEqual(decide({wait:true},{...run,threadId:''}),{wait:true},'a Goal with no conversation yet keeps the note for its first turn');
 assert.deepEqual(decide({wait:true},{threadId:'t',notes:[{id:'n1',state:'sent'}]}),{wait:true});
});

test('the note box sits under the live log of a run that can take one',()=>{
 const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
 const i=app.indexOf('\nfunction steerBox(')+1,src=app.slice(i,app.indexOf('\n}\n',i)+3);
 const esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/"/g,'&quot;');
 const {steerBox}=new Function('esc','relative','AGENT_NAMES','steerDrafts','stripStage','icon',src+'return {steerBox};')(esc,()=>'1m ago',{codex:'Codex'},new Map([['r1','half written']]),t=>t,()=>'');
 assert.equal(steerBox({id:'r1',status:'completed'}),'');assert.equal(steerBox({id:'r1',status:'running',readOnly:true}),'');
 const box=steerBox({id:'r1',status:'running',agent:'codex',notes:[{text:'Fix <lint>',state:'sent',sentAt:'2'},{text:'Then docs',state:'waiting'},{text:'Rebase',state:'waiting',now:true}],
  progress:[{kind:'message',at:'1',text:'before the note'},{kind:'message',at:'3',text:'On <it>'}]});
 assert.match(box,/>half written<\/textarea>/,'a draft survives a re-render');
 assert.match(box,/Talk to Codex/);
 assert.match(box,/data-do="steerSend" data-run="r1" title="[^"]*">(<[^>]*>)*<span>Send<\/span>/);assert.match(box,/data-now="1"[^>]*>Interrupt and send/);
 assert.match(box,/<li class="steer-you is-replied"[^>]*><p>Fix &lt;lint><\/p>/,'a note the agent answered shows as replied');
 assert.match(box,/<li class="steer-agent"[^>]*>.*<p>On &lt;it><\/p>/s,'the reply is the first agent message after the note was read');
 assert.doesNotMatch(box,/before the note/);
 assert.match(box,/<li class="steer-you is-queued"[^>]*><p>Then docs<\/p>/);assert.match(box,/<li class="steer-you is-cutting"[^>]*><p>Rebase<\/p>/);
 assert.match(app,/<\/div>\$\{steerBox\(run\)\}<\/section>`;/);
 assert.match(app,/if\(e\.target\.dataset\?\.steer\)\{steerDrafts\.set\(e\.target\.dataset\.steer,e\.target\.value\);return;\}/);
});

test('restart notes preserve a maximum-length direction and only the latest blocked Goal is recovered',async()=>{
 const {commandSpec,commandPrompt}=await import('../lib/commands.js');
 const original='x'.repeat(4000),old={id:'old',action:'goal',status:'interrupted',startedAt:'2026-11-29',direction:original+' '+GOAL_RESTART_NOTE,prIds:['p'],threadId:'conversation',permissions:{publish:true},error:'Repair could not carry on after Milo restarted: Keep the direction under 4000 characters.'};
 assert.equal(resumedDirection(old.direction),original);
 const project={id:'o--r',repo:'o/r',name:'R'},pr={id:'p',url:'https://github.com/o/r/pull/7',repo:'o/r',number:7,state:'OPEN'};
 const input={command:'goal',target:project.id,prIds:['p'],direction:old.direction};
 assert.throws(()=>commandSpec(input,[project],'',[pr]),/under 4000/,'fresh oversized instructions remain rejected');
 const spec=commandSpec({...input,continueGoal:old.id},[project],'',[pr]);
 assert.equal(spec.direction,original);assert.equal(spec.restartNote,GOAL_RESTART_NOTE);
 assert.match(commandPrompt(spec,'/warp'),/HOST RESTART NOTE:/);
 assert.equal(recoverRestartDirection({...old},[old,{...old,id:'new',startedAt:'2026-11-30'}]),false,'a later owner must not be duplicated');
 assert.equal(recoverRestartDirection(old,[old]),true);assert.equal(old.direction,original);assert.equal(old.resumeGoal,true);assert.equal(old.threadId,'conversation');assert.deepEqual(old.permissions,{publish:true});
 assert.equal(recoverRestartDirection({...old,error:'Different blocker'}),false);
 const {mkdtemp,writeFile,rm}=await import('node:fs/promises'),{tmpdir}=await import('node:os'),{join}=await import('node:path'),{createStore}=await import('../lib/store.js');
 const dir=await mkdtemp(join(tmpdir(),'ws-restart-direction-'));
 try{
  await writeFile(join(dir,'state.json'),JSON.stringify({runs:[{...old,direction:original+' '+GOAL_RESTART_NOTE,resumeGoal:false,error:'Repair could not carry on after Milo restarted: Keep the direction under 4000 characters.'}]}));
  const store=createStore(dir);assert.equal(store.state.runs[0].resumeGoal,true,'opening persisted state restores the interrupted Goal');assert.equal(store.state.runs[0].direction,original);store.flush();
 }finally{await rm(dir,{recursive:true,force:true});}
});
