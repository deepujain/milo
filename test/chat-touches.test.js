// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import { humanMessages, chatTouches } from '../lib/chat-touches.js';

const line = text => JSON.stringify({ role: 'user', message: { content: [{ type: 'text', text }] } });
const ask = (q, ts = 'Tuesday, Nov 17, 2026, 10:00 AM (UTC-8)') => line(`<timestamp>${ts}</timestamp>\n<user_query>\n${q}\n</user_query>`);
const at = Date.parse('2026-11-17T18:00:00Z');
const projects = [{ repo: 'NousResearch/hermes-agent', name: 'Hermes Agent' }, { repo: 'morluto/rea', name: 'REA' }, { repo: 'UKGovernmentBEIS/inspect_ai', name: 'Inspect AI' }];
const pr = (id, repo, number, extra = {}) => ({ id, repo, number, createdAt: '2026-11-16T00:00:00Z', ...extra });
const prs = [pr('h1', 'NousResearch/hermes-agent', 156008), pr('h2', 'NousResearch/hermes-agent', 156024), pr('r1', 'morluto/rea', 11825), pr('i1', 'UKGovernmentBEIS/inspect_ai', 6590)];

test('reads what a person typed, with its time', () => {
  const m = humanMessages([ask('status on rea PRs'), ask('and hermes?', 'Tuesday, Nov 17, 2026, 11:00 AM (UTC-8)')].join('\n'));
  assert.deepEqual(m.map(x => x.text), ['status on rea PRs', 'and hermes?']);
  assert.equal(m[0].at, at);
});

test('a screenshot or link counts the PRs the agent names in its answer', () => {
  const said = line => JSON.stringify({ role: 'assistant', message: { content: [{ type: 'text', text: line }] } });
  const shot = line(`[Image]\n<image_files>\n1. shot.png\n</image_files>\n<timestamp>Tuesday, Nov 17, 2026, 10:00 AM (UTC-8)</timestamp>\n<user_query>\nshould nudge have started repair on these two ?\n</user_query>`);
  const m = humanMessages([shot, said('REA #11825 needed no repair.'), ask('make the box green'), said('Hermes #156008 is unrelated here.')].join('\n'));
  assert.equal(m[0].pointed, true);
  assert.equal(m[1].pointed, false);
  assert.deepEqual(Object.keys(chatTouches(m, prs, projects)), ['r1'], 'an answer to a plain question does not count');
});

test('skips chats that Warp Speed started with an agent prompt', () => {
  assert.deepEqual(humanMessages([ask('Your charter: - Shepherd is the babysitter of every open PR'), ask('#156008')].join('\n')), []);
  assert.deepEqual(humanMessages(ask('x'.repeat(700))), []);
});

test('a named PR is touched; a message about one other PR touches nothing else', () => {
  const t = chatTouches([{ at, text: 'will nudge read the review comment on PR #156008' }, { at, text: 'inspect ai had review comment for PR #5553' }], prs, projects);
  assert.deepEqual(Object.keys(t), ['h1']);
});

test('asking about a project\'s PRs touches each of its PRs open at the time', () => {
  const t = chatTouches([{ at, text: 'are all PRs http://localhost:4317/?page=workspace&project=NousResearch%2Fhermes-agent RFR ?' }], [...prs, pr('h3', 'NousResearch/hermes-agent', 156200, { createdAt: '2026-11-18T00:00:00Z' })], projects);
  assert.deepEqual(Object.keys(t).sort(), ['h1', 'h2']);
  assert.deepEqual(Object.keys(chatTouches([{ at, text: 'rea PRs always getting stalled' }], prs, projects)), ['r1']);
  assert.deepEqual(chatTouches([{ at, text: 'how is rea doing' }], prs, projects), {}, 'a project named without asking about its PRs');
});
