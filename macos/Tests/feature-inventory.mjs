// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import { readdir, readFile } from 'node:fs/promises';

const publicDir = new URL('../../public/', import.meta.url);
const source = await readFile(new URL('app.js', publicDir), 'utf8');
const receipts = await readFile(new URL('receipt-ui.js', publicDir), 'utf8');

function handlers(text, name, indentation, memberIndentation = ' ?') {
  const block = new RegExp(`^${indentation}const ${name}=\\{\\n([\\s\\S]*?)^${indentation}\\};`, 'm').exec(text);
  if (!block) throw new Error(`Missing the ${name} registry`);
  const keys = [...block[1].matchAll(new RegExp(`^${memberIndentation}(?:'([\\w-]+)'|([\\w-]+)):`, 'gm'))]
    .map(match => match[1] || match[2]);
  if (!keys.length) throw new Error(`No registered ${name}`);
  return [...new Set(keys)].sort();
}

function literals(text, attribute) {
  return [...text.matchAll(new RegExp(`data-${attribute}="([\\w-]+)"`, 'g'))].map(match => match[1]);
}

const files = (await readdir(publicDir)).filter(name => name.endsWith('.js'));
const modules = await Promise.all(files.map(name => readFile(new URL(name, publicDir), 'utf8')));
const inputs = [...new Set(modules.flatMap(text => literals(text, 'input')))].sort();
const sections = [
  ['Workspace actions', handlers(source, 'actions', '')],
  ['Setting and selection changes', handlers(source, 'changes', '')],
  ['Forms', handlers(source, 'submits', '')],
  ['Text inputs', inputs],
  ['Receipt controls', handlers(receipts, 'actions', '  ', '    ')],
  ['Literal controls emitted by renderers', [...new Set(modules.flatMap(text =>
    ['do', 'rc', 'change'].flatMap(name => literals(text, name).map(value => `data-${name}="${value}"`))
  ))].sort()]
];

console.log('# Warp Speed Mac feature inventory\n');
console.log('Generated from the same control registries and templates served to Workspace and the browser.');
console.log('The index lists supported controls. See macos/PARITY.md for fixture coverage and interactive remaining checks.\n');
for (const [title, items] of sections) {
  console.log(`## ${title} (${items.length})\n`);
  for (const item of items) console.log(`- \`${item}\``);
  console.log();
}
