// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {agentStateKey,campaignReady,repairCampaignHold,updateRepairCampaign} from '../public/pr-status.js';
import {priorityWorkBlock,projectAutomationHold,quotaBlock} from '../public/quota-policy.js';

const first={id:'first',repo:'example/first'},later={id:'later',repo:'example/later'};
function ready(id='p'){
 const p={id,repo:first.repo,number:7,state:'OPEN',headRefOid:'head',baseRefName:'main',mergeable:'MERGEABLE',isDraft:false,statusCheckRollup:[{name:'Tests',status:'COMPLETED',conclusion:'SUCCESS'}]};
 p.readiness={head:p.headRefOid,key:agentStateKey(p),state:'handoff'};
 return p;
}
function state(){
 const s={settings:{priorityRepairOnly:true,priorityRepairScope:'all'},projects:[first,later],prs:[ready()],monitor:{pausedProjects:[]},runs:[]};
 s.settings.repairCampaign=updateRepairCampaign(s,{primaryPRIds:['p'],laterProjectIds:['later']});return s;
}
test('all-project repair focus admits quiet projects while preserving new-work, pause and quota gates',()=>{
 const s=state();s.settings.repairCampaign=null;
 for(const command of ['repair','goal','review','deep','fix','chain'])assert.equal(priorityWorkBlock(s.settings,{command,scope:[later]},s),null);
 for(const spec of [{command:'launch'},{command:'train'},{command:'status',issueTask:'discover'}])assert.ok(priorityWorkBlock(s.settings,{...spec,scope:[later]},s));
 assert.equal(projectAutomationHold(s,later),null);
 s.monitor.pausedProjects=[later.id];assert.equal(projectAutomationHold(s,later).kind,'paused');
 const now=Date.now();s.quotaBudget={codex:{observation:{at:new Date(now).toISOString(),remainingPercent:0}}};
 assert.ok(quotaBlock(s,[later],'codex',now),'all-project focus does not override exhausted provider quota');
});
test('deferred repairs require a verified target outcome for every primary PR',()=>{
 assert.equal(campaignReady(ready()),true);
 const waiting=state();waiting.prs[0].evidence={head:'head',workflows:[{name:'Tests',status:'completed',conclusion:'action_required'}]};
 assert.equal(repairCampaignHold(waiting,later),null,'verified maintainer approval waits release independent repairs');
 const changes=[{isDraft:true},{state:'UNKNOWN'},{mergeable:'UNKNOWN'},{mergeable:'CONFLICTING'},{headRefOid:'new-head'},{error:'read failed'},{checksIncomplete:true},{statusCheckRollup:[{name:'Tests',status:'IN_PROGRESS'}]},{statusCheckRollup:[{name:'Tests',status:'COMPLETED',conclusion:'FAILURE'}]},{readiness:null}];
 for(const change of changes){
  const s=state();Object.assign(s.prs[0],change);
  assert.equal(campaignReady(s.prs[0]),false,JSON.stringify(change));
  assert.equal(repairCampaignHold(s,later)?.kind,'campaign');
  assert.equal(priorityWorkBlock(s.settings,{command:'goal',scope:[later]},s)?.kind,'campaign');
  s.settings.priorityRepairOnly=false;assert.equal(projectAutomationHold(s,later)?.kind,'campaign','disabling focus cannot bypass phase ordering');
 }
 const s=state();s.prs.push(ready('p2'));s.settings.repairCampaign.primaryPRIds.push('p2');
 assert.equal(repairCampaignHold(s,later),null);
 s.prs.pop();assert.deepEqual(repairCampaignHold(s,later).pending,['p2'],'missing evidence keeps the barrier closed');
 s.prs.push({...ready('p2'),state:'MERGED'});assert.equal(repairCampaignHold(s,later),null);
 s.prs[1].state='CLOSED';assert.equal(repairCampaignHold(s,later),null);
 s.prs[0].isDraft=true;
 const restored=JSON.parse(JSON.stringify(s));assert.equal(repairCampaignHold(restored,later).kind,'campaign','hold survives restart');
 assert.equal(repairCampaignHold(restored,first),null,'primary repairs remain eligible');
 assert.equal(priorityWorkBlock(restored.settings,{command:'status',scope:[later]},restored),null,'cheap refresh remains available');
});
test('campaign intake rejects malformed, unknown, duplicate and self-dependent records',()=>{
 const s=state(),valid={primaryPRIds:['p'],laterProjectIds:['later']};
 for(const value of [false,[],{}, {...valid,extra:true},{...valid,primaryPRIds:[]},{...valid,primaryPRIds:['missing']},{...valid,primaryPRIds:['p','p']},{...valid,laterProjectIds:['unknown']},{...valid,laterProjectIds:['later','later']},{...valid,laterProjectIds:['first']}])assert.throws(()=>updateRepairCampaign(s,value));
 const next=updateRepairCampaign(s,valid);valid.primaryPRIds.pop();assert.deepEqual(next.primaryPRIds,['p']);
 assert.equal(updateRepairCampaign(s,null),null);
});
