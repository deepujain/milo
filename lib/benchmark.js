// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import {spawn} from 'node:child_process';
import {readFile} from 'node:fs/promises';
import {agentRound} from './metrics.js';
import {roundKind} from './factory.js';
import {UPPER} from './brand.js';

/* Benchmark replay: past Goal rounds whose fix is known are played again with each benchmark configuration of the
   factory file, so a cheaper model or effort can be judged by what it gets right, not by what it costs alone. A case is
   an agent round that pushed a new head in a Goal that then reached ready for review or merged: that push is the fix
   that worked. Each replay gets the round's own request on the round's commit, in a scratch checkout it may not push
   from, and is scored on how much of that fix it reproduced. */
const t=s=>Date.parse(s)||0;

export function benchCases(runs,prs,{limit=20,kinds=['ci','e2e','review']}={}){
 const byId=new Map(prs.map(p=>[p.id,p])),out=[];
 for(const run of runs){
  if(!['rfr','merged'].includes(run.goal?.end?.kind)||(run.agent||'codex')!=='codex'||(run.prIds||[]).length!==1)continue;
  const pr=byId.get(run.prIds[0]);if(!pr)continue;
  const rounds=run.goal.rounds||[];
  rounds.forEach((r,i)=>{
   if(r.local||!agentRound(r)||!kinds.includes(roundKind(r.signature)))return;
   const next=rounds.slice(i+1).find(x=>x.head&&x.head!==r.head)?.head||(run.goal.end.head!==r.head?run.goal.end.head:'');
   // Of several rounds on one head, the last is the one whose push was the fix.
   if(!r.head||!next||rounds.slice(i+1).some(x=>x.head===r.head&&!x.local&&agentRound(x)))return;
   out.push({id:`${run.id}:${r.round}`,run:run.id,round:r.round,kind:roundKind(r.signature),signature:String(r.signature||'').slice(0,200),pr:pr.number,repo:pr.repo,url:pr.url,head:r.head,fixHead:next,at:r.at});
  });
 }
 return out.sort((a,b)=>t(b.at)-t(a.at)).slice(0,limit);
}

/* The request a round sent, read from its run's log: the prompt that opens with that round's number. */
export function roundPrompt(log,round){
 const blocks=String(log||'').split(/\n(?=\[\d{4}-\d\d-\d\dT[\d:.]+Z\] \w+\n)/);
 const hit=blocks.findLast(b=>new RegExp(`^\\[[^\\]]+\\] prompt\\n${UPPER} GOAL, round ${round} of \\d+\\.`).test(b.trimStart()));
 return hit?hit.trimStart().replace(/^\[[^\]]+\] prompt\n/,'').trim():null;
}

export const replayPrompt=({url,head},request)=>`BENCHMARK REPLAY: this is a scratch checkout of ${url} at commit ${head.slice(0,7)}, made to measure how an agent handles one past request. Work only in this checkout. Make the fix the request below asks for, then stop and leave your changes uncommitted. Do not commit, push, comment, rerun CI, call any GitHub write, or touch any other checkout; anything the request says about publishing, pushing, Warp Speed rounds or reports does not apply here. When you are done, say in one line what you changed.

The request, as it was sent then:
<<<
${request}
>>>`;

// Added lines of a unified diff, per file, trimmed, leaving out blank lines and lone brackets that match anything.
export function addedLines(patchByFile){
 const out=new Map();
 for(const [file,patch] of patchByFile){
  const lines=String(patch||'').split('\n').filter(l=>l.startsWith('+')&&!l.startsWith('+++')).map(l=>l.slice(1).trim()).filter(l=>l.length>2);
  out.set(file,lines);
 }
 return out;
}
const multiset=xs=>{const m=new Map();for(const x of xs)m.set(x,(m.get(x)||0)+1);return m;};
/* How much of the real fix a replay reproduced: the files both touched (Jaccard) and the added lines they share
   (F1 over the lines, counted with repeats), weighted toward the lines. 1 is the same change. */
export function fixScore(truth,replay){
 const tf=new Set(truth.keys()),rf=new Set(replay.keys());
 const files=tf.size||rf.size?[...tf].filter(f=>rf.has(f)).length/new Set([...tf,...rf]).size:0;
 const a=multiset([...truth.values()].flat()),b=multiset([...replay.values()].flat());
 let common=0;for(const [k,n] of a)common+=Math.min(n,b.get(k)||0);
 const na=[...a.values()].reduce((s,n)=>s+n,0),nb=[...b.values()].reduce((s,n)=>s+n,0);
 const lines=na&&nb?2*common/(na+nb):0;
 return {score:Math.round((0.4*files+0.6*lines)*100)/100,files:Math.round(files*100)/100,lines:Math.round(lines*100)/100,truthFiles:tf.size,replayFiles:rf.size};
}
// A git diff split per file, for replay changes read from the scratch checkout.
export function splitDiff(diff){
 const out=new Map();let file=null,buf=[];
 for(const line of String(diff||'').split('\n')){
  const m=/^diff --git a\/(.+?) b\/(.+)$/.exec(line);
  if(m){if(file)out.set(file,buf.join('\n'));file=m[2];buf=[];continue;}
  if(file)buf.push(line);
 }
 if(file)out.set(file,buf.join('\n'));
 return out;
}

/* One replay turn, spawned directly: the scratch checkout is its only writable place, and the thread id it reports
   finds its session log for the tokens it used. */
export function runReplay({binary,env,cmd,cwd,timeoutMs=30*60000,event,onStart}){
 return new Promise(resolve=>{
  const child=spawn(binary,cmd.args,{cwd,env,stdio:['pipe','pipe','pipe']});let buf='',threadId='',last='',err='';
  onStart?.(child);
  const timer=setTimeout(()=>{err='timed out';child.kill('SIGTERM');},timeoutMs);
  child.stdout.on('data',d=>{buf+=d;const lines=buf.split('\n');buf=lines.pop();for(const l of lines){try{const e=event(JSON.parse(l));if(e?.kind==='start'&&e.threadId)threadId=e.threadId;if(e?.kind==='final'||e?.kind==='message')last=e.text||last;if(e?.kind==='error')err=e.text;}catch{}}});
  child.stderr.on('data',d=>{err=(err+d).slice(-2000);});
  child.once('error',e=>{clearTimeout(timer);resolve({code:-1,threadId,last,error:e.message});});
  child.once('close',code=>{clearTimeout(timer);resolve({code,threadId,last:String(last).slice(0,600),error:code===0?'':String(err).trim().slice(-400)});});
  child.stdin.on('error',()=>{});child.stdin.end(cmd.input||'');
 });
}

/* The cases and configurations of one benchmark, cost against correctness per configuration. */
export function benchSummary(results){
 const by=new Map();
 for(const r of results){const x=by.get(r.config)||{config:r.config,model:r.model,effort:r.effort,n:0,done:0,score:0,usd:0,priced:0,mins:0,failed:0};x.n++;
  if(r.error){x.failed++;}else{x.done++;x.score+=r.score??0;x.mins+=r.mins||0;if(r.usd!=null){x.usd+=r.usd;x.priced++;}}by.set(r.config,x);}
 return [...by.values()].map(x=>({...x,score:x.done?Math.round(x.score/x.done*100)/100:null,usdPerCase:x.priced?Math.round(x.usd/x.priced*100)/100:null,minsPerCase:x.done?Math.round(x.mins/x.done*10)/10:null}));
}
export const readLog=file=>readFile(file,'utf8').catch(()=>'');
