// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import { policyLabels, configureAuthorship, manualGitHubMessages, quietKubernetes, githubCommentProblem, githubMessageGuidance } from '../lib/policy.js';

test('the Airflow and Kubernetes comment exceptions lift with standing authorship authority', () => {
  let granted = false;
  configureAuthorship(() => granted);
  assert.equal(manualGitHubMessages('apache/airflow'), true);
  assert.equal(quietKubernetes('kubernetes/kubernetes'), true);
  assert.equal(quietKubernetes('kubernetes-sigs/gateway-api'), true);
  assert.match(githubCommentProblem('apache/airflow', 'A note'), /yourself/);
  granted = true;
  assert.equal(manualGitHubMessages('apache/airflow'), false);
  assert.equal(quietKubernetes('kubernetes/kubernetes'), false);
  assert.equal(quietKubernetes('kubernetes-sigs/gateway-api'), false);
  assert.equal(githubCommentProblem('apache/airflow', 'A note'), '');
  configureAuthorship(() => false);
});

test('project reply restrictions survive standing authority while human claim text remains allowed', () => {
  let held = true;
  configureAuthorship(() => true, repo => held && repo === 'pytorch/pytorch');
  assert.equal(manualGitHubMessages('pytorch/pytorch'),true);
  assert.ok(githubCommentProblem('pytorch/pytorch','automated reply'));
  assert.equal(githubCommentProblem('pytorch/pytorch','my own claim',{human:true}),'');
  assert.equal(manualGitHubMessages('acme/widgets'),false);
  assert.match(githubMessageGuidance(['pytorch/pytorch']), /pytorch\/pytorch's policy keeps comments, replies and review responses with the contributor: do not post or rewrite/);
  assert.doesNotMatch(githubMessageGuidance(['acme/widgets']), /keeps comments, replies/);
  held = false;
  assert.doesNotMatch(githubMessageGuidance(['pytorch/pytorch']), /keeps comments, replies/);
  configureAuthorship(() => false, () => false);
});

test('policy labels come only from adapter sentences, with the sentence as evidence', () => {
  const text = `---\nname: demo\n---\n# Demo\n\n## Boundary\nRead the live \`AI-POLICY.md\` first.\nAI-generated communication in community spaces and AI-assisted responses to\ncomments are prohibited. No AI co-author or assisted-by trailers. Kubernetes CLA is required.`;
  const labels = policyLabels(text);
  assert.deepEqual(labels.map(l => l.id), ['ai-policy', 'ai-no-replies', 'ai-no-trailers', 'cla']);
  assert.equal(labels.find(l => l.id === 'ai-no-replies').evidence, 'AI-generated communication in community spaces and AI-assisted responses to comments are prohibited.');
  assert.ok(labels.filter(l => l.ai).every(l => l.id.startsWith('ai-')));
  assert.deepEqual(policyLabels('Run the tests before opening a PR.'), []);
});
