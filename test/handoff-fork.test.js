// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
const publish=/async function publishHandoff\(run,spec\)\{[\s\S]*?\n\}\n/.exec(server)[0];

test('a launch branch goes to the fork when the account cannot push to the repository',()=>{
 const target=/async function handoffTarget\(dir,repo,branch\)\{[\s\S]*?\n\}\n/.exec(server)[0];
 assert.match(target,/\.permissions\.push/,'the repository itself when the account can push');
 assert.match(target,/'repo','fork',repo,'--clone=false'/,'the fork is made on first use');
 assert.match(target,/head:`\$\{login\}:\$\{branch\}`/,'the PR is opened from owner:branch');
 assert.match(target,/pushTarget\(origin,repo,name\)/,'the fork URL takes the form origin has');
 assert.match(publish,/git\(h\.path,\['push',target\.remote,/);
 assert.match(publish,/'--head',target\.head,/);
 assert.doesNotMatch(publish,/\['push','origin',/);
});
