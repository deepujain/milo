// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import { testingDir } from '../../lib/testing.js';

const root = fileURLToPath(new URL('../../', import.meta.url));
const probe = async () => {
  const socket = createServer().listen(0, '127.0.0.1');
  await once(socket, 'listening');
  const { port } = socket.address();
  await new Promise(resolve => socket.close(resolve));
  return port;
};
const temp = await mkdtemp(join(tmpdir(), 'warpspeed-mac-smoke-'));
let server, app;
try {
  const bin = join(temp, 'bin'), data = join(temp, 'data');
  await mkdir(bin);
  await mkdir(data);
  const tool = `#!/bin/sh
case "$1" in
  api) printf '{}\\n';;
  *) exit 1;;
esac
`;
  for (const name of ['gh', 'git', 'codex', 'cursor-agent', 'herdr', 'brev']) {
    await writeFile(join(bin, name), tool, { mode: 0o755 });
  }
  const repos = ['example/relay', 'example/atlas'];
  const observedAt = new Date().toISOString();
  const daysAgo = days => new Date(Date.now() - days * 864e5).toISOString();
  const state = {
    projects: repos.map((repo, i) => ({
      id: repo.replace('/', '--'), name: i ? 'Atlas' : 'Relay', repo, provider: 'github',
      queueTracked: true, contributionPaused: true, reviewTab: true, historyFull: true, observedAt
    })),
    prs: repos.map((repo, i) => ({
      id: `fixture-${i + 7}`, number: i + 7, repo, projectId: repo.replace('/', '--'),
      title: i ? 'Refresh the atlas' : 'Keep the relay connected',
      url: `https://github.com/${repo}/pull/${i + 7}`, state: 'OPEN', headRefOid: 'abc123',
      baseRefName: 'main', headRefName: 'fixture', createdAt: i ? observedAt : daysAgo(19), updatedAt: i ? observedAt : daysAgo(19),
      author: { login: 'fixture' }, closingIssuesReferences: [],
      statusCheckRollup: i ? [{ __typename: 'CheckRun', name: 'Unit tests', workflowName: 'CI',
        status: 'COMPLETED', conclusion: 'FAILURE' }] : []
    })),
    runs: [{ id: 'fixture-run', kind: 'command', action: 'status', scope: ['example/relay'],
      status: 'completed', startedAt: observedAt, finishedAt: observedAt, report: 'The fixture report.' }],
    batches: [{ id: 'old-batch', command: 'repair', startedAt: daysAgo(21), finishedAt: daysAgo(21),
      status: 'completed', projects: [] }],
    rateLimit: { at: observedAt, buckets: [
      { id: 'graphql', name: 'GraphQL', remaining: 1676, limit: 5000, resetAt: new Date(Date.now() + 600000).toISOString() },
      { id: 'core', name: 'REST', remaining: 4300, limit: 5000 }
    ] },
    monitor: { on: false }, settings: {}
  };
  for (const [number, age] of [[17, 2], [18, 10]]) {
    const at = daysAgo(age);
    state.prs.push({ ...state.prs[0], id: `fixture-${number}`, number, title: `Closed fixture ${number}`,
      url: `https://github.com/example/relay/pull/${number}`, state: 'CLOSED', closedAt: at, updatedAt: at });
  }
  const performance = process.argv.includes('--performance');
  if (performance) {
    for (let i = 2; i < 32; i++) {
      const repo = `example/project-${i}`;
      state.projects.push({ ...state.projects[0], id: repo.replace('/', '--'), name: `Project ${i}`, repo });
    }
    for (let i = state.prs.length; i < 525; i++) {
      const project = state.projects[i < 64 ? 0 : i % state.projects.length];
      const closedAt = daysAgo(2 + (i % 35));
      const stateName = i % 8 === 0 ? 'OPEN' : i % 3 === 0 ? 'CLOSED' : 'MERGED';
      state.prs.push({ ...state.prs[0], id: `profile-${i}`, number: i + 100, projectId: project.id,
        repo: project.repo, url: `https://github.com/${project.repo}/pull/${i + 100}`,
        title: `Example pull request ${i}`, state: stateName, updatedAt: closedAt,
        closedAt: stateName === 'CLOSED' ? closedAt : undefined, mergedAt: stateName === 'MERGED' ? closedAt : undefined,
        statusCheckRollup: Array.from({length: 8}, (_, index) => ({
          name: `CI ${index}`, workflowName: 'CI', status: 'COMPLETED',
          conclusion: i % 5 === 0 && index === 1 ? 'FAILURE' : 'SUCCESS',
        })),
      });
    }
    for (let i = 1; i < 3661; i++) {
      const pr = state.prs[i % state.prs.length], at = daysAgo(1 + i % 35);
      state.runs.push({ id: `profile-run-${i}`, kind: 'command', action: 'repair', scope: [pr.repo], prIds: [pr.id],
        startedAt: at, finishedAt: at, status: 'completed', report: 'Example completed repair',
        progress: Array.from({length: 12}, (_, j) => ({stage: j % 2 ? 'checks' : 'repair', kind:'message', text: 'Example run stage', at})),
      });
    }
  }
  await writeFile(join(data, 'state.json'), JSON.stringify(state));
  const evidence = testingDir(data, state.prs[0], state.projects);
  await mkdir(evidence, { recursive: true });
  const pixel = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+etYsAAAAASUVORK5CYII=', 'base64');
  await Promise.all(['7-before.png', '7-after.png'].map(name => writeFile(join(evidence, name), pixel)));
  const port = await probe();
  let offline = await probe();
  if (offline === port) offline = await probe();
  server = spawn(process.execPath, ['server.js'], {
    cwd: root, env: { ...process.env, PORT: String(port), WARPSPEED_SETUP: 'off', WARPSPEED_DATA_DIR: data,
      PATH: bin + ':' + process.env.PATH }, stdio: ['ignore', 'pipe', 'pipe']
  });
  let output = '';
  server.stdout.on('data', chunk => { output += chunk; });
  server.stderr.on('data', chunk => { output += chunk; });
  for (let i = 0; i < 100 && !output.includes('Warp Speed is ready') && server.exitCode === null; i++) await delay(50);
  if (!output.includes('Warp Speed is ready')) throw Error(output || 'Fixture engine did not listen.');
  app = spawn(process.argv[2], [String(port), String(offline), temp, ...(performance ? ['--performance'] : [])], { stdio: 'inherit' });
  const timer = setTimeout(() => app.kill(), 65000);
  try {
    const [code, signal] = await once(app, 'exit');
    if (code !== 0) throw Error(`Mac smoke exited with ${code ?? signal}.\n${output}`);
  } finally {
    clearTimeout(timer);
  }
} finally {
  if (app?.exitCode === null) app.kill();
  if (server?.exitCode === null) {
    const exited = once(server, 'exit');
    if (server.kill()) await exited;
  }
  await rm(temp, { recursive: true, force: true });
}
