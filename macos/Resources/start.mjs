// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import {createHash} from 'node:crypto';
import {copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {pathToFileURL} from 'node:url';

// Milo keeps .milo alongside its sources, writes project limits into the skill
// library and edits factory routing. Keep all of those out of the signed app.
// MILO_DATA_DIR is for test instances and disables normal background work.
const source = join(import.meta.dirname, 'Engine');
const root = process.cwd();
// Never install bundled files into a user's existing checkout.
if (process.argv[2] !== '--existing') installEngine();

function installEngine() {
  const manifest = join(root, '.bundled-files.json');
  const previous = existsSync(manifest) ? JSON.parse(readFileSync(manifest, 'utf8')) : {};
  const next = {};
  const hash = file => createHash('sha256').update(readFileSync(file)).digest('hex');
  process.umask(0o077);

  for (const entry of readdirSync(source, {recursive: true, withFileTypes: true})) {
    if (!entry.isFile()) continue;
    const from = join(entry.parentPath, entry.name);
    const name = from.slice(source.length + 1);
    const to = join(root, name);
    next[name] = hash(from);
    if (existsSync(to)) {
      const installed = hash(to);
      if (installed === next[name]) continue;
      // Carry local project settings and customized skills across app updates.
      if (/^(factory|library)\//.test(name) && installed !== previous[name]) continue;
    }
    mkdirSync(dirname(to), {recursive: true});
    const temp = to + '.install-' + process.pid;
    copyFileSync(from, temp);
    renameSync(temp, to);
  }
  writeFileSync(manifest + '.tmp', JSON.stringify(next));
  renameSync(manifest + '.tmp', manifest);
}

// If macOS kills the host, let the normal server shutdown handler save its state.
const parent = process.ppid;
setInterval(() => {
  if (parent === 1 || process.ppid !== parent) process.kill(process.pid, 'SIGTERM');
}, 3000).unref();
await import(pathToFileURL(join(root, 'server.js')));
