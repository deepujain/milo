// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {cursorWorkspace} from '../lib/agent-runtime.js';

const home='/Users/me/oss/worktrees/nvidia/nemoclaw';
test('a Cursor run works in the project folder that holds the checkout and its PR worktrees',()=>{
 assert.equal(cursorWorkspace([`${home}/checkout`,`${home}/pr-14253`,home],`${home}/checkout`),home,'PR worktrees beside the checkout are writable');
 assert.equal(cursorWorkspace([`${home}/checkout`],'/fallback'),`${home}/checkout`);
 assert.equal(cursorWorkspace([],'/fallback'),'/fallback');
 assert.equal(cursorWorkspace([`${home}/checkout`,'/Users/me/other/repo'],'/fallback','/Users/me'),'/fallback','never the whole home folder');
 assert.equal(cursorWorkspace(['/a/x','/b/y'],'/fallback'),'/fallback','never the root');
});
test('a testing run can write its pictures and notes in the PR archive folder',()=>{
 const notes='/Users/me/oss/worktrees/warpspeed/.warpspeed/archive/nvidia--nemoclaw/14358/testing';
 const ws=cursorWorkspace([`${home}/checkout`,home,notes],`${home}/checkout`);
 assert.ok(notes.startsWith(ws+'/')&&`${home}/checkout`.startsWith(ws+'/'),ws);
 const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
 assert.match(server,/outs=tDir\?\[tDir\]:\[\]/);
 assert.match(server,/if\(tDir\)\{await rm\(tDir,\{recursive:true,force:true\}\);await mkdir\(tDir,\{recursive:true\}\);\}/);
 assert.match(server,/if\(tDir\)run\.testingSettled=await settleTesting\(tDir,testingDir\(/,'the run hands its folder over only when it ends');
 assert.ok(server.split('[...dirs,...saved,...homes,...outs]').length-1>=6,'every agent turn lists the testing folder as writable');
 assert.doesNotMatch(server,/\[\.\.\.dirs,\.\.\.saved,\.\.\.homes\]/);
});
test('every Cursor turn of a run, fresh or resumed, uses the same workspace',()=>{
 const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
 assert.doesNotMatch(server,/agent==='cursor'&&dirs\.length===1\?dirs\[0\]:root/);
 assert.ok(server.split("agent==='cursor'?cursorHome:root").length-1>=5);
});
test('a sandbox block that repeats on the same head is not carried on again',()=>{
 const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
 const i=server.indexOf('const sandboxBlocked = '),src=server.slice(i,server.indexOf('\n',server.indexOf('const atSandbox = ',i)));
 const at=(runs,last)=>new Function('store','last','SANDBOX_BLOCK',`${src};return atSandbox;`)({state:{runs}},last,/sandbox|read-only/i);
 const end=head=>({kind:'blocked',reason:'The sandbox blocked all writes',head});
 const first={id:'a',goal:{end:end('h1')}};
 assert.equal(at([first],first),true,'the first sandbox block is retried once');
 assert.equal(at([first,{id:'b',carriedFrom:'a',goal:{end:end('h1')}}],{id:'b',carriedFrom:'a',goal:{end:end('h1')}}),false,'the same block again waits for the person');
 assert.equal(at([first,{id:'b',carriedFrom:'a',goal:{end:end('h2')}}],{id:'b',carriedFrom:'a',goal:{end:end('h2')}}),true,'a block on a new head is new');
});
