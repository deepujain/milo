// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeRouting,rankRoutes} from '../lib/agent-routing.js';

const codex=Object.freeze({agent:'codex',model:'gpt-6.3-astra',label:'Codex',effort:'high'});
const claude=Object.freeze({agent:'claude',model:'claude-opus-5-5',label:'Claude Code',effort:'high'});
const cursor=Object.freeze({agent:'cursor',model:'cursor-grok-4.6-high',label:'Grok Build'});
const route=(runs=[],overrides={})=>rankRoutes({
 settings:{routing:{mode:'balanced',agents:['claude']}},runs,stage:'repair',preferred:'codex',
 candidates:[cursor,claude,codex],...overrides
});
const ids=rows=>rows.map(w=>w.agent);
const finished=(worker,extra={})=>({...worker,status:'completed',action:'goal',...extra});

test('routing is disabled by default and validates the exact alternative provider list',()=>{
 assert.deepEqual(normalizeRouting(),{mode:'off',agents:[]});
 const config={mode:'balanced',agents:['claude','cursor']};
 assert.deepEqual(normalizeRouting(config),config);
 assert.notEqual(normalizeRouting(config).agents,config.agents);
 for(const invalid of [null,{},[],{...config,mode:'all'},{...config,agents:['codex','codex']},
  {...config,agents:'codex'},{...config,agents:['devin']},{...config,agents:['__proto__']},{...config,override:true}])
  assert.throws(()=>normalizeRouting(invalid),/Choose/);
 for(const routing of [undefined,null,{mode:'off',agents:['cursor']},{mode:'balanced',agents:['perplexity']}]){
  assert.deepEqual(ids(route([],{settings:{routing}})),['codex']);
  assert.deepEqual(route([],{settings:{routing},candidates:[claude]}),[]);
 }
});

test('failover honors the configured order, never adds an absent worker, and keeps remote projects pinned',()=>{
 const settings={routing:{mode:'failover',agents:['codex','cursor','claude']}};
 const busy={...codex,status:'running'};
 assert.deepEqual(ids(route([busy],{settings})),['codex','cursor','claude']);
 const backups=route([],{settings,candidates:[claude,cursor,claude]});
 assert.deepEqual(ids(backups),['cursor','claude']);
 assert.equal(backups[0].model,cursor.model);
 assert.equal(backups[1].effort,claude.effort);
 assert.equal(route([],{settings,candidates:[]}).length,0);
 assert.deepEqual(route([],{settings,preferred:'perplexity'}),[]);
 assert.deepEqual(ids(route([],{preferred:'devin',candidates:[codex,claude,{agent:'devin'}]})),['devin']);
});

test('balancing counts occupied slots across stages but excludes CI waits and provider backoff',()=>{
 const busy={agent:'codex',model:'different',action:'launch',status:'running'};
 const choices=route([busy]);
 assert.deepEqual(ids(choices),['claude','codex']);
 assert.match(choices[1].routingReason,/1 busy/);
 assert.equal(choices[0].model,claude.model);
 assert.equal(route([{...busy,goal:{state:'waiting'}}])[0].agent,'codex');
 assert.equal(route([{...busy,agentExecuting:false,providerRetryAt:'soon'}])[0].agent,'codex');
 assert.deepEqual(ids(route([busy],{settings:{routing:{mode:'balanced',agents:[]}}})),['codex']);
});

test('only comparable evidence influences workload routing, and terminal results outweigh plain completion',()=>{
 const ready=finished(claude,{goal:{end:{kind:'rfr'}}});
 const approval=finished(claude,{status:'blocked',healthTargets:{id:{head:'abc',outcome:'approval'}}});
 assert.equal(route([finished(claude)])[0].agent,'codex');
 assert.equal(route([ready])[0].agent,'claude');
 assert.equal(route([approval])[0].agent,'claude');
 assert.equal(route([finished(codex,{status:'failed'})])[0].agent,'claude');
 for(const extra of [{model:'other'},{historyExpired:true},{status:'stopped'},{handoffs:[{}]},
  {intent:'testing'},{kind:'nudge'},{action:'launch'},{routingStage:'research'}])
  assert.equal(route([{...ready,...extra}])[0].agent,'codex');
 const testing=finished(codex,{intent:'testing',status:'failed'});
 assert.equal(route([testing],{stage:'testing'})[0].agent,'claude');
 const history=Array.from({length:20},()=>finished(claude));
 assert.equal(route([...history,ready])[0].agent,'codex');
});

test('median stage spend breaks balanced ties only with enough measured runs for every candidate',()=>{
 const measured=(worker,prices)=>prices.map(usd=>finished(worker,{spendMeter:{usd}}));
 const rows=[...measured(codex,[2,3,4]),...measured(claude,[1,1,99])];
 const choices=route(rows);
 assert.equal(choices[0].agent,'claude');
 assert.match(choices[0].routingReason,/\$1\.000 estimated median/);
 for(const value of [null,0,-1,NaN,Infinity,'1']){
  const missing=route([...rows.slice(0,-1),...measured(claude,[value])]);
  assert.equal(missing[0].agent,'codex');
  assert.doesNotMatch(missing[0].routingReason,/median/);
 }
 assert.deepEqual(route(rows),choices);
});
