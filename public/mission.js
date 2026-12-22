// SPDX-License-Identifier: Apache-2.0

import {agentExecuting} from './shepherd-state.js';
import {landed,landedAt,checkSummary,ownChecks} from './pr-status.js';
import {savedRepairCommit} from './live-journey.js';
import {handoffReceipt,agentRounds,sameCheck,prRunActivity,isCommandEntry} from './run-progress.js';

export const roles=[
 ['milo','Milo','compass','All agents'],['triage','Triage','scan','Find issues'],['build','Build','rocket','New pull requests'],
 ['repair','Repair','wrench','Fix open PRs'],['shepherd','Shepherd','shield','Watch GitHub'],['testing','Testing','camera','Before and after'],
 ['rsi','RSI','sparkles','Self-improvement']
];
export function roleOf(r){
 if(r.intent==='mission')return 'milo';
 if(r.autoImprove||r.action==='learn'||r.intent?.startsWith('self-'))return 'rsi';
 if(r.kind==='nudge'||r.action==='nudge')return 'shepherd';
 if(['testing','testing-proof','evidence'].includes(r.intent))return 'testing';
 if(r.issueTask==='discover')return 'triage';
 if(r.issueTask||['launch','train','topup'].includes(r.action))return 'build';
 if(['repair','goal','chain','fix','autopilot'].includes(r.action))return 'repair';
 return 'milo';
}
export function roleEnabled(state,id){
 const a=state.settings?.automation||{};
 if(a.monitorOnly)return false;
 if(id==='shepherd')return a.shepherd!==false&&a.repairs!==false&&state.monitor?.on!==false;
 if(id==='testing'||id==='repair')return a.repairs!==false;
 if(id==='triage'||id==='build')return a.contributions!==false;
 return id!=='rsi'||a.rsi!==false;
}
export const groupNames={you:'Needs you',working:'In progress',queued:'Queued',checks:'Checks running',ready:'Ready for review',approval:'Maintainer Approval Required',paused:'Paused',watch:'Watch only',merged:'Recently merged'};
const terminal=['ready','approval'];
export function missionSnapshot(state,{workflowOf,projectOf,needsYou,runScopeName},now=Date.now()){
 const groups=Object.fromEntries(Object.keys(groupNames).map(k=>[k,[]]));
 const open=[],merged=[],recent=now-7*864e5;
 for(const pr of state.prs){
  const p=projectOf(pr);
  if(!p||pr.watch&&!pr.watch.runsOn)continue;
  if(pr.state!=='OPEN'){
   if(landed(pr)&&Date.parse(landedAt(pr))>=recent)merged.push({pr,p});
   continue;
  }
  const w=workflowOf(pr);
  const key=pr.snooze?'paused':terminal.includes(w.key)?w.key:pr.watch?'watch':w.owner==='You'||needsYou(pr)?'you':
   ['building','testing','repairing'].includes(w.key)?'working':w.key;
  const row={pr,p,w,key};
  open.push(row);(groups[key]||groups.queued).push(row);
 }
 groups.merged=merged.sort((a,b)=>Date.parse(landedAt(b.pr))-Date.parse(landedAt(a.pr)));
 const runs=state.runs.filter(r=>r.status==='running').map(r=>({r,role:roleOf(r),active:agentExecuting(r),name:runScopeName(r)||r.command||'Milo'}));
 return {open,groups,runs,active:runs.filter(x=>x.active),now};
}

const norm=s=>String(s).toLowerCase().replace(/[^a-z0-9]/g,'');
const dsx=['dsx-ai-factory/run-ai','kai-scheduler/kai-scheduler','ai-dynamo/snapshot','ai-dynamo/grove','dsx-ai-factory/workload-map','dsx-ai-factory/model-streamer'];
function targets(text,projects){
 if(/^(?:the )?(?:(?:six|6) )?dsx(?: projects)?$/i.test(text))return dsx.map(repo=>projects.find(p=>!p.branchOf&&p.repo.toLowerCase()===repo));
 return text.split(/,|\s+and\s+/i).map(s=>{
  const matches=projects.filter(p=>[p.name,p.repo,p.repo.split('/').pop()].some(n=>norm(n)===norm(s)));
  return matches.length===1?matches[0]:null;
 });
}
const invalidProject={text:'Use a unique project name or owner/repository. No settings changed.'};
// Only full, explicit commands typed by the user can produce a proposal. Model output is always plain text.
export function missionCommand(input,state,snapshot){
 const q=input.trim().replace(/[.!]+$/,'').replace(/^please\s+/i,'');
 const policy=state.settings?.automation||{};
 let m=q.match(/^(pause|stop|resume|start|enable|disable|turn on|turn off) (?:all )?(new prs|new contributions|contributions|repairs|shepherd|rsi|monitor only)( and focus on repairs)?$/i);
 if(m){
  const key=({newprs:'contributions',newcontributions:'contributions',monitoronly:'monitorOnly'})[norm(m[2])]||norm(m[2]);
  const on=/^(resume|start|enable|turn on)$/i.test(m[1]);
  if(m[3]&&(on||key!=='contributions'))return null;
  if(policy.monitorOnly&&key!=='monitorOnly')return {text:'Monitor Only is on. Turn it off in Global automation before changing individual agents.'};
  if(key==='shepherd'&&on&&policy.repairs===false)return {text:'Repairs are off. Resume repairs first to enable Shepherd.'};
  const automation={[key]:on,...(m[3]?{repairs:true}:{})};
  const detail=key==='monitorOnly'?(on?'All local agents will stop. GitHub monitoring continues.':'Previously enabled local agents can start work immediately.'):
   (on?'Eligible agents can start immediately.':'Matching local runs will stop.')+(m[3]?' Repairs will be enabled.':'')+' Project pauses still apply.';
  return {text:detail,proposal:{title:`${q} on this machine?`,path:'/api/settings',data:{automation}}};
 }
 if((m=q.match(/^(prioritize|prioritise|reset priority for) (.+)$/i))){
  const list=targets(m[2],state.projects);
  if(list.some(p=>!p))return invalidProject;
  const ids=[...new Set(list.map(p=>p.id))],tier=m[1].toLowerCase().startsWith('reset')?'auto':'hot';
  return {text:`${list.map(p=>p.name).join(', ')}. Core priorities, storage, pauses and PR limits stay unchanged.`,
   proposal:{title:`Set ${ids.length} project${ids.length===1?'':'s'} to ${tier==='hot'?'Active':'Automatic'}?`,path:'/api/settings',data:{projectPriority:{ids,tier}}}};
 }
 if(/^(?:run rsi|fix (?:whatever is hurting |the )?throughput|run self-improvement)$/i.test(q)){
  if(!roleEnabled(state,'rsi'))return {text:'RSI is paused. Resume RSI first if you want automatic fixes.'};
  return {text:'Milo will check eligible findings under the existing RSI schedule and auto-apply rules. This may change code.',proposal:{title:'Run the RSI check now?',path:'/api/factory/improve/run',data:{}}};
 }
 if((m=q.match(/^(?:start |run )?triage (?:for )?(.+)$/i))){
  const list=targets(m[1],state.projects);
  if(list.length!==1||!list[0])return invalidProject;
  const [p]=list;
  if(!roleEnabled(state,'triage'))return {text:'New PR automation is paused. Check Global automation first.'};
  return {text:'A worker will screen issues. The existing contribution settings control what gets built.',proposal:{title:`Start triage for ${p.name}?`,path:'/api/commands',data:{command:'status',target:p.id,issueTask:'discover',issueUrls:[]}}};
 }
 if((m=q.match(/^(?:start )?repair (.+?)\s*#(\d+)$/i))){
  const list=targets(m[1],state.projects);
  if(list.length!==1||!list[0])return invalidProject;
  const [p]=list;
  const row=snapshot.open.find(x=>x.p.id===p?.id&&x.pr.number===Number(m[2]));
  if(!row)return {text:'I could not match that open PR. Use “Repair owner/repository #123”.'};
  if(!roleEnabled(state,'repair')||row.pr.watch||!['queued','you'].includes(row.key))return {text:`${row.w.label}. ${row.w.detail||''} Check project and global settings before starting a repair.`};
  return {text:'One repair run, subject to the current project rules. No publication or merge permission is granted.',proposal:{title:`Start repair for ${p.name} #${row.pr.number}?`,path:'/api/commands',head:row.pr.headRefOid,data:{command:'repair',target:p.id,prIds:[row.pr.id],publish:false,merge:false,markReady:false}}};
 }
 return null;
}
const label=x=>`${x.p.name} #${x.pr.number}`;
const links=rows=>rows.slice(0,8).map(x=>({label:label(x),id:x.pr.id}));
export function idleReasons(state){
 if(!roleEnabled(state,'build'))return [state.settings.automation.monitorOnly?'Monitor Only is on.':'New PRs are paused globally.'];
 const reasons=new Map();
 for(const p of state.projects){
  if(p.contributionPaused||p.repairOnly||state.runsOn?.[p.id])continue;
  const lane=state.lane?.[p.id];
  const reason=lane?.error||lane?.wait;
  if(!reason)continue;
  if(!reasons.has(reason))reasons.set(reason,[]);
  reasons.get(reason).push(p.name);
 }
 return [...reasons].map(([reason,names])=>names.join(', ')+' · '+reason);
}
export function missionAnswer(input,state,snapshot,runsForPR){
 const q=input.trim().toLowerCase().replace(/[?.!]+$/,'');
 const {open,groups:g,active,runs,now}=snapshot;
 if(/^(?:why (?:are (?:the )?(?:workers|agents)|is (?:milo|the factory|everyone)) idle|why is (?:nothing|nobody) (?:running|working)|why no new prs)$/.test(q)){
  const reasons=idleReasons(state);
  return {text:[`${active.length} agents executing. ${runs.length-active.length} other runs waiting or preparing.`,
   ...(!roleEnabled(state,'repair')?['Local repairs are paused.']:[]),
   ...(reasons.length?['Latest build queue updates',...reasons]:['No project scheduling holds reported.'])].join('\n')};
 }
 if(/^(?:what happened |progress |show )?(overnight|since 6 ?pm|last night|today|last 24 hours)$/.test(q)){
  const d=new Date(now);
  if(q.endsWith('today'))d.setHours(0,0,0,0);
  else if(q.endsWith('24 hours'))d.setTime(now-864e5);
  else{if(d.getHours()<18||q.endsWith('overnight')||q.endsWith('last night'))d.setDate(d.getDate()-1);d.setHours(18,0,0,0);}
  const since=t=>Date.parse(t)>=d.getTime()&&Date.parse(t)<=now;
  const merged=g.merged.filter(x=>since(landedAt(x.pr)));
  const ready=[...g.ready,...g.approval].filter(({pr})=>{
   const times=runsForPR(pr).map(r=>handoffReceipt(r,pr)).filter(x=>x?.head&&x.head===pr.headRefOid).map(x=>Date.parse(x.at)).filter(Number.isFinite);
   return times.length&&Math.min(...times)>=d.getTime();
  });
  const opened=state.prs.filter(p=>(!p.watch||p.watch.runsOn)&&since(p.createdAt)).length;
  return {text:`Since ${d.toLocaleString(undefined,{weekday:'short',hour:'numeric',minute:'2-digit'})}, ${opened} opened and ${merged.length} merged. Of the PRs still open, ${ready.filter(x=>x.key==='ready').length} reached RFR and ${ready.filter(x=>x.key==='approval').length} reached Maintainer Approval Required with a recorded handoff on the current commit.`,links:links([...merged,...ready])};
 }
 if(/^(?:what needs (?:me|my attention)|needs you|what needs you|my blockers)$/.test(q)){
  return {text:g.you.length?g.you.slice(0,8).map(x=>`${label(x)} · ${x.w.detail||'Needs your input'}`).join('\n'):'No open PR currently needs your input.',links:links(g.you)};
 }
 if(/^(?:what is running|what's running|who is working|active agents|show active agents)$/.test(q))
  return {text:`${active.length} executing · ${runs.length-active.length} waiting or preparing`,links:runs.map(x=>({label:x.name+' · '+(x.r.phase||x.role),run:x.r.id}))};
 if(/^(?:progress report|status|summary|how many (?:open prs|prs are open)|factory status)$/.test(q))
  return {text:`${open.length} open across ${new Set(open.map(x=>x.pr.repo)).size} repositories. ${g.ready.length} RFR · ${g.approval.length} need maintainer approval · ${g.working.length} in progress · ${g.queued.length} queued · ${g.checks.length} running checks · ${g.paused.length} paused · ${g.watch.length} watch only · ${g.you.length} need you.`};
 if(/^(?:which projects have the highest merge probability|merge trends|top merged projects)$/.test(q)){
  const counts=new Map();
  for(const x of g.merged)counts.set(x.p.name,(counts.get(x.p.name)||0)+1);
  return {text:'Recent merges are a useful signal. Seven-day totals cannot predict acceptance.\n'+([...counts].sort((a,b)=>b[1]-a[1]).slice(0,6).map(([p,n])=>`${p} · ${n}`).join('\n')||'No recent merges recorded.')};
 }
 if(/^(?:p0|worker recovery|recovery status|are the p0 features working)$/.test(q)){
  const supervised=state.runs.filter(r=>r.checkpoint&&Date.parse(r.startedAt)>=now-864e5);
  return {text:`Last 24 hours · ${supervised.length} runs with checkpoints, ${supervised.filter(r=>r.checkpoint.from).length} follow-up attempts, ${supervised.filter(r=>r.checkpoint.interruptedAt).length} interrupted. A retry alone does not confirm recovery.`};
 }
 return null;
}

// Send a bounded summary only on explicit questions. No logs, credentials, file contents or raw settings.
export function briefing(state,snapshot,role){
 const {open,groups,runs,now}=snapshot;
 return {asOf:new Date(now).toISOString(),role,automation:state.settings?.automation,
  agents:runs.map(x=>[x.name,x.role,x.active,x.r.phase?.slice(0,100)]),
  projects:state.projects.slice(0,100).map(p=>[p.name,p.repo,!!p.contributionPaused,p.contributionLimit,String(state.lane?.[p.id]?.wait||'').slice(0,120)]),
  open:open.slice(0,180).map(({pr,p,w})=>[p.name,pr.number,pr.title?.slice(0,90),w.label,w.detail?.slice(0,200)]),
  mergedWeek:groups.merged.slice(0,50).map(x=>[label(x),landedAt(x.pr)])};
}

// The graph reads the same PR-scoped logs and check definitions as Journey.
// A local shell command is evidence of an attempt. Only a host receipt with
// the right repo and PR can attribute a successful Git push to Milo.
export function missionGraph(state,pr,runs,{checkCommands,localKinds},now=Date.now()){
 const relevant=runs.filter(r=>!r.historyExpired&&['build','repair','testing','shepherd'].includes(roleOf(r)));
 const latest=list=>list.find(r=>r.status==='running')||list[0];
 const work=latest(relevant.filter(r=>['build','repair'].includes(roleOf(r))&&!r.readOnly));
 const testing=latest(relevant.filter(r=>roleOf(r)==='testing'));
 const shepherd=latest(relevant.filter(r=>roleOf(r)==='shepherd'&&r.action==='nudge'));
 const focus=latest(relevant.filter(r=>r===work||r===testing||r===shepherd));
 const end=focus?.status==='running'?now:Date.parse(focus?.finishedAt);
 const duration=end-Date.parse(focus?.startedAt);
 const shared=focus&&(focus.prIds?.length>1||!prRunActivity(focus,pr)?.single);
 const pushes=[];
 for(const r of runs){
  if(!r.permissions?.publish)continue;
  for(const [sha,e] of Object.entries(r.evidence||{})){
   if(e?.repo===pr.repo&&e.pr===pr.number&&Number.isFinite(Date.parse(e.pushed)))pushes.push({sha,at:e.pushed,run:r});
  }
 }
 pushes.sort((a,b)=>Date.parse(b.at)-Date.parse(a.at));
 const push=pushes[0],head=pr.headRefOid;
 const saved=work?.goal?.savedPublication;
 const source=work?.goal?.rounds?.at(-1)?.head||work?.prHeads?.[pr.id];
 const local=saved?.head===head&&saved?.commit&&saved.commit!==head?saved.commit:
  source&&source!==head?'':savedRepairCommit(work,pr);
 const rounds=agentRounds(work?.goal?.rounds||[]).filter(r=>head&&r.head===head).length;
 const commands=(work&&prRunActivity(work,pr)?.logs||[]).filter(l=>isCommandEntry(work,l)&&/^(?:\/bin\/\w+ -lc |\$ )/.test(l.text));
 const checks=new Map(),attempts={};
 let repeats=0;
 for(const c of work?checkCommands(work,pr):[]){
  const groups=localKinds(c.cmd);
  for(const [id] of groups)if(id==='l-commit'||id==='l-push')attempts[id]=c;
  if(!groups.some(([id])=>id!=='l-commit'&&id!=='l-push'))continue;
  const key=sameCheck(c.cmd);
  if(checks.has(key))repeats++;
  checks.set(key,c);
 }
 const results=[...checks.values()];
 const validations={total:results.length,repeats,passed:results.filter(c=>c.exit==='0').length,
  failed:results.filter(c=>c.exit!=null&&!['0','124'].includes(c.exit)).length,
  timedOut:results.filter(c=>c.exit==='124').length,unknown:results.filter(c=>c.exit==null).length};
 const ci=checkSummary(ownChecks(pr));
 const entry=state.monitor?.prs?.[pr.id];
 return {focus,work,testing,shepherd,checkedAt:entry?.checkedAt||entry?.seenAt,rounds,local,push,ci,commands:commands.length,validations,attempts,
  elapsed:duration>=0?duration:null,tokens:shared?null:focus?.spendMeter?.tokens??null};
}
