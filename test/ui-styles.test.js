// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

// Every class the run instruments draw has a rule, so a stylesheet edit cannot drop one without a failing test.
const css=readFileSync(new URL('../public/styles.css',import.meta.url),'utf8');
test('the run instruments keep their styles',()=>{
 for(const sel of ['.spend-gauge{','.spend-dial path{','.spend-fill{','.spend-red{','.spend-tick{','.spend-needle{','.spend-turns i{','.spend-day b i{',
  '.metro{','.metro-done{','.metro-next{','.metro-block{','.metro-rounds{','.pr-pulse{','.spend-chip{','.jl-instruments{',
  '.steer{','.steer-thread{','.steer-you p{','.steer-agent p{','.steer-tick{','.steer-compose{'])
  assert.ok(css.includes(sel),`${sel} is missing from styles.css`);
 for(const sel of ['.spend-gauge{','.metro{','.steer{'])assert.equal(css.split(sel).length-1,1,`${sel} is defined once`);
});
