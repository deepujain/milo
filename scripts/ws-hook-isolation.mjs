#!/usr/bin/env node
// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import {readFile,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {withGitConfigProbes} from '../lib/git-hooks.js';

const [source,output,...rest]=process.argv.slice(2);
if(!source||!output||rest.length||resolve(source)===resolve(output)){
 console.error('Usage: node ws-hook-isolation.mjs <existing.sb> <corrected.sb> (preserves the original profile)');
 process.exitCode=2;
}else{
 try{
  const corrected=withGitConfigProbes(await readFile(source,'utf8'));
  try{await writeFile(output,corrected,{mode:0o600,flag:'wx'});}
  catch(error){if(error.code!=='EEXIST'||await readFile(output,'utf8')!==corrected)throw error;}
 }
 catch(error){console.error(error.message);process.exitCode=1;}
}
