#!/usr/bin/env node
// SPDX-License-Identifier: Apache-2.0
import {execFileSync, spawn} from 'node:child_process';
import {lstatSync, mkdirSync} from 'node:fs';
import {homedir} from 'node:os';
import {dirname, isAbsolute, join} from 'node:path';
import {once} from 'node:events';

const remote = 'https://github.com/deepujain/milo.git';
const root = process.env.MILO_INSTALL_DIR || join(homedir(), '.local', 'share', 'milo');

function install() {
  if (Number(process.versions.node.split('.')[0]) < 22) throw Error('Milo requires Node.js 22 or newer.');
  if (!isAbsolute(root)) throw Error('MILO_INSTALL_DIR must be an absolute path.');

  // Keep writable skills, Git history for RSI and .milo state outside the npm cache.
  const existing = lstatSync(root, {throwIfNoEntry:false});
  if (!existing) {
    mkdirSync(dirname(root), {recursive:true, mode:0o700});
    const mask = process.umask(0o077);
    try {
      execFileSync('git', ['clone', '--', remote, root], {stdio:'inherit'});
    } finally {
      process.umask(mask);
    }
  } else {
    const directory = path => lstatSync(path, {throwIfNoEntry:false})?.isDirectory();
    const origin = existing.isDirectory() && directory(join(root, '.git')) &&
      execFileSync('git', ['-C', root, 'config', '--local', '--get', 'remote.origin.url'], {encoding:'utf8'}).trim();
    if (origin !== remote) throw Error('Refusing to reuse ' + root + '. Choose a new directory with MILO_INSTALL_DIR.');
  }
}

try {
  install();
  console.log('Starting Milo from ' + root);
  process.env.UV_THREADPOOL_SIZE ||= '32';
  const server = spawn(process.execPath, ['server.js'], {cwd:root, stdio:'inherit'});
  for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.once(signal, () => server.kill(signal));
  const [code, signal] = await once(server, 'exit');
  process.exitCode = code ?? (signal === 'SIGINT' ? 130 : 1);
} catch (error) {
  console.error('Milo startup failed. ' + error.message);
  process.exit(1);
}
