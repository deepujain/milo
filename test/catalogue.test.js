// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {workCatalogue,registerCatalogues,catalogueId,catalogueUrl,readCatalogue,cataloguePool,cataloguePrompt,catalogueTaken,catalogueRecord} from '../lib/catalogue.js';
import {parseShortlist,liveShortlist} from '../lib/issue-shortlist.js';
import {commandSpec as parseCommand} from '../lib/commands.js';
import {worktreePlan} from '../lib/checkouts.js';

const adapter='Canonical repository: https://github.com/o/math\nWarp Speed work catalogue: https://cat.example/api/problems?kind=known&unsolved=1\nWarp Speed catalogue item: https://cat.example/p/{id}\n';
const cat=workCatalogue(adapter);

test('an adapter names its work catalogue and the page of one item',()=>{
 assert.deepEqual(cat,{list:'https://cat.example/api/problems?kind=known&unsolved=1',item:'https://cat.example/p/{id}'});
 assert.equal(workCatalogue('Warp Speed work catalogue: https://cat.example/api'),undefined,'both lines are needed');
 assert.equal(workCatalogue('Warp Speed work catalogue: https://cat.example/api\nWarp Speed catalogue item: https://cat.example/p/{id}').item,'https://cat.example/p/{id}','an adapter written under an earlier name still reads');
});

test('an item page names exactly one catalogue id',()=>{
 assert.equal(catalogueUrl(cat,'Green65.green_65.variants.prime_minus_one'),'https://cat.example/p/Green65.green_65.variants.prime_minus_one');
 assert.equal(catalogueId(cat,'https://cat.example/p/Green65.green_65.variants.prime_minus_one'),'Green65.green_65.variants.prime_minus_one');
 for(const bad of ['https://cat.example/p/','https://cat.example/p/a/b','https://other.example/p/a','https://github.com/o/math/issues/3','https://cat.example/p/a?x=1'])assert.equal(catalogueId(cat,bad),'',bad);
});

test('triage reads every page of the catalogue and leaves out solved, held and already checked items',async()=>{
 const all=Array.from({length:250},(_,i)=>({id:`P.p${i}`,title:`Problem ${i}`,difficulty:20+i%30,source:'Src',fields:['Algebra'],kind:'known',solved:i===1,claimed:i===2,liveAgents:i===3?1:0}));
 const asked=[];
 const data=await readCatalogue(cat,async u=>{asked.push(u);const q=new URL(u).searchParams,o=Number(q.get('offset')),l=Number(q.get('limit'));return {total:all.length,items:all.slice(o,o+l)};});
 assert.equal(data.items.length,250);assert.equal(asked.length,2);
 assert.match(asked[0],/kind=known&unsolved=1&limit=200&offset=0$/,'the adapter filters are kept');
 const pool=cataloguePool(cat,data,['P.p4',{id:'P.p5'}]);
 assert.equal(pool.listed,250);assert.equal(pool.assigned,2,'claimed and live-agent items are held');assert.equal(pool.checkedBefore,2);
 assert.equal(pool.candidates.length,250-1-2-2);
 assert.deepEqual(pool.candidates[0],{id:'P.p0',url:'https://cat.example/p/P.p0',title:'Problem 0',difficulty:20,source:'Src',fields:['Algebra'],kind:'known'});
 assert.ok(!pool.candidates.some(c=>['P.p1','P.p2','P.p3','P.p4','P.p5'].includes(c.id)));
 const prompt=cataloguePrompt(pool);
 assert.match(prompt,/not from GitHub issues/);assert.match(prompt,/P\.p0 \(difficulty 20; Src; Algebra\)/);assert.match(prompt,/url set to its catalogue page \(such as https:\/\/cat\.example\/p\/P\.p0\)/);
});

test('a catalogue project shortlists catalogue items, never its GitHub issues',()=>{
 registerCatalogues([{repo:'o/math',catalogue:cat},{repo:'o/plain'}]);
 const text='```warpspeed-issues\n'+JSON.stringify({summary:'s',issues:[
  {url:'https://cat.example/p/A.b_c',id:'A.b_c',title:'A',status:'ready',reason:'r'},
  {url:'https://github.com/o/math/issues/7',title:'infra',status:'ready',reason:'r'},
  {url:'https://cat.example/p/A.b_c',status:'blocked',reason:'dup'}]})+'\n```';
 const s=parseShortlist(text,'o/math');
 assert.deepEqual(s.issues.map(i=>[i.url,i.id,i.number,i.status]),[['https://cat.example/p/A.b_c','A.b_c',undefined,'ready']]);
 assert.equal(parseShortlist(text.replaceAll('o/math/issues','o/plain/issues'),'o/plain').issues[0].number,7,'a project without a catalogue keeps its issues');
 const live=liveShortlist('[WARPSPEED_ISSUE] {"url":"https://cat.example/p/D.e","title":"D","status":"blocked","reason":"lease"}\n[WARPSPEED_ISSUE] {"url":"https://github.com/o/math/issues/9","status":"ready","reason":"r"}','o/math');
 assert.deepEqual(live.issues.map(i=>i.id),['D.e']);
 registerCatalogues([]);
});

test('a launch selects catalogue items by their page, and they get their own worktree folder',()=>{
 const projects=[{id:'o--math',name:'Math',repo:'o/math',provider:'github',catalogue:cat}];
 const spec=parseCommand({command:'launch',target:'o--math',issueTask:'implement',issueUrls:['https://cat.example/p/A.b_c']},projects);
 assert.deepEqual(spec.issueUrls,['https://cat.example/p/A.b_c']);
 assert.throws(()=>parseCommand({command:'launch',target:'o--math',issueTask:'implement',issueUrls:['https://github.com/o/math/issues/7']},projects),/Math catalogue/);
 assert.deepEqual(worktreePlan('/w',{repo:'o/math',issueUrls:["item/A.b_c'd"]}).map(x=>x.label),["item A.b_c'd"]);
 assert.match(worktreePlan('/w',{repo:'o/math',issueUrls:["item/A.b_c'd"]})[0].path,/item-A\.b_c-d$/);
});

test('Launch reads an item again from its own record: solved, claimed or held by a live agent',async()=>{
 assert.equal(catalogueRecord(cat,'A.b'),'https://cat.example/api/problems/A.b');
 const read=r=>catalogueTaken(cat,'A.b',async()=>r);
 assert.equal(await read({id:'A.b',solution:null,liveAgents:0}),'');
 assert.equal(await read({id:'A.b',solution:{by:'x'}}),'is solved');
 assert.equal(await read({id:'A.b',claim:{summary:'s'}}),'is claimed');
 assert.equal(await read({id:'A.b',liveAgents:2}),'has a live agent');
});
