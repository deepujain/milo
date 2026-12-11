// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {usageSummary,modelName} from '../lib/cost.js';

const prices={'m1':{input:1,cachedInput:0.1,output:10},'*':{input:2,cachedInput:0.2,output:20}};
const run=(id,at,model,tokens,extra={})=>({id,status:'completed',finishedAt:at,prIds:['p1'],spend:{measured:true,model,tokens},...extra});

test('Grok Build and Claude Code token counts survive the finish and the backfill, so Gemini and Claude runs are costed',async()=>{
 const {readFileSync}=await import('node:fs');
 const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
 const kept=new Function(`${/const keptSpend=[^\n]+/.exec(server)[0]};return keptSpend;`)();
 const live={tokens:{input:400,cached:300,output:7},turns:1,model:'gemini-4-hydrogen-medium'},none={v:2,measured:false};
 assert.deepEqual(kept({spend:live},none),{...live,v:2,measured:true,live:true});
 assert.equal(kept({},none),none);
 assert.equal((server.match(/run\.spend=keptSpend\(run,await spendRecord\(run\)\)/g)||[]).length,2);
 const s=usageSummary({runs:[run('g',new Date(5e8).toISOString(),'gemini-4-neon-high',{input:1e6,cached:0,output:0})],from:0,to:1e9,prices});
 assert.equal(s.models[0].model,'gemini-4-neon-high');assert.equal(s.usd,2);assert.equal(s.models[0].defaultPrice,true);
});

test('Tokenomics sums input, output, cost, unit cost and the top model over the window, by day',()=>{
 const from=Date.parse('2026-11-01T00:00:00Z'),to=Date.parse('2026-11-04T00:00:00Z');
 const runs=[run('a','2026-11-01T05:00:00Z','m1',{input:2e6,cached:1e6,output:1e5}),run('b','2026-11-03T05:00:00Z','m2',{input:1e6,cached:0,output:0}),
  run('old','2026-10-20T05:00:00Z','m1',{input:1e6,cached:0,output:0}),run('live','2026-11-02T05:00:00Z','m1',{input:9e9,cached:0,output:0},{status:'running'}),
  run('other','2026-11-02T05:00:00Z','m1',{input:9e9,cached:0,output:0},{prIds:['p2']})];
 const u=usageSummary({runs,prs:[{id:'p1',repo:'a/b'},{id:'p2',repo:'c/d'}],repos:['a/b'],from,to,prices});
 assert.equal(u.runs,2);assert.equal(u.input,3e6);assert.equal(u.output,1e5);assert.equal(u.tokens,3.1e6);
 assert.equal(u.usd,4.1,'m1: 1M fresh at $1, 1M cached at $0.10, 0.1M out at $10; m2 at the default: 1M at $2');
 assert.equal(u.prs,1,'PRs the window\'s priced runs worked on');assert.equal(u.perMillion,1.32);assert.equal(u.models[0].model,'m1');assert.equal(u.step,'day');
 assert.deepEqual(u.series.map(s=>s.input),[2e6,0,1e6]);assert.equal(u.covered,true,'a measured run before the window makes it comparable');
 assert.equal(usageSummary({runs:runs.slice(0,2),prs:[{id:'p1',repo:'a/b'}],from,to,prices}).covered,false);
});

test('Tokenomics counts one model under one name, ranks models by runs and marks a default price',()=>{
 assert.deepEqual(['Claude Sonnet 5.5 300K High','claude-sonnet-5-5-high','Claude Sonnet 5.5  High','gpt-6.1-sol (xhigh)','gpt-6.1-sol'].map(modelName),
  ['Claude Sonnet 5.5','Claude Sonnet 5.5','Claude Sonnet 5.5','GPT-6.1 Sol','GPT-6.1 Sol']);
 const from=Date.parse('2026-11-01T00:00:00Z'),to=Date.parse('2026-11-04T00:00:00Z'),t={input:1e6,cached:0,output:0};
 const runs=[run('a','2026-11-01T05:00:00Z','gpt-6.1-sol (xhigh)',{input:9e6,cached:0,output:0}),run('b','2026-11-02T05:00:00Z','Claude Sonnet 5.5 300K High',t),run('c','2026-11-03T05:00:00Z','claude-sonnet-5-5-high',t)];
 const u=usageSummary({runs,prs:[{id:'p1',repo:'a/b'}],from,to,prices:{'gpt-6.1-sol*':{input:1,cachedInput:0.1,output:10},'*':{input:2,cachedInput:0.2,output:20}}});
 assert.deepEqual(u.models.map(m=>[m.model,m.runs,m.defaultPrice]),[['Claude Sonnet 5.5',2,true],['GPT-6.1 Sol',1,false]]);
});
