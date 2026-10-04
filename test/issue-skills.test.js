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
