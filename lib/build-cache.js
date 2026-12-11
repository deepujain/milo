// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import {lstat,readFile} from 'node:fs/promises';
import {join} from 'node:path';

export const CACHE_DIRS=new Set(['target','node_modules','.venv','venv','.tox','.gradle','.next','.repair','.repair-tools','.pulsar','.mypy_cache','.pytest_cache','.ruff_cache','__pycache__','.cache']);
// Agent scratch and repair tools may hold saved work; only rebuildable dependency/cache folders are automatic.
export const REBUILDABLE_DIRS=new Set([...CACHE_DIRS].filter(n=>!['.repair','.repair-tools','.pulsar'].includes(n)).concat(['.ws-tmp/target','.ws-tmp/webtarget','.ws-tmp/cargo-target']));
// Cargo explicitly marks these generated outputs as disposable. Never offer
// the surrounding scratch folder, which also holds source, VMs and evidence.
export async function cacheTagMatches(path,name){
 if(!name.startsWith('.ws-tmp/'))return true;
 if(await readFile(join(path,'CACHEDIR.TAG'),'utf8').then(t=>t.startsWith('Signature: 8a477f597d28d172789f06886806bc55'),()=>false))return true;
 // Some Cargo consumers omit CACHEDIR.TAG. Require compiler metadata and
 // Cargo's own build structure instead of trusting a scratch folder's name.
 try{
  const meta=JSON.parse(await readFile(join(path,'.rustc_info.json'),'utf8'));
  if(!Number.isFinite(meta.rustc_fingerprint)||!meta.outputs||typeof meta.outputs!=='object'||!meta.successes||typeof meta.successes!=='object')return false;
  const [debug,lock,deps,fingerprint]=await Promise.all(['debug','debug/.cargo-lock','debug/deps','debug/.fingerprint'].map(p=>lstat(join(path,p))));
  return debug.isDirectory()&&lock.isFile()&&deps.isDirectory()&&fingerprint.isDirectory();
 }catch{return false;}
}
