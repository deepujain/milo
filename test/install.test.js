// SPDX-License-Identifier: Apache-2.0
import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync, spawnSync} from 'node:child_process';
import {mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync, realpathSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';

const launcher = fileURLToPath(new URL('../scripts/install.mjs', import.meta.url));

test('the launcher clones once, preserves local work and rejects unrelated folders', t => {
  const home = realpathSync(mkdtempSync(join(tmpdir(), 'milo-install-')));
  t.after(() => rmSync(home, {recursive:true, force:true}));
  const source = join(home, 'fixture');
  const target = join(home, '.local', 'share', 'milo');
  const env = {
    HOME:home, TMPDIR:home, PATH:process.env.PATH, GIT_CONFIG_NOSYSTEM:'1', GIT_ALLOW_PROTOCOL:'file',
    GIT_CONFIG_COUNT:'1', GIT_CONFIG_KEY_0:'url.' + source + '.insteadOf',
    GIT_CONFIG_VALUE_0:'https://github.com/deepujain/milo.git',
  };
  const git = (...args) => execFileSync('git', args, {cwd:source, env});
  mkdirSync(source);
  git('init', '-q');
  writeFileSync(join(source, 'server.js'), 'console.log(process.cwd())');
  git('add', 'server.js');
  git('-c', 'user.name=Fixture', '-c', 'user.email=test@example.org', 'commit', '-qm', 'fixture');
  const run = (extra={}) => spawnSync(process.execPath, [launcher], {
    cwd:home, env:{...env, ...extra}, encoding:'utf8', timeout:10000,
  });

  const first = run();
  assert.equal(first.status, 0, first.stderr);
  assert.equal(first.stdout.trim().split('\n').at(-1), target);
  writeFileSync(join(target, 'server.js'), 'console.log("local edits")');
  rmSync(source, {recursive:true});
  const next = run();
  assert.equal(next.status, 0, next.stderr);
  assert.match(next.stdout, /local edits/);
  const custom = join(home, 'unrelated folder');
  mkdirSync(custom);
  writeFileSync(join(custom, 'server.js'), 'throw Error("not a Milo install")');
  assert.match(run({MILO_INSTALL_DIR:custom}).stderr, /Refusing to reuse/);
  assert.match(readFileSync(join(custom, 'server.js'), 'utf8'), /not a Milo install/);
  assert.match(run({MILO_INSTALL_DIR:'relative'}).stderr, /absolute path/);
});
