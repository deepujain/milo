// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import {test} from 'node:test';import assert from 'node:assert/strict';
import {publicOnly,localReference,testingComment} from '../public/public-text.js';

test('comments keep only what is on GitHub',()=>{
 const text='Required `checks` fails in [CI](https://github.com/o/r/actions/runs/1). The ten-file repair remains uncommitted in `/Users/me/oss/worktrees/r-1`; its local logs do not establish passing CI.\n\n- Signatures: verified.\n- Saved at /home/me/x. Not on GitHub.\n\nPlease review.';
 assert.equal(publicOnly(text),'Required `checks` fails in [CI](https://github.com/o/r/actions/runs/1).\n\n- Signatures: verified.\n- Not on GitHub.\n\nPlease review.');
 assert.equal(localReference('See `/Users/me/repo/file.js`.'),'/Users/me/repo/file.js');
 assert.equal(localReference('The fix is not pushed yet.'),'not pushed');
 assert.equal(localReference('This patch handles git worktrees.',{work:false}),'');
 assert.equal(localReference('Ready for review on `abc1234` (fixes #1).'),'');
});

test('testing comments keep the established paragraphs without quote wrappers or an AI-assisted opening',()=>{
 const normal='Local testing used the same CPU cases on both revisions.\n\nBefore (base of this PR): printed "before > after".\n\nAfter (this PR): the expected value is returned.';
 const draft='> AI-assisted '+normal.split('\n').map((l,i)=>i?'>> '+l:l).join('\r\n');
 assert.equal(testingComment(draft),normal);
 assert.equal(testingComment(normal),normal,'existing wording and paragraph format stay unchanged');
 assert.equal(testingComment(testingComment(draft)),normal,'reading or copying twice does not change it');
 assert.equal(testingComment('AI-assisted testing ran the same case.'),'Testing ran the same case.');
 assert.equal(testingComment('AI-assisted verification used the same inputs.'),'Verification used the same inputs.');
 const required='AI disclosure: required template field.\nAI-assisted: required template answer.\n\nBefore (base of this PR): AI-assisted search omitted a result.';
 assert.equal(testingComment(required),required,'explicit template fields and feature descriptions are retained');
});
