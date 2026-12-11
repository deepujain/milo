// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { issueCriteria } from '../lib/projects.js';

test('issue criteria come from the project skill selection section', () => {
  const text = `# X\n\n## 2. Pick an issue\n\n- **Treat scope labels as hard gates.** Do not branch.\n- Prefer \`gh\` for discovery. Run auth first.\n- Search for overlap:\n  - gh search prs\n- Trigger phrase: **"sweep"**.\n\n\`\`\`bash\ngh issue list\n\`\`\`\n\n### 2.1 Deep batch\n\n- **Not this one.**\n`;
  assert.deepEqual(issueCriteria(text), { section: '2. Pick an issue', items: ['Treat scope labels as hard gates', 'Prefer gh for discovery', 'Search for overlap'] });
  assert.equal(issueCriteria('# X\n\n## Validation\n\n- Run tests.\n'), null);
});

test('Open Math Agents triage requires medium work and an exact-target RFR path', () => {
  const text = readFileSync(new URL('../library/projects/open-math-agents/SKILL.md', import.meta.url), 'utf8');
  assert.deepEqual(issueCriteria(text), {
    section: 'Issue selection',
    items: [
      'Use the proof desk, not GitHub issues',
      'Target medium work',
      'Do not silently fall back to small work',
      'Broaden the mathematics',
      'Require a credible RFR path',
      'Inspect formalization depth before leasing',
      'Rank for medium depth, not shortest completion',
      'Triage is read-only',
    ],
  });
  assert.match(text, /--kind known --level solid/);
  assert.doesNotMatch(text, /--kind warmup --level\s+warmup/);
  assert.match(text, /Exclude the `Erdős Problems` source/);
  assert.match(text, /point\s+value do not establish medium scope/);
  assert.match(text, /Mathlib lemmas, a bounded finite certificate/);
  assert.match(text, /tools\/oma\.sh next --problem <id> --exact/);
  assert.match(text, /tools\/oma\.sh check <id>/);
  assert.match(text, /tools\/oma\.sh submit <id>/);
});
