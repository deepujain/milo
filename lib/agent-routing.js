// SPDX-License-Identifier: Apache-2.0

import {occupiesWorker} from '../public/shepherd-state.js';
import {targetForRun} from '../public/run-progress.js';

const local=['codex','claude','cursor'];

export function normalizeRouting(input){
 if(input===undefined)return {mode:'off',agents:[]};
 if(!input||typeof input!=='object'||Array.isArray(input)||
    Object.keys(input).some(k=>!['mode','agents'].includes(k))||
    !['off','failover','balanced'].includes(input.mode))
  throw Error('Choose Off, Failover or Balanced routing.');
 const agents=input.agents;
 if(!Array.isArray(agents)||agents.length>local.length||
    new Set(agents).size!==agents.length||agents.some(a=>!local.includes(a)))
  throw Error('Choose each local provider at most once.');
 return {mode:input.mode,agents:[...agents]};
}

// Older runs predate routingStage. Keep the before/after worker, Shepherd
// and repair results separate even when they cover the same pull request.
function stageOf(r){
 if(r.routingStage)return r.routingStage;
 if(r.kind==='nudge')return 'shepherd';
 if(['testing','testing-proof','evidence'].includes(r.intent))return 'testing';
 if(r.reviewTask||r.intent==='lean'||r.action==='review')return 'review';
 if(r.issueTask==='discover')return 'triage';
 if(r.issueTask==='assess')return 'research';
 if(r.action==='launch')return 'build';
 if(['goal','repair','fix'].includes(r.action))return 'repair';
 return r.action==='learn'?'learn':'default';
}

function performance(runs,stage,worker){
 let busy=0,samples=0,failed=0,handoffs=0;
 const costs=[];
 // Store order is newest first. Bound the history, but count every active
 // worker on this provider, including other models and stages.
 for(const r of runs){
  if(r.agent!==worker.agent)continue;
  if(occupiesWorker(r)){busy++;continue;}
  if(samples>=20||r.historyExpired||r.handoffs?.length||stageOf(r)!==stage||
     (r.model||r.agentModel||'')!==(worker.model||'')||
     !['completed','failed','blocked'].includes(r.status))continue;
  samples++;
  if(r.status==='failed'||r.timedOut||r.validationTimeout)failed++;
  else if(targetForRun(r)||Object.values(r.healthTargets||{}).some(t=>t?.head&&['ready','approval'].includes(t.outcome)))handoffs++;
  const usd=r.spendMeter?.usd;
  if(Number.isFinite(usd)&&usd>0)costs.push(usd);
 }
 costs.sort((a,b)=>a-b);
 const mid=Math.floor(costs.length/2);
 const median=costs.length>=3?(costs[mid]+costs[Math.floor((costs.length-1)/2)])/2:null;
 // Two neutral samples damp small histories. A completed command alone
 // earns no handoff credit. Verified outcomes can outweigh one busy slot.
 const score=busy+2*(failed-handoffs)/(samples+2);
 const reason=busy+' busy on provider · '+stage+' · '+(samples?
  samples+' runs, '+handoffs+' ready or awaiting approval, '+failed+' failed':'no comparable history');
 return {score,median,reason};
}

// Admission supplies one already-authorized, healthy stage model per provider.
// Never synthesize a provider that was omitted by a health or permission gate.
export function rankRoutes({settings={},runs=[],stage='default',preferred,candidates=[]}){
 let policy;
 try{policy=normalizeRouting(settings.routing);}
 catch{policy=normalizeRouting();}
 const mode=local.includes(preferred)?policy.mode:'off';
 const order=new Set([preferred,...(mode==='off'?[]:policy.agents)]);
 const choices=[];
 for(const agent of order){
  const worker=candidates.find(w=>w.agent===agent);
  if(worker)choices.push(worker);
 }
 if(mode!=='balanced')return choices.map(w=>({...w,routingReason:
  w.agent===preferred?'Preferred provider':'Available backup in configured order'}));
 const ranked=choices.map(worker=>({worker,...performance(runs,stage,worker)}));
 // Unmeasured work is not free. Break ties on cost only on comparable
 // samples for every candidate, then keep the user's order on a tie.
 const priced=ranked.every(r=>r.median!==null);
 ranked.sort((a,b)=>a.score-b.score||(priced?a.median-b.median:0));
 return ranked.map(({worker,reason,median})=>({...worker,routingReason:
  reason+(priced?' · $'+median.toFixed(3)+' estimated median per run':'')}));
}
