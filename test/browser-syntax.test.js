// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readdirSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {join} from 'node:path';

// Most UI tests match source text, so a script that cannot parse would pass them while the page renders blank.
test('every browser script parses',()=>{
 const dir=new URL('../public/',import.meta.url).pathname;
 for(const f of readdirSync(dir).filter(f=>f.endsWith('.js')))
  assert.doesNotThrow(()=>execFileSync(process.execPath,['--check',join(dir,f)],{stdio:'pipe'}),`public/${f} does not parse`);
});
