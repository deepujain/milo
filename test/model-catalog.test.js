// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {modelRow,modelRows,modelShown,FEATURED,STAGE_MODELS,stageModelGroups,grokBuildRecommendations} from '../public/model-catalog.js';

const cli=[['auto','Auto (default)'],['claude-opus-5-5-medium','Claude Opus 5.5 1M'],['claude-opus-5-5-high','Claude Opus 5.5 1M High'],['claude-opus-5-5-high-fast','Claude Opus 5.5 1M High Fast'],
 ['claude-sonnet-5-5-high','Claude Sonnet 5.5  High'],['gpt-5.6-sol-medium','GPT-5.6 Sol 1M'],['cursor-grok-4.6-xhigh','Grok 4.6 Extra High'],['composer-2.5','Composer 2.5'],['gpt-5.2','GPT-5.2']]
 .map(([id,label])=>({id,label}));

test('a row reads like Cursor: the model name, then its effort, without the context size',()=>{
 assert.deepEqual(modelRow(cli[1]),{id:'claude-opus-5-5-medium',name:'Claude Opus 5.5',effort:'Medium',search:'claude opus 5.5 medium claude-opus-5-5-medium'});
 assert.deepEqual([modelRow(cli[3]).name,modelRow(cli[3]).effort],['Claude Opus 5.5 Fast','High']);
 assert.deepEqual([modelRow(cli[6]).name,modelRow(cli[6]).effort],['Grok 4.6','Extra High']);
 assert.deepEqual([modelRow(cli[7]).name,modelRow(cli[7]).effort],['Composer 2.5','']);
});

test('the short list holds the featured models the CLI offers, in order, and search reaches every other one',()=>{
 const {featured,rest}=modelRows(cli);
 assert.deepEqual(featured.map(r=>r.id),['claude-opus-5-5-medium','claude-sonnet-5-5-high','gpt-5.6-sol-medium','cursor-grok-4.6-xhigh','composer-2.5'],'Gemini 4 is featured but this CLI does not list it');
 assert.ok(!featured.concat(rest).some(r=>r.id==='auto'),'Auto is its own row');
 assert.equal(FEATURED.length,new Set(FEATURED.map(([f])=>f)).size);
 const high=rest.find(r=>r.id==='claude-opus-5-5-high');
 assert.equal(modelShown(high),false,'other efforts stay out of the short list');
 assert.equal(modelShown(high,{query:'opus high'}),true);assert.equal(modelShown(high,{query:'sonnet'}),false);
 assert.equal(modelShown(rest.find(r=>r.id==='gpt-5.2'),{selected:true}),true,'the current choice stays visible even outside the short list');
});

test('Settings shows one model box with the search inside its menu',()=>{
 const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
 assert.doesNotMatch(app,/id="model-filter"/,'no separate filter field');
 const fn=app.slice(app.indexOf('function modelPick(){'),app.indexOf('function modelSearch('));
 assert.match(fn,/<div class="pick-menu"[\s\S]*class="pick-search"[\s\S]*id="model-search"/);
});

test('each stage offers only the models that suit its work, the default model\'s provider first and best first', ()=>{
 const ids=['gemini-4-neon-high','gemini-4-neon-medium','gemini-4-neon-xhigh','gemini-4-hydrogen-high','gemini-4-hydrogen-medium','gemini-4-carbon-high','gemini-4-argon-high',
  'claude-opus-5-5-high','claude-sonnet-5-5-medium','claude-sonnet-5-5-high','gpt-6.2-sol-high','gpt-5.1-high','composer-2.5'];
 const models=ids.map(id=>({id,label:id}));
 const shepherd=stageModelGroups(models,'shepherd','gemini-4-neon-high');
 assert.deepEqual(shepherd.map(o=>o.value),['gemini-4-hydrogen-medium','gemini-4-hydrogen-high','gemini-4-neon-medium','claude-sonnet-5-5-medium']);
 assert.deepEqual([...new Set(shepherd.map(o=>o.group))],['Google','Anthropic']);
 assert.match(shepherd[0].label,/· recommended$/);
 const repair=stageModelGroups(models,'repair','claude-opus-5-5-high');
 assert.equal(repair[0].value,'claude-opus-5-5-high');
 assert.equal(repair[0].group,'Anthropic');
 for(const stage of Object.keys(STAGE_MODELS))assert.ok(!stageModelGroups(models,stage).some(o=>/argon|gpt-5\.1|composer/.test(o.value)),stage);
 assert.deepEqual(stageModelGroups(models.filter(m=>!m.id.startsWith('gemini-4-hydrogen')),'learn','gemini-4-neon-high').map(o=>o.value),['gemini-4-neon-medium','claude-sonnet-5-5-medium']);
});

test('a Grok Build default resets every stage to its own family, even Testing and Review',()=>{
 const models=[...new Set(Object.values(STAGE_MODELS).flat())].map(id=>({id,label:id}));
 for(const [model,family] of [['cursor-grok-4.6-high','cursor-grok-'],['gemini-4-carbon-high','gemini-'],['claude-sonnet-5-5-high','claude-'],['gpt-6.3-astra-high','gpt-6.3-astra-']]){
  const picks=grokBuildRecommendations(model,models);
  for(const stage of ['triage','research','build','repair','review','shepherd','learn','testing']){
   assert.ok(picks[stage].startsWith(family),stage);
   const options=stageModelGroups(models,stage,model);
   assert.equal(options[0].value,picks[stage]);
   assert.deepEqual(options.filter(o=>o.label.endsWith('· recommended')).map(o=>o.value),[picks[stage]]);
  }
  assert.match(picks.build,/-xhigh$/);assert.match(picks.repair,/-xhigh$/);
 }
 for(const id of ['cursor-grok-4.5-high','composer-2.5','custom-one','']){
  const available=[{id},...models.filter(m=>m.id.startsWith('gemini'))];
  assert.ok(Object.values(grokBuildRecommendations(id,available)).every(v=>v===id));
 }
});

test('a page redraw keeps the open model menu settled, scrolled and focused instead of replaying it', ()=>{
 const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
 assert.match(app,/const OPEN_PICK='\.pick-menu:not\(\[hidden\]\)',hadPick=app\.querySelector\(OPEN_PICK\)/);
 assert.match(app,/const pickMenu=app\.querySelector\(OPEN_PICK\);if\(pickMenu&&hadPick\)\{pickMenu\.scrollTop=pickScroll;pickMenu\.classList\.add\('settled'\);/);
 assert.match(app,/o\.dataset\.pickValue===pickFocus\)\?\.focus\(\{preventScroll:true\}\)/);
});
