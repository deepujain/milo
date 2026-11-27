import {quotaPriority} from './quota-policy.js';
import {inProject} from './project-lines.js';

const DAY=864e5,WINDOW=30*DAY;
const bot=login=>/\[bot\]$|^(coderabbitai|copilot|github-actions|dependabot|greptile|codecov|vercel|netlify)/i.test(login);
const at=x=>Date.parse(x||'')||0;
const median=xs=>{const s=[...xs].sort((a,b)=>a-b);return s.length?s[Math.floor(s.length/2)]:null;};

// Only observed human interaction counts. Updated timestamps, our own replies and
// automation do not make a quiet repository look responsive. Branch lines stay distinct.
export function projectPriority(project,state={},now=Date.now()){
 const prs=(state.prs||[]).filter(p=>!p.watch&&inProject(p,project,state.projects||[],state.prs||[]));
 const recent=prs.filter(p=>at(p.createdAt)>=now-WINDOW||at(p.mergedAt)>=now-WINDOW||p.state==='OPEN');
 const merged=recent.filter(p=>at(p.mergedAt)>=now-WINDOW);
 const humans=p=>[...(p.reviews||[]),...(p.comments||[])].filter(x=>{
  const who=x.author?.login;
  return who&&!bot(who)&&x.author?.type!=='Bot'&&x.author?.__typename!=='Bot'&&who.toLowerCase()!==String(p.author?.login||'').toLowerCase()&&!x.isMinimized&&
   ['OWNER','MEMBER','COLLABORATOR'].includes(x.authorAssociation);
 });
 const touches=recent.flatMap(p=>humans(p).map(x=>({time:at(x.submittedAt||x.createdAt),pr:p}))).filter(x=>x.time);
 const lastResponse=Math.max(0,...touches.map(x=>x.time)),lastMerge=Math.max(0,...merged.map(p=>at(p.mergedAt)));
 const reviewDays=median(recent.flatMap(p=>{const first=humans(p).map(x=>at(x.submittedAt||x.createdAt)).filter(t=>t>=at(p.createdAt)).sort((a,b)=>a-b)[0];return first&&at(p.createdAt)?[(first-at(p.createdAt))/DAY]:[];}));
 const open=prs.filter(p=>p.state==='OPEN'),oldest=Math.min(...open.map(p=>at(p.createdAt)||now));
 const known=!project.incomplete&&(project.historyFull===true&&!project.historyIncomplete||open.length>0&&at(project.observedAt)>=now-2*DAY&&open.every(p=>!p.error&&Array.isArray(p.reviews)&&Array.isArray(p.comments)));
 let tier='active',reason='Not enough history yet',source='observed';
 if(quotaPriority(project,state.settings)){tier='home';reason='Home project';source='home';}
 else if(['active','cold'].includes(state.settings?.projectPriorities?.[project.id])){tier=state.settings.projectPriorities[project.id];reason='Your choice';source='manual';}
 else if(merged.length||lastResponse>=now-14*DAY){reason=merged.length?`${merged.length} merged in 30 days`:'Recent maintainer response';}
 else if(known&&(!open.length||oldest<=now-14*DAY)&&lastResponse<now-14*DAY){tier='cold';reason=open.length?'No recent maintainer response':'No recent contribution activity';}
 return {tier,rank:{home:0,active:1,cold:2}[tier],reason,source,known,merged:merged.length,lastResponse:lastResponse||null,lastMerge:lastMerge||null,reviewDays,open:open.length};
}

export function orderProjects(projects,state={},now=Date.now()){
 const ranks=new Map(projects.map(p=>[p.id,projectPriority(p,state,now)]));
 return [...projects].sort((a,b)=>{
  const x=ranks.get(a.id),y=ranks.get(b.id);
  return x.rank-y.rank||y.merged-x.merged||(y.lastResponse||0)-(x.lastResponse||0);
 });
}

export function coldStorageCandidates(state={},now=Date.now()){
 if(!state.settings?.externalStorage||state.settings.externalStorage.autoCold===false)return [];
 const projects=state.projects||[];
 return orderProjects(projects,state,now).filter(p=>{
  const repo=p.repo?.toLowerCase(),last=state.storageMoves?.[repo];
  return repo&&!p.branchOf&&projectPriority(p,state,now).tier==='cold'&&state.settings.workspaces?.[repo]&&
   !projects.some(q=>q.repo?.toLowerCase()===repo&&quotaPriority(q,state.settings))&&
   state.settings.projectStorage?.[repo]?.location!=='external'&&
   !(last?.error&&now-at(last.startedAt)<30*60000);
 });
}
