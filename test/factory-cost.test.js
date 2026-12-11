// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {checkFactory,loadFactory,mergeFactory,routeFor,roundKind,routedWorker} from '../lib/factory.js';
import {sessionUsage,usageBetween,dollars,priceFor,runSpend} from '../lib/cost.js';

test('the shipped default factory checks clean',async()=>{
 const f=await loadFactory(join(import.meta.dirname,'..'),'nvidia--nemoclaw');
 assert.deepEqual(f.errors,[]);assert.equal(f.config.rounds.max,12);assert.ok(f.config.prices['*']);
});

test('a project file overrides the default key by key, and a bad layer is reported and left out',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'factory-'));await mkdir(join(dir,'factory'));
 await writeFile(join(dir,'factory','default.json'),JSON.stringify({version:1,rounds:{max:12},routing:{default:{effort:'xhigh'},conflict:{effort:'high'}}}));
 await writeFile(join(dir,'factory','a--b.json'),JSON.stringify({routing:{conflict:{model:'cheap'}}}));
 await writeFile(join(dir,'factory','c--d.json'),JSON.stringify({rounds:{max:500},routng:{}}));
 const a=await loadFactory(dir,'a--b');
 assert.deepEqual(routeFor(a.config,'conflict'),{effort:'high',model:'cheap'});assert.deepEqual(routeFor(a.config,'ci'),{effort:'xhigh'});
 const c=await loadFactory(dir,'c--d');
 assert.equal(c.config.rounds.max,12);assert.equal(c.sources.length,1);
 assert.ok(c.errors.some(e=>/rounds\.max/.test(e))&&c.errors.some(e=>/routng: unknown key/.test(e)));
});

test('a round is routed by what started it',()=>{
 assert.equal(roundKind('merge conflict with the base'),'conflict');
 assert.equal(roundKind('Advisor after CI, merge conflict with the base'),'conflict');
 assert.equal(roundKind('local tests of abc1234'),'local');
 assert.equal(roundKind('anything',{local:true}),'local');
 assert.equal(roundKind('E2E fails only on this PR: Hermes (Podman 5.7, NVIDIA GPU)'),'e2e');
 assert.equal(roundKind('Advisor after CI still red on abc1234: E2E for delivery-flow'),'e2e');
 assert.equal(roundKind('Advisor after CI, coderabbitai[bot]:comment'),'review');
 assert.equal(roundKind('Advisor after CI, checks, cli-tests'),'ci');
 assert.equal(roundKind(''),'default');
 const f={routing:{default:{effort:'xhigh'},conflict:{effort:'high',model:'gpt-fast'}}};
 const codex={agent:'codex',label:'Codex',model:'gpt-big',effort:'max'};
 assert.deepEqual(routedWorker(codex,f,'conflict'),{...codex,model:'gpt-fast',effort:'high',route:{kind:'conflict',model:'gpt-fast',effort:'high'}});
 assert.equal(routedWorker(codex,f,'ci').effort,'xhigh');
 assert.equal(routedWorker({agent:'cursor',model:'composer',effort:''},f,'conflict').model,'composer','a Codex model id never routes a Cursor round');
 assert.equal(routedWorker(codex,{},'ci').effort,'max','with no route the run keeps its own effort');
});

test('checkFactory rejects unknown scorers, bad prices and a malformed remote host',()=>{
 const e=checkFactory({version:1,prices:{'*':{input:-1,cachedInput:0,output:1}},scorers:{rules:['vibes']},compute:{remote:{host:'a b',root:'rel'}}});
 assert.ok(e.some(x=>/prices\.\*\.input/.test(x))&&e.some(x=>/unknown scorer vibes/.test(x))&&e.some(x=>/remote\.host/.test(x))&&e.some(x=>/remote\.root/.test(x)));
 assert.deepEqual(mergeFactory({a:{b:1,c:2}},{a:{c:3}}),{a:{b:1,c:3}});
});

const tc=(t,input,cached,output)=>JSON.stringify({timestamp:t,type:'event_msg',payload:{type:'token_count',info:{total_token_usage:{input_tokens:input,cached_input_tokens:cached,output_tokens:output}}}});
const ctx=(t,model,effort)=>JSON.stringify({timestamp:t,type:'turn_context',payload:{model,effort}});

test('session usage adds the growth of the cumulative totals, skips repeats and restarts on a drop',()=>{
 const u=sessionUsage([ctx('2026-11-03T10:00:00Z','m1','xhigh'),tc('2026-11-03T10:00:01Z',100,0,10),tc('2026-11-03T10:00:02Z',100,0,10),tc('2026-11-03T10:05:00Z',1100,900,30),'not json',tc('2026-11-03T11:00:00Z',50,0,5)].join('\n'));
 assert.equal(u.model,'m1');assert.equal(u.effort,'xhigh');assert.equal(u.points.length,3);
 assert.deepEqual(usageBetween(u.points),{input:1150,cached:900,output:35});
 assert.deepEqual(usageBetween(u.points,Date.parse('2026-11-03T10:01:00Z'),Date.parse('2026-11-03T10:30:00Z')),{input:1000,cached:900,output:20});
});

test('dollars bill cached input at its own rate and pick a model price, a prefix price or the default',()=>{
 const p={input:2,cachedInput:0.5,output:10};
 assert.equal(dollars({input:1e6,cached:5e5,output:1e5},p),2.25);
 const table={'*':{input:1,cachedInput:0,output:1},'gpt-6*':{input:3,cachedInput:0,output:3},'x':p};
 assert.equal(priceFor(table,'x'),p);assert.equal(priceFor(table,'gpt-6.1-sol').input,3);assert.equal(priceFor(table,'other').input,1);
 assert.equal(dollars({input:1,cached:0,output:0},null),null);
});

test('a run\'s spend splits by Goal round, each running to the next round\'s start',()=>{
 const u=sessionUsage([ctx('2026-11-03T10:00:00Z','m','high'),tc('2026-11-03T10:00:10Z',1e6,0,0),tc('2026-11-03T10:20:00Z',3e6,0,0),tc('2026-11-03T11:10:00Z',4e6,0,0)].join('\n'));
 const run={id:'r',goal:{rounds:[{round:1,at:'2026-11-03T10:10:00Z',signature:'unit failed'},{round:2,at:'2026-11-03T11:00:00Z',signature:'merge conflict with the base'}]}};
 const s=runSpend(run,u,{'*':{input:1,cachedInput:0,output:0}});
 assert.equal(s.usd,4);assert.equal(s.opening.usd,1);assert.deepEqual(s.rounds.map(r=>r.usd),[2,1]);assert.equal(s.estimate,true);
 assert.equal(runSpend({id:'c',agent:'cursor'},null,{}).measured,false);
});

test('runs that resume one session log each count only their own time in it',()=>{
 const u=sessionUsage([ctx('2026-11-03T10:00:00Z','m','high'),tc('2026-11-03T10:05:00Z',1e6,0,0),tc('2026-11-03T12:05:00Z',4e6,0,0)].join('\n'));
 const price={'*':{input:1,cachedInput:0,output:0}};
 const first=runSpend({id:'a',agentStartedAt:'2026-11-03T10:00:00Z',finishedAt:'2026-11-03T11:00:00Z'},u,price);
 const second=runSpend({id:'b',agentStartedAt:'2026-11-03T12:00:00Z',finishedAt:'2026-11-03T13:00:00Z',goal:{rounds:[{round:1,at:'2026-11-03T12:01:00Z'}]}},u,price);
 assert.equal(first.usd,1);assert.equal(second.usd,3);assert.equal(second.rounds[0].usd,3);assert.equal(second.opening.usd,0);
});
