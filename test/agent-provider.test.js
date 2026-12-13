// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {CODEX_RECOMMENDED,codexChoices,updateCodexModels,cursorChoice,updateCursorModels} from '../lib/agent-models.js';
import {agentHealth,providerFailure} from '../public/agent-health.js';
import {readAgentReply} from '../lib/read-only-agent.js';
import {agentCommand,agentResumeCommand} from '../lib/agent-runtime.js';

const quota="ActionRequiredError: You've reached your monthly usage limit Request higher limits to continue using Cursor";
test('Codex stage choices stay separate from saved Cursor choices',()=>{
 const settings={agent:'cursor',model:'claude-sonnet-5-5-high',codexModels:{...CODEX_RECOMMENDED}};
 assert.equal(codexChoices(settings,'repair'),'gpt-6.2-astra');
 assert.equal(codexChoices(settings,'shepherd'),'gpt-6.2-sol');
 const models=updateCodexModels(settings,{repair:'gpt-6.2-sol'});
 assert.equal(codexChoices({...settings,agent:'codex',codexModels:models},'repair'),'gpt-6.2-sol');
 assert.equal(settings.model,'claude-sonnet-5-5-high');
 assert.equal(settings.codexModels.repair,'gpt-6.2-astra');
 assert.throws(()=>updateCodexModels(settings,{repair:settings.model}),/supported Codex model/);
 assert.throws(()=>updateCodexModels(settings,{unknown:'gpt-6.2-sol'}),/supported Codex model/);
 for(const stage of Object.keys(CODEX_RECOMMENDED)){
  const model=codexChoices(settings,stage);
  for(const cmd of [agentCommand({cwd:'/tmp',model,readOnly:true,prompt:'x'}),agentResumeCommand({cwd:'/tmp',threadId:'t',model,prompt:'x'})])assert.equal(cmd.args[cmd.args.indexOf('--model')+1],model);
 }
});
test('quota is an account failure, distinct from project budgets and transient capacity',()=>{
 assert.equal(providerFailure(quota),'quota');
 assert.equal(providerFailure('credit_balance_exhausted'),'quota');
 assert.equal(providerFailure('This run spent about $25, its limit is $25.'),null);
 assert.equal(providerFailure('429 too many requests; try again later'),null);
 const failed={id:'f',agent:'cursor',status:'failed',finishedAt:'2026-11-22T15:40:00Z',error:quota};
 const now=Date.parse('2026-11-22T15:42:00Z');
 assert.equal(agentHealth([failed],'cursor',now).kind,'quota');
 assert.equal(agentHealth([failed],'codex',now),null,'switching providers removes the unrelated account warning');
 assert.equal(agentHealth([failed,{agent:'cursor',status:'completed',finishedAt:'2026-11-22T15:41:00Z'}],'cursor',now),null,'a successful later turn proves recovery');
 assert.equal(agentHealth([failed,{agent:'cursor',status:'completed',finishedAt:'2026-11-22T15:39:00Z'}],'cursor',now).kind,'quota','an earlier success does not clear the failure');
 assert.equal(agentHealth([failed],'cursor',Date.parse('2026-12-01T12:00:00Z')),null,'last month’s exhausted quota does not block the reset month');
 const signedOut={id:'s',agent:'cursor',status:'failed',finishedAt:'2026-12-01T18:29:00Z',error:"Error: Authentication required. Please run 'agent login' first"},then=Date.parse('2026-12-01T19:00:00Z');
 assert.equal(agentHealth([signedOut],'cursor',then).kind,'authentication');
 assert.equal(agentHealth([signedOut],'cursor',then,{verifiedAt:'2026-12-01T18:59:45Z'}),null,'a sign-in verified after the failure clears it');
 assert.equal(agentHealth([signedOut],'cursor',then,{verifiedAt:'2026-12-01T18:20:00Z'}).kind,'authentication','a sign-in verified before the failure does not');
 assert.equal(agentHealth([{...failed,finishedAt:'2026-12-01T18:29:00Z'}],'cursor',then,{verifiedAt:'2026-12-01T18:59:45Z'}).kind,'quota','a verified sign-in does not restore an exhausted allowance');
 const ghAuth={id:'gh',agent:'cursor',status:'failed',finishedAt:'2026-12-13T22:42:23Z',error:'GitHub connection failed: gh is not signed in. Sign in to GitHub in Settings, then retry.'};
 assert.equal(providerFailure(ghAuth.error),null,'a GitHub CLI auth error is not a Cursor/Codex provider sign-in failure');
 assert.equal(agentHealth([ghAuth],'cursor',Date.parse('2026-12-13T22:45:00Z')),null,'a transient gh sign-in error does not flag Cursor as signed out');
});
test('a refresh token the provider already spent is a sign-in failure that only a newer saved sign-in clears',()=>{
 const spent='Error: Your access token could not be refreshed because your refresh token was already used. Please log out and sign in again.';
 assert.equal(providerFailure(spent),'authentication');
 for(const s of ['refresh token has expired','Your refresh token was revoked','Please log out and sign in again.'])assert.equal(providerFailure(s),'authentication',s);
 assert.equal(providerFailure('the refresh button test failed'),null);
 const run={id:'t',agent:'codex',intent:'testing',status:'failed',finishedAt:'2026-12-11T18:34:24Z',error:spent},now=Date.parse('2026-12-11T18:40:00Z');
 assert.equal(agentHealth([run],'codex',now,{verifiedAt:'2026-12-01T10:11:04Z'}).kind,'authentication','a sign-in saved before the failure does not clear it');
 assert.equal(agentHealth([run],'codex',now,{verifiedAt:'2026-12-11T18:39:00Z'}),null,'signing in again clears it');
});
const reply=(script,agent='cursor')=>readAgentReply({binary:process.execPath,args:['-e',script],cwd:process.cwd(),env:process.env,agent,timeout:3000});
test('read-only agent preserves the real quota failure from stderr and nonzero exit',async()=>{
 await assert.rejects(reply(`process.stderr.write(${JSON.stringify(quota)});process.exitCode=1`),/monthly usage limit/);
});
test('read-only agent rejects provider error events even when the CLI exits zero',async()=>{
 await assert.rejects(reply(`process.stdout.write(JSON.stringify({type:'error',message:${JSON.stringify(quota)}}))`),/monthly usage limit/);
 await assert.rejects(reply(`process.stdout.write(JSON.stringify({type:'turn.failed',error:{message:'credit_balance_exhausted'}}))`,'codex'),/credit_balance_exhausted/);
});
test('read-only agent flushes the final response without a newline and tolerates stderr notices',async()=>{
 const event={type:'item.completed',item:{type:'agent_message',text:'grounded direction'}};
 assert.equal(await reply(`process.stderr.write('informational notice');process.stdout.write(${JSON.stringify(JSON.stringify(event))})`,'codex'),'grounded direction');
 await assert.rejects(reply('process.exitCode=1'),/exited with code 1/);
});

test('Cursor stages without a factory route keep their own model and fall back to the default', ()=>{
 const settings={model:'gemini-4-neon-high'};
 assert.equal(cursorChoice(settings,'testing'),'gemini-4-neon-high');
 settings.cursorModels=updateCursorModels(settings,{research:'claude-sonnet-5-5-medium'});
 assert.equal(cursorChoice(settings,'research'),'claude-sonnet-5-5-medium');
 assert.equal(cursorChoice(settings,'learn'),'gemini-4-neon-high');
 assert.deepEqual(updateCursorModels(settings,{research:''}),{});
 assert.throws(()=>updateCursorModels(settings,{build:'gemini-4-neon-high'}),/Research, Shepherd, Learn or Testing/);
 assert.throws(()=>updateCursorModels(settings,{learn:'bad model; rm'}),/Research, Shepherd, Learn or Testing/);
 assert.throws(()=>updateCursorModels(settings,['learn']),/by stage/);
});
