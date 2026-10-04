// Triage's candidate pool, read from gh before the agent starts. An issue assigned to someone other than the user, or
// one that another contributor's open PR already closes, is skipped without screening. The rest are screened newest
// first: unassigned issues are usually picked up within days of filing, so an older one is more likely already
// covered. Linked PRs are hints for the overlap check: an abandoned one can leave an issue available.
export const SCREEN_MAX=25,READY_TARGET=3;
export function issuePool(list,login,repo,checked=[],openPRs=[]){
  const me=String(login||'').toLowerCase(),same=String(repo||'').toLowerCase();
  const mine=i=>(i.assignees||[]).some(a=>String(a?.login||'').toLowerCase()===me);
  const taken=i=>(i.assignees||[]).length>0&&!(me&&mine(i));
  const covered=new Set(openPRs.filter(p=>String(p?.author?.login||'').toLowerCase()!==me).flatMap(p=>(p.closingIssuesReferences||[]).filter(r=>!r.repository||`${r.repository.owner?.login}/${r.repository.name}`.toLowerCase()===same).map(r=>r.number)));
  const free=list.filter(i=>Number.isInteger(i?.number)&&!taken(i)),open=free.filter(i=>!covered.has(i.number));
  const done=new Set(checked);
  const candidates=open.filter(i=>!done.has(i.number)).sort((a,b)=>(Date.parse(b.createdAt)||0)-(Date.parse(a.createdAt)||0)||b.number-a.number).map(i=>({number:i.number,
    linked:(i.closedByPullRequestsReferences||[]).filter(p=>!p.repository||`${p.repository.owner?.login}/${p.repository.name}`.toLowerCase()===same).map(p=>p.number).filter(Number.isInteger)}));
  return {listed:list.length,assigned:list.filter(taken).length,hasPR:free.length-open.length,checkedBefore:open.length-candidates.length,candidates};
}
export function poolPrompt(pool){
  const list=pool.candidates.map(c=>`#${c.number}${c.linked.length?` (linked PR ${c.linked.map(n=>'#'+n).join(', ')})`:''}`).join(', ');
  return `Pulsar listed ${pool.listed} open issues with gh. ${pool.assigned} are assigned to other contributors${pool.hasPR?` and ${pool.hasPR} more already have another contributor's open PR that closes them`:''}: skip them without screening and leave them out of the issues list. ${pool.checkedBefore?`${pool.checkedBefore} more were checked in earlier triage runs and are left out: do not screen or list them again. `:''}Screen only these ${pool.candidates.length} candidates, in the order listed, newest first${pool.candidates.length?`: ${list}`:''}. Unassigned issues here are usually taken within days of filing, so do not reorder screening by priority lanes, labels or age; use the project's ranking only to order the issues you mark ready. A linked PR still needs the overlap check: an open, active PR rules the issue out; a closed, merged-elsewhere or abandoned one may leave it available. Screen until ${READY_TARGET} are ready, ${SCREEN_MAX} are screened or the candidates run out.`;
}
