// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {discoverProjects} from '../lib/projects.js';
import {skillCatalog} from '../lib/skills.js';
import {summarizePR} from '../lib/domain.js';

test('Gateway API reuses one canonical adapter and scopes its skill documents',async()=>{
 const root=resolve('library'),projects=await discoverProjects(root);
 const matches=projects.filter(p=>p.repo==='kubernetes-sigs/gateway-api');
 assert.equal(matches.length,1);
 const project=matches[0];assert.equal(project.name,'Gateway API');assert.equal(project.provider,'github');
 assert.equal(project.adapter,resolve('library/projects/gateway-api/SKILL.md'));
 const docs=(await skillCatalog(root,projects)).filter(d=>d.id.startsWith('projects/gateway-api/'));
 assert.ok(docs.length>=4);assert.ok(docs.every(d=>d.projectId===project.id));
});
test('Prow hold and test authorization cannot be presented as running or approved',()=>{
 const pr={state:'OPEN',reviewDecision:'APPROVED',statusCheckRollup:[{state:'SUCCESS'},{state:'PENDING'}]};
 assert.equal(summarizePR({...pr,labels:[{name:'do-not-merge/hold'},{name:'needs-ok-to-test'}]}).status,'On hold · maintainer action needed');
 assert.equal(summarizePR({...pr,labels:[{name:'needs-ok-to-test'}]}).status,'Awaiting test authorization');
 assert.equal(summarizePR({...pr,state:'MERGED',mergedAt:'2026-09-28',labels:[{name:'do-not-merge/hold'}]}).status,'Landed');
});
