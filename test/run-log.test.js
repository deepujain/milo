// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {appendRunLog,runLogText,runReportText} from '../lib/run-log.js';

test('full run log keeps every entry uncut and redacts secrets; older runs say they are partial', async () => {
  const dir=await mkdtemp(join(process.env.TMPDIR||'.','runlog-'));
  try{
    const run={id:'abc-123',status:'completed',startedAt:'2026-10-05T17:49:09Z',agent:'codex',report:'Ready.',progress:[{at:'t',kind:'command',text:'npm test'}],output:'msg'};
    const long='x'.repeat(30000);
    appendRunLog(dir,run.id,'prompt','Review #1');appendRunLog(dir,run.id,'command',`npm test\n${long}\ntoken ghp_abcdef123`);
    const text=await runLogText(dir,run);
    assert.match(text,/Agent log \(full\)/);assert.ok(text.includes(long),'output is not cut');
    assert.ok(text.indexOf('Review #1')<text.indexOf('npm test'),'entries stay in order');
    assert.doesNotMatch(text,/ghp_abcdef123/);
    const old=await runLogText(dir,{...run,id:'old-1'});
    assert.match(old,/Agent log \(partial\)/);assert.match(old,/npm test/);assert.match(old,/\[messages\]\nmsg/);
    assert.match(runReportText(run),/Agent report[\s\S]*Ready\./);
  }finally{await rm(dir,{recursive:true,force:true});}
});

test('downloaded Shepherd report explains a workflow approval refusal',()=>{
 const report=runReportText({id:'wait',kind:'nudge',status:'failed',refused:true,output:'**Could not start the agent:** Tests and CodeQL wait for a maintainer to approve running workflows for this fork.'});
 assert.match(report,/Status: Maintainer Approval Required/);
 assert.match(report,/Repair did not start/);
 assert.doesNotMatch(report,/Status: failed/);
});
