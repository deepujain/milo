// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {prKey} from '../lib/monitor.js';

test('a second request for changes on the same head wakes Shepherd',()=>{
 const pr={headRefOid:'e246ee0',reviewDecision:'CHANGES_REQUESTED',mergeable:'MERGEABLE',author:{login:'me'},statusCheckRollup:[],
  reviews:[{author:{login:'reviewer'},state:'CHANGES_REQUESTED',submittedAt:'2026-11-08T00:00:00Z'}]};
 const again={...pr,reviews:[...pr.reviews,{author:{login:'reviewer'},state:'CHANGES_REQUESTED',submittedAt:'2026-11-15T15:57:59Z'}]};
 assert.notEqual(prKey(pr),prKey(again));
 const bot={...pr,reviews:[...pr.reviews,{author:{login:'coderabbitai'},state:'COMMENTED',submittedAt:'2026-11-15T16:00:00Z'}]};
 assert.equal(prKey(pr),prKey(bot),'a bot review does not');
 const mine={...pr,reviews:[...pr.reviews,{author:{login:'me'},state:'COMMENTED',submittedAt:'2026-11-15T16:00:00Z'}]};
 assert.equal(prKey(pr),prKey(mine),'nor does the author replying');
});
