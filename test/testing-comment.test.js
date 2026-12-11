// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
const commands=readFileSync(new URL('../lib/commands.js',import.meta.url),'utf8');

test('agents that publish are told not to post test evidence as a PR comment of their own',()=>{
 assert.match(commands,/Never post a before and after test or other test evidence as a PR comment: Warp Speed keeps the PR\\'s one test comment current/);
});

test('a PR keeps one before and after comment: a later head edits it instead of posting another',()=>{
 assert.match(server,/const prior = testingCommentId\(pr, me\);/);
 assert.match(server,/gh\(\['api', '-X', 'PATCH', `repos\/\$\{pr\.repo\}\/issues\/comments\/\$\{prior\}`, '-f', `body=\$\{body\}`\]\)/);
 assert.match(server,/const url = edited \? `\$\{pr\.url\}#issuecomment-\$\{prior\}` : String\(await gh\(\['pr', 'comment'/,'a comment that cannot be edited is posted afresh');
 assert.match(server,/if \(id\(pr\.testingPosted\?\.url\) && \(!pr\.comments \|\| mine\.some\(c => id\(c\.url\) === id\(pr\.testingPosted\.url\)\)\)\) return id\(pr\.testingPosted\.url\);/,'a deleted comment is not edited');
});
