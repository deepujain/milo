// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {spawn} from 'node:child_process';
import net from 'node:net';
import {screenReadRecovery,SCREEN_READ_RULES} from '../lib/issue-pool.js';
import {commandSpec,commandPrompt} from '../lib/commands.js';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const denial='Screening did not complete: the environment rejected shell redirection to /tmp, and I did not continue with an alternative read-only method.';
test('triage recovers rejected local writes and noisy overlap search without retrying real account failures',()=>{
 for(const text of [denial,'PR search returned noisy matches from unrelated PR bodies.'])assert.match(screenReadRecovery(text),/same permissions/);
 for(const text of ['',null,'Authentication failed: not logged in','HTTP 403: access denied','Monthly usage limit reached','No qualifying issues were found'])assert.equal(screenReadRecovery(text),null);
 const scope=[{id:'fixture',repo:'owner/fixture'}],spec=commandSpec({command:'status',target:'fixture',issueTask:'discover'},scope);
 assert.equal(spec.readOnly,true);assert.ok(commandPrompt(spec,'/root').includes(SCREEN_READ_RULES));
});
test('triage API retries a rejected write once with the same read-only sandbox, then succeeds or reports a real failure',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'ws-triage-recovery-')),bin=join(dir,'bin'),data=join(dir,'data');await mkdir(bin);await mkdir(data);
 const tool=`#!/usr/bin/env node
import {readFileSync,writeFileSync,appendFileSync} from 'node:fs';import {dirname,basename,join} from 'node:path';
const here=dirname(process.argv[1]),name=basename(process.argv[1]),args=process.argv.slice(2),out=v=>console.log(JSON.stringify(v));
if(name==='gh'){
 if(args[0]==='auth'){console.log(args[1]==='token'?'fixture-token':'Logged in');process.exit(0);}
 if(args[0]==='issue'&&args[1]==='list'){out([{number:1,title:'Fixture issue',body:'A reproducible fixture issue with enough detail to screen.',url:'https://github.com/owner/fixture/issues/1',assignees:[],labels:[],closedByPullRequestsReferences:[]}]);process.exit(0);}
 if(args[0]==='pr'&&args[1]==='list'){out([]);process.exit(0);}
 if(args.includes('rate_limit')){out({resources:{core:{remaining:5000,limit:5000,reset:Math.floor(Date.now()/1000)+3600},graphql:{remaining:0,limit:5000,reset:Math.floor(Date.now()/1000)+3600}}});process.exit(0);}
 if(args.includes('--jq')&&args.at(-1)==='.full_name'){console.log('owner/fixture');process.exit(0);}
 out({login:'fixture',full_name:'owner/fixture',default_branch:'main',permissions:{pull:true}});process.exit(0);
}
if(args.includes('--version')){console.log('fixture-codex');process.exit(0);}if(args[0]==='login'){console.log('Logged in using ChatGPT');process.exit(0);}
let input='';process.stdin.on('data',d=>input+=d);process.stdin.on('end',()=>{
 const mode=readFileSync(join(here,'mode'),'utf8'),counter=join(here,'counter');let n=0;try{n=Number(readFileSync(counter,'utf8'));}catch{}writeFileSync(counter,String(n+1));
 appendFileSync(join(here,'turns'),JSON.stringify({args,input})+'\\n');out({type:'thread.started',thread_id:'fixture-thread'});
 const error=mode==='research'?null:mode==='auth'?'Authentication failed: not logged in':n===0||mode==='repeat'?${JSON.stringify(denial)}:null;
 const gates=Object.fromEntries(['ownership','competing','accepted','design','fixed','fits','test','upstream'].map(k=>[k,'pass']));
 const report={error,summary:error?'No issues screened.':'Listed one issue; screened one; ranked list exhausted.',issues:error?[]:[{url:'https://github.com/owner/fixture/issues/1',title:'Fixture issue',status:'ready',reason:'Fixture evidence.',gates}]};
 if(mode==='live'&&!error){for(let i=1;i<=5;i++)out({type:'item.completed',item:{type:'agent_message',text:'[WARPSPEED_ISSUE] '+JSON.stringify({...report.issues[0],url:'https://github.com/owner/fixture/issues/'+i})}});return;}
 out({type:'item.completed',item:{type:'agent_message',text:'\x60\x60\x60warpspeed-issues\\n'+JSON.stringify(report)+'\\n\x60\x60\x60'}});
});
`;
 await writeFile(join(bin,'package.json'),'{"type":"module"}');for(const name of ['gh','codex'])await writeFile(join(bin,name),tool,{mode:0o755});
 const adapter=join(dir,'adapter.md');await writeFile(adapter,'# Fixture project\nBootstrap: contributions paused. Explicit decision required before resuming.\n');
 await writeFile(join(data,'state.json'),JSON.stringify({assignments:{},projects:[{id:'fixture',repo:'owner/fixture',name:'Fixture',adapter,contributionPaused:false,repairOnly:false,contributionLimit:5}],settings:{agent:'codex'},monitor:{on:false,authority:true}}));
 const probe=net.createServer();await new Promise(r=>probe.listen(0,'127.0.0.1',r));const port=probe.address().port;await new Promise(r=>probe.close(r));
 const child=spawn(process.execPath,['--import',new URL('./helpers/available-disk.mjs',import.meta.url).href,'server.js'],{cwd:resolve('.'),env:{...process.env,PATH:bin+':'+process.env.PATH,WARPSPEED_CODEX_BIN:join(bin,'codex'),WARPSPEED_DATA_DIR:data,WARPSPEED_SETUP:'off',PORT:String(port)},stdio:['ignore','pipe','pipe']});let log='';child.stdout.on('data',d=>log+=d);child.stderr.on('data',d=>log+=d);
 const api=async(path,body)=>{const r=await fetch(`http://127.0.0.1:${port}`+path,body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{});const json=await r.json();assert.ok(r.ok,JSON.stringify(json));return json;};
 try{
  for(let i=0;i<300&&!log.includes('Warp Speed is ready');i++)await sleep(30);assert.match(log,/Warp Speed is ready/);
  for(const [mode,status,count] of [['recover','completed',2],['live','completed',2],['repeat','failed',2],['auth','failed',1],['research','completed',1]]){
   await writeFile(join(bin,'mode'),mode);await writeFile(join(bin,'counter'),'0');await writeFile(join(bin,'turns'),'');
   const start=await api('/api/commands',{command:'status',target:'fixture',issueTask:mode==='research'?'assess':'discover',issueUrls:mode==='research'?['https://github.com/owner/fixture/issues/1']:[]});let run;
   for(let i=0;i<250;i++){run=(await api('/api/state')).runs.find(r=>r.id===start.id);if(run.finishedAt)break;await sleep(30);}
   assert.equal(run.status,status,JSON.stringify({error:run.error,log:log.slice(-500)}));assert.equal(Number(await readFile(join(bin,'counter'),'utf8')),count);
   const turns=(await readFile(join(bin,'turns'),'utf8')).trim().split('\n').map(JSON.parse);
   for(const turn of turns){assert.ok(turn.args.includes('default_permissions="warpspeed-read"'));assert.ok(!turn.args.includes('resume'));assert.ok(!turn.args.includes('danger-full-access'));if(mode!=='research')assert.ok(turn.input.includes(SCREEN_READ_RULES));assert.ok(turn.input.includes('\"mode\":\"Contribute\",\"openPRTarget\":5'));assert.match(turn.input,/supersede stale local bootstrap text/);}
   if(mode==='recover'){assert.equal(run.issueShortlist.issues[0].status,'ready');assert.ok(run.triageRecovery);assert.match(turns[1].input,/one recovery attempt|Recover this incomplete triage once/);assert.doesNotMatch(run.report||'',/Screening did not complete/);}
   if(mode==='research'){assert.equal(run.issueShortlist.issues[0].status,'ready');assert.equal(run.triageRecovery,undefined);assert.match(turns[0].input,/Bootstrap: contributions paused/);}
   if(mode==='live'){assert.equal(run.issueShortlist.issues.length,5);assert.ok(run.screenEnough);assert.equal(run.issueShortlist.error,null);}
   if(mode==='repeat')assert.match(run.error,/redirection/);
   if(mode==='auth'){assert.equal(run.triageRecovery,undefined);assert.match(run.error,/not logged in/);}
  }
 }finally{child.kill('SIGTERM');await new Promise(r=>child.once('exit',r));await rm(dir,{recursive:true,force:true});}
});
