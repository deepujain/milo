// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,writeFile,mkdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {ignoreScratch,SCRATCH_DIR,SCRATCH_PROMPT} from '../lib/scratch-ignore.js';

test('the scratch folder is added to the shared exclude file once, after what was there', async ()=>{
  const git=await mkdtemp(join(tmpdir(),'ws-scratch-'));
  await mkdir(join(git,'info'));await writeFile(join(git,'info','exclude'),'*.log');
  assert.equal(await ignoreScratch(git),true);
  assert.equal(await ignoreScratch(git),false,'a second run changes nothing');
  assert.equal(await readFile(join(git,'info','exclude'),'utf8'),`*.log\n/${SCRATCH_DIR}/\n`);
  const fresh=await mkdtemp(join(tmpdir(),'ws-scratch-'));
  await ignoreScratch(fresh);
  assert.equal(await readFile(join(fresh,'info','exclude'),'utf8'),`/${SCRATCH_DIR}/\n`,'a repository with no exclude file gets one');
});

test('every agent that can write is told where scratch files go, and the server ignores that folder first', async ()=>{
  assert.match(SCRATCH_PROMPT,new RegExp(`under ${SCRATCH_DIR.replace('.','\\.')}/`));
  const server=await readFile(new URL('../server.js',import.meta.url),'utf8');
  assert.match(server,/if\(!spec\.readOnly&&!scratch\)prompt\+=SCRATCH_PROMPT;/);
  assert.match(server,/gitDirs\.push\(common\);if\(!spec\.readOnly\)await ignoreScratch\(common\);/);
});
