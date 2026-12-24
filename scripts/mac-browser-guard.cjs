// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

// Chromium registers a Mach service even in headless mode. Seatbelt denies
// registration and the browser aborts before Playwright can open a page.
// Intercept the executable in the parent, including absolute channel paths.
if (process.platform === 'darwin' && process.env.CODEX_SANDBOX === 'seatbelt' && process.env.MILO_RUN) {
  const { basename } = require('node:path');
  const { ChildProcess } = require('node:child_process');
  const spawn = ChildProcess.prototype.spawn;
  ChildProcess.prototype.spawn = function (options) {
    const executable = basename(options.file || '');
    if (/^(?:Google Chrome(?: for Testing| Canary| Beta| Dev)?|chromium(?:-browser)?|chrome(?:-headless-shell)?|headless_shell)$/i.test(executable)) {
      throw Object.assign(new Error('Milo: Chromium cannot start inside the macOS worker sandbox. Do not retry with another browser binary. Use supported non-browser checks and report browser validation as incomplete.'), { code: 'MILO_BROWSER_UNAVAILABLE' });
    }
    return spawn.call(this, options);
  };
}
