// One current-head execution record is shared by the engine and both interfaces.
export const EXECUTION_VERSION=1;
export const EXECUTION_STATES=['running','waiting','scheduled','external','paused','ready','done'];
export function executionFacts(pr){
 const fields=['state','watch','author','headRefOid','baseRefOid','baseRefName','observedAt','mergeable','isDraft','reviewDecision','error','checksIncomplete','statusCheckRollup','reviews','comments','reviewRequests','labels','readiness','evidence','dependsOn','agentNext','repairPush','executionHold','ciShape','parent','draftExitAuto'];
 const text=JSON.stringify(fields.map(k=>pr?.[k]??null));let a=2166136261,b=2246822519;
 for(let i=0;i<text.length;i++){a=Math.imul(a^text.charCodeAt(i),16777619);b=Math.imul(b^text.charCodeAt(i),3266489917);}
 return (a>>>0).toString(16).padStart(8,'0')+(b>>>0).toString(16).padStart(8,'0');
}
export function currentExecution(pr){
 const e=pr?.execution;
 return e?.version===EXECUTION_VERSION&&e.head===(pr.headRefOid||'')&&e.base===(pr.baseRefOid||pr.baseRefName||'')&&e.facts===executionFacts(pr)&&EXECUTION_STATES.includes(e.state)?e:null;
}
export function executionStep(pr){
 const e=currentExecution(pr);if(!e)return null;
 const owner={warpspeed:'Warp Speed',ci:'CI',reviewer:'Reviewer',maintainer:'Maintainer',upstream:'Upstream',author:'You',external:'External owner',none:'None'}[e.owner]||'Warp Speed';
 return {owner,label:e.label,detail:e.reason,action:e.uiAction||null,...(e.evidence?{url:e.evidence}:{}),fromExecution:true,...(e.state==='ready'?{fromReadiness:true}:{}),retryAt:e.retryAt||undefined,runId:e.runId||undefined};
}
