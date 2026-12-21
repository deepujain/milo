// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

/* The Cursor model picker, laid out like Cursor's own: Auto, then one row per current model at the effort it runs
   with, and every other model and effort the Cursor CLI lists when you search. Only models the CLI lists are shown,
   because Milo runs Cursor through the CLI. */
export const FEATURED=[
 ['gpt-6.3-astra','high'],
 ['claude-opus-5-5','medium'],
 ['claude-sonnet-5-5','high'],
 ['gpt-5.6-sol','medium'],
 ['gemini-4-neon','high'],
 ['gemini-4-hydrogen','high'],
 ['gemini-4-carbon','medium'],
 ['cursor-grok-4.6','high'],
 ['composer-2.5',''],
];
const EFFORTS={none:'None',low:'Low',medium:'Medium',high:'High',xhigh:'Extra High','extra-high':'Extra High',max:'Max'};
const EFFORT_ID=/-(none|low|medium|high|xhigh|extra-high|max)(?=(?:-fast|-thinking)*$)/;
const EFFORT_WORDS=/\s(?:None|Low|Medium|High|Extra High|Max)(?=\s|$)/g;

// "Claude Opus 5.5 1M High Fast" with id claude-opus-5-5-high-fast -> {name:"Claude Opus 5.5 Fast", effort:"High"}.
export function modelRow(m){
 const effort=EFFORTS[EFFORT_ID.exec(m.id)?.[1]]||'';
 const name=String(m.label||m.id).replace(/\s+/g,' ').replace(/\s1M\b/g,'').replace(EFFORT_WORDS,'').replace(/\s+/g,' ').trim()||m.id;
 return {id:m.id,name,effort,search:`${name} ${effort} ${m.id}`.toLowerCase()};
}
export function modelRows(models){
 const all=models.filter(m=>m.id&&m.id!=='auto').map(modelRow),byId=new Map(all.map(r=>[r.id,r]));
 const featured=FEATURED.map(([family,effort])=>byId.get(effort?`${family}-${effort}`:family)||(family==='cursor-grok-4.6'&&byId.get(family+'-xhigh'))).filter(Boolean);
 const top=new Set(featured.map(r=>r.id));
 return {featured,rest:all.filter(r=>!top.has(r.id))};
}
/* The few models that suit each stage's work, best first. Coding stages (Build, Repair) need repository-level edits;
   reading stages (Triage, Shepherd, Learn) read and write notes, so a fast model at moderate effort does them.
   Argon is retired by Google and routes to Carbon. */
export const STAGE_MODELS={
 triage:['gemini-4-hydrogen-high','gemini-4-neon-medium','claude-sonnet-5-5-medium'],
 research:['gemini-4-neon-high','gemini-4-hydrogen-high','claude-sonnet-5-5-high'],
 build:['gemini-4-neon-xhigh','gemini-4-neon-high','gemini-4-carbon-high','claude-opus-5-5-xhigh','claude-opus-5-5-high'],
 repair:['gemini-4-neon-xhigh','gemini-4-neon-high','gemini-4-carbon-high','claude-opus-5-5-xhigh','claude-opus-5-5-high'],
 review:['gemini-4-neon-high','claude-opus-5-5-high'],
 shepherd:['gemini-4-hydrogen-medium','gemini-4-hydrogen-high','gemini-4-neon-medium','claude-sonnet-5-5-medium'],
 learn:['gemini-4-hydrogen-high','gemini-4-neon-medium','claude-sonnet-5-5-medium'],
 testing:['gemini-4-neon-high','gemini-4-hydrogen-high','claude-sonnet-5-5-high'],
};
// Grok Build is the CLI, not a model family. Keep recommendations and the
// choices shown in Settings in the same order for each family.
for(const [stage,ids] of Object.entries(STAGE_MODELS)){
 const effort=['build','repair'].includes(stage)?'xhigh':['triage','shepherd'].includes(stage)?'medium':'high';
 for(const base of ['cursor-grok-4.6','gpt-6.3-astra']){
  ids.push(base+'-'+effort);
  if(effort!=='high')ids.push(base+'-high');
 }
}
const PROVIDERS=[['Google',/^gemini-/],['Anthropic',/^claude-/],['OpenAI',/^gpt-/],['xAI',/grok/],['Grok Build',/^composer-/]];
const providerOf=id=>PROVIDERS.find(([,test])=>test.test(id))?.[0]||'Other';
export function grokBuildRecommendations(defaultId,models){
 const family=providerOf(defaultId),listed=models?.length?new Set(models.map(m=>m.id)):null;
 const selected=defaultId==='auto'?'':defaultId;
 return Object.fromEntries(Object.entries(STAGE_MODELS).map(([stage,ids])=>{
  const match=ids.find(id=>providerOf(id)===family&&(!listed||listed.has(id)));
  return [stage,match||selected];
 }));
}
// One stage's choices in sections, the default model's provider first; each section keeps the stage's order.
export function stageModelGroups(models,stage,defaultId=''){
 const listed=new Map(models.map(m=>[m.id,m])),home=providerOf(defaultId);
 const recommended=grokBuildRecommendations(defaultId,models)[stage];
 const ids=[...new Set([recommended,...(STAGE_MODELS[stage]||[])])].filter(id=>listed.has(id));
 const groups=[...new Set([home,...PROVIDERS.map(([name])=>name)])];
 return groups.flatMap(group=>ids.filter(id=>providerOf(id)===group).map(id=>{
  const r=modelRow(listed.get(id));
  return {value:id,label:`${r.effort?`${r.name} ${r.effort}`:r.name}${id===recommended?' · recommended':''}`,group};
 }));
}
// Without a search: Auto, the featured rows and the current choice. With one: every row whose words all match.
export function modelShown(row,{query='',featured=false,selected=false}={}){
 const words=String(query).toLowerCase().split(/\s+/).filter(Boolean);
 return words.length?words.every(w=>row.search.includes(w)):featured||selected;
}
