// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

// Draws what filled a Codex run's context window: a memory bar, the fill over every model request, the request
// the user picks, health checks and the largest additions. Data comes from /api/runs/:id/context.

export const REGIONS={
 codex:{label:'Codex system and tools',color:'#0ea5e9',note:'Codex base instructions, tool definitions and the environment block, loaded before the first request.'},
 prompt:{label:'Warp Speed prompt',color:'var(--amethyst)',note:'The command prompt Warp Speed sends, plus any follow-up prompts in later rounds.'},
 warpspeed:{label:'Warp Speed skills',color:'var(--sapphire)',note:'Shared Warp Speed guidance the agent read from the library.'},
 adapter:{label:'Project adapter',color:'#6366f1',note:'The project adapter and its references under library/projects.'},
 project:{label:'Repo guidance',color:'var(--emerald)',note:'The project repository\'s own AGENTS.md, CONTRIBUTING and agent skills.'},
 github:{label:'GitHub reads',color:'var(--topaz)',note:'PR, check, review and comment data fetched with gh.'},
 code:{label:'Code and files',color:'#14b8a6',note:'Source, diffs, logs and other files the agent read.'},
 checks:{label:'Checks and tests',color:'#f97316',note:'Output from linters, type checks, builds and tests.'},
 edit:{label:'Edits',color:'#84cc16',note:'Patches the agent applied and their results.'},
 agent:{label:'Agent reasoning and replies',color:'#ec4899',note:'What the agent itself wrote: reasoning, messages and tool calls.'},
};
const ORDER=Object.keys(REGIONS);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const tok=n=>n>=1e6?`${(n/1e6).toFixed(1)}M`:n>=1e4?`${Math.round(n/1e3)}k`:n>=1e3?`${(n/1e3).toFixed(1)}k`:String(Math.round(n));
const pct=(a,b)=>b?Math.round(a/b*100):0;
const clock=s=>s>=3600?`${Math.floor(s/3600)}h ${Math.floor(s%3600/60)}m`:s>=60?`${Math.floor(s/60)}m ${s%60}s`:`${s}s`;

export function contextSeries(c){
 const acc={...c.boot},rows=[{at:c.first,t:0,by:{...acc}}];
 for(const s of c.steps){
  if(s.d<0){const k=s.at/Math.max(1,rows.at(-1).at);for(const r in acc)acc[r]=Math.round(acc[r]*k);}
  else for(const [r,v] of Object.entries(s.by))acc[r]=(acc[r]||0)+v;
  rows.push({at:s.at,t:s.t,by:{...acc}});
 }
 return rows;
}

export function contextHealth(c){
 const peak=pct(c.peak,c.window),out=[];
 out.push({tone:peak<50?'pass':peak<80?'warn':'fail',title:'Headroom',text:`Peak use was ${tok(c.peak)} of ${tok(c.window)} tokens (${peak}%). ${peak<50?'Plenty of room left.':peak<80?'Long runs past this point start to lose early detail.':'The run was close to the limit; Codex compacts or drops early context near the top.'}`});
 out.push(c.compactions?{tone:'warn',title:'Compaction',text:`Codex compacted the context ${c.compactions} time${c.compactions>1?'s':''}. Anything read before that survives only as a summary.`}:{tone:'pass',title:'Compaction',text:'The context was never compacted, so every read stayed in full.'});
 const lost=c.cuts.reduce((a,x)=>a+Math.max(0,x.original-x.kept),0);
 out.push(c.cuts.length?{tone:'warn',title:'Cut outputs',text:`${c.cuts.length} command output${c.cuts.length>1?'s were':' was'} longer than its cap, so the agent never saw about ${tok(lost)} tokens of it.`,items:c.cuts.slice().sort((a,b)=>(b.original-b.kept)-(a.original-a.kept)).slice(0,4).map(x=>`${tok(x.kept)} of ${tok(x.original)}: ${x.cmd}`)}:{tone:'pass',title:'Cut outputs',text:'Every command output fit within its cap.'});
 const rep=c.repeats.reduce((a,x)=>a+x.tokens,0);
 out.push(rep>c.peak*.05?{tone:'warn',title:'Repeated reads',text:`Running the same command again added ${tok(rep)} tokens (${pct(rep,c.peak)}% of the peak).`,items:c.repeats.slice(0,4).map(x=>`${x.count} runs, ${tok(x.tokens)} extra: ${x.cmd}`)}:{tone:'pass',title:'Repeated reads',text:rep?`Repeated commands added only ${tok(rep)} tokens.`:'No command ran twice.'});
 const guide=['prompt','warpspeed','adapter','project'].reduce((a,k)=>a+(c.totals[k]||0),0),share=pct(guide,c.peak);
 out.push({tone:share>45?'warn':'pass',title:'Guidance share',text:`Prompt, skills, adapter and repo guidance took ${tok(guide)} tokens (${share}% of the peak).${share>45?' Instructions are crowding out the work itself.':''}`});
 const big=c.steps.reduce((m,s)=>s.d>(m?.d||0)?s:m,null);
 if(big)out.push({tone:big.d>c.window*.1?'warn':'pass',title:'Largest single read',text:`One request added ${tok(big.d)} tokens (${pct(big.d,c.window)}% of the window).`});
 return out;
}

function memoryBar(c,focus){
 const segs=ORDER.filter(k=>c.totals[k]>0).map(k=>`<span class="ctx-seg${focus&&focus!==k?' dim':''}" style="width:${c.totals[k]/c.window*100}%;background:${REGIONS[k].color}" title="${esc(`${REGIONS[k].label}: ${tok(c.totals[k])} tokens`)}"></span>`).join('');
 return `<div class="ctx-bar" role="img" aria-label="${esc(`${pct(c.peak,c.window)}% of the context window used at peak`)}">${segs}<i class="ctx-mark" style="left:50%" title="Half the window"></i><i class="ctx-mark hot" style="left:80%" title="80% of the window"></i></div>`;
}

function legend(c,focus){
 return `<ul class="ctx-legend">${ORDER.filter(k=>c.totals[k]>0).map(k=>`<li><button type="button" class="ctx-key${focus===k?' on':''}${focus&&focus!==k?' dim':''}" data-do="ctxRegion" data-region="${k}" title="${esc(REGIONS[k].note)}" aria-pressed="${focus===k}"><i style="background:${REGIONS[k].color}"></i><span>${esc(REGIONS[k].label)}</span><b>${tok(c.totals[k])}</b><em>${pct(c.totals[k],c.peak)}%</em></button></li>`).join('')}</ul>`;
}

function fillChart(c,rows,sel,focus,live=false){
 const W=600,H=190,pad=4,n=rows.length,x=i=>pad+(n>1?i/(n-1):0)*(W-2*pad),y=v=>H-pad-v/c.window*(H-2*pad);
 const keys=ORDER.filter(k=>c.totals[k]>0),base=rows.map(()=>0);
 const areas=keys.map(k=>{
  const lo=base.slice(),hi=rows.map((r,i)=>base[i]+=r.by[k]||0);
  const d=`M${hi.map((v,i)=>`${x(i).toFixed(1)},${y(v).toFixed(1)}`).join('L')}L${lo.map((v,i)=>[i,v]).reverse().map(([i,v])=>`${x(i).toFixed(1)},${y(v).toFixed(1)}`).join('L')}Z`;
  return `<path d="${d}" fill="${REGIONS[k].color}" opacity="${focus&&focus!==k?.18:.85}"><title>${esc(REGIONS[k].label)}</title></path>`;
 }).join('');
 const lines=[.5,.8].map(f=>`<line x1="${pad}" x2="${W-pad}" y1="${y(c.window*f)}" y2="${y(c.window*f)}" class="ctx-grid${f>.6?' hot':''}"/><text x="${W-pad-2}" y="${y(c.window*f)-3}" text-anchor="end" class="ctx-axis">${f*100}%</text>`).join('');
 const colW=(W-2*pad)/Math.max(1,n-1);
 const cols=rows.map((r,i)=>i?`<rect x="${(x(i)-colW/2).toFixed(1)}" y="0" width="${colW.toFixed(1)}" height="${H}" class="ctx-col" data-do="ctxStep" data-i="${i}"><title>${esc(`Request ${i+1} at ${clock(r.t)}: ${tok(r.at)} tokens (${pct(r.at,c.window)}%), +${tok(c.steps[i-1].d)}`)}</title></rect>`:'').join('');
 const cursor=sel?`<line x1="${x(sel)}" x2="${x(sel)}" y1="0" y2="${H}" class="ctx-cursor"/><circle cx="${x(sel)}" cy="${y(rows[sel].at)}" r="4" class="ctx-dot"/>`:'';
 return `<svg class="ctx-chart" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Context fill over each model request">${lines}${areas}${cursor}${cols}</svg><div class="ctx-axis-row"><span>Start</span><span>${n} requests over ${clock(c.seconds)}</span><span>${live?'Now':'End'}</span></div>`;
}

function stepDetail(c,rows,i){
 const s=c.steps[i-1];if(!s)return '';
 const parts=ORDER.filter(k=>s.by[k]).map(k=>`<span class="ctx-chip"><i style="background:${REGIONS[k].color}"></i>${esc(REGIONS[k].label)} ${tok(s.by[k])}</span>`).join('');
 return `<section class="ctx-step"><header><b>Request ${i+1}</b><span>${clock(s.t)} in</span><span>${s.d<0?`${tok(-s.d)} freed`:`+${tok(s.d)}`}</span><span>${tok(s.at)} total (${pct(s.at,c.window)}%)</span><span class="ctx-nav"><button type="button" class="button ghost small" data-do="ctxStep" data-i="${Math.max(1,i-1)}" ${i<=1?'disabled':''} aria-label="Previous request">&lsaquo;</button><button type="button" class="button ghost small" data-do="ctxStep" data-i="${Math.min(rows.length-1,i+1)}" ${i>=rows.length-1?'disabled':''} aria-label="Next request">&rsaquo;</button></span></header>${parts?`<div class="ctx-chips">${parts}</div>`:''}${s.cmds.length?`<ul class="ctx-cmds">${s.cmds.map(x=>`<li><code>${esc(x)}</code></li>`).join('')}</ul>`:'<p class="hint">Only the agent\'s own writing was added here.</p>'}</section>`;
}

export function contextView(c,{title='',sel=0,focus='',live=false}={}){
 if(!c||c.error)return `<div class="drawer-head"><div><small>Context window</small><h2 id="dialog-title">No context record</h2></div></div><p class="hint" style="margin-top:14px">${esc(c?.error||'Loading…')}</p>`;
 const rows=contextSeries(c);
 const pick=Math.min(sel,rows.length-1)||(live?rows.length-1:c.steps.reduce((m,s,i)=>s.d>(c.steps[m-1]?.d??-Infinity)?i+1:m,1));
 const top=c.steps.map((s,i)=>({s,i:i+1})).filter(x=>x.s.d>0).sort((a,b)=>b.s.d-a.s.d).slice(0,5);
 const health=contextHealth(c);
 return `<div class="drawer-head"><div><small>Context window${title?` · ${esc(title)}`:''}${live?' <span class="ctx-live">Live</span>':''}</small><h2 id="dialog-title">What filled the agent's memory</h2><div class="drawer-meta"><span class="ctx-stat"><b>${tok(c.peak)}</b> peak of ${tok(c.window)}</span><span class="ctx-stat"><b>${pct(c.peak,c.window)}%</b> used</span><span class="ctx-stat"><b>${tok(c.first)}</b> before the first command</span><span class="ctx-stat"><b>${c.requests}</b> requests</span></div></div></div>
 <section class="ctx-block">${memoryBar(c,focus)}${legend(c,focus)}</section>
 <section class="ctx-block"><h3 class="ctx-h">Fill over the run</h3><p class="hint">Each column is one model request. Click a column to see what it added.${live?' The chart grows as the run continues.':''}</p>${fillChart(c,rows,pick,focus,live)}${stepDetail(c,rows,pick)}</section>
 <section class="ctx-block"><h3 class="ctx-h">Health</h3><ul class="ctx-health">${health.map(h=>`<li class="${h.tone}"><b>${esc(h.title)}</b><span>${esc(h.text)}</span>${h.items?`<ul>${h.items.map(x=>`<li><code>${esc(x)}</code></li>`).join('')}</ul>`:''}</li>`).join('')}</ul></section>
 ${top.length?`<section class="ctx-block"><h3 class="ctx-h">Largest additions</h3><ol class="ctx-top">${top.map(({s,i})=>{const k=ORDER.filter(r=>s.by[r]).sort((a,b)=>s.by[b]-s.by[a])[0];return `<li><button type="button" class="ctx-top-row${i===pick?' on':''}" data-do="ctxStep" data-i="${i}"><i style="background:${REGIONS[k]?.color||'var(--muted)'}"></i><b>+${tok(s.d)}</b><span>${esc(s.cmds[0]||REGIONS[k]?.label||'Agent writing')}</span></button></li>`;}).join('')}</ol></section>`:''}
 <p class="hint ctx-foot">Measured from the Codex session log: each request's input tokens are exact; the split between regions follows the size of each command's output.</p>`;
}
