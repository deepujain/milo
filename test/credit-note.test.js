// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';

test('every function Live calls for a PR landed upstream is defined',async()=>{
 const app=await readFile(new URL('../public/app.js',import.meta.url),'utf8');
 assert.match(app,/const creditNote=pr=>/,'creditNote is defined, so a closed PR credited as landed draws');
 const src=/const creditNote=[^\n]*\n/.exec(app)[0];
 const creditNote=new Function(src+'return creditNote;')();
 assert.equal(creditNote({acceptance:{reason:'A maintainer landed it in #42'}}),'A maintainer landed it in #42. The original PR is closed on GitHub.');
});
