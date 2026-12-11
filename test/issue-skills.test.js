// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { issueSkillText, projectSkillPath, WARPSPEED_ISSUE_SKILL } from '../lib/issue-skills.js';

test('every issue stage has a Warp Speed skill in the library', () => {
  for (const name of Object.values(WARPSPEED_ISSUE_SKILL)) assert.ok(existsSync(`library/skills/${name}/SKILL.md`), name);
});

test('issue prompts name the stage skill and the project skills that fit it', () => {
  const research = issueSkillText('NVIDIA/NemoClaw', 'assess', '/p');
  assert.match(research, /\/p\/library\/skills\/issue-research\/SKILL\.md/);
  assert.match(research, /nemoclaw-contributor-plan-issue\/SKILL\.md \(follow its planning method/);
  assert.match(research, /never authorizes a write/);
  const triage = issueSkillText('pytorch/pytorch', 'discover', '/p');
  assert.match(triage, /issue-triage/);
  assert.match(triage, /triaging-issues\/SKILL\.md \(read it only to learn what labels and routing mean; never apply/);
  assert.equal(issueSkillText('kubernetes-sigs/gateway-api', 'implement', '/p'), 'Read /p/library/skills/issue-launch/SKILL.md for this stage\'s method and rules.');
  assert.equal(projectSkillPath('pytorch/pytorch', 'scrub-issue'), '.claude/skills/scrub-issue/SKILL.md');
  assert.equal(projectSkillPath('pytorch/pytorch', 'nope'), null);
});

test('research never blocks on a platform this environment cannot run', async () => {
  const { readFile } = await import('node:fs/promises');
  const [skill, commands] = await Promise.all(['library/skills/issue-research/SKILL.md', 'lib/commands.js'].map(f => readFile(f, 'utf8')));
  for (const text of [skill, commands.replace(/\s+/g, ' ')]) {
    assert.match(text.replace(/\s+/g, ' '), /operating system, hardware or service this environment lacks is not a (blocker|gate)/);
    assert.match(text.replace(/\s+/g, ' '), /only evidence that main already fixed the behavior blocks/i);
  }
});

test('launch never stops on a platform step this environment cannot run', async () => {
  const { readFile } = await import('node:fs/promises');
  const [skill, commands] = await Promise.all(['library/skills/issue-launch/SKILL.md', 'lib/commands.js'].map(f => readFile(f, 'utf8')));
  for (const text of [skill, commands]) {
    const flat = text.replace(/\s+/g, ' ');
    assert.match(flat, /needs an operating system, hardware or service this environment lacks (\([^)]*\) )?is not a reason to stop/);
    assert.match(flat, /reproduce the cause with a failing test in code/i);
    assert.match(flat, /not run here/);
  }
  const research = (await readFile('library/skills/issue-research/SKILL.md', 'utf8')).replace(/\s+/g, ' ');
  assert.match(research, /starts with a failing test that reproduces the cause in code/);
  assert.doesNotMatch(research, /make reproducing on that platform the first checklist step/);
});

test('a stopped launch leads with its cause, not the checks that passed', async () => {
  const { readFile } = await import('node:fs/promises');
  for (const f of ['library/skills/issue-launch/SKILL.md', 'lib/commands.js']) {
    assert.match((await readFile(f, 'utf8')).replace(/\s+/g, ' '), /reason starts with what stopped it, in one sentence/);
  }
});

test('PR descriptions follow the adapter rules and explain the change, never a tiny one-liner', async () => {
  const { readFile } = await import('node:fs/promises');
  const { prWritingText } = await import('../lib/commands.js');
  const text = prWritingText('/p');
  assert.doesNotMatch(text, /tiny|one or two plain lines|no headings, before and after/);
  assert.match(text, /PR description rules in the project adapter/);
  assert.match(text, /lead with the problem and the outcome for users/);
  assert.match(text, /explain-product-impact[\s\S]*humanizer/);
  const adapter = await readFile('library/projects/nemoclaw/SKILL.md', 'utf8');
  for (const rule of ['Write like a human', 'Lead with the problem and outcome', 'Explain the key decision', 'Report actual validation', 'Keep necessary context', 'Describe the final implementation', 'Scale the detail', 'Vary the structure', "Follow Classic's current conventions", 'Keep public prose clean', 'Keep readiness separate']) assert.match(adapter, new RegExp(`\\*\\*${rule}:\\*\\*`), rule);
  assert.doesNotMatch(adapter, /Include Summary, Related Issue when applicable, Changes, Type of Change/);
});

test('runs never post decision records or other comments while the PR is unpublished or a draft', async () => {
  const { readFile } = await import('node:fs/promises');
  const src = (await readFile('lib/commands.js', 'utf8')).replace(/\s+/g, ' ');
  assert.doesNotMatch(src, /post one issue comment|one short PR comment from the user/);
  assert.doesNotMatch(src, /Never post it as an issue or PR comment/);
  assert.match(src, /Keep routine progress off the issue and the PR/);
  assert.match(src, /A record the repository procedure requires for this change, such as a maintainer approval command, is posted on the PR when the authenticated account holds that role; a draft PR is no reason to withhold it\./);
  assert.doesNotMatch(src, /post no comment on the issue or the PR/);
});
