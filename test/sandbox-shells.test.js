// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {stuckSandboxShells,etimeMs} from '../lib/sandbox-shells.js';

const ps=(age)=>[
 '  100     1   45:03 /Users/me/.local/bin/cursor-agent --sandbox enabled',
 `  200   100   ${age} /Users/me/cursorsandbox --policy /p -- /bin/zsh -c IFS= builtin read -r -d '' __cursor_command <&5`,
 `  201   200   ${age} /Users/me/cursorsandbox --run-proxy --policy-json {}`,
 `  202   200   ${age} /bin/zsh -c IFS= builtin read -r -d '' __cursor_command <&5`,
 `  203   202   ${age} cat`,
 '  300     1   50:00 /bin/zsh -c IFS= builtin read -r -d __cursor_command',
 '  301   300   50:00 cat',
].join('\n');

test('a Cursor sandbox shell stuck reading its snapshot is found under the run, with its sandbox and proxy',()=>{
 assert.equal(etimeMs('42:45'),2565000);assert.equal(etimeMs('1-02:03:04'),93784000);
 assert.deepEqual(stuckSandboxShells(ps('42:45'),100),[203,202,200,201]);
 assert.deepEqual(stuckSandboxShells(ps('02:00'),100),[],'a shell that only just started is left alone');
 assert.deepEqual(stuckSandboxShells(ps('42:45'),999),[],'never a shell under another process');
});

test('a silent Cursor turn clears stuck sandbox shells before the turn itself times out',()=>{
 const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
 assert.match(server,/if\(worker\.agent==='cursor'&&!remote&&quiet>STUCK_SHELL_MS\)void clearStuckShells\(run,child\.pid\);/);
});
