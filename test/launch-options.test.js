// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');

test('a launch has one setting: pause after research, or keep going and pause at ready for review',()=>{
  assert.doesNotMatch(app,/switchRow\('researchFirst'/,'no separate research switch');
  assert.doesNotMatch(app,/Push changes and publish PRs/,'and no separate publish switch');
  assert.match(app,/<legend class="field-label">When should Warp Speed pause\?<\/legend>\$\{card\('research','After research',/);
  assert.match(app,/\$\{card\('rfr','At ready for review',fixed\|\|KEEP_GOING,!research&&!fixed,Boolean\(fixed\)\)\}/,'held to research when triage could not confirm the issues');
  assert.match(app,/const pausesAfterResearch=form=>form\.elements\.pause\?\.value==='research';/);
  // Keeping going is what publishes: the launch pushes, opens the PR and its Goal stops at ready for review.
  assert.match(app,/const publish=true,research=pausesAfterResearch\(form\),fresh=/);
  assert.match(app,/const research=!form\.dataset\.plan&&pausesAfterResearch\(form\)\|\|/);
  assert.match(app,/issueUrls:urls,publish:true,/);
  assert.match(app,/\$\{plan\?keepGoing\(\):mustResearch\?pauseRow\(true,\{fixed:/,'an approved plan only keeps going');
  assert.match(app,/\$\{fresh\?pauseRow\(false\):keepGoing\(\)\}/);
});
