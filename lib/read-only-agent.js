// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import {spawn} from 'node:child_process';
import {agentEvent,cleanDiagnostic} from './agent-runtime.js';
import {providerFailure} from '../public/agent-health.js';

// A helper turn must not turn an agent/account error into an empty successful answer.
export async function readAgentReply({binary,args,env,cwd,input='',agent,timeout,stopped=()=>false,onEvent=()=>{},onStart=()=>{}}){
 const child=spawn(binary,args,{env,cwd,stdio:['pipe','pipe','pipe']});
 let buffer='',last='',error='',stderr='',timedOut=false;
 /* The limit is for silence, as for full turns: each event restarts it, and a turn still working ends at twice the limit.
    A Perplexity job still waiting for a worker is queued, not working: both clocks start when a worker claims it. */
 let start=Date.now();
 const line=raw=>{let m;try{m=JSON.parse(raw);}catch{return;}if(m?.type==='system'&&m.subtype==='queued')start=Date.now();clearTimeout(timer);timer=arm();const e=agentEvent(agent,m);onEvent(m,child);if(e?.kind==='message'||e?.kind==='final')last=e.text;if(e?.kind==='error')error=cleanDiagnostic(e.text);};
 const arm=()=>setTimeout(()=>{timedOut=true;child.kill('SIGTERM');},Math.max(0,Math.min(timeout,start+2*timeout-Date.now())));let timer=arm();
 const watch=setInterval(()=>{if(stopped())child.kill('SIGTERM');},1000);
 child.stdout.on('data',chunk=>{buffer+=chunk.toString();const lines=buffer.split('\n');buffer=lines.pop();for(const raw of lines)line(raw);});
 child.stderr.on('data',chunk=>{stderr=cleanDiagnostic((stderr+chunk.toString()).slice(-12000));});
 child.stdin.on('error',()=>{});onStart(child);child.stdin.end(input);
 const code=await new Promise((ok,fail)=>{child.on('error',fail);child.on('close',ok);}).finally(()=>{clearTimeout(timer);clearInterval(watch);});
 if(buffer.trim())line(buffer);
 if(code!==0||timedOut||error||!last||providerFailure(stderr))throw Error(error||stderr.trim()||`${agent} ${timedOut?'timed out':`exited with code ${code} without a response`}.`);
 return last;
}
