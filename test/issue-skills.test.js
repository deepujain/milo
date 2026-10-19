import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { issueSkillText, projectSkillPath, PULSAR_ISSUE_SKILL } from '../lib/issue-skills.js';

test('every issue stage has a Pulsar skill in the library', () => {
  for (const name of Object.values(PULSAR_ISSUE_SKILL)) assert.ok(existsSync(`library/skills/${name}/SKILL.md`), name);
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
