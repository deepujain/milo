// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {header,withHeader,needsHeader,missingHeaders} from '../scripts/spdx-headers.mjs';

const repo=fileURLToPath(new URL('..',import.meta.url));

test('every tracked Milo source file carries the SPDX license header',()=>{
 assert.deepEqual(missingHeaders(repo),[]);
});

test('the header follows a shebang, doctype or Swift tools-version line and is added once',()=>{
 const sh=withHeader('a.sh','#!/bin/bash\nset -e\n');
 assert.equal(sh,`#!/bin/bash\n${header('hash')}\n\nset -e\n`);
 assert.equal(withHeader('a.sh',sh),sh);
 assert.equal(withHeader('p/index.html','<!doctype html>\n<html>\n'),'<!doctype html>\n'+header('markup')+'\n\n<html>\n');
 assert.match(withHeader('Package.swift','// swift-tools-version: 6.0\nimport PackageDescription\n'),/^\/\/ swift-tools-version: 6\.0\n\/\/ SPDX-License-Identifier/);
 assert.match(withHeader('a.css','body{}\n'),/^\/\*\n \* SPDX-License-Identifier: Apache-2\.0\n \*\/\n\nbody/);
 const existing='// SPDX-FileCopyrightText: 2025 Example\n// SPDX-License-Identifier: Apache-2.0\n';
 assert.equal(withHeader('file.js',existing),existing);
 assert.doesNotMatch(withHeader('file.js','export {};'),/Copyright/);
});

test('configuration, data, documentation and third-party files take no header',()=>{
 for(const f of ['a.json','a.yaml','README.md','notes.txt','library/skills/humanizer/x.js','public/orbit/src/index.js','public/orbit/themes/aura.css'])assert.equal(needsHeader(f),false);
 const upstream='// SPDX-License-Identifier: MIT\nexport {};\n';
 assert.equal(withHeader('public/orbit/src/index.js',upstream),upstream);
 assert.equal(withHeader('public/orbit/themes/aura.css','body{}'),'body{}');
 assert.throws(()=>withHeader('other.js',upstream),/Review the existing license/);
 for(const f of ['a.js','a.mjs','a.cjs','a.py','a.sh','a.swift','a.css','a.html'])assert.equal(needsHeader(f),true);
});
