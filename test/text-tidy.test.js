// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {lightEdit,cleanTidy,tidyPrompt} from '../lib/text-tidy.js';

const draft='docs: say parentRef and backendRef ports can differ, add 80->8080 example, link existing mesh conformance test. fixes #4674';

test('a light copy-edit passes; one that adds content or facts keeps the user\'s text',()=>{
 assert.ok(lightEdit(draft,'Docs: say that parentRef and backendRef ports can differ, add an 80->8080 example, and link the existing mesh conformance test. Fixes #4674.').ok);
 const longer=lightEdit(draft,draft+' This makes the GAMMA contract explicit for every implementation, removing ambiguity that has confused mesh users for many releases.');
 assert.equal(longer.ok,false);assert.match(longer.reason,/added content/);
 const fact=lightEdit(draft,draft.replace('#4674','#4674 and #3833'));
 assert.equal(fact.ok,false);assert.match(fact.reason,/#3833/);
 assert.equal(lightEdit(draft,'Fixes #4674.').ok,false,'dropping most of it is not light');
 assert.equal(lightEdit(draft,'  ').ok,false);
});

test('the reply is cleaned of markers and fences, and the prompt forbids new content',()=>{
 assert.equal(cleanTidy('```\nHello there.\n```'),'Hello there.');
 assert.equal(cleanTidy('<<<\nHi.\n>>>'),'Hi.');
 assert.match(tidyPrompt('x'),/Do not add facts/);
});
