import {skippedEntries} from '../public/review-journey.js';
// Triage's candidate pool, read from gh before the agent starts. An issue assigned to someone other than the user, or
// one that another contributor's open PR already closes, is skipped without screening. The rest are screened newest
// first: unassigned issues are usually picked up within days of filing, so an older one is more likely already
// covered. Linked PRs are hints for the overlap check: an abandoned one can leave an issue available.
// Triage screens until READY_TARGET issues are ready, however many that takes; SCREEN_MAX only bounds the comments
// Pulsar reads to confirm an issue is blank.
export const SCREEN_MAX=25,READY_TARGET=3;
// A report with no description and no substantive comment cannot be screened: nothing says what is wrong or what
// done looks like, and Research cannot recover what the reporter never wrote. Template comments do not count.
const BLANK_MIN=15,COMMENT_MIN=40;
export const blankText=t=>String(t||'').replace(/<!--[\s\S]*?-->/g,'').replace(/\s+/g,' ').trim().length<BLANK_MIN;
export const isBlank=i=>typeof i?.body==='string'&&blankText(i.body)&&!(i.comments||[]).some(c=>String(c?.body||'').replace(/\s+/g,' ').trim().length>=COMMENT_MIN);
export const BLANK_REASON='No details: the issue has no description and no comment saying what is wrong, how to reproduce it or what done looks like. Ask the reporter for details before anyone takes it.';
export function issuePool(list,login,repo,checked=[],openPRs=[]){
  const me=String(login||'').toLowerCase(),same=String(repo||'').toLowerCase();
  const mine=i=>(i.assignees||[]).some(a=>String(a?.login||'').toLowerCase()===me);
  const taken=i=>(i.assignees||[]).length>0&&!(me&&mine(i));
  const covered=new Set(openPRs.filter(p=>String(p?.author?.login||'').toLowerCase()!==me).flatMap(p=>(p.closingIssuesReferences||[]).filter(r=>!r.repository||`${r.repository.owner?.login}/${r.repository.name}`.toLowerCase()===same).map(r=>r.number)));
  const free=list.filter(i=>Number.isInteger(i?.number)&&!taken(i)),open=free.filter(i=>!covered.has(i.number));
  // An entry is an issue number, or {number,at} from an earlier triage: that one is screened again once GitHub shows it
  // was updated after the screening, by a comment, label or edit.
  const seen=new Map(checked.map(c=>typeof c==='number'?[c,null]:[c?.number,Date.parse(c?.at)||null]));
  const done={has:n=>{if(!seen.has(n))return false;const at=seen.get(n),u=Date.parse(list.find(i=>i.number===n)?.updatedAt);return !at||!u||u<=at;}};
  const blank=open.filter(i=>!done.has(i.number)&&isBlank(i)).map(i=>({number:i.number,title:String(i.title||'')}));
  const skip=new Set(blank.map(b=>b.number));
  const candidates=open.filter(i=>!done.has(i.number)&&!skip.has(i.number)).sort((a,b)=>(Date.parse(b.createdAt)||0)-(Date.parse(a.createdAt)||0)||b.number-a.number).map(i=>({number:i.number,
    linked:(i.closedByPullRequestsReferences||[]).filter(p=>!p.repository||`${p.repository.owner?.login}/${p.repository.name}`.toLowerCase()===same).map(p=>p.number).filter(Number.isInteger)}));
  const byPR=new Map();for(const p of openPRs)for(const r of p?.closingIssuesReferences||[])if(covered.has(r.number))byPR.set(r.number,[...(byPR.get(r.number)||[]),{number:p.number,author:p.author?.login||null}]);
  const skipped=[...list.filter(taken).map(i=>({number:i.number,title:String(i.title||''),why:'assigned',who:(i.assignees||[]).map(a=>a?.login).filter(Boolean)})),
   ...free.filter(i=>covered.has(i.number)).map(i=>({number:i.number,title:String(i.title||''),why:'pr',prs:byPR.get(i.number)||[]}))];
  return {listed:list.length,assigned:list.filter(taken).length,hasPR:free.length-open.length,checkedBefore:open.length-candidates.length-blank.length,candidates,blank,skipped};
}
export function poolPrompt(pool){
  const list=pool.candidates.map(c=>`#${c.number}${c.linked.length?` (linked PR ${c.linked.map(n=>'#'+n).join(', ')})`:''}`).join(', ');
  return `Pulsar listed ${pool.listed} open issues with gh. ${pool.assigned} are assigned to other contributors${pool.hasPR?` and ${pool.hasPR} more already have another contributor's open PR that closes them`:''}: skip them without screening and leave them out of the issues list. ${pool.checkedBefore?`${pool.checkedBefore} more were checked in earlier triage runs and are left out: do not screen or list them again. `:''}Screen only these ${pool.candidates.length} candidates, in the order listed, newest first${pool.candidates.length?`: ${list}`:''}. Unassigned issues here are usually taken within days of filing, so do not reorder screening by priority lanes, labels or age, except that the issues a priority source named by the project adapter lists are screened first; use the project's ranking only to order the issues you mark ready. A linked PR still needs the overlap check: an open, active PR rules the issue out; a closed, merged-elsewhere or abandoned one may leave it available. Keep screening in that order until ${READY_TARGET} are ready or the candidates run out; never stop at a number screened.`;
}

// Blank issues are ruled out by Pulsar, whatever the agent said about them, and count as screened.
// Skipped issues join the results as ruled out, so every listed issue has a row.
export function withSkipped(shortlist,skipped,repo){
 if(!shortlist||!skipped?.length)return shortlist;
 const have=new Set(shortlist.issues.map(i=>i.number));
 return {...shortlist,issues:[...shortlist.issues,...skippedEntries(skipped,repo).filter(i=>!have.has(i.number))]};
}
export function withBlank(shortlist,blank,repo){
 if(!shortlist||!blank?.length)return shortlist;
 const url=n=>`https://github.com/${repo}/issues/${n}`,by=new Map(blank.map(b=>[b.number,b]));
 const issues=shortlist.issues.map(i=>by.has(i.number)?{...i,status:'blocked',reason:BLANK_REASON,brief:undefined}:i).map(({brief,...i})=>brief?{...i,brief}:i);
 const have=new Set(issues.map(i=>i.number));
 return {...shortlist,issues:[...issues,...blank.filter(b=>!have.has(b.number)).map(b=>({url:url(b.number),number:b.number,title:b.title||`Issue #${b.number}`,status:'blocked',reason:BLANK_REASON}))]};
}
