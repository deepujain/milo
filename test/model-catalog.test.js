import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {modelGroups,recentRelease} from '../public/model-catalog.js';
const now=new Date('2026-09-29T12:00:00Z');
const ids=['auto','claude-opus-5-5-high','claude-opus-5-5-medium','claude-opus-5-5-max','claude-opus-5-5-high-fast','gpt-5.6-sol-high','gpt-5.6-sol-medium','composer-2.5','cursor-grok-4.6-high','gemini-3.8-flash-high','gemini-3.8-flash-medium','gpt-5.5-high','gpt-5.5-low','claude-opus-4-8-high','claude-opus-4-8-max','gpt-5.2','unknown-99'];
const models=ids.map(id=>({id,label:id}));
test('three compact categories contain available models only, without duplicated variants',()=>{
 const groups=modelGroups(models,{now});
 assert.deepEqual(groups.map(([name])=>name),['Recommended — High','Recommended — Medium','Other recent models']);
 assert.equal(groups[0][1].length,4);assert.equal(groups[1][1].length,4);
 assert.deepEqual(groups[2][1].map(m=>m.id),['claude-opus-4-8-high','gpt-5.5-high']);
 const shown=groups.flatMap(([,list])=>list.map(m=>m.id));
 assert.equal(new Set(shown).size,shown.length);
 assert.ok(!shown.includes('unknown-99'));assert.ok(!shown.includes('gpt-5.2'));
 assert.deepEqual(modelGroups([],{now}).flatMap(([,list])=>list),[]);
});
test('rolling six calendar months excludes expired, future and invalid releases',()=>{
 for(const [date,expected] of [['2026-03-28',false],['2026-03-29',true],['2026-09-29',true],['2026-09-30',false],['unknown',false]])assert.equal(recentRelease({date},now),expected,date);
 assert.equal(recentRelease({date:'2026-02-28'},new Date('2026-08-31T12:00:00Z')),true);
 assert.equal(modelGroups(models,{now:new Date('2027-04-01')}).flatMap(([,list])=>list).length,0);
});
test('search keeps categories and excludes unrelated models',()=>{
 const groups=modelGroups(models,{now,query:'OpenAI'});
 assert.deepEqual(groups.slice(0,2).map(([,list])=>list.map(m=>m.id)),[['gpt-5.6-sol-high'],['gpt-5.6-sol-medium']]);
});
test('existing hidden selection remains selected instead of silently switching to Auto',()=>{
 const source=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
 const fn=source.slice(source.indexOf('function modelOptions(){'),source.indexOf('function agentSetupSteps'));
 const context={state:{settings:{model:'gpt-5.2'}},ui:{},cursorModels:()=>models,modelGroups:m=>modelGroups(m,{now}),modelLabel:id=>id,esc:s=>s};
 vm.createContext(context);vm.runInContext(fn,context);
 const opts=vm.runInContext('modelOptions()',context);
 const hidden=opts.find(o=>o.value==='gpt-5.2');
 assert.ok(hidden?.disabled,'the hidden current model stays listed, as the choice, and cannot be picked again');
 assert.equal(opts.filter(o=>o.value==='gpt-5.2').length,1);
 context.state.settings.model='gpt-5.6-sol-high';
 const shown=vm.runInContext('modelOptions()',context);
 assert.ok(shown.some(o=>o.value==='gpt-5.6-sol-high'&&!o.disabled&&o.group));
 assert.ok(!shown.some(o=>o.disabled));
});
