import test from 'node:test';
import assert from 'node:assert/strict';
import { issueCriteria } from '../lib/projects.js';

test('issue criteria come from the project skill selection section', () => {
  const text = `# X\n\n## 2. Pick an issue\n\n- **Treat scope labels as hard gates.** Do not branch.\n- Prefer \`gh\` for discovery. Run auth first.\n- Search for overlap:\n  - gh search prs\n- Trigger phrase: **"sweep"**.\n\n\`\`\`bash\ngh issue list\n\`\`\`\n\n### 2.1 Deep batch\n\n- **Not this one.**\n`;
  assert.deepEqual(issueCriteria(text), { section: '2. Pick an issue', items: ['Treat scope labels as hard gates', 'Prefer gh for discovery', 'Search for overlap'] });
  assert.equal(issueCriteria('# X\n\n## Validation\n\n- Run tests.\n'), null);
});
