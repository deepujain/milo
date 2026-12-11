// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {missedBySearch} from '../lib/pr-discovery.js';

test('a new PR the search index has not reached is still tracked',()=>{
 const listed=[{number:15010,author:{login:'MonaLisa'}},{number:14982,author:{login:'monalisa'}},{number:15001,author:{login:'someone'}}];
 assert.deepEqual(missedBySearch(listed,[{number:14982}],'monalisa'),[15010]);
 assert.deepEqual(missedBySearch(listed,[{number:14982},{number:15010}],'monalisa'),[]);
 assert.deepEqual(missedBySearch(null,[],'monalisa'),[],'an unreadable list adds nothing');
});

test('every project sync adds the PRs search missed before reading them',()=>{
 const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
 assert.match(server,/for\(const n of await searchMissed\(project\.repo,login,rows\)\)rows\.push\(/);
 assert.match(server,/\['pr','list','-R',repo,'--state','open','--limit','1000','--json','number,author'\]/);
});
