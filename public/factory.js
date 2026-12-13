// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

// Factory style's live assembly line: maps Warp Speed directly to a physical factory floor
// (Raw Materials -> Production Line -> Machine Operators -> Quality Control -> Repair Dept -> Finished Goods).
// Mounted on <body> outside #app so frequent app re-renders never reset the belt; removed immediately on leaving Factory.

export const FACTORY_ICON='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 20V9l6 4V9l6 4V4h6v16H2z"/><path d="M17 10h.01M17 14h.01M11 16h.01M6 16h.01"/></svg>';

// Robotic PR assembly cart on wheels for the PR Journey conveyor track.
export const CART_SVG='<svg viewBox="0 0 56 38" aria-hidden="true" focusable="false"><g class="fc-crate"><rect x="12" y="5" width="32" height="17" rx="3" class="fc-box"/><path d="M12 11h32" class="fc-strap"/><rect x="23" y="8" width="10" height="6" rx="1.2" class="fc-tag"/><path d="M26 11h4" class="fc-tag-line"/></g><rect x="6" y="21" width="44" height="6" rx="2" class="fc-chassis"/><rect x="8" y="23" width="6" height="2" rx="1" class="fc-led"/><circle cx="15" cy="30.5" r="5" class="fc-wheel"/><circle cx="15" cy="30.5" r="1.8" class="fc-hub"/><circle cx="41" cy="30.5" r="5" class="fc-wheel"/><circle cx="41" cy="30.5" r="1.8" class="fc-hub"/></svg>';

const GEAR_SVG='<svg class="fc-roller-gear" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7zm9.4 2.4-1.8-.3a7.6 7.6 0 0 0-.7-1.7l1.1-1.5a.8.8 0 0 0-.1-1l-1.3-1.3a.8.8 0 0 0-1-.1l-1.5 1.1a7.6 7.6 0 0 0-1.7-.7l-.3-1.8a.8.8 0 0 0-.8-.6h-1.8a.8.8 0 0 0-.8.6l-.3 1.8a7.6 7.6 0 0 0-1.7.7L6.4 5a.8.8 0 0 0-1 .1L4.1 6.4a.8.8 0 0 0-.1 1l1.1 1.5a7.6 7.6 0 0 0-.7 1.7l-1.8.3a.8.8 0 0 0-.6.8v1.8a.8.8 0 0 0 .6.8l1.8.3c.2.6.4 1.2.7 1.7L4 17.8a.8.8 0 0 0 .1 1l1.3 1.3a.8.8 0 0 0 1 .1l1.5-1.1c.5.3 1.1.5 1.7.7l.3 1.8a.8.8 0 0 0 .8.6h1.8a.8.8 0 0 0 .8-.6l.3-1.8c.6-.2 1.2-.4 1.7-.7l1.5 1.1a.8.8 0 0 0 1-.1l1.3-1.3a.8.8 0 0 0 .1-1l-1.1-1.5c.3-.5.5-1.1.7-1.7l1.8-.3a.8.8 0 0 0 .6-.8v-1.8a.8.8 0 0 0-.6-.8z"/></svg>';

const DEFAULT_CRATES=[
 {code:'RAW · ISSUES',tone:'cyan'},
 {code:'LINE · AGENTS',tone:'amber'},
 {code:'QC · REVIEW',tone:'purple'},
 {code:'REPAIR · BAY',tone:'amber'},
 {code:'GOODS · RFR',tone:'green'},
 {code:'KAIZEN · LEARN',tone:'cyan'}
];

export const FACTORY_DEPARTMENTS={
 projects:'Production Planner · Plant Floor',
 workspace:'Production Line · Workstations',
 prs:'Finished Goods · Pull Requests',
 activity:'Machine Operators · Live Telemetry',
 nudge:'Factory Manager · Shepherd',
 factory:'Production Metrics · Cycle Time & Yield',
 improve:'Continuous Improvement · Kaizen',
 skills:'Standard Operating Procedures',
 guide:'Factory Manual',
 settings:'Plant Controls'
};

function snapshot(state){
 const prs=state?.prs||[],runs=state?.runs||[];
 const active=runs.filter(r=>r.status==='running');
 const open=prs.filter(p=>p.state==='OPEN'&&!p.watch);
 const qc=active.filter(r=>r.intent==='testing'||r.intent==='lean'||r.reviewTask).length;
 const repair=active.filter(r=>!r.intent&&!r.issueTask&&!r.reviewTask).length;
 const goods=open.filter(p=>p.readiness?.head===p.headRefOid&&p.readiness?.state==='handoff').length;
 const merged=prs.filter(p=>p.state==='MERGED'&&!p.watch).length;
 const crates=[];
 for(const r of active.slice(0,4)){
  const pr=r.prIds?.length?prs.find(p=>p.id===r.prIds[0]):null;
  const tag=r.intent==='testing'?'QC':r.intent==='lean'?'QC':r.issueTask?'RAW':'REPAIR';
  const tone=tag==='QC'?'purple':tag==='RAW'?'cyan':'amber';
  crates.push({code:pr?`${tag} #${pr.number}`:`${tag} · OP`,tone});
 }
 for(const p of open.filter(x=>x.readiness?.head===x.headRefOid&&x.readiness?.state==='handoff').slice(0,3)){
  crates.push({code:`GOODS #${p.number}`,tone:'green'});
 }
 while(crates.length<6)crates.push(DEFAULT_CRATES[crates.length%DEFAULT_CRATES.length]);
 return {operators:active.length,qc,repair,goods,merged,open:open.length,crates};
}

function beltHTML(crates){
 return [...crates,...crates].map((c,i)=>
  `<span class="fc-item is-${c.tone}" style="--fc-i:${i}"><i class="fc-item-led"></i><b>${c.code}</b></span>`
 ).join('');
}

export function startFactory({doc=document,reducedMotion=()=>false,getState=()=>null}={}){
 const bar=doc.createElement('div');
 bar.className='ws-conveyor';
 bar.setAttribute('aria-hidden','true');
 bar.innerHTML=`
  <div class="fc-stations">
   <span class="fc-stat" data-k="ops" title="Machine Operators (active coding agents)"><i class="fc-dot is-amber"></i><em>OPS</em><b>0</b></span>
   <span class="fc-stat" data-k="qc" title="Quality Control (review & tests)"><i class="fc-dot is-purple"></i><em>QC</em><b>0</b></span>
   <span class="fc-stat" data-k="repair" title="Repair Department"><i class="fc-dot is-amber"></i><em>REPAIR</em><b>0</b></span>
   <span class="fc-stat" data-k="goods" title="Finished Goods ready for review"><i class="fc-dot is-green"></i><em>GOODS</em><b>0</b></span>
  </div>
  <span class="fc-roller is-left">${GEAR_SVG}</span>
  <div class="fc-track"><div class="fc-tread"></div><div class="fc-belt">${beltHTML(DEFAULT_CRATES)}</div></div>
  <span class="fc-gantry" aria-hidden="true"><i class="fc-arm"></i><i class="fc-spark"></i></span>
  <span class="fc-roller is-right">${GEAR_SVG}</span>
  <div class="fc-mgr" title="Factory Manager (Orchestrator / Shepherd)"><i class="fc-dot is-green"></i><span>MGR</span></div>
 `;
 const belt=bar.querySelector('.fc-belt');
 const nums={
  ops:bar.querySelector('[data-k="ops"] b'),
  qc:bar.querySelector('[data-k="qc"] b'),
  repair:bar.querySelector('[data-k="repair"] b'),
  goods:bar.querySelector('[data-k="goods"] b')
 };
 let lastKey='';
 function update(){
  const snap=snapshot(getState());
  if(nums.ops)nums.ops.textContent=String(snap.operators);
  if(nums.qc)nums.qc.textContent=String(snap.qc);
  if(nums.repair)nums.repair.textContent=String(snap.repair);
  if(nums.goods)nums.goods.textContent=String(snap.goods);
  const key=snap.crates.map(c=>c.code).join('|');
  if(key!==lastKey&&belt){lastKey=key;belt.innerHTML=beltHTML(snap.crates);}
 }
 const syncMotion=()=>bar.classList.toggle('is-still',Boolean(doc.hidden||reducedMotion()));
 syncMotion();
 update();
 doc.body.append(bar);
 const onVis=()=>syncMotion();
 doc.addEventListener('visibilitychange',onVis);
 return {
  update,
  stop(){
   doc.removeEventListener('visibilitychange',onVis);
   bar.remove();
  }
 };
}
