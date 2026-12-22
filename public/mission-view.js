// SPDX-License-Identifier: Apache-2.0

import {roles,roleOf,roleEnabled,missionGraph,groupNames,missionSnapshot,missionAnswer,missionCommand,briefing} from './mission.js';
import {landedAt} from './pr-status.js';

const prompts=['What happened overnight?','What needs me?','Why are workers idle?','Recovery status'];
const rowIcons={you:'alert',working:'activity',checks:'github',queued:'clock',ready:'check',approval:'shield',merged:'merge',paused:'pause',watch:'eye'};
const chatKey='milo-mission-v1';
const clock=t=>new Date(t).toLocaleTimeString([],{hour:'numeric',minute:'2-digit'});

export function createMission({getState,workflowOf,needsYou,runsForPR,checkCommands,localKinds,projectOf,runScopeName,esc,icon,relative,pageHeader,render,api,load,confirmSetting,focusRun,withRenderReads}){
 let selected='',role='milo',pending='',saving=false,threads={},drafts={},proposal=null;
 const expanded=new Set(['you','working','queued','ready','approval','merged']);
 try{const saved=JSON.parse(sessionStorage.getItem(chatKey));if(saved&&typeof saved==='object')threads=saved;}catch{}
 const history=id=>threads[id]||[];
 const save=()=>{try{sessionStorage.setItem(chatKey,JSON.stringify(threads));}catch{}};
 const post=(id,msg)=>{threads[id]=[...history(id),{...msg,at:Date.now()}].slice(-24);save();};
 const snapshot=()=>missionSnapshot(getState(),{workflowOf,needsYou,projectOf,runScopeName});
 const refresh=()=>{render();const log=globalThis.document?.getElementById('mc-log');if(log)log.scrollTop=history(role).length?log.scrollHeight:0;};
 const name=id=>roles.find(x=>x[0]===id)[1];
 const mark=id=>`<span class="mc-mark mc-${id}">${icon(roles.find(x=>x[0]===id)[2])}</span>`;
 const link=x=>`<button type="button" class="mc-link" data-do="${x.run?'missionRun':'missionGraph'}" data-id="${esc(x.run||x.id)}">${icon(x.run?'activity':'pr')}<span>${esc(x.label)}</span>${icon('right')}</button>`;
 function rail(state,s){
  return `<aside class="mc-rail" aria-label="Agents"><h2>Agents <span>${s.active.length} active</span></h2>${roles.map(([id,title,,hint])=>{
   const on=roleEnabled(state,id),count=id==='milo'?s.active.length:s.active.filter(x=>x.role===id).length;
   return `<button type="button" data-do="missionRole" data-id="${id}" aria-pressed="${role===id}">${mark(id)}<span><b>${title}</b><small>${on?hint:'Paused'}</small></span><i class="${count?'mc-running':''}" aria-label="${count} running">${count}</i></button>`;
  }).join('')}<div class="mc-rail-foot"><button class="link-button" data-do="nav" data-page="settings" data-settings-tab="projects">${icon('settings')}Global automation</button></div></aside>`;
 }
 function activity(s){
  return `<aside class="mc-activity" aria-label="Live activity"><h2>Live activity <span>${s.open.length} open</span></h2>${Object.entries(s.groups).map(([key,rows])=>{
   const extra=key==='working'?s.active.filter(x=>!rows.some(({pr})=>x.r.prId===pr.id||x.r.prIds?.includes(pr.id))):[];
   const total=rows.length+extra.length;
   if(!total&&!['you','working','queued','approval','ready','merged'].includes(key))return '';
   const show=expanded.has(key);
   return `<section class="mc-group mc-${key}"><button class="mc-head" type="button" data-do="missionGroup" data-id="${key}" aria-expanded="${show}">${icon(show?'down':'right')}${groupNames[key]}<span>${total}</span></button>${show?`<div>${extra.map(x=>link({run:x.r.id,label:name(x.role)+' · '+x.name})).join('')}${rows.map(({pr,p,w})=>`<button type="button" class="mc-pr" aria-pressed="${selected===pr.id}" data-do="missionGraph" data-id="${esc(pr.id)}" title="Agent graph · ${esc(w?.detail||pr.title)}">${icon(rowIcons[key])}<span><b>${esc(p.name)} #${esc(pr.number)}</b><small>${esc(pr.title)}</small></span><time>${esc(relative(key==='merged'?landedAt(pr):pr.updatedAt))}</time></button>`).join('')}${!total?`<p>${key==='you'?'All clear':key==='merged'?'None in the last 7 days':'None right now'}</p>`:''}</div>`:''}</section>`;
  }).join('')}</aside>`;
 }
 function overview(state,s){
  const {groups:g}=s,active=role==='milo'?s.active:s.active.filter(x=>x.role===role);
  const recent=[];
  for(const r of state.runs){
   if(r.intent==='mission'||(role!=='milo'&&roleOf(r)!==role)||r.status==='running')continue;
   recent.push(r);if(recent.length===3)break;
  }
  const main=role==='milo';
  return `<div class="mc-brief">
   <div class="mc-line">${mark(role)}<b>${name(role)}</b><small>${main?'Factory overview':roleEnabled(state,role)?'Enabled':'Paused'}</small></div>
   ${main?`<div class="mc-counts">${[['Open PRs',s.open.length],['RFR',g.ready.length],['Maintainer approval',g.approval.length]].map(([k,n])=>`<span><strong>${n}</strong>${k}</span>`).join('')}</div>`:''}
   <p>${active.length?`${active.length} agent${active.length===1?' is':'s are'} working.`:'No agent executing right now.'} ${main?(g.you.length?`${g.you.length} PR${g.you.length===1?' needs':'s need'} your input.`:'No PR needs your input.'):''}</p>
   ${active.slice(0,4).map(x=>link({run:x.r.id,label:x.name+' · '+(x.r.phase||name(x.role))})).join('')}
   ${recent.length?`<h3>Recent runs</h3>${recent.map(r=>`<button class="mc-event" type="button" data-do="missionRun" data-id="${esc(r.id)}">${icon(r.status==='completed'?'check':'activity')}<span>${esc(name(roleOf(r)))} · ${esc(runScopeName(r)||r.action)} · ${esc(r.status)}</span><time>${esc(relative(r.finishedAt||r.startedAt))}</time></button>`).join('')}`:''}
   </div>`;
 }
 function graph(state,{pr,p,w}){
  const g=missionGraph(state,pr,runsForPR(pr),{checkCommands,localKinds});
  const {work,focus,testing,shepherd,ci,push,validations:v}=g;
  const ms=g.elapsed,minutes=Math.floor(ms/6e4);
  const elapsed=ms==null?'Unknown':minutes>=60?`${Math.floor(minutes/60)}h ${minutes%60}m`:minutes?minutes+'m':Math.floor(ms/1000)+'s';
  const node=(glyph,label,text,tone='',run=null)=>{
   const button=run?'button':'div';
   return `<${button} class="mc-node mc-node-${tone||'idle'}" ${run?`type="button" data-do="missionRun" data-id="${esc(run.id)}" title="Open run"`:''}><i>${icon(glyph)}</i><span><b>${esc(label)}</b><small>${esc(text)}</small></span>${run?icon('right'):''}</${button}>`;
  };
  const status=r=>r?.status==='running'?r.goal?.waitingFor||r.phase||'Running':r?.status==='completed'?'Run ended':r?.status;
  const tone=r=>r?.status==='running'?'active':r?.status==='failed'?'warn':'';
  const workRole=work?roleOf(work):'repair';
  const at=g.checkedAt&&'Checked '+relative(g.checkedAt);
  const checks=v.total?[v.passed+' passed',v.failed&&v.failed+' failed',v.timedOut&&v.timedOut+' timed out',v.unknown&&v.unknown+' without result',v.repeats&&v.repeats+(v.repeats===1?' rerun':' reruns')].filter(Boolean).join(' · '):'No checks recorded';
  const attempt=k=>{
   const c=g.attempts[k];
   return !c?'No attempt recorded':c.exit==null?'Attempted · no result':'Command exit '+c.exit;
  };
  const current=push&&push.sha===pr.headRefOid;
  const commit=g.local?'Saved locally · '+g.local.slice(0,7):current?'Published · '+push.sha.slice(0,7):attempt('l-commit');
  const published=push?`${push.sha.slice(0,7)} · ${current?'current head':'different from current head'}`:attempt('l-push');
  const hosted=[pr.headRefOid?.slice(0,7),ci.label,ci.total&&`${ci.passed}/${ci.total} passed`,ci.failed&&ci.failed+' failed'].filter(Boolean).join(' · ');
  const activity=focus?`${name(roleOf(focus))} · ${focus.status==='completed'?'Run ended':focus.status}`:'No recorded run';
  return `<section class="mc-graph" id="mc-graph" tabindex="-1" aria-label="Agent graph">
   <div class="mc-graph-nav"><button type="button" data-do="missionBack">${icon('back')}Chat</button><b>Agent graph</b><button type="button" data-do="prDetail" data-id="${esc(pr.id)}">PR details${icon('right')}</button></div>
   <h2>${esc(p.name)} #${esc(pr.number)} <span>${esc(w?.label||'Merged')}</span></h2>
   <p>${esc(pr.title)}</p>
   <div class="mc-context"><strong>${esc(w?.owner&&w.owner!=='None'?w.owner+' · ':'')}</strong>${esc(w?w.detail||w.label:'Merged on GitHub.')}</div>
   <div class="mc-graph-stats"><small>${esc(activity)}</small>
    <span>Elapsed<b>${esc(elapsed)}</b></span><span>Tokens<b>${g.tokens==null?'Unknown':esc(g.tokens.toLocaleString())}</b></span><span>Last Milo push<b>${push?esc(relative(push.at)):'Unknown'}</b></span>
   </div>
   ${focus?.routingReason?'<p class="mc-route">'+esc(focus.routingReason)+'</p>':''}
   ${(focus?.handoffs||[]).map(h=>'<p class="mc-route">'+esc(h.from+' → '+h.to+' · '+h.reason)+'</p>').join('')}
   ${work?.checkpoint?.handoff&&work.status!=='completed'&&pr.state==='OPEN'?'<div class="mc-context"><strong>Checkpoint · '+esc(work.checkpoint.handoff.stage)+'</strong> '+esc(work.checkpoint.handoff.next)+'</div>':''}
   <div class="mc-flow">
    ${node('shield','Shepherd',shepherd?.status==='running'?status(shepherd):pr.snooze?'Snoozed':!roleEnabled(state,'shepherd')?'Paused':pr.watch?'Watch only':at||status(shepherd)||'No check recorded',tone(shepherd),shepherd)}
    ${node(workRole==='build'?'rocket':'wrench',work?name(workRole):'Build / Repair',[status(work)||'No run recorded',work?.goal?.round&&'Round '+work.goal.round,g.rounds>1&&g.rounds+' rounds on this head'].filter(Boolean).join(' · '),g.rounds>1?'warn':tone(work),work)}
    ${node('terminal','Local checks'+(g.commands?' · '+g.commands+(g.commands===1?' command':' commands'):''),checks,v.failed||v.timedOut?'warn':v.total&&!v.unknown?'good':'',work)}
    ${node('commit','Commit',commit,g.local?'warn':current?'good':'',work)}
    ${node('send','Git push',published,current?'good':'',push?.run)}
    <div class="mc-fork">
     ${node('github','GitHub CI',hosted,ci.failed?'warn':ci.pending?'active':ci.label==='Passed'?'good':'')}
     ${node('camera','Before / after',status(testing)||'No run recorded',tone(testing),testing)}
    </div>
   </div>
  </section>`;
 }
 function page(){
  const state=getState(),s=snapshot(),messages=history(role);
  const row=selected&&(s.open.find(x=>x.pr.id===selected)||s.groups.merged.find(x=>x.pr.id===selected));
  if(row)return pageHeader('Agent graph','')+`<div class="mc-shell">${rail(state,s)}${graph(state,row)}${activity(s)}</div>`;
  const canAsk=!state.settings?.automation?.monitorOnly&&(state.settings?.agent||'codex')==='codex'&&state.capabilities?.mission;
  const last=state.monitor?.lastTickAt;
  const sub=state.settings?.automation?.monitorOnly?'Monitor Only':last?'Last Shepherd check '+relative(last):'Factory overview';
  return pageHeader(esc(sub),`<button type="button" class="button ghost small" data-do="missionClear" ${!messages.length||pending||saving?'disabled':''}>${icon('edit')}New chat</button>`)+
   `<div class="mc-shell">${rail(state,s)}<section class="mc-chat" aria-label="Conversation with ${name(role)}">
   <div id="mc-log" class="${messages.length?'mc-thread':''}" role="log" aria-label="Conversation">${messages.length?'':overview(state,s)}
    ${messages.map(m=>`<article class="mc-msg ${m.user?'mc-user':''}"><div class="mc-line">${m.user?'':mark(role)}<b>${m.user?'You':name(role)}</b><small>${esc(m.source||'')} ${clock(m.at)}</small></div><p>${esc(m.text)}</p>${(m.links||[]).map(link).join('')}</article>`).join('')}
    ${proposal?.role===role?`<div class="mc-confirm"><strong>${esc(proposal.title)}</strong><div><button class="button primary small" data-do="missionConfirm" ${saving?'disabled':''}>${saving?'Applying…':'Confirm'}</button><button class="button ghost small" data-do="missionCancel" ${saving?'disabled':''}>Cancel</button></div></div>`:''}
    ${pending===role?`<div class="mc-line" role="status">${mark(role)} Reading the factory snapshot…</div>`:''}
   </div>
   <div class="mc-compose"><div class="mc-prompts">${prompts.map(q=>`<button type="button" data-do="missionAsk" data-q="${q}" ${pending||saving?'disabled':''}>${q}</button>`).join('')}</div>
    <form id="mission-form"><input type="text" id="mc-input" name="question" maxlength="1200" autocomplete="off" required value="${esc(drafts[role])}" aria-label="Ask ${name(role)}" placeholder="Ask ${name(role)} about your factory…"><button class="mc-send" type="submit" aria-label="Send" ${pending||saving?'disabled':''}>${icon('send')}</button></form>
    <small>${canAsk?'Quick answers are local. Other questions use read-only Codex.':'Local answers only. Ask for “help” to see commands.'} Changes require confirmation.</small>
   </div></section>${activity(s)}</div>`;
 }
 async function ask(raw){
  const input=raw.trim(),id=role,state=getState();
  if(!input||pending||saving)return;
  const s=withRenderReads(snapshot);
  const chat=history(id).slice(-6).map(x=>({user:x.user===true,text:x.text.slice(0,1200)}));
  drafts[id]='';proposal=null;
  post(id,{user:true,text:input});
  const command=missionCommand(input,state,s);
  const answer=command||withRenderReads(()=>missionAnswer(input,state,s,runsForPR));
  if(answer){
   if(answer.proposal)proposal={...answer.proposal,role:id,input};
   post(id,{text:answer.text,links:answer.links});refresh();return;
  }
  const help='Try “Status”, “What happened overnight?”, “Merge trends”, “Triage Grove”, “Repair owner/repository #123”, “Prioritize the six DSX projects”, “Pause new contributions and focus on repairs” or “Run RSI”.';
  if(/^help[?.!]?$/i.test(input)||state.settings.automation?.monitorOnly||(state.settings.agent||'codex')!=='codex'||!state.capabilities?.mission){
   post(id,{text:(/^help/i.test(input)?'':'Read-only Codex analysis is unavailable. ')+help});refresh();return;
  }
  pending=id;refresh();
  try{
   const reply=await api('/api/mission/ask',{input,chat,snapshot:briefing(state,s,id)});
   post(id,{text:reply.text,source:'Read-only · '+reply.model});
  }catch(e){post(id,{text:`Analysis unavailable. ${e.message}`});}
  finally{pending='';refresh();}
 }
 async function confirm(){
  if(!proposal||proposal.role!==role||saving)return;
  const saved=proposal;
  saving=true;refresh();
  try{
   if(await load()===false)throw Error('Could not refresh the factory. Try again once connected.');
   const next=missionCommand(saved.input,getState(),withRenderReads(snapshot))?.proposal;
   if(!next||JSON.stringify(next.data)!==JSON.stringify(saved.data)||next.head!==saved.head||saved.path!==next.path)throw Error('The target changed. Ask again to review the current action.');
   const result=await api(saved.path,saved.data);
   let text='RSI check requested. Existing limits and auto-apply rules still apply.';
   if(saved.path==='/api/settings'){
    const {automation,projectPriority:p}=saved.data;
    if(automation&&Object.entries(automation).some(([k,v])=>result.automation?.[k]!==v)||p&&p.ids.some(k=>(result.projectPriorities?.[k]||'auto')!==p.tier))throw Error('Settings could not be verified. Check Global automation.');
    text=automation?'Saved on this machine. '+Object.entries(automation).map(([k,v])=>({contributions:'New PRs',repairs:'Repairs',monitorOnly:'Monitor Only',rsi:'RSI',shepherd:'Shepherd'})[k]+(v?' on':' off')).join(' · '):'Saved. '+saved.title.replace(/\?$/,'.');
   }
   const run=saved.path==='/api/commands'?result.id:null;
   post(saved.role,{text:run?'Run accepted. Follow its progress in Activity.':text,links:run?[{run,label:'View run'}]:[]});
   await load();
  }catch(e){post(saved.role,{text:'Could not confirm the change. '+e.message});}
  finally{saving=false;proposal=null;refresh();}
 }
 return {page,draft:value=>{drafts[role]=value;},ask,actions:{
  missionGraph:t=>{
   selected=t.dataset.id;render();
   const graph=globalThis.document?.getElementById('mc-graph');
   if(graph){graph.scrollTop=0;graph.focus();graph.scrollIntoView({block:'nearest'});}
  },
  missionBack:()=>{selected='';refresh();},
  missionRole:t=>{selected='';role=t.dataset.id;refresh();},
  missionGroup:t=>{const k=t.dataset.id;if(expanded.has(k))expanded.delete(k);else expanded.add(k);render();},
  missionAsk:t=>ask(t.dataset.q),missionRun:t=>focusRun(t.dataset.id),missionConfirm:confirm,
  missionCancel:()=>{if(!saving){proposal=null;post(role,{text:'Cancelled. No changes made.'});refresh();}},
  missionClear:()=>confirmSetting('Clear this conversation?','Only this chat in this tab will be cleared. Factory work is unaffected.','Clear',async()=>{threads[role]=[];drafts[role]='';if(proposal?.role===role)proposal=null;save();refresh();})
 }};
}
