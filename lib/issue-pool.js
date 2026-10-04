// Triage's candidate pool, read from gh before the agent starts. An issue assigned to someone other than the user
// is skipped without screening; the agent ranks and screens the rest. Linked PRs are hints for the overlap check:
// an abandoned one can leave an issue available.
export const SCREEN_MAX=25,READY_TARGET=3;
export function issuePool(list,login,repo,checked=[]){
  const me=String(login||'').toLowerCase(),same=String(repo||'').toLowerCase();
  const mine=i=>(i.assignees||[]).some(a=>String(a?.login||'').toLowerCase()===me);
  const taken=i=>(i.assignees||[]).length>0&&!(me&&mine(i));
  const done=new Set(checked),open=list.filter(i=>Number.isInteger(i?.number)&&!taken(i));
  const candidates=open.filter(i=>!done.has(i.number)).map(i=>({number:i.number,
    linked:(i.closedByPullRequestsReferences||[]).filter(p=>!p.repository||`${p.repository.owner?.login}/${p.repository.name}`.toLowerCase()===same).map(p=>p.number).filter(Number.isInteger)}));
  return {listed:list.length,assigned:list.filter(taken).length,checkedBefore:open.length-candidates.length,candidates};
}
export function poolPrompt(pool){
  const list=pool.candidates.map(c=>`#${c.number}${c.linked.length?` (linked PR ${c.linked.map(n=>'#'+n).join(', ')})`:''}`).join(', ');
  return `Pulsar listed ${pool.listed} open issues with gh. ${pool.assigned} are assigned to other contributors: skip them without screening and leave them out of the issues list. ${pool.checkedBefore?`${pool.checkedBefore} more were checked in earlier triage runs and are left out: do not screen or list them again. `:''}Rank and screen only these ${pool.candidates.length} candidates${pool.candidates.length?`: ${list}`:''}. A linked PR still needs the overlap check: an open, active PR rules the issue out; a closed, merged-elsewhere or abandoned one may leave it available. Screen in rank order until ${READY_TARGET} are ready, ${SCREEN_MAX} are screened or the candidates run out.`;
}
