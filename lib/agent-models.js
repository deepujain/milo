// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import {grokBuildRecommendations} from '../public/model-catalog.js';

// Separate provider choices: changing agents never passes a Claude model to Codex.
export const CODEX_MODELS=[
 {id:'gpt-6.3-astra',label:'GPT-6.3 Astra'},
 {id:'gpt-6.1-sol',label:'GPT-6.1 Sol'},
 {id:'gpt-6.1-terra',label:'GPT-6.1 Terra'},
 {id:'gpt-6-astra',label:'GPT-6 Astra'},
 {id:'gpt-6-sol',label:'GPT-6 Sol'},
 {id:'gpt-6-luna',label:'GPT-6 Luna'},
];
export const CODEX_DEFAULT='gpt-6.3-astra';
export const CODEX_RECOMMENDED=Object.fromEntries(['default','triage','research','build','repair','review','shepherd','learn','testing'].map(stage=>[stage,CODEX_DEFAULT]));
// Retired 6.2 choices in saved conversations cannot reach the CLI again.
export const codexExecutionModel=model=>/^gpt-6\.2(?:-|$)/.test(model||'')?CODEX_DEFAULT:model;
export const codexModel=id=>typeof id==='string'&&CODEX_MODELS.some(m=>m.id===id);
export function codexChoices(settings={},stage='default'){
 const saved=settings.codexModels||{};
 return [saved[stage],saved.default,CODEX_RECOMMENDED[stage],CODEX_DEFAULT].find(codexModel);
}
/* Claude Code takes the model and the effort separately; a choice is saved as one id, claude-opus-5-5-xhigh, like the
   Grok Build ids. Coding stages get Opus at extra high; reading stages get Sonnet. */
export const CLAUDE_MODELS=[{id:'claude-opus-5-5',label:'Claude Opus 5.5'},{id:'claude-sonnet-5-5',label:'Claude Sonnet 5.5'}];
export const CLAUDE_EFFORTS=['low','medium','high','xhigh','max'];
export const CLAUDE_RECOMMENDED={default:'claude-sonnet-5-5-high',triage:'claude-sonnet-5-5-medium',research:'claude-sonnet-5-5-high',build:'claude-opus-5-5-xhigh',repair:'claude-opus-5-5-xhigh',review:'claude-opus-5-5-high',shepherd:'claude-sonnet-5-5-medium',learn:'claude-sonnet-5-5-high',testing:'claude-sonnet-5-5-high'};
export function claudeModel(id){
 const m=/^(.+)-(low|medium|high|xhigh|max)$/.exec(String(id||''));
 return m&&CLAUDE_MODELS.some(x=>x.id===m[1])?{model:m[1],effort:m[2]}:null;
}
export const claudeChoice=(settings={},stage='default')=>claudeModel(settings.claudeModels?.[stage])||claudeModel(CLAUDE_RECOMMENDED[stage])||claudeModel(CLAUDE_RECOMMENDED.default);
export function updateClaudeModels(settings,models){
 if(!models||typeof models!=='object'||Array.isArray(models))throw Error('Choose Claude models by stage.');
 const next={...(settings.claudeModels||{})};
 for(const [stage,id] of Object.entries(models)){
  if(!Object.hasOwn(CLAUDE_RECOMMENDED,stage)||id!==''&&!claudeModel(id))throw Error('Choose a supported Claude model for each stage.');
  if(id)next[stage]=id;else delete next[stage];
 }
 return next;
}
export const GROK_DEFAULT='cursor-grok-4.6-high';
export const GROK_RECOMMENDED=grokBuildRecommendations(GROK_DEFAULT);
/* Grok Build stages without a route in the shared factory file (Triage, Build and Repair have one) keep their model here;
   a stage without one uses the default model. */
export const CURSOR_STAGES=['research','review','shepherd','learn','testing'];
export const cursorChoice=(settings={},stage='default')=>settings.cursorModels?.[stage]||settings.model||'';
export function updateCursorModels(settings,models){
 if(!models||typeof models!=='object'||Array.isArray(models))throw Error('Choose Grok Build models by stage.');
 const next={...(settings.cursorModels||{})};
 for(const [stage,model] of Object.entries(models)){
  if(!CURSOR_STAGES.includes(stage)||model!==''&&!(typeof model==='string'&&/^[\w.:/-]{1,100}$/.test(model)))throw Error('Choose a Grok Build model for Review, Research, Shepherd, Learn or Testing.');
  if(model)next[stage]=model;else delete next[stage];
 }
 return next;
}
export function updateCodexModels(settings,models){
 if(!models||typeof models!=='object'||Array.isArray(models))throw Error('Choose Codex models by stage.');
 const next={...(settings.codexModels||{})};
 for(const [stage,model] of Object.entries(models)){
  if(!Object.hasOwn(CODEX_RECOMMENDED,stage)||model!==''&&!codexModel(model))throw Error('Choose a supported Codex model for each stage.');
  if(model)next[stage]=model;else delete next[stage];
 }
 return next;
}
/* Perplexity runs every family through one bridge: a Perplexity Computer session takes each run as a job and works it
   on the chosen model. Ids map to Perplexity's own by dashes to underscores, claude-opus-5-5 -> claude_opus_5_5. */
export const PERPLEXITY_MODELS=[
 {id:'gemini-neon',label:'Gemini Neon'},
 {id:'gemini-4-carbon',label:'Gemini 4 Carbon'},
 {id:'claude-opus-5-5',label:'Claude Opus 5.5'},
 {id:'claude-sonnet-5-5',label:'Claude Sonnet 5.5'},
 {id:'gpt-6-2-sol',label:'GPT-6.2 Sol'},
 {id:'gpt-6-2-astra',label:'GPT-6.2 Astra'},
 {id:'grok-4-7',label:'Grok 4.7'},
];
// Grok Build's Gemini split: Neon writes code, and Carbon stands in for Hydrogen, which Perplexity does not offer, to read.
export const PERPLEXITY_RECOMMENDED={default:'gemini-neon',triage:'gemini-4-carbon',research:'gemini-neon',build:'gemini-neon',repair:'gemini-neon',review:'gemini-neon',shepherd:'gemini-4-carbon',learn:'gemini-4-carbon',testing:'gemini-neon'};
export const perplexityModel=id=>typeof id==='string'&&PERPLEXITY_MODELS.some(m=>m.id===id);
export const perplexityModelId=id=>String(id||'').replaceAll('-','_');
export const perplexityChoice=(settings={},stage='default')=>[settings.perplexityModels?.[stage],settings.perplexityModels?.default,PERPLEXITY_RECOMMENDED[stage]].find(perplexityModel)||PERPLEXITY_RECOMMENDED.default;
export function updatePerplexityModels(settings,models){
 if(!models||typeof models!=='object'||Array.isArray(models))throw Error('Choose Perplexity models by stage.');
 const next={...(settings.perplexityModels||{})};
 for(const [stage,id] of Object.entries(models)){
  if(!Object.hasOwn(PERPLEXITY_RECOMMENDED,stage)||id!==''&&!perplexityModel(id))throw Error('Choose a supported Perplexity model for each stage.');
  if(id)next[stage]=id;else delete next[stage];
 }
 return next;
}

// A cloud session owns its model. Only a signed-in Devin CLI can select a
// family for a single turn. Never send a Devin alias to another provider.
export const DEVIN_MODELS=[
 {id:'default',label:'Devin default'},
 {id:'swe',label:'Cognition SWE'},{id:'opus',label:'Claude Opus'},
 {id:'sonnet',label:'Claude Sonnet'},{id:'gemini',label:'Gemini'},{id:'codex',label:'Codex via Devin'}
];
export const DEVIN_RECOMMENDED=Object.fromEntries(Object.keys(PERPLEXITY_RECOMMENDED).map(k=>[k,'default']));
export const devinModel=id=>DEVIN_MODELS.some(m=>m.id===id);
export const devinChoice=(settings={},stage='default')=>[settings.devinModels?.[stage],settings.devinModels?.default].find(devinModel)||'default';
export function updateDevinModels(settings,models){
 if(!models||typeof models!=='object'||Array.isArray(models))throw Error('Choose Devin models by stage.');
 const next={...settings.devinModels};
 for(const [stage,id] of Object.entries(models)){
  if(!Object.hasOwn(DEVIN_RECOMMENDED,stage)||id!==''&&!devinModel(id))throw Error('Choose a supported Devin model for each stage.');
  if(id)next[stage]=id;else delete next[stage];
 }
 return next;
}
