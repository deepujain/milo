#!/usr/bin/env node
// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

/* Warp Speed's Perplexity agent. Warp Speed starts it like any agent CLI: -p, the prompt on stdin, stream-json out.
   The worker side (a Perplexity Computer session) uses the other commands: jobs, claim, env, event, command, finish, beat. */
import {stat,open} from 'node:fs/promises';
import {join} from 'node:path';
import {JOB_ENV,fileJob,listJobs,claimJob,appendEvent,finishJob,readResult,readJob,beat,perplexityConnection,textEvent,commandEvent,bridgeDir} from '../lib/perplexity-bridge.js';
const argv=process.argv.slice(2),out=v=>process.stdout.write(JSON.stringify(v)+'\n');
const flag=n=>{const i=argv.indexOf(n);return i<0?'':argv[i+1]||'';};
const flags=n=>argv.flatMap((a,i)=>a===n?[argv[i+1]]:[]).filter(Boolean);
const stdin=async()=>{let s='';for await(const c of process.stdin)s+=c;return s;};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function run(){
 const prompt=await stdin();if(!prompt.trim())throw Error('No prompt on stdin.');
 const events=id=>join(bridgeDir(),'jobs',`${id}.events.jsonl`),resume=flag('--resume');
 let offset=resume?await stat(events(resume)).then(s=>s.size,()=>0):0;
 const job=await fileJob({prompt,model:flag('--model'),cwd:flag('--cwd')||process.cwd(),dirs:flags('--add-dir'),readOnly:argv.includes('--read-only'),fullAccess:argv.includes('--full-access'),resume});
 out({type:'system',subtype:'init',session_id:job.id,model:job.model});
 let stop=false;for(const s of ['SIGTERM','SIGINT'])process.on(s,()=>{stop=true;});
 const drain=async()=>{const f=await open(events(job.id),'r').catch(()=>null);if(!f)return;
  try{const {size}=await f.stat();if(size<=offset)return;const b=Buffer.alloc(size-offset);await f.read(b,0,b.length,offset);
   const text=b.toString('utf8'),end=text.lastIndexOf('\n')+1;offset+=Buffer.byteLength(text.slice(0,end));
   for(const line of text.slice(0,end).split('\n').filter(Boolean))try{out(JSON.parse(line));}catch{}}finally{await f.close();}};
 /* A job no worker has claimed yet is queued, not silent: while a worker beats, a queued line keeps Warp Speed's idle limit
    from stopping the run before it starts. Without a worker, nothing is printed and the idle limit still applies. */
 const queueMs=Number(process.env.WARPSPEED_PERPLEXITY_QUEUE_MS)||60000;let queuedAt=Date.now();
 const queued=async()=>{if(Date.now()-queuedAt<queueMs)return;queuedAt=Date.now();
  if((await readJob(job.id))?.status==='pending'&&(await perplexityConnection()).connected)out({type:'system',subtype:'queued',session_id:job.id});};
 // Like Claude Code, the final text arrives as an assistant message too: Warp Speed reads each round's report from those.
 for(;;){
  await drain();await queued();
  const r=await readResult(job.id);
  if(r){await drain();if(r.ok&&String(r.text).trim())out(textEvent(r.text));out(r.ok?{type:'result',subtype:'success',result:r.text,session_id:job.id}:{type:'result',subtype:'error',is_error:true,result:r.text||'The Perplexity worker reported an error.',session_id:job.id});return r.ok?0:1;}
  if(stop){await finishJob(job.id,{ok:false,text:'Warp Speed stopped this run.'}).catch(()=>{});return 1;}
  await sleep(Number(process.env.WARPSPEED_PERPLEXITY_POLL_MS)||2000);
 }
}
const id=()=>argv[1]||(()=>{throw Error('Name the job.');})();
const commands={
 '-p':run,
 '--version':async()=>{console.log('warpspeed-perplexity 1');return 0;},
 status:async()=>{const c=await perplexityConnection();console.log(c.connected?`Signed in as ${c.account} (Perplexity Computer)`:`Not signed in: ${c.message}`);return c.connected?0:1;},
 jobs:async()=>{out(await listJobs(undefined,flag('--status')||'pending'));return 0;},
 show:async()=>{out(await readJob(id()));return 0;},
 env:async()=>{const j=await readJob(id());if(!j)throw Error('Unknown Perplexity job.');for(const [k,v] of Object.entries({...JOB_ENV,...j.env}))console.log(`export ${k}=${JSON.stringify(String(v))}`);return 0;},
 claim:async()=>{out(await claimJob(id(),flag('--worker')||'perplexity'));return 0;},
 event:async()=>{await appendEvent(id(),textEvent(argv.slice(2).join(' ')||await stdin()));return 0;},
 command:async()=>{await appendEvent(id(),commandEvent(argv.slice(2).join(' ')));return 0;},
 finish:async()=>{const fail=argv.includes('--error');await finishJob(id(),{ok:!fail,text:await stdin()});return 0;},
 beat:async()=>{await beat(flag('--worker')||'perplexity');return 0;},
};
const cmd=commands[argv[0]];
if(!cmd){console.error('Usage: perplexity-agent.mjs -p [--model m] [--cwd dir] [--add-dir dir] [--read-only] [--resume id] < prompt\n       perplexity-agent.mjs jobs|show|env|claim|event|command|finish|beat|status');process.exit(2);}
// exitCode, not exit(): a piped stdout must drain first, or a long job list or event is cut short.
cmd().then(code=>{process.exitCode=code;},e=>{console.error(e.message);process.exitCode=1;});
