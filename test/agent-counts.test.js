// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {agentExecuting} from '../public/shepherd-state.js';

test('the dashboard, Activity and Resources count working agents the same way, and show the waiting ones apart',()=>{
 const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
 assert.match(app,/activeRuns\(\)\.filter\(agentExecuting\)\.length,'agents running'/);
 assert.match(app,/const working=activeRuns\(\)\.filter\(agentExecuting\),waiting=activeRuns\(\)\.filter\(r=>!agentExecuting\(r\)\)/);
 assert.match(app,/working=activeRuns\(\)\.filter\(agentExecuting\),here=/);
 assert.match(app,/running:xs\.filter\(e=>e\.status==='running'&&\(!e\.run\|\|agentExecuting\(e\.run\)\)\)/);
 assert.equal(agentExecuting({status:'running',agentExecuting:false,goal:{state:'waiting'}}),false);
 assert.equal(agentExecuting({status:'running',agentExecuting:true}),true);
});
