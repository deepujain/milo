import test from 'node:test';
import assert from 'node:assert/strict';
import { policyLabels } from '../lib/policy.js';

test('policy labels come only from adapter sentences, with the sentence as evidence', () => {
  const text = `---\nname: demo\n---\n# Demo\n\n## Boundary\nRead the live \`AI-POLICY.md\` first.\nAI-generated communication in community spaces and AI-assisted responses to\ncomments are prohibited. No AI co-author or assisted-by trailers. Kubernetes CLA is required.`;
  const labels = policyLabels(text);
  assert.deepEqual(labels.map(l => l.id), ['ai-policy', 'ai-no-replies', 'ai-no-trailers', 'cla']);
  assert.equal(labels.find(l => l.id === 'ai-no-replies').evidence, 'AI-generated communication in community spaces and AI-assisted responses to comments are prohibited.');
  assert.ok(labels.filter(l => l.ai).every(l => l.id.startsWith('ai-')));
  assert.deepEqual(policyLabels('Run the tests before opening a PR.'), []);
});
