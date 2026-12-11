// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {BOOTSTRAP_BACKS,bootstrapBackPrompt} from '../lib/bootstrap-resume.js';

test('adding a project resumes an agent whose turn ended cleanly before the adapter was written, then fails only if it still is not there',async()=>{
 const server=await readFile(new URL('../server.js',import.meta.url),'utf8');
 const at=server.indexOf("if(spec.command==='bootstrap'){const asked=");
 const block=server.slice(at,server.indexOf('adapter for it was found afterwards.',at));
 assert.ok(at>0&&at<server.indexOf("if(!goalRun)run.status='completed'"),'the adapter is checked before the run is marked completed');
 assert.match(block,/for\(let back=0;!ok&&run\.threadId&&back<BOOTSTRAP_BACKS&&run\.status!=='stopped'&&!shuttingDown;back\+\+\)/);
 assert.match(block,/agentResumeCommand\(\{agent:worker\.agent,threadId:run\.threadId,[^]*prompt:bootstrapBackPrompt\(renamed\|\|asked,spec\.branch\)\}\)/);
 assert.match(block,/ok=await found\(\);\}\s*if\(run\.status==='stopped'\)return;\s*if\(!ok\)throw/);
 assert.equal(BOOTSTRAP_BACKS,2);
 const p=bootstrapBackPrompt('ai-openshell/openshell');
 assert.match(p,/no project adapter for ai-openshell\/openshell/);
 assert.match(p,/Continue from where you stopped/);
 assert.match(bootstrapBackPrompt('o/r','v1'),/no v1 branch project adapter/);
});
