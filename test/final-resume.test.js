// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {FINAL_BACKS,missingFinal,finalBackPrompt,finalMissingError} from '../lib/final-resume.js';

const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');

test('a run whose turn ended before its closing block names the block it still lacks',()=>{
 assert.deepEqual(missingFinal({issueTask:'implement'},'[WARPSPEED_STATUS] {"next":"run the tests"}'),{block:'warpspeed-issues',name:'its launch result'});
 assert.equal(missingFinal({issueTask:'implement'},'done\n```warpspeed-issues\n{"issues":[]}\n```'),null);
 assert.equal(missingFinal({issueTask:'discover'},'[WARPSPEED_ISSUE] {"number":1}'),null,'streamed triage verdicts are its result');
 assert.equal(missingFinal({issueTask:'discover'},'',{screenEnough:true}),null,'a screen ended at its target has its result');
 assert.equal(missingFinal({reviewTask:true},'no block').block,'warpspeed-reviews');
 assert.equal(missingFinal({decide:true},'no block').block,'warpspeed-decision');
 assert.equal(missingFinal({},'',{project:true}).block,'warpspeed-project');
 assert.equal(missingFinal({command:'goal'},'anything'),null,'a run with no closing block lacks nothing');
});

test('the resume asks the agent to finish, not to start over, and the failure says what never came',()=>{
 const miss=missingFinal({issueTask:'implement'},'');
 assert.match(finalBackPrompt(miss),/Continue from where you stopped/);
 assert.match(finalBackPrompt(miss),/do not repeat a step that already completed/);
 assert.match(finalBackPrompt(miss,true),/same read-only permissions/);
 assert.equal(finalMissingError(miss,'Grok Build',2),'Grok Build ended its turn without its launch result (no warpspeed-issues block), even after Warp Speed resumed it 2 times. Open the report for details.');
 assert.equal(FINAL_BACKS,2);
});

test('the server resumes a turn that ended early, and carry-on picks up a launch that still ended early',()=>{
 assert.match(server,/for\(let miss;code===0&&finalBacks<FINAL_BACKS&&run\.status!=='stopped'&&!shuttingDown&&\(spec\.readOnly\|\|run\.threadId\)&&\(miss=missingFinal\(/);
 assert.match(server,/spec\.readOnly\?command\(`\$\{prompt\}\\n\\n\$\{finalBackPrompt\(miss,true\)\}`\):agentResumeCommand\(/);
 assert.match(server,/if\(stillMissing\)run\.endedEarly=true;/);
 assert.match(server,/cut = r => r\.timedOut \|\| r\.endedEarly \|\| /,'carry-on treats an early end like a timeout');
 assert.match(server,/ended its turn without\|did not return an issue shortlist/,'launches that already failed this way are carried on too');
});
