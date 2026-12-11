// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {frontMatter,routedNames,projectHarness} from '../lib/harness.js';

test('harness tells project, warpspeed-added and personal skills apart', async () => {
  const dir=await mkdtemp(join(process.env.TMPDIR||tmpdir(),'harness-'));
  const put=async(p,name)=>{await mkdir(join(dir,p),{recursive:true});await writeFile(join(dir,p,'SKILL.md'),`---\nname: ${name}\ndescription: ${name} skill\n---\n# ${name}\n`);};
  try{
    await put('lib/warpspeed','warpspeed');await put('lib/projects/demo','demo');
    await put('lib/projects/demo/review/sec-review','sec-review');await put('lib/projects/demo/review/extra','extra');
    await put('repo/.agents/skills/sec-review','sec-review');await put('repo/.agents/skills/day','day');
    await put('home/.codex/skills/assigned-pr-review','assigned-pr-review');
    const h=await projectHarness({library:join(dir,'lib'),project:{repo:'o/demo',provider:'github',adapter:join(dir,'lib/projects/demo/SKILL.md')},checkout:join(dir,'repo'),home:join(dir,'home')});
    assert.deepEqual(h.added.map(s=>[s.name,s.copyOfProject]).sort(),[['extra',false],['sec-review',true]]);
    assert.deepEqual(h.inherited.skills.map(s=>s.name).sort(),['day','sec-review']);
    assert.deepEqual(h.personal.map(s=>[s.name,s.path]),[['assigned-pr-review','~/.codex/skills/assigned-pr-review/SKILL.md']]);
  }finally{await rm(dir,{recursive:true,force:true});}
});

test('harness reads folded skill descriptions', () => {
  const f = frontMatter('---\nname: demo\ndescription: >-\n  First line\n  second line.\n---\n# Demo Recipe\n');
  assert.deepEqual(f, {name:'demo', description:'First line second line.', title:'Demo Recipe'});
});

test('harness marks only inherited skills the adapter routes to', () => {
  const routed = routedNames('Use `nemoclaw-contributor-plan-issue` first.', ['nemoclaw-contributor-plan-issue','nemoclaw-contributor-plan','other']);
  assert.deepEqual([...routed], ['nemoclaw-contributor-plan-issue']);
});
