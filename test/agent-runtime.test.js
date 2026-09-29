import {test} from 'node:test';
import assert from 'node:assert/strict';
import {codexRuntime,cleanDiagnostic} from '../lib/agent-runtime.js';
import {mkdtemp,writeFile,chmod,rm} from 'node:fs/promises';
import {join} from 'node:path';import {tmpdir} from 'node:os';
test('resolves explicit executable even when service PATH excludes it',async()=>{const dir=await mkdtemp(join(tmpdir(),'pulsar-runtime-'));try{const binary=join(dir,'codex');await writeFile(binary,'#!/bin/sh\nexit 0\n');await chmod(binary,0o755);const result=await codexRuntime({PATH:'/usr/bin',PULSAR_CODEX_BIN:binary});assert.equal(result.binary,binary);assert.ok(result.env.PATH.startsWith(dir));}finally{await rm(dir,{recursive:true,force:true});}});
test('diagnostics strip terminal colors and credentials',()=>{assert.equal(cleanDiagnostic('\x1b[31merror sk-secret Bearer token'),'error [redacted] Bearer [redacted]');});

test('connection check uses runtime path and ChatGPT login status, including stderr',async()=>{
 const {codexConnection}=await import('../lib/agent-runtime.js');
 const result=await codexConnection(async(binary,args)=>{assert.equal(binary,'/app/codex');assert.deepEqual(args,['login','status']);return {stderr:'Logged in using ChatGPT'};},async()=>({binary:'/app/codex',env:{}}));
 assert.equal(result.connected,true);assert.equal(result.method,'ChatGPT account');
});
test('connection distinguishes missing executable from signed out',async()=>{
 const {codexConnection}=await import('../lib/agent-runtime.js');
 assert.equal((await codexConnection(()=>{},async()=>{throw Error();})).state,'missing');
 assert.equal((await codexConnection(async()=>{throw {stderr:'Not logged in'};},async()=>({binary:'/app/codex',env:{}}))).state,'signed-out');
});

test('forwards verified GitHub login in environment without token in arguments',async()=>{
 const {githubAgentRuntime,githubAgentArgs}=await import('../lib/agent-runtime.js');let calls=0;
 const runtime=await githubAgentRuntime({binary:'codex',env:{PATH:'/bin'}},async(bin,args,opts)=>{calls++;assert.equal(bin,'gh');if(args[0]==='auth')return {stdout:'gho_testsecret\n'};assert.equal(opts.env.GH_TOKEN,'gho_testsecret');return {stdout:'user'};});
 assert.equal(calls,2);assert.equal(runtime.env.GH_TOKEN,'gho_testsecret');assert.ok(!githubAgentArgs(true).join(' ').includes('gho_testsecret'));assert.ok(githubAgentArgs(true).includes('permissions.pulsar-read.filesystem={"/"="read"}'));
 assert.equal(cleanDiagnostic('gho_testsecret github_pat_testsecret'),'[redacted] [redacted]');
 await assert.rejects(githubAgentRuntime({env:{}},async()=>{throw Error('secret');}),/GitHub connection failed/);
});
test('timeout preserves the review blocker and distinguishes saved work from completion',async()=>{
 const {commandTimeoutMessage}=await import('../lib/agent-runtime.js');const message=commandTimeoutMessage({diagnostics:'collab spawn failed: no thread with id x; Rejected(command)',progress:[{stage:'checks',at:'2026-09-29T07:19:44Z'}]});assert.match(message,/reviewer could not start/);assert.match(message,/command was rejected/);assert.match(message,/publication are not verified/);
});
