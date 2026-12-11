// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import os from 'node:os';

/* What this Mac is spending on CPU and memory, and how much of it is Warp Speed's agents. Every agent runs in its own
   process group, so one ps read sums each run's agent with every tool it started. CPU is the share of the whole Mac:
   ps reports percent of one core, so a process at 400 on a ten-core Mac uses 40 percent of it. */
export function parsePs(text){
 return String(text).split('\n').map(l=>/^\s*(\d+)\s+(\d+)\s+(\d+)\s+([\d.]+)\s+(\d+)\s+(.+)$/.exec(l)).filter(Boolean)
  .map(m=>({pid:+m[1],ppid:+m[2],pgid:+m[3],cpu:+m[4],rss:+m[5]*1024,name:m[6].trim().split('/').pop()}));
}
// Warp Speed's processes: its own group, every agent's group, and anything whose parents lead back to one of them.
export function warpspeedPids(procs,pgids){
 const byPid=new Map(procs.map(p=>[p.pid,p])),own=new Map();
 const mine=p=>{if(own.has(p.pid))return own.get(p.pid);own.set(p.pid,false);
  const parent=byPid.get(p.ppid),v=pgids.has(p.pgid)||Boolean(parent&&parent.pid>1&&mine(parent));own.set(p.pid,v);return v;};
 return new Set(procs.filter(mine).map(p=>p.pid));
}

/* macOS memory as Activity Monitor counts it: app memory (anonymous pages not marked purgeable), wired, and the
   compressor. Free pages alone undercount, because macOS keeps file cache in memory until something needs it. */
export function parseVmStat(text){
 const page=Number(/page size of (\d+) bytes/.exec(text)?.[1])||16384,n=k=>Number(new RegExp(`${k}:\\s+(\\d+)`).exec(text)?.[1])||0;
 const app=n('Anonymous pages')?Math.max(0,n('Anonymous pages')-n('Pages purgeable')):n('Pages active');
 return (app+n('Pages wired down')+n('Pages occupied by compressor'))*page;
}
export const parseSwap=text=>{const v=k=>{const m=new RegExp(`${k} = ([\\d.]+)([KMG])`).exec(text);return m?Number(m[1])*{K:1024,M:1024**2,G:1024**3}[m[2]]:0;};return {total:v('total'),used:v('used')};};
export const PRESSURE={1:'normal',2:'warning',4:'critical'};

let lastCpu=null;
// Busy share of all cores since the last read; the first read has nothing to compare with and uses the load average.
export function cpuBusy(cpus=os.cpus(),load=os.loadavg()[0]){
 const t=cpus.reduce((s,c)=>{const v=c.times;s.idle+=v.idle;s.total+=v.user+v.nice+v.sys+v.idle+v.irq;return s;},{idle:0,total:0});
 const prev=lastCpu;lastCpu=t;
 if(!prev||t.total<=prev.total)return Math.min(100,Math.round(load/cpus.length*100));
 return Math.round((1-(t.idle-prev.idle)/(t.total-prev.total))*100);
}

export function resourceReport({procs,groups,self,cores,cpu,load,memory}){
 const share=v=>Math.round(v/cores*10)/10,sum=list=>({cpu:share(list.reduce((s,p)=>s+p.cpu,0)),rss:list.reduce((s,p)=>s+p.rss,0),procs:list.length,top:[...list].sort((a,b)=>b.cpu-a.cpu||b.rss-a.rss)[0]?.name||''});
 const byGroup=new Map();for(const p of procs){const l=byGroup.get(p.pgid);if(l)l.push(p);else byGroup.set(p.pgid,[p]);}
 const runs=groups.map(({runId,pgid})=>({runId,...sum(byGroup.get(pgid)||[])})).filter(r=>r.procs);
 const agents=runs.reduce((s,r)=>({cpu:s.cpu+r.cpu,rss:s.rss+r.rss,procs:s.procs+r.procs}),{cpu:0,rss:0,procs:0});
 /* Many processes share one app's name (browser helpers, language servers), so the heaviest list sums them by name,
    keeping what Warp Speed started apart from the same app started by anything else. */
 const ours=warpspeedPids(procs,new Set([self,...groups.map(g=>g.pgid)])),apps=new Map();
 for(const p of procs){const warpspeed=ours.has(p.pid),key=`${warpspeed}:${p.name}`,a=apps.get(key)||{name:p.name,warpspeed,cpu:0,rss:0,procs:0};a.cpu+=p.cpu;a.rss+=p.rss;a.procs++;apps.set(key,a);}
 const heavy=[...apps.values()].map(a=>({...a,cpu:share(a.cpu)}));
 return {at:new Date().toISOString(),cores,cpu,load,memory,
  warpspeed:sum(byGroup.get(self)||procs.filter(p=>p.pid===self)),agents:{...agents,cpu:Math.round(agents.cpu*10)/10,runs:runs.length},
  runs:runs.sort((a,b)=>b.cpu-a.cpu||b.rss-a.rss),
  byCpu:[...heavy].sort((a,b)=>b.cpu-a.cpu).slice(0,8),byMemory:[...heavy].sort((a,b)=>b.rss-a.rss).slice(0,8)};
}
