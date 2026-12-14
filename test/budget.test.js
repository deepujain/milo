// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {checkBudget,prSize,runBudget,SIZE_USD,turnUsage,addUsage,tokensOf,usdOf,daySpend,overBudget,nextTurnOver,spendLine,spendMeter} from '../lib/budget.js';
import {checkFactory} from '../lib/factory.js';

const prices={'*':{input:1.25,cachedInput:0.125,output:10}};
// The usage each agent really reported for a one-word reply, captured from their JSON streams.
const cursorResult={type:'result',subtype:'success',result:'OK',usage:{inputTokens:4,outputTokens:4,cacheReadTokens:16841,cacheWriteTokens:9593}};
const codexTurn={type:'turn.completed',usage:{input_tokens:14718,cached_input_tokens:0,cache_write_input_tokens:0,output_tokens:5,reasoning_output_tokens:0}};

test('limits live in the factory and are checked like every other key',()=>{
 assert.deepEqual(checkFactory({version:1,budget:{run:{usd:5,tokens:2000000},day:{usd:40}}}),[]);
 assert.match(checkFactory({version:1,budget:{run:{usd:0}}}).join(),/budget\.run\.usd/);
 assert.match(checkFactory({version:1,budget:{run:{tokens:1.5}}}).join(),/budget\.run\.tokens/);
 assert.match(checkFactory({version:1,budget:{week:{usd:1}}}).join(),/budget\.week: unknown key/);
 assert.match(checkFactory({version:1,budget:{day:{dollars:1}}}).join(),/budget\.day\.dollars: unknown key/);
 const errs=[];checkBudget([],p=>errs.push(p));assert.deepEqual(errs,['budget']);
});

test('both agents report usage when a turn ends, counted the same way',()=>{
 assert.deepEqual(turnUsage('cursor',cursorResult),{input:4+16841+9593,cached:16841,output:4});
 assert.deepEqual(turnUsage('codex',codexTurn),{input:14718,cached:0,output:5});
 assert.equal(turnUsage('cursor',{type:'assistant'}),null);assert.equal(turnUsage('codex',{type:'item.completed'}),null);
 assert.equal(turnUsage('cursor',{type:'result',result:'x'}),null,'a result without usage counts nothing');
 const run={};addUsage(run,turnUsage('codex',codexTurn),'gpt-5.6');addUsage(run,turnUsage('codex',codexTurn));
 assert.deepEqual(run.spend,{tokens:{input:29436,cached:0,output:10},turns:2,model:'gpt-5.6',perTurn:[[14718,0,5],[14718,0,5]]});
 assert.equal(tokensOf(run.spend.tokens),29446);
 assert.equal(usdOf(run.spend,prices),0.04,'priced at the factory rate, cached input at its own rate');
 const unmeasured={spend:{v:2,measured:false}};addUsage(unmeasured,{input:10,cached:4,output:2},'m');
 assert.deepEqual(unmeasured.spend,{tokens:{input:10,cached:4,output:2},turns:1,model:'m',perTurn:[[10,4,2]]},'a run marked unmeasured counts its next turn instead of throwing');
});

test('a project day adds up every run on it since the day started, the running one too',()=>{
 const since=Date.parse('2026-11-10T08:00:00Z');
 const spend=n=>({tokens:{input:n,cached:0,output:0},turns:1,model:'m'});
 const runs=[{scope:['O/R'],startedAt:'2026-11-10T09:00:00Z',spend:spend(400000)},{scope:['o/r'],startedAt:'2026-11-10T10:00:00Z',status:'running',spend:spend(600000)},
  {scope:['o/r'],startedAt:'2026-11-09T23:00:00Z',spend:spend(9e6)},{scope:['x/y'],startedAt:'2026-11-10T09:00:00Z',spend:spend(9e6)},{scope:['o/r'],startedAt:'2026-11-10T09:30:00Z'}];
 assert.deepEqual(daySpend(runs,'o/r',since,prices),{tokens:1000000,usd:1.25,runs:2});
});

test('a finished run measured from its session counts, and one that could not be measured adds nothing',()=>{
 const now=new Date().toISOString(),runs=[{scope:['o/r'],startedAt:now,spend:{v:2,measured:false}},{scope:['o/r'],startedAt:now,spend:{v:2,measured:true,model:'',tokens:{input:100000,cached:0,output:1000}}}];
 assert.deepEqual(daySpend(runs,'o/r',0,prices),{tokens:101000,usd:0.14,runs:2});
 assert.equal(usdOf({v:2,measured:false},prices),null);
});
test('the first limit reached is named, in words a person can act on',()=>{
 const run={spend:{tokens:{input:1500000,cached:0,output:20000},turns:3,model:'m'}};
 assert.equal(overBudget({},{run,prices}),null,'no budget, no limit');
 assert.match(overBudget({budget:{run:{tokens:1000000}}},{run,prices}).text,/This run used 1\.5M tokens, its limit is 1\.0M\./);
 assert.equal(overBudget({budget:{run:{tokens:1000000}}},{run,prices}).scope,'run');
 assert.match(overBudget({budget:{run:{usd:2}}},{run,prices}).text,/about \$2\.08, its limit is \$2\.00/);
 assert.equal(overBudget({budget:{run:{usd:3}}},{run,prices}),null);
 const day={tokens:5e6,usd:12.5};
 assert.equal(overBudget({budget:{day:{usd:10}}},{run,day,prices}).scope,'day');
 assert.match(overBudget({budget:{day:{tokens:4e6}}},{run:null,day,prices}).text,/The project used 5\.0M tokens today/);
 assert.equal(spendLine(run.spend,prices,{run:{usd:5}}),'1.5M tokens · about $2.08 over 3 turns · limit $5.00');
 assert.equal(spendLine(null,prices),'');
});

// The server's countTurn, run with its collaborators stubbed.
const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
function load(names,stubs){
 const src=names.map(n=>new RegExp(`(?:async )?function ${n}\\(`).exec(server)&&(()=>{const i=server.search(new RegExp(`\\n(?:async )?function ${n}\\(`))+1;return server.slice(i,server.indexOf('\n}\n',i)+3);})()).join('\n');
 const keys=Object.keys(stubs);return new Function(...keys,src+`return {${names.join(',')}};`)(...keys.map(k=>stubs[k]));
}
test('a turn that takes a run over its limit stops the agent and says which limit',async()=>{
 const factory={budget:{run:{tokens:20000}},prices};let killed=0,saves=0;const progress=[];
 const runs=[];const stubs={turnUsage,addUsage,spendLine,spendMeter,daySpend,overBudget,runBudget,dayStart:()=>0,root:'/r',
  loadFactory:async()=>({config:factory}),runProjectId:()=>'o--r',store:{state:{runs,projects:[]},save(){saves++;}},broadcast(){},addProgress:(r,s,t)=>progress.push(t)};
 const {countTurn}=load(['sizedFactory','spendingLimit','countTurn'],stubs);
 const run={id:'r1',scope:['o/r'],startedAt:new Date().toISOString()};runs.push(run);
 const child={kill:()=>killed++};
 countTurn(run,{agent:'codex',model:''},codexTurn,child);await new Promise(r=>setTimeout(r,10));
 assert.equal(killed,0,'14.7k tokens is under the 20k limit');assert.match(run.spendText,/^15k tokens · about \$0\.02 over 1 turn · limit 20k tokens$/);
 countTurn(run,{agent:'codex',model:''},codexTurn,child);await new Promise(r=>setTimeout(r,10));
 assert.equal(killed,1,'the turn that crosses the limit is stopped');
 assert.match(run.error,/^Stopped at the spending limit\. This run used 29k tokens, its limit is 20k\.$/);assert.equal(progress.length,1);
 countTurn(run,{agent:'codex',model:''},codexTurn,child);await new Promise(r=>setTimeout(r,10));
 assert.equal(killed,1,'stopped once');
 countTurn(run,{agent:'codex',model:''},{type:'item.completed'},child);assert.equal(run.spend.turns,3,'events without usage count nothing');
});
test('the server checks the day before a run starts and the limits before every Goal round',()=>{
 assert.match(server,/\{const over=await spendingLimit\(null,pr\.repo\);if\(over\)throw new Error/);
 assert.match(server,/for\(const p of spec\.scope\)\{const over=await spendingLimit\(null,p\.repo\);if\(over\)throw busyError/);
 assert.equal((server.match(/if\(await spent\(\)\)return;\n\s+const (?:code=await once\(run\.threadId|newPublication=)/g)||[]).length,2,'both kinds of Goal round');
 assert.equal((server.match(/if\(code!==0&&run\.spendStop&&await spent\(\)\)return;/g)||[]).length,2);
 assert.equal((server.match(/(?<!function )countTurn\(run,worker,m,child\)/g)||[]).length,3,'work turns, PR reviews and read-only turns');
});

test('the spend gauge reads the run against its limit, each turn\'s cost and the project\'s day',async()=>{
 const {addUsage,spendMeter}=await import('../lib/budget.js');
 const run={},prices={'*':{input:1.25,cachedInput:0.125,output:10}};
 for(let i=0;i<45;i++)addUsage(run,{input:50000,cached:40000,output:i===44?50000:2000},'m');
 const m=spendMeter(run.spend,prices,{run:{usd:10},day:{usd:25}},{usd:4.2,tokens:9e5});
 assert.equal(m.perTurn.length,40,'the last 40 turns');assert.ok(m.perTurn.at(-1)>m.perTurn[0]*5,'an expensive turn stands out');
 assert.deepEqual([m.limit,m.day],[{usd:10},{usd:4.2,tokens:9e5,limit:{usd:25}}]);
 assert.equal(spendMeter(run.spend,prices,{},null).limit,null);assert.equal(spendMeter(run.spend,prices,{},null).day,undefined);assert.equal(spendMeter({v:2,measured:false},prices,{}),null);
 const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8'),line=n=>{const i=app.indexOf(`\nconst ${n}=`)+1;return app.slice(i,app.indexOf('\n',i)+1);},one=n=>{const i=app.indexOf(`\nfunction ${n}(`)+1;return app.slice(i,app.indexOf('\n',i)+1);};
 const i=app.indexOf('\nfunction spendGauge(')+1,src=line('usdText')+line('tokText')+one('spendShare')+line('spendTone')+app.slice(i,app.indexOf('\n}\n',i)+3);
 const {spendGauge,usdText}=new Function('esc','plural',src+'return {spendGauge,usdText};')(s=>String(s),(n,w)=>`${n} ${n===1?w:w+'s'}`);
 assert.equal(spendGauge({}),'');assert.deepEqual([usdText(1.1),usdText(10.3),usdText(240.4)],['$1.10','$10.30','$240']);
 const low=spendGauge({spendMeter:{...m,usd:1.1}}),near=spendGauge({spendMeter:{...m,usd:8.7}}),stop=spendGauge({spendStop:{},spendMeter:{...m,usd:10.3}}),free=spendGauge({spendMeter:{...m,limit:null,day:undefined}});
 assert.match(low,/spend-dial tone-emerald/);assert.match(near,/spend-dial tone-ruby/);assert.match(low,/<strong>\$1\.10<\/strong><small>of \$10\.00<\/small>/);
 assert.match(stop,/class="spend-gauge is-stopped"/);assert.match(stop,/stopped here/);
 assert.match(free,/no limit/);assert.doesNotMatch(free,/spend-needle|spend-day/,'no limit, no needle and no day bar');
 assert.equal((low.match(/<i style="height/g)||[]).length,40);assert.match(low,/Today \$4\.20 of \$25\.00/);
 assert.match(app,/const cards=`\$\{spendGauge\(run\)\}\$\{statusPin\(run\)\}/);
 const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');assert.match(server,/run\.spendMeter=spendMeter\(run\.spend,f\.prices,f\.budget,/);
});

test('a run does not start a turn its average turn would take past its dollar limit', ()=>{
 const prices={'*':{input:1,cachedInput:0,output:0}},run={spend:{tokens:{input:20e6,cached:0,output:0},turns:4,model:'m'}};
 const f={budget:{run:{usd:25}},prices};
 assert.equal(nextTurnOver({budget:{run:{usd:40}}},{run,prices}),null,'$20 spent at $5 a turn leaves room under $40');
 assert.match(nextTurnOver(f,{run,prices}).text,/spent about \$20\.00; its turns average \$5\.00, so the next one would pass its limit of \$25\.00/);
 assert.equal(nextTurnOver({},{run,prices}),null,'no budget, no limit');
 assert.equal(nextTurnOver(f,{run:{spend:{tokens:{input:0,cached:0,output:0},turns:0,model:'m'}},prices}),null,'no turn yet, nothing to average');
});

test('a run on PRs is capped by their size: 25, 50 or 100 dollars from the files and lines they change', ()=>{
  assert.deepEqual(SIZE_USD,{small:25,medium:50,high:100});
  assert.equal(prSize({changedFiles:3,additions:40,deletions:10}).size,'small');
  assert.equal(prSize({changedFiles:6,additions:40,deletions:10}).size,'medium');
  assert.equal(prSize({changedFiles:2,additions:300,deletions:150}).size,'medium','a short list of rewritten files is not small');
  assert.equal(prSize({changedFiles:16,additions:10,deletions:0}).size,'high');
  assert.equal(prSize({changedFiles:4,additions:1400,deletions:200}).size,'high');
  const f={budget:{run:{usd:25},day:{usd:300}}};
  assert.deepEqual(runBudget(f,[{changedFiles:20}]).run,{usd:100,size:'high',files:20,lines:0});
  assert.equal(runBudget(f,[{changedFiles:2},{changedFiles:8}]).run.usd,50,'the largest PR sets the run');
  assert.equal(runBudget(f,[{changedFiles:20}]).day.usd,300,'the day limit stays');
  assert.equal(runBudget({budget:{sizes:{high:150}}},[{changedFiles:20}]).run.usd,150,'a project can set its own dollars');
  assert.equal(runBudget({},[{changedFiles:1}]).run.usd,25,'every project has the sizes');
  assert.equal(runBudget(f,[]).run.usd,25,'a run without a PR keeps budget.run');
  assert.equal(runBudget(f,[{changedFiles:20}],{budgetUsd:69}).run.usd,69,'a carried-on run spends what is left');
  assert.deepEqual(checkFactory({version:1,budget:{sizes:{small:10,medium:30,high:90}}}),[]);
  assert.match(checkFactory({version:1,budget:{sizes:{huge:1}}}).join(),/budget\.sizes\.huge: unknown key/);
  assert.match(spendLine({tokens:{input:10,cached:0,output:0},turns:1},null,runBudget(f,[{changedFiles:20}])),/limit \$100\.00 for a high PR \(20 files\)/);
});

test('spend measured from a session log gets the meter the PR row shows, not only spend added as a turn ends',()=>{
  const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
  const keep=new Function(/const keptSpend=[^\n]+/.exec(server)[0]+'return keptSpend;')();
  const live={tokens:{input:4}},measured={measured:true,tokens:{input:5}};
  assert.equal(keep({spend:live},measured),measured);
  assert.equal(keep({spend:live},{measured:false}).tokens,live.tokens);
  assert.equal((server.match(/run\.spend=keptSpend\(run,await spendRecord\(run\)\);await refreshSpendMeter\(run\);/g)||[]).length,2,'archive and backfill keep measured cost');
  assert.match(server,/r\.spend\?\.tokens && !r\.spendMeter && [^\n]*await refreshSpendMeter\(r\)/,'runs already missing it are filled once at startup');
  assert.equal(spendMeter({v:2,measured:true,model:'m',tokens:{input:10,cached:0,output:5}},{m:{input:1,cached:0,output:1}},null,null).tokens,15,'a measured record has tokens the meter reads');
});
