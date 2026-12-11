// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,symlink,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {skillCatalog,readSkill} from '../lib/skills.js';
test('Owned skill catalog scopes project references and refuses traversal/symlinks',async()=>{const root=await mkdtemp(join(tmpdir(),'warpspeed-skills-'));try{await mkdir(join(root,'projects/demo/references'),{recursive:true});await writeFile(join(root,'projects/demo/SKILL.md'),'# Demo\nhttps://github.com/example/demo');await writeFile(join(root,'projects/demo/references/review.md'),'# Review');await writeFile(join(root,'shared.md'),'# Shared');await symlink('/etc/passwd',join(root,'escape.md'));const projects=[{id:'demo',repo:'example/demo',name:'Demo'}];const docs=await skillCatalog(root,projects);assert.equal(docs.length,3);assert.equal(docs.find(d=>d.title==='Review').projectId,'demo');assert.equal((await readSkill(root,'shared.md')).content,'# Shared');await assert.rejects(readSkill(root,'../secret'));await assert.rejects(readSkill(root,'escape.md'));}finally{await rm(root,{recursive:true,force:true});}});
