// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

const dateLabel=day=>new Date(day+'T12:00:00').toLocaleDateString('en-US',{month:'short',day:'numeric'});
function duration(ms){
 if(ms==null)return '—';
 const minutes=Math.round(ms/60000),hours=Math.floor(minutes/60);
 if(!minutes)return '&lt;1m';
 if(!hours)return minutes+'m';
 return hours>=24?`${Math.floor(hours/24)}d ${hours%24}h`:`${hours}h ${minutes%60}m`;
}
function gauge(value,total,caption){
 const ratio=total?value/total:0;
 const point=(fraction,radius)=>{
  const a=(150+240*fraction)*Math.PI/180;
  return [(132+radius*Math.cos(a)).toFixed(2),(119+radius*Math.sin(a)).toFixed(2)];
 };
 let lines='';
 for(let i=0;i<60;i++){
  const f=(i+.5)/60;
  lines+=`<path stroke="${f<=ratio?'currentColor':'var(--line)'}" d="M${point(f,90)} L${point(f,106)}"/>`;
 }
 for(let i=0;i<=20;i++)lines+=`<path stroke="var(--line-strong)" stroke-width="1.4" d="M${point(i/20,81)} L${point(i/20,i%5?78:74)}"/>`;
 const [x,y]=point(ratio,98);
 return `<div class="fh-dial"><svg viewBox="0 0 264 186" aria-hidden="true" stroke-width="4.8" stroke-linecap="round">
  ${lines}${total?`<circle cx="${x}" cy="${y}" r="6" fill="currentColor" stroke="var(--surface)" stroke-width="2.6"/>`:''}</svg>
  <div><strong>${total?Math.round(ratio*100)+'<small>%</small>':'—'}</strong>${total?caption:'No outcomes yet'}</div></div>`;
}
const labels={ready:'Ready for review',approval:'Maintainer approval required',stalled:'Failed to progress'};
const keys=Object.keys(labels);
function chart(daily,total){
 const sums=daily.map(d=>keys.reduce((v,k)=>v+d[k],0));
 const step=Math.max(1,Math.ceil(Math.max(...sums)/4));
 const legend=keys.map(k=>`<span><i class="fh-${k}"></i>${labels[k]} <b>${daily.reduce((n,d)=>n+d[k],0)}</b></span>`).join('');
 const guides=Array.from({length:5},(_,i)=>`<div class="fh-guide" style="bottom:${i*25}%"><span>${step*i}</span></div>`).join('');
 const bars=daily.map((d,i)=>{
  const tip=[dateLabel(d.day),...keys.map(k=>labels[k]+' '+d[k])].join(' · ');
  const segments=keys.filter(k=>d[k]).map(k=>`<i class="fh-${k}" style="height:${100*d[k]/(step*4)}%"></i>`).join('');
  return `<button type="button" class="fh-bar" id="fh-${d.day}" aria-label="${tip}" data-tip="${tip}" data-do="healthDetail">
   ${segments}<span>${dateLabel(d.day)}</span></button>`;
 }).join('');
 return `<div class="fh-legend"><b>${total} ${total===1?'PR':'PRs'}</b>${legend}</div>
  <div class="fh-chart" data-days="${daily.length}">${guides}${bars}${total?'':'<span class="fh-empty">No recorded PR outcomes in this period</span>'}</div>`;
}

export function renderHealth(data,days,{icon,esc}){
 const w=data.windows[days],list=data.stalled,{executing,limit,commands}=data.workers;
 const help=text=>`<button class="fh-info" type="button" aria-label="${esc(text)}" data-tip="${esc(text)}" data-do="healthDetail">i</button>`;
 const issue=p=>`<button type="button" class="fh-issue" data-do="prDetail" data-id="${esc(p.id)}">
  ${icon('pr')}<span><b>${p.kind} · ${esc(p.repo.split('/').pop())} #${Number(p.number)}</b><small>${esc(p.reason)}</small></span>
  <time>${duration(Date.parse(data.asOf)-p.since)}</time></button>`;
 const pair=x=>`<b>${x.first} / ${x.total}</b>`;
 const retry=w.total-w.first;
 const ticks=Array.from({length:limit},(_,i)=>`<i class="${i<executing?'on':''}"></i>`).join('');
 const seconds=data.uptimeSeconds;
 const uptime=seconds<3600?`${Math.floor(seconds/60)}m ${seconds%60}s`:duration(seconds*1000);
 return `<div class="fh">
  <div class="fh-cards">
   <section class="fh-panel">
    <h2>${icon('check')}First-pass success${help('One Build or Repair round reached Ready for review or Maintainer approval required without recorded human help. CI waits, hosted retries and optional evidence do not add rounds.')}</h2>
    ${gauge(w.first,w.total,'in one round')}
    <div class="fh-line">${w.total?`${w.first} of ${w.total} reached a target in one round`:'No measured attempts'}</div>
    <div class="fh-split"><span>Build ${pair(w.build)}</span><span>Repair ${pair(w.repair)}</span></div>
   </section>
   <section class="fh-panel fh-recovery">
    <h2>${icon('activity')}Autonomous recovery${help('Of PRs that missed the first pass, how many reached a target without a manual retry or an agent note from the user? Active work and external waits are excluded.')}</h2>
    ${gauge(w.recovered,retry,'without human help')}
    <div class="fh-line">${retry?`${w.recovered} of ${retry} recovered automatically`:'No recovery needed yet'}</div>
    <div class="fh-split"><span>Assisted <b>${w.assisted}</b></span><span>Still stalled <b>${retry-w.assisted-w.recovered}</b></span></div>
   </section>
   <section class="fh-panel fh-attention">
    <h2>${icon('alert')}Needs attention</h2>
    <div class="fh-totals"><div><strong>${list.length}</strong>Stalled PRs now</div><div><strong>${w.interventions}</strong>Human interventions ${help('Distinct PRs in these outcomes with a manual retry or a user note. Initial launches and maintainer approvals are excluded.')}</div></div>
    <div class="fh-issues">${list.map(issue).join('')||`<div class="fh-clear">${icon('check')}No overdue repairs</div>`}</div>
    <small>A PR appears here after an hour with an overdue next step.</small>
   </section>
  </div>
  <section class="fh-panel fh-outcomes">
   <h2>${icon('bars')}Daily PR outcomes${help('The latest measured outcome per PR, dated by the server. Failed to progress means a next step is over an hour overdue. An active retry can clear it.')}<small>${dateLabel(w.daily[0].day)} – ${dateLabel(w.daily.at(-1).day)}</small></h2>
   <div class="fh-trend"><div>${chart(w.daily,w.total)}</div>
    <aside><h3>${icon('clock')}Median time to target ${help('Time from the first attempt in a cycle to a confirmed target, including retries and CI waits. Excludes unresolved PRs.')}</h3>
     <strong>${duration(w.median)}</strong><div>Build <b>${duration(w.build.median)}</b></div><div>Repair <b>${duration(w.repair.median)}</b></div>
     <div class="fh-rate">Handoffs per 100 agent-hours ${help('Distinct PRs reaching Ready for review or Maintainer approval required during measured Build and Repair work. Excludes polling, optional evidence and runs before timing began.')}<b>${w.per100Hours==null?'—':w.per100Hours.toFixed(1)}</b></div>
     <small class="fh-coverage">${w.agentHours?`${w.handoffs} PRs · ${duration(w.agentHours*3600000)} measured`:'Awaiting timed runs'}</small></aside>
   </div>
   ${w.incomplete?'<small class="fh-partial">Partial history · Some older outcomes lack verified dates.</small>':''}
  </section>
  <footer class="fh-snapshot">
   <span>Server snapshot</span>
   <span><i class="fh-led"></i>Server uptime <b>${uptime}</b></span>
   <span>${icon('cpu')}Worker utilization <b>${limit?Math.round(executing/limit*100)+'%':'—'}</b><span class="fh-ticks" aria-hidden="true">${ticks}</span><b>${executing} / ${limit}</b></span>
   <span><b>${commands}</b> local command${commands===1?'':'s'}</span>
  </footer>
 </div>`;
}
