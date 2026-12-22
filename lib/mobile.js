// SPDX-License-Identifier: Apache-2.0
import {currentExecution,landed,landedAt} from '../public/pr-status.js';
import {agentExecuting} from '../public/shepherd-state.js';

function status(pr){
 if(pr.watch)return 'Watch only';
 const e=currentExecution(pr);
 if(!e)return 'Monitoring';
 if(e.state==='external'){
  if(e.owner==='author')return 'Needs you';
  if(e.owner==='maintainer')return 'Waiting for maintainer';
  return 'Waiting on review';
 }
 if(e.state==='paused'&&pr.snooze)return 'Snoozed';
 return {running:'In progress',waiting:'Waiting',scheduled:'Scheduled',paused:'Paused',ready:'Ready for review'}[e.state]||'Monitoring';
}

// This is the entire read boundary for paired devices. Keep all strings except
// validated repo names server-defined. Titles, logs and agent input stay local.
export function mobileSnapshot(state){
 const open=[],merged=[];
 for(const pr of state.prs){
  if(!/^[\w.-]+\/[\w.-]+$/.test(pr.repo)||!Number.isSafeInteger(pr.number))continue;
  const row={repo:pr.repo,number:pr.number};
  if(pr.state==='OPEN')open.push({...row,status:status(pr)});
  else if(landed(pr)){
   const at=Date.parse(landedAt(pr));
   if(Number.isFinite(at))merged.push({...row,at});
  }
 }
 const a=state.settings.automation||{};
 const automation={monitorOnly:a.monitorOnly===true,repairs:a.repairs!==false,shepherd:a.shepherd!==false,
  contributions:a.contributions!==false,rsi:a.rsi!==false};
 return {automation,active:state.runs.filter(agentExecuting).length,
  open,merged:merged.sort((a,b)=>b.at-a.at).slice(0,50)};
}
