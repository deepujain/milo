/* Warp Speed improves itself without being asked: after each PR it worked on lands (merged or closed), a Self-improve reads
   that PR's runs, and the library and project fixes worth their cost are applied as one signed local commit, never
   pushed. Once a week the findings that came back on several PRs are applied the same way. Engine fixes change Warp Speed's
   own behavior, so they wait on the Factory page for the user to pick. Everything here decides; the server starts runs. */
export const IMPROVE_PER_DAY=4,LAND_WINDOW_DAYS=3,WEEK_MS=7*864e5;
const DAY=864e5,t=s=>Date.parse(s)||0;

export const landedAt=pr=>pr.state==='MERGED'?t(pr.mergedAt):pr.state==='CLOSED'?t(pr.closedAt):0;
const worked=(pr,runs)=>runs.some(r=>(r.prIds||[]).includes(pr.id)&&r.agentStartedAt&&!['self-improve','self-apply'].includes(r.intent));
const improved=(pr,runs)=>runs.some(r=>r.intent==='self-improve'&&(r.prIds||[]).includes(pr.id));

/* PRs to Self-improve now, oldest landing first: landed since automatic improvement was turned on and in the last few
   days, worked by Warp Speed, not yet improved, and within the day's cap counting the automatic runs already started. */
export function landedForImprove({prs,runs,since,now=Date.now(),perDay=IMPROVE_PER_DAY}){
 const today=runs.filter(r=>r.autoImprove&&now-t(r.startedAt)<DAY).length;
 if(today>=perDay||runs.some(r=>r.autoImprove&&r.status==='running'))return [];
 return prs.filter(pr=>{const at=landedAt(pr);return at&&at>=since&&now-at<LAND_WINDOW_DAYS*DAY&&worked(pr,runs)&&!improved(pr,runs);})
  .sort((a,b)=>landedAt(a)-landedAt(b)).slice(0,perDay-today);
}

/* The fixes applied on their own: library and project fixes that save at least ten minutes or twenty thousand tokens on
   a PR like this one, at most five, the largest first. */
export function autoFixes(findings=[]){
 // A PR a maintainer closed for how it was made costs the whole PR, whatever minutes the finding estimates.
 const approach=f=>f?.kind==='closed-approach';
 return findings.filter(f=>['check','library','project'].includes(f?.fix)&&f.problem&&f.proposal&&(approach(f)||(f.savesMins||0)>=10||(f.savesTokens||0)>=20000))
  .sort((a,b)=>approach(b)-approach(a)||(b.savesMins||0)-(a.savesMins||0)||(b.savesTokens||0)-(a.savesTokens||0)).slice(0,5)
  .map(f=>({fix:f.fix,problem:String(f.problem).slice(0,600),proposal:String(f.proposal).slice(0,1200),file:String(f.file||'').slice(0,300),evidence:String(f.evidence||'').slice(0,300)}));
}
// A PR improved twice reports the same finding twice; the later report stands.
export const engineQueue=(entries=[])=>[...new Map(entries.flatMap(e=>(e.findings||[]).filter(f=>f.fix==='engine'&&f.problem).map(f=>[`${e.pr}|${f.problem}`,{pr:e.pr,url:e.url,run:e.run,at:e.at,problem:f.problem,proposal:f.proposal||'',file:f.file||'',savesMins:f.savesMins||0,savesTokens:f.savesTokens||0}]))).values()];

const causeKey=f=>`${f.fix}|${String(f.cause||f.problem||'').toLowerCase().replace(/\s+/g,' ').trim().slice(0,160)}`;
/* The weekly pass: findings recur in substance, not in wording (each Self-improve words its causes afresh), so the
   pass hands the applying run the library and project findings of the last four weeks not yet applied, from two PRs
   or more, and that run applies only those whose cause came back on more than one of them. Up to ten go, taken in turn
   from each PR by what they save, so every PR is heard. The most recent PR anchors the run. */
export const WEEKLY_MAX=10;
export function weeklyFixes(entries=[],{applied=[],now=Date.now(),days=28}={}){
 const done=new Set(applied),byPR=new Map();
 for(const e of entries){if(now-t(e.at)>days*DAY)continue;
  for(const f of e.findings||[]){if(!['check','library','project'].includes(f.fix)||!f.problem||!f.proposal)continue;const k=causeKey(f);if(done.has(k))continue;
   const p=byPR.get(e.pr)||{pr:e.pr,url:e.url,at:e.at,list:new Map()};if(t(e.at)>t(p.at))p.at=e.at;if(!p.list.has(k))p.list.set(k,{key:k,f});byPR.set(e.pr,p);}}
 if(byPR.size<2)return {fixes:[],keys:[],anchor:null};
 const queues=[...byPR.values()].map(p=>({...p,q:[...p.list.values()].sort((a,b)=>(b.f.savesMins||0)-(a.f.savesMins||0))}));
 const picked=[];for(let i=0;picked.length<WEEKLY_MAX&&queues.some(p=>p.q.length);i++){const p=queues[i%queues.length];const x=p.q.shift();if(x&&!picked.some(y=>y.key===x.key))picked.push({...x,pr:p.pr});}
 const fixes=picked.map(({f,pr})=>({fix:f.fix,problem:String(f.problem).slice(0,600),proposal:String(f.proposal).slice(0,1200),file:String(f.file||'').slice(0,300),evidence:`#${pr}${f.evidence?`: ${f.evidence}`:''}`.slice(0,300)}));
 const anchor=[...byPR.values()].sort((a,b)=>t(b.at)-t(a.at))[0];
 return {fixes,keys:picked.map(x=>x.key),anchor:{pr:anchor.pr,url:anchor.url,at:anchor.at}};
}
export const weeklyDue=(improve={},now=Date.now())=>now-t(improve.weeklyAt)>=WEEK_MS;
