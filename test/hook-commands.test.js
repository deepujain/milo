// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

// The command parser lives in the page script; load just its pieces.
const src=await readFile(new URL('../public/app.js',import.meta.url),'utf8');
const line=n=>src.match(new RegExp(`const ${n}=[^\\n]*`))[0];
const code=[line('READ_ONLY'),line('LEAD'),line('HOOKED'),`const NO_VERIFY=${src.match(/NO_VERIFY=(\/[^\n]*?\/);/)[1]};`,
 src.slice(src.indexOf('const localSegments='),src.indexOf('const localKinds=')),'export {localSegments,HOOKED};'].join('\n');
const {localSegments,HOOKED}=await import('data:text/javascript,'+encodeURIComponent(code));
const hooked=cmd=>localSegments(cmd).filter(s=>HOOKED.test(s));

test('a commit or push behind variable assignments or on its own script line still counts',()=>{
 assert.deepEqual(hooked(`/bin/zsh -lc 'set -e\nTMPDIR="$PWD/tmp" PYTHONDONTWRITEBYTECODE=1 git push --force-with-lease=a:b origin x'`),['git push --force-with-lease=a:b origin x']);
 assert.deepEqual(hooked('env GIT_TRACE=0 git commit -m x'),['git commit -m x']);
});

test('a quoted -c value with unbalanced quotes does not hide the commit or its --no-verify',()=>{
 assert.deepEqual(hooked(`/bin/zsh -lc 'git status; X=1 git -c user.name='"'A B' -c user.email='a@b' commit -S -s -m 'fix: x'`),['git commit']);
 assert.deepEqual(hooked(`/bin/zsh -lc 'git -c user.name='"'A B' commit --no-verify -m 'x'`),['git commit --no-verify']);
});

test('reading about git commit is not a commit',()=>{
 assert.deepEqual(hooked(`/bin/zsh -lc "rg -n 'git push' docs; cat .git/hooks/pre-push"`),[]);
});
