// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import {open,readdir,readFile,stat} from 'node:fs/promises';
import {statSync} from 'node:fs';
import {homedir} from 'node:os';
import {join,resolve} from 'node:path';

// What filled a Codex run's context window, measured from its session log. Every model request records the input
// tokens it carried; the growth between two requests is split across what the agent read in between, weighted by
// the size of each command's output.

const DEFAULT_CAP=10000;
export const CONTEXT_REGIONS=['codex','prompt','milo','adapter','project','github','code','checks','edit','agent'];

const RULES=[
 ['edit',/apply_patch|\*\*\* Begin Patch/],
 ['adapter',/library\/projects\//],
 ['milo',/library\/|(?:^|[\s;&|])(?:cat|sed -n \S+|nl -ba)\s+(?:\.\/)?SKILL\.md/],
 ['project',/AGENTS\.md|CLAUDE\.md|CONTRIBUTING|\.agents\/|\.claude\/|pull_request_template|\/skills\//],
 ['github',/(?:^|[\s;&|(])gh\s|ls-remote|git fetch/],
 ['checks',/(?:^|[\s;&|(])(?:npm (?:run|test|ci)|npx|pnpm|yarn|pytest|tox|make|cargo|go test|tsc|eslint|ruff|mypy|prek|pre-commit|vitest|jest|uv run|shellcheck|node --test|bash -n)\b/],
];
export const classify=cmd=>(RULES.find(([,re])=>re.test(cmd))||['code'])[0];

const unescape=s=>s.replace(/\\n/g,'\n').replace(/\\t/g,'\t').replace(/\\"/g,'"').replace(/\\\\/g,'\\');
const short=s=>String(s).replace(/^\/bin\/(?:ba|z)sh -lc /,'').replace(/\s+/g,' ').trim().slice(0,160);

function callCommands(p){
 const raw=String(p.input??p.arguments??'');
 if(p.name==='apply_patch'||/\*\*\* Begin Patch/.test(raw))return [{cmd:'apply_patch',cap:0}];
 const caps=[...raw.matchAll(/max_output_tokens"?\s*:\s*(\d+)/g)].map(m=>+m[1]);
 const cmds=[...raw.matchAll(/\bcmd"?\s*:\s*"((?:[^"\\]|\\.)*)"/g)].map(m=>unescape(m[1]));
 if(!cmds.length){try{const a=JSON.parse(raw);const c=Array.isArray(a.command)?a.command.join(' '):a.cmd||a.command;if(c)cmds.push(String(c));}catch{}}
 return (cmds.length?cmds:[p.name||'tool']).map((cmd,i)=>({cmd,cap:caps[i]??caps[0]??0}));
}

function outputPieces(p){
 const out=p.output;
 const texts=Array.isArray(out)?out.map(o=>o?.text??''):[typeof out==='string'?out:JSON.stringify(out??'')];
 const pieces=[];
 for(const t of texts){
  let j=null;try{j=JSON.parse(t);}catch{}
  if(j&&typeof j==='object'&&'output' in j)pieces.push({chars:String(j.output).length,original:+j.original_token_count||0,text:String(j.output)});
  else pieces.push({chars:t.length,original:0,text:t,header:/^Script completed|^Wall time/.test(t)});
 }
 return pieces;
}

const fileSplit=(cmd,sizeOf)=>{
 const m=cmd.match(/^\s*cat\s+([^;|&<>]+)$/);if(!m||!sizeOf)return null;
 const files=m[1].trim().split(/\s+/);if(files.length<2)return null;
 const by={};for(const f of files){const s=sizeOf(f);if(s)by[classify(f)]=(by[classify(f)]||0)+s;}
 const total=Object.values(by).reduce((a,b)=>a+b,0);
 return total&&Object.keys(by).length>1?Object.entries(by).map(([k,v])=>[k,v/total]):null;
};

export function measureContext(text,{sizeOf=null}={}){
 const lines=String(text).split('\n').map(l=>{try{return JSON.parse(l);}catch{return null;}}).filter(Boolean);
 if(!lines.length)return null;
 const t0=Date.parse(lines[0].timestamp)||0,calls=new Map();
 let window=0,prev=null,bootPrompt=0,now=[],next=[],carried=[],compactions=0,compactEvents=0,lastAt=0;
 const steps=[],cuts=[],seen=new Map();
 // A request's token count is logged after its own tool output, so that output first appears in the next request.
 const add=(cls,w,cmd,into=next)=>{if(w>0)into.push({cls,w,cmd});};
 for(const l of lines){
  const p=l.payload||{};
  if(/compact/i.test(l.type||'')||/compact/i.test(p.type||''))compactEvents++;
  if(l.type!=='response_item'&&p.type!=='token_count')continue;
  if(p.type==='message'&&p.role!=='assistant'){
   const chars=(p.content||[]).map(c=>c.text||'').join('').length;
   if(!prev)bootPrompt+=chars/4;else add('prompt',chars,'Milo follow-up prompt',now);
  }else if(p.type==='custom_tool_call'||p.type==='function_call'){
   calls.set(p.call_id,callCommands(p));
  }else if(p.type==='custom_tool_call_output'||p.type==='function_call_output'){
   const cmds=calls.get(p.call_id)||[{cmd:'tool',cap:0}];
   const pieces=outputPieces(p).filter(x=>!x.header);
   const paired=pieces.length===cmds.length;
   pieces.forEach((x,i)=>{
    const c=cmds[paired?i:0]||cmds[0];
    const split=fileSplit(c.cmd,sizeOf);
    if(split)for(const [cls,f] of split)add(cls,x.chars*f,c.cmd);else add(classify(c.cmd),x.chars,c.cmd);
    const warned=x.text.slice(0,300).match(/truncated output \(original token count: (\d+)\)/);
    const original=x.original||(warned?+warned[1]:0),cap=c.cap||DEFAULT_CAP;
    if(c.cmd!=='apply_patch'&&original>cap)cuts.push({cmd:short(c.cmd),original,kept:cap});
    const key=short(c.cmd);if(c.cmd!=='apply_patch'){const s=seen.get(key)||{cmd:key,count:0,chars:0};s.count++;if(s.count>1)s.chars+=x.chars;seen.set(key,s);}
   });
  }else if(p.type==='token_count'&&p.info?.last_token_usage){
   const u=p.info.last_token_usage,at=u.input_tokens||0;
   window=p.info.model_context_window||window;lastAt=(Date.parse(l.timestamp)-t0)/1000;
   if(prev&&at===prev.at&&(u.output_tokens||0)===prev.out)continue;
   if(!prev){prev={at,out:u.output_tokens||0};carried=next;next=[];now=[];continue;}
   const pending=[...carried,...now],delta=at-prev.at;
   carried=next;next=[];now=[];
   if(delta<0){compactions++;steps.push({t:Math.round(lastAt),at,d:delta,by:{},cmds:['Context compacted']});prev={at,out:u.output_tokens||0};continue;}
   const agent=Math.min(delta,prev.out),body=delta-agent,W=pending.reduce((a,x)=>a+x.w,0),by={};
   if(W>0)for(const x of pending)by[x.cls]=(by[x.cls]||0)+body*x.w/W;else if(body)by.agent=body;
   if(agent)by.agent=(by.agent||0)+agent;
   for(const k in by)by[k]=Math.round(by[k]);
   steps.push({t:Math.round(lastAt),at,d:delta,by,cmds:[...new Set(pending.filter(x=>x.cmd).map(x=>short(x.cmd)))].slice(0,8)});
   prev={at,out:u.output_tokens||0};
  }
 }
 if(!prev)return null;
 const first=lines.find(l=>l.payload?.type==='token_count'&&l.payload.info?.last_token_usage)?.payload.info.last_token_usage.input_tokens||0;
 const prompt=Math.min(first,Math.round(bootPrompt));
 const boot={codex:first-prompt,prompt};
 const totals={...boot};for(const s of steps)for(const [k,v] of Object.entries(s.by))totals[k]=(totals[k]||0)+v;
 const peak=Math.max(first,...steps.map(s=>s.at));
 const repeats=[...seen.values()].filter(s=>s.count>1).map(s=>({cmd:s.cmd,count:s.count,tokens:Math.round(s.chars/4)})).sort((a,b)=>b.tokens-a.tokens).slice(0,8);
 return {window,first,boot,peak,final:prev.at+prev.out,requests:steps.length+1,seconds:Math.round(lastAt),steps,totals,cuts,repeats,compactions:Math.max(compactions,compactEvents)};
}

const day=d=>[String(d.getFullYear()),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')];
export async function findSession(threadId,startedAt,base=join(process.env.CODEX_HOME||join(homedir(),'.codex'),'sessions')){
 if(!/^[\w-]+$/.test(String(threadId||'')))return null;
 const start=new Date(startedAt||Date.now());
 const days=[0,-1,1,...Array.from({length:12},(_,i)=>-(i+2))].map(k=>new Date(start.getTime()+k*864e5));
 for(const d of days){
  const dir=join(base,...day(d));
  const hit=(await readdir(dir).catch(()=>[])).find(f=>f.endsWith(`-${threadId}.jsonl`));
  if(hit)return join(dir,hit);
 }
 return null;
}

// Codex may accept a full-access request but start a read-only session.
// Only trust a local turn's policy, never a command error or model output.
const localFullRequest=r=>r.agent==='codex'&&!r.readOnly&&!r.remote&&r.permissions?.fullAccess===true&&r.threadId;
export async function observeCodexAccess(run,base){
 if(!localFullRequest(run))return;
 let file;
 try{
  const path=await findSession(run.threadId,run.startedAt,base);
  if(!path)return;
  file=await open(path,'r');
  const {buffer,bytesRead}=await file.read(Buffer.alloc(512*1024),0,512*1024,0);
  for(const line of buffer.toString('utf8',0,bytesRead).split('\n')){
   if(!line.includes('"turn_context"'))continue;
   let row;try{row=JSON.parse(line);}catch{continue;}
   if(row.type!=='turn_context'||!(Date.parse(row.timestamp)>=Date.parse(run.startedAt)))continue;
   const mode=row.payload?.sandbox_policy?.type;
   if(!['read-only','danger-full-access','workspace-write'].includes(mode))continue;
   run.codexSandbox=mode;
   if(run.agentInfo)run.agentInfo.access=mode==='read-only'?'Read only. Codex restricted the requested full access on this computer.':
    mode==='workspace-write'?'Codex granted workspace write access.':'Codex granted full access.';
   return mode;
  }
 }catch{/* Session logging is optional. */}
 finally{await file?.close().catch(()=>{});}
}

// Runs are newest first. Bound startup I/O and age out old machine policy.
export async function recentCodexAccess(runs,base,now=Date.now()){
 const recent=runs.filter(r=>localFullRequest(r)&&now-Date.parse(r.startedAt)<86400000).slice(0,16);
 const modes=await Promise.all(recent.map(r=>r.codexSandbox||observeCodexAccess(r,base)));
 return modes.find(Boolean);
}

const cache=new Map();
export async function runContext(run,root){
 if(!run?.threadId||(run.agent||'codex')!=='codex')return {error:'Only Codex runs record a context log.'};
 const file=await findSession(run.threadId,run.startedAt);
 if(!file)return {error:'The Codex session log for this run is no longer on this machine.'};
 const {mtimeMs}=await stat(file);
 const hit=cache.get(file);if(hit?.mtimeMs===mtimeMs)return hit.data;
 const sizeOf=f=>{for(const b of [root,join(root,'library')]){try{return statSync(resolve(b,f)).size;}catch{}}return 0;};
 const data=measureContext(await readFile(file,'utf8'),{sizeOf})||{error:'The session log has no model requests yet.'};
 cache.set(file,{mtimeMs,data});if(cache.size>40)cache.delete(cache.keys().next().value);
 return data;
}
