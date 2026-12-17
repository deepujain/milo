// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES.
// SPDX-License-Identifier: Apache-2.0

// These switches are local to one installation. Project rules still narrow what is allowed.
const defaults={monitorOnly:false,contributions:true,repairs:true,shepherd:true,rsi:true};
const labels={contributions:'New PRs',repairs:'Repairs',shepherd:'Shepherd',rsi:'RSI'};

export function updateAutomation(previous,patch){
 if(!patch||typeof patch!=='object'||Array.isArray(patch)||!Object.keys(patch).length||
    Object.entries(patch).some(([key,value])=>!Object.hasOwn(defaults,key)||typeof value!=='boolean'))
  throw new Error('Choose on or off for a global automation setting.');
 return {...defaults,...previous,...patch};
}

export function automationHold(settings,request={}){
 const policy=settings?.automation;
 if(!policy)return '';
 if(policy.monitorOnly)return 'Monitor Only is on. Agents are stopped on this machine.';
 const command=request.action||request.command;
 let key;
 if(command==='nudge'||request.kind==='nudge')key=policy.repairs===false?'repairs':'shepherd';
 else if(['launch','train','topup'].includes(command)||request.issueTask)key='contributions';
 else if(['repair','goal','chain','autopilot','fix'].includes(command))key='repairs';
 else if(command==='learn'||request.autoImprove)key='rsi';
 return key&&policy[key]===false?labels[key]+' paused in global settings.':'';
}
