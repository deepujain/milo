/* The Pull requests table: which PRs a filter keeps, the order a column sorts them in, what each PR cost, and how the
   filters and sort read from and write to the URL. Pure, so the page and the tests share one set of rules. */

export const PR_STATES=['open','merged','unmerged'];
export const PR_ATTENTION=['needs-you','quiet','stuck'];
export const PR_SORT_KEYS=['pr','project','status','station','round','cost','time','updated','test'];
// Text columns read A to Z first; numbers, times and money read biggest or newest first.
export const sortDefaultDir=key=>['pr','project'].includes(key)?1:-1;
export const DEFAULT_PRS_SORT=Object.freeze({key:'updated',dir:-1});

/* Filters and sort from the URL. Anything unknown falls back to the default, so an old or hand-edited link still opens
   a working view. Attention filters describe open PRs only. */
export function readPrView(params){
 const get=k=>params?.get?.(k)??'';
 const state=PR_STATES.includes(get('state'))?get('state'):'open';
 const attention=state==='open'&&PR_ATTENTION.includes(get('show'))?get('show'):'';
 const key=PR_SORT_KEYS.includes(get('sort'))?get('sort'):'';
 const dir=get('dir')==='asc'?1:get('dir')==='desc'?-1:key?sortDefaultDir(key):0;
 return {state,attention,q:get('q').slice(0,200),sort:key?{key,dir}:null};
}
// The opposite of readPrView: only what differs from the default goes in the URL.
export function writePrView(view,params,{defaultSort=DEFAULT_PRS_SORT}={}){
 if(view.state&&view.state!=='open')params.set('state',view.state);
 if(view.state==='open'&&view.attention)params.set('show',view.attention);
 if(view.q)params.set('q',view.q);
 const s=view.sort;
 if(s?.key&&!(defaultSort&&s.key===defaultSort.key&&s.dir===defaultSort.dir)){params.set('sort',s.key);params.set('dir',s.dir>0?'asc':'desc');}
 return params;
}
/* A header click: a new column starts in its natural direction, the same column flips. With clearable, a third click
   returns to the view's own order (null). */
export function nextSort(current,key,{clearable=false}={}){
 if(current?.key!==key)return {key,dir:sortDefaultDir(key)};
 if(clearable&&current.dir!==sortDefaultDir(key))return null;
 return {key,dir:-current.dir};
}
/* Stable: equal keys keep their incoming order. A missing value (null, undefined, NaN) always sorts after the known
   ones, in either direction, so "no cost recorded" never jumps to the top of an ascending sort. */
export function sortItems(items,sort,keyOf){
 if(!sort?.key)return [...items];
 const known=v=>v!=null&&!(typeof v==='number'&&Number.isNaN(v));
 const cmp=(a,b)=>typeof a==='string'||typeof b==='string'?String(a).localeCompare(String(b),undefined,{numeric:true,sensitivity:'base'}):a-b;
 return items.map((item,i)=>({item,i,k:keyOf(item,sort.key)})).sort((a,b)=>{
  const ka=known(a.k),kb=known(b.k);
  if(ka!==kb)return ka?-1:1;
  return (ka?cmp(a.k,b.k)*sort.dir:0)||a.i-b.i;
 }).map(x=>x.item);
}

/* The PRs a view keeps: state first, then the one attention filter, then the search. Predicates come from the page, so
   the rules for needs you, quiet and stuck stay where they are defined. */
export function filterPRs(prs,view,{landed,needsYou,quiet,stuck,text}){
 const byState=view.state==='merged'?prs.filter(landed):view.state==='unmerged'?prs.filter(pr=>pr.state==='CLOSED'&&!landed(pr)):prs.filter(pr=>pr.state==='OPEN');
 const pick={'needs-you':needsYou,quiet,stuck}[view.state==='open'?view.attention:''];
 const kept=pick?byState.filter(pick):byState;
 const q=String(view.q||'').trim().toLowerCase();
 return q?kept.filter(pr=>text(pr).toLowerCase().includes(q)):kept;
}
// The filters in force, each with what clears it, for the one line that lists and clears them.
export function activeFilters(view,{attentionLabel,projectName}={}){
 const out=[];
 if(view.state&&view.state!=='open')out.push({key:'state',label:view.state==='merged'?'Merged':'Closed · not merged'});
 if(view.state==='open'&&view.attention)out.push({key:'attention',label:attentionLabel?.(view.attention)||view.attention});
 if(projectName)out.push({key:'project',label:projectName});
 if(view.q)out.push({key:'q',label:`“${view.q}”`});
 return out;
}

/* ───────── Cost ───────── */

export const costText=n=>n==null||!Number.isFinite(n)?'—':n<1000?`$${n.toFixed(2)}`:`$${Math.round(n).toLocaleString('en-US')}`;
// The PRs a run names; a run over several PRs shares its spend between them.
const namedIds=run=>new Set([run.prId,...(run.prIds||[]),...(run.prResults||[]).map(r=>r.prId)].filter(Boolean));
const named=run=>namedIds(run).size||1;
// A project-wide run covers every open PR in its repository only while it runs; until it names a PR it costs none.
const scopeOnly=run=>run.status==='running'&&!run.issueTask&&!namedIds(run).size;
// Why a run that reached its agent has no price.
export function unpricedReason(run){
 if(run.status==='running'&&!run.spend?.tokens)return 'running, spend arrives when its first turn ends';
 if(run.spend?.tokens)return 'measured, not priced yet';
 if(run.agent==='cursor')return 'Cursor runs do not report token use';
 if(run.spend?.measured===false)return 'the agent session log is not on this machine';
 return 'no token use recorded';
}
/* What a PR cost across every run that names it, newest run first as the page lists them. Each run's spend is priced
   on the server (spendMeter); a run that never reached its agent cost nothing and is not counted. latest is the newest
   priced run, whose own limit is the budget the next run works under. */
export function prCost(runs){
 let usd=0,priced=0,shared=0;const unpriced=new Map();let latest=null;
 for(const run of runs||[]){
  if(scopeOnly(run))continue;
  const m=run.spendMeter;
  if(m?.usd!=null){const n=named(run);usd+=m.usd/n;priced++;if(n>1)shared++;
   if(!latest)latest={usd:m.usd,limit:m.limit?.usd??null,stopped:run.goal?.end?.kind==='spend',running:run.status==='running',shared:n>1};continue;}
  if(!run.agentStartedAt&&!run.spend)continue;
  const why=unpricedReason(run);unpriced.set(why,(unpriced.get(why)||0)+1);
 }
 const missing=[...unpriced.values()].reduce((a,b)=>a+b,0);
 return {usd:priced?Math.round(usd*100)/100:null,priced,shared,missing,unpriced:[...unpriced].map(([why,n])=>({why,n})),latest};
}
// The Cost cell: the PR's total, the latest run against its limit, a tone as that run nears it, and why when unknown.
export function costCell(cost,{plural=(n,w)=>`${n} ${w}${n===1?'':'s'}`}={}){
 const gaps=cost.unpriced.map(u=>`${plural(u.n,'run')}: ${u.why}`).join('; ');
 if(cost.usd==null)return {text:'—',sub:'',tone:'muted',sort:null,
  title:cost.missing?`No cost recorded. ${gaps}.`:'No cost recorded: no Starfighter agent has run on this PR.'};
 const l=cost.latest,f=l?.limit?l.usd/l.limit:0,tone=l?.stopped?'ruby':!l?.limit?'sapphire':f>=0.85?'ruby':f>=0.6?'topaz':'emerald';
 const sub=l?.limit?`last run ${costText(l.usd)} of ${costText(l.limit)}${l.stopped?' · stopped':''}`:'';
 const title=[`${costText(cost.usd)} over ${plural(cost.priced,'priced agent run')}`+(cost.shared?`, ${cost.shared} shared with other PRs and split evenly`:'')+'.',
  l?`Last run${l.running?' (running)':''}: ${costText(l.usd)}${l.limit?` of its ${costText(l.limit)} limit`:', no limit set'}${l.stopped?', stopped at the limit':''}.`:'',
  cost.missing?`Not included, ${gaps}.`:''].filter(Boolean).join(' ');
 return {text:costText(cost.usd)+(cost.missing?'+':''),sub,tone,sort:cost.usd,title};
}
