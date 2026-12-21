// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {providerRefusal,REFUSAL_ORDER,refusalSwitchNote,refusalError,REFUSAL_HANDOFF} from '../lib/provider-refusal.js';

const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
const OPENAI='This content was flagged for possible cybersecurity risk. If this seems wrong, try rephrasing your request. Otherwise, confirm that the access_programs.cyber parameter is set to the appropriate tier, and note that some cybersecurity requests are still limited, even when Daybreak is on.';
const codex={agent:'codex',label:'Codex',model:'gpt-6.2-sol'},claude={agent:'claude',label:'Claude Code',model:'claude-sonnet-5-5-high'};

test('a provider safety refusal is told apart from a service outage and from ordinary failures',()=>{
 assert.ok(providerRefusal(OPENAI));
 assert.ok(providerRefusal('{"code":"cyber_policy_violation"}'));
 assert.ok(providerRefusal('Invalid prompt: your prompt was flagged as potentially violating our usage policy'));
 for(const text of ['stream disconnected before completion','503 Service Unavailable','cargo test failed: 2 tests failed','The project usage policy forbids AI commits',''])assert.equal(providerRefusal(text),false,text);
});

test('the takeover and the final failure say what happened in plain words, without the provider text',()=>{
 assert.equal(refusalSwitchNote(codex,claude),"OpenAI's safety filter refused to continue Codex on this work. That is the provider's content filter, not a problem with the work. Claude Code takes over the same work.");
 assert.equal(refusalError([codex,claude]),"The safety filter of Codex (OpenAI) and Claude Code (Anthropic) refused to continue this work. That is the provider's content filter, not a problem with the work. No other signed-in agent could take it over.");
 assert.equal(providerRefusal(refusalError([codex])),false,'the plain message is not taken for a new refusal');
 assert.match(REFUSAL_HANDOFF,/Check the current state first/);
 assert.match(REFUSAL_HANDOFF,/do not open a duplicate PR/);
 assert.deepEqual(REFUSAL_ORDER,['claude','codex','cursor']);
});

test('a refused turn runs again on the next agent, fresh, and ends plainly when none is left',async()=>{
 const body=server.slice(server.indexOf('   const once=async(c,label)=>{'),server.indexOf('   const turn=async(c,label)=>{'));
 const {transientAgentError,activeThreadWriter}=await import('../lib/agent-runtime.js');
 const build=(turn,run,worker,fallback,notes)=>new Function('turn','run','shuttingDown','transientAgentError','AGENT_RETRY_MINUTES','addProgress','worker','store','broadcast','spec','pendingNotes','providerRefusal','refused','refusalFallback','useAgent','refusalSwitchNote','refusalError','command','prompt','REFUSAL_HANDOFF','activeThreadWriter','automaticRSI',body+'return once;')(
  turn,run,false,transientAgentError,[1],(r,s,t)=>notes.push(t),worker,{save(){}},()=>{},{},()=>[],providerRefusal,[],fallback,async next=>Object.assign(worker,next),refusalSwitchNote,refusalError,p=>({input:p,agent:worker.agent}),'TASK',REFUSAL_HANDOFF,activeThreadWriter,false);
 {const run={threadId:'codex-thread',stageManifest:{},status:'running'},worker={...codex},calls=[],labels=[],notes=[];
  const once=build(async(c,l)=>{calls.push(c);labels.push(l);if(calls.length===1){run.error=OPENAI;return 1;}return 0;},run,worker,async tried=>tried.has('claude')?null:claude,notes);
  assert.equal(await once({input:'first'},'start'),0);
  assert.equal(calls.length,2);
  assert.deepEqual(calls[1],{input:`TASK\n\n${REFUSAL_HANDOFF}`,agent:'claude'});
  assert.equal(labels[1],'Claude Code takes over the same work');
  assert.equal(run.threadId,undefined);assert.equal(run.stageManifest,undefined);assert.equal(run.error,undefined);
  assert.deepEqual(notes,[refusalSwitchNote(codex,claude)]);}
 {const run={threadId:'t',status:'running'},worker={...codex},calls=[];
  const once=build(async c=>{calls.push(c);run.error=OPENAI;return 1;},run,worker,async tried=>tried.has('claude')?null:claude,[]);
  assert.equal(await once({input:'first'},'start'),1);
  assert.equal(calls.length,2,'Claude refused too, and nothing goes back to Codex');
  assert.equal(run.error,refusalError([codex,claude]));}
});

test('the server hands a refused turn to another signed-in agent once per agent, and never back',()=>{
 const once=server.slice(server.indexOf('   const once=async(c,label)=>{'),server.indexOf('   const turn=async(c,label)=>{'));
 assert.match(once,/providerRefusal\(`\$\{run\.error\|\|''\}\\n\$\{run\.diagnostics\|\|''\}`\)\)\{\s*refused\.push\(\{\.\.\.worker\}\);/);
 assert.match(once,/refusalFallback\(new Set\(refused\.map\(w=>w\.agent\)\),spec,run\)/);
 assert.match(once,/if\(!next\|\|run\.status==='stopped'\|\|shuttingDown\)\{run\.error=refusalError\(refused\);return code;\}/);
 assert.match(once,/delete run\.threadId;[\s\S]{0,200}c=command\(`\$\{prompt\}\\n\\n\$\{REFUSAL_HANDOFF\}`\);/,'the new agent starts fresh: the refused conversation does not carry over');
 assert.ok(once.indexOf('providerRefusal(')<once.indexOf('transientAgentError(why)'),'a refusal is not waited out like an outage');
 assert.match(server,/Object\.assign\(worker,next\);runtime=await runtimeFor\(worker\.agent\);/,'Goal rounds holding the worker follow the takeover');
 assert.match(server,/if\(refused\.has\(agent\)\|\|agent==='cursor'&&\(spec\.testing\|\|spec\.evidence\)&&spec\.fullAccess&&store\.state\.settings\.cursorWriteBlocked\)continue;/);
 assert.match(server,/function agentFailure\(worker,readOnly,message\)\{\n if\(providerRefusal\(message\)\)return refusalError\(\[worker\]\);/);
});
