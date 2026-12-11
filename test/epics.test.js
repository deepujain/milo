// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {issueParents,prEpic} from '../lib/epics.js';

test('issue parents come from GitHub sub-issue links and are cached', async () => {
  let calls=0;
  const gh=async args=>{calls++;assert.match(args.at(-1),/i12589:issueOrPullRequest\(number:12589\)\{\.\.\. on Issue\{parent/);
    return JSON.stringify({data:{repository:{i12589:{parent:{number:12558,title:'[Epic] OpenShell pre-work',url:'https://github.com/o/r/issues/12558',state:'OPEN'}},i7:{parent:null}}}});};
  const got=await issueParents(gh,'Test/Epics',[12589,7,12589],1000);
  assert.deepEqual(got[12589],{number:12558,title:'[Epic] OpenShell pre-work',url:'https://github.com/o/r/issues/12558',state:'open'});
  assert.equal(got[7],null);
  await issueParents(gh,'Test/Epics',[12589],2000);
  assert.equal(calls,1,'a fresh cache answers without asking GitHub');
  assert.deepEqual(prEpic({closingIssuesReferences:[{number:7},{number:12589}]},got),got[12589]);
  assert.equal(prEpic({closingIssuesReferences:[]},got),null);
  assert.deepEqual(prEpic({number:1,repo:'Test/Epics',body:'This is the docs slice of #12589.'},got),got[12589],'a PR into another branch names its issue in the description');
});
