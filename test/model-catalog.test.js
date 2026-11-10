import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {modelRow,modelRows,modelShown,FEATURED} from '../public/model-catalog.js';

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
