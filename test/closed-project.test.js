// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {refusesContributions} from '../lib/projects.js';

test('a contributing guide that takes no contributions is found, with its sentence',()=>{
 assert.equal(refusesContributions('# Contributing\n\nThis project is currently not accepting contributions.\n'),'This project is currently not accepting contributions.');
 assert.match(refusesContributions('We do not accept external pull requests at this time.'),/do not accept external pull requests/);
 assert.match(refusesContributions('This repository is no longer accepting PRs.'),/no longer accepting PRs/);
});

test('an ordinary contributing guide is not read as closed',()=>{
 assert.equal(refusesContributions('# Contributing\n\nWe welcome contributions! Open an issue first. PRs without tests are not accepted.'),'');
 assert.equal(refusesContributions('We are accepting contributions for the 2.x branch.'),'');
});
