// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import { shareImageURL } from '../lib/share-image.js';

test('share image proxy accepts only plain https URLs on logo hosts', () => {
  assert.equal(shareImageURL('https://avatars.githubusercontent.com/u/1?v=4')?.hostname, 'avatars.githubusercontent.com');
  assert.equal(shareImageURL('https://raw.githubusercontent.com/a/b/HEAD/logo.png')?.pathname, '/a/b/HEAD/logo.png');
  for (const bad of ['', 'not a url', 'http://avatars.githubusercontent.com/u/1', 'https://evil.example.com/x.png',
    'https://avatars.githubusercontent.com.evil.example/x.png', 'https://user:pw@avatars.githubusercontent.com/u/1',
    'https://avatars.githubusercontent.com:8443/u/1', 'file:///etc/passwd', 'https://localhost/x.png'])
    assert.equal(shareImageURL(bad), null, bad);
});
