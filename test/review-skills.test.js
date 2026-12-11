// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {reviewSkills} from '../lib/review-skills.js';

test('NemoClaw security review comes from the base commit, not the PR under review', async () => {
  const dir=await mkdtemp(join(process.env.TMPDIR||tmpdir(),'review-skills-'));
  const library=join(dir,'library'),work=join(dir,'work');
  await mkdir(join(library,'skills/pr-review'),{recursive:true});await writeFile(join(library,'skills/pr-review/SKILL.md'),'generic');
  for(const name of ['nemoclaw-maintainer-security-code-review','nemoclaw-maintainer-review-pr']){await mkdir(join(work,'.agents/skills',name),{recursive:true});await writeFile(join(work,'.agents/skills',name,'SKILL.md'),`pr ${name}`);}
  const base={sha:'abcdef1234',read:async rel=>`base ${rel}`};
  const got=await reviewSkills(library,work,'NVIDIA/NemoClaw',{base});
  const by=Object.fromEntries(got.map(s=>[s.path,s.content]));
  assert.equal(by['NVIDIA/NemoClaw@abcdef1:.agents/skills/nemoclaw-maintainer-security-code-review/SKILL.md'],'base .agents/skills/nemoclaw-maintainer-security-code-review/SKILL.md');
  assert.equal(by['NVIDIA/NemoClaw@abcdef1:.agents/skills/_shared/security-rubric.md'],'base .agents/skills/_shared/security-rubric.md');
  assert.equal(by[join(work,'.agents/skills/nemoclaw-maintainer-review-pr/SKILL.md')],'pr nemoclaw-maintainer-review-pr');
  assert.ok(!(join(work,'.agents/skills/nemoclaw-maintainer-security-code-review/SKILL.md') in by),'the PR copy of the security skill is not used');
  const fallback=await reviewSkills(library,work,'NVIDIA/NemoClaw');
  assert.ok(fallback.some(s=>s.path===join(work,'.agents/skills/nemoclaw-maintainer-security-code-review/SKILL.md')),'without a base commit the checkout copy still loads');
});
