// SPDX-License-Identifier: Apache-2.0
import {normalizeRouting,rankRoutes} from './agent-routing.js';
import {quotaBlock} from '../public/quota-policy.js';
import {providerFailure} from '../public/agent-health.js';
import {providerRefusal} from './provider-refusal.js';

export function quotaFailure(run){
 const error=[run.error,run.diagnostics].filter(Boolean).join('\n');
 return !run.spendStop&&!run.quotaHold&&!run.timedOut&&!run.screenEnough&&!run.remote&&!providerRefusal(error)&&
  providerFailure(error)==='quota';
}

export function recordHandoff(run,worker,next,why,now=Date.now()){
 const step={at:new Date(now).toISOString(),from:worker.agent,model:worker.model,
  to:next.agent,nextModel:next.model,reason:why,stage:run.checkpoint?.stage||run.routingStage};
 run.handoffs=[...(run.handoffs||[]),step].slice(-8);
 run.routingReason=next.routingReason;
}

// Only a routing decision can relax the original provider's *automatic*
// allowance gate. A manual priority hold applies across all providers.
export function routingAllowed(settings,projects,primary){
 if(!['codex','claude','cursor'].includes(primary)||!projects.length||
    projects.some(p=>!p?.id||settings.projectProviders?.[p.id]))return false;
 try{
  const policy=normalizeRouting(settings.routing);
  return policy.mode!=='off'&&policy.agents.some(a=>a!==primary);
 }catch{return false;}
}

export function createRouter({state,primary,worker,health,connected,now=Date.now}){
 const probes=new Map();
 function probe(agent){
  const cached=probes.get(agent);
  if(cached&&cached.until>now())return cached.promise;
  const entry={until:now()+60000};
  entry.promise=Promise.resolve().then(()=>connected(agent)).then(c=>c?.connected===true&&c.verified!==false,()=>false)
   .then(ok=>entry.ok=ok);
  probes.set(agent,entry);
  return entry.promise;
 }
 function available(agent,projects){
  const s=state(),entry=probes.get(agent);
  if(entry?.ok===false&&entry.until>now())return false;
  return !health(agent)&&!(Date.parse(s.routingCooldowns?.[agent])>now())&&!quotaBlock(s,projects,agent,now());
 }
 function options(projects,pinned){
  const s=state(),id=primary();
  if(pinned||!routingAllowed(s.settings,projects,id)||quotaBlock(s,projects,id,now())?.source==='manual')return [];
  if(s.settings.routing.mode==='failover'&&health(id)?.kind==='authentication')return [];
  return [...new Set([id,...s.settings.routing.agents])];
 }
 function permitted(agent,projects){
  return options(projects).includes(agent)&&available(agent,projects);
 }
 function alternative(projects){
  return options(projects).some(agent=>agent!==primary()&&available(agent,projects));
 }
 async function select({projects,stage,preferred,pinned=false,attempted=[],previous,fullAccess=false}){
  const ids=options(projects,pinned);
  if(!ids.length||!ids.includes(preferred.agent))return attempted.length?null:preferred;
  const usable=id=>!attempted.includes(id)&&permitted(id,projects)&&
   !(id==='cursor'&&fullAccess&&state().settings.cursorWriteBlocked);
  if(!attempted.length&&usable(preferred.agent)&&
    (state().settings.routing.mode==='failover'||previous?.threadId&&previous.agent===preferred.agent))return preferred;
  const pool=await Promise.all(ids.filter(usable).map(async id=>{
   if(!await probe(id)||!usable(id))return null;
   return id===preferred.agent?preferred:worker(id,stage,projects[0].id);
  }));
  const s=state();
  if(primary()!==preferred.agent||!options(projects,pinned).length)return null;
  const choices=rankRoutes({settings:s.settings,runs:s.runs,stage,preferred:primary(),
   candidates:pool.filter(w=>w&&usable(w.agent))});
  if(!attempted.length&&previous?.threadId){
   const same=choices.find(w=>w.agent===previous.agent);
   if(same)return {...same,routingReason:'Continue the saved conversation'};
  }
  return choices[0]||null;
 }
 function exhaust(agent){
  // A successful backup will finish the same run, so its terminal status
  // cannot also represent the failed primary. Bound retries independently.
  (state().routingCooldowns??={})[agent]=new Date(now()+30*60000).toISOString();
  probes.delete(agent);
 }
 return {select,permitted,alternative,exhaust,clear:()=>probes.clear()};
}
