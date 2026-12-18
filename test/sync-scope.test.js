// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {refreshableProjects} from '../lib/sync-scope.js';

test('a GitHub project that has never synced is refreshed in the background', () => {
  const fresh={id:'new',provider:'github',repo:'o/new'};
  const synced={id:'old',provider:'github',repo:'o/old',observedAt:'2026-12-18T00:00:00.000Z'};
  assert.deepEqual(refreshableProjects([fresh,synced]).map(p=>p.id),['new','old']);
});

test('branch and GitLab projects are not refreshed on their own', () => {
  const projects=[{id:'main',provider:'github',repo:'o/r'},{id:'branch',provider:'github',repo:'o/r',branchOf:'main'},{id:'lab',provider:'gitlab',repo:'g/r'}];
  assert.deepEqual(refreshableProjects(projects).map(p=>p.id),['main']);
});

test('the background refresh uses the shared project scope', async () => {
  const server=await readFile(new URL('../server.js',import.meta.url),'utf8');
  assert.match(server,/const projects=refreshableProjects\(store\.state\.projects\);/);
  assert.doesNotMatch(server,/p\.provider==='github'&&p\.observedAt&&!p\.branchOf/);
});
