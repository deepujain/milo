// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtempSync,readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {herdrEnabled,herdrTitle,herdrName,herdrSpace,followArgv,doneMarker,herdrOpen} from '../lib/herdr.js';

test('Herdr stays off under the test runner and when turned off, and on otherwise', async ()=>{
  assert.equal(herdrEnabled({}),true);
  assert.equal(herdrEnabled({WARPSPEED_HERDR:'off'}),false);
  assert.equal(herdrEnabled({NODE_TEST_CONTEXT:'child-v8'}),false);
  assert.equal(await herdrOpen({run:{id:'x'},pr:null,dataDir:tmpdir(),folder:tmpdir()}),null,'no tab opens from a test');
});

test('each project gets its own space and each run a tab named by what it works on', ()=>{
  const run={id:'68c85967-a418-4ffc',command:'Warp Speed launch NemoClaw#14074'};
  assert.equal(herdrSpace('NVIDIA/NemoClaw'),'NemoClaw');assert.equal(herdrSpace(''),'Warp Speed');
  assert.equal(herdrTitle(run,{pr:{number:14253},command:'repair'}),'#14253 · repair');
  assert.equal(herdrTitle(run,{pr:{number:944},command:'goal'}),'#944 · repair','the Repair button starts a goal run');
  assert.equal(herdrTitle(run,{issue:'14074',command:'launch'}),'issue #14074 · launch');
  assert.equal(herdrTitle({id:'abcdef123456'},{command:'status'}),'status · abcdef12');
  assert.match(herdrName(run,{number:14253}),/^[a-z0-9_-]{1,32}$/);
});

test('a PR keeps one tab: its finished earlier runs close when a new one opens', ()=>{
  const server=readFileSync(new URL('../server.js',import.meta.url),'utf8'),lib=readFileSync(new URL('../lib/herdr.js',import.meta.url),'utf8');
  assert.match(server,/r\.herdr\?\.tab&&r\.status!=='running'&&r\.prIds\?\.includes\(one\.id\)/);
  assert.match(lib,/for\(const tab of previous\)await call\(APP,\['do','tab\.close'/);
});

test('the tab follows the run log and ends at a shell once the run is done', async ()=>{
  const dir=mkdtempSync(join(tmpdir(),'herdr-')),run={id:'r1'};mkdirSync(join(dir,'logs'));
  const [node,script,log,done]=followArgv(dir,run);assert.equal(done,doneMarker(dir,run.id));
  writeFileSync(log,'[2026-11-06T21:00:00.000Z] prompt\nhello\n\n');
  const child=spawn(node,[script,log,done]);let out='';child.stdout.on('data',d=>out+=d);
  await new Promise(r=>setTimeout(r,700));writeFileSync(log,readFileSync(log,'utf8')+'[2026-11-06T21:00:01.000Z] message\nworld\n```warpspeed-prs\n[{"number":1}]\n```\n\n');writeFileSync(done,'completed\n');
  const code=await new Promise(r=>child.on('exit',r));
  assert.equal(code,0);
  const text=out.replace(/\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)/g,'').replace(/\x1b\[[0-9;]*m/g,'');
  assert.match(text,/prompt, 1 line: hello[\s\S]*● world\n\[prs result recorded\][\s\S]*■ Run completed\. This tab is now a shell\./);
  assert.doesNotMatch(text,/"number":1/,'machine-readable result blocks stay out of the tab');
  assert.match(out,/\x1b\]7501;state=working:app=warpspeed:title=[^:]+:msg=d29ybGQ=\x1b\\/,'the latest agent message is its Herdr status');
  assert.match(out,/\x1b\]7501;state=done:app=warpspeed:/,'a finished run is left as done in the Agents list');
});

test('Settings shows Herdr under AI agents with its state, an on/off switch and an Open button', ()=>{
  const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
  assert.match(app,/aria-label="Agents at once">`\)\}\n   \$\{herdrRow\(\)\}/);
  assert.match(app,/<strong>Watch runs in Herdr<\/strong>/);
  assert.match(app,/data-do="herdrOpen"/);assert.match(app,/data-change="herdr"/);
  assert.match(app,/Herdr is not installed\. Install it from herdr\.dev/);
  assert.match(app,/herdr:async t=>\{try\{state\.settings=await api\('\/api\/settings',\{herdr:t\.checked\}\)/);
});

test('every agent run opens its Herdr tab after the first prompt and marks it done when it ends', ()=>{
  const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
  assert.match(server,/appendRunLog\(dataDir,run\.id,'prompt',prompt\);\n   \{const one=[^\n]*\n[^\n]*\n[^\n]*\n    if\(store\.state\.settings\.herdr!==false\)void herdrOpen\(/,'a run opens its tab unless Herdr is off in Settings');
  assert.match(server,/if\(typeof data\.herdr==='boolean'\)store\.state\.settings\.herdr=data\.herdr;/);
  assert.match(server,/url\.pathname==='\/api\/herdr'&&req\.method==='GET'/);
  assert.match(server,/void archive\(run\);void herdrDone\(dataDir,run\);/);
});
