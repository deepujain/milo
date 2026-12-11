// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {loadFactory} from '../lib/factory.js';

test('a key this build does not know is skipped on its own and the rest of the file applies',async()=>{
 const root=await mkdtemp(join(tmpdir(),'ws-factory-'));
 try{
  await mkdir(join(root,'factory'));
  await writeFile(join(root,'factory','default.json'),JSON.stringify({version:1,rounds:{max:4},lane:{own:{auto:true},upstream:{auto:true,later:1}}}));
  const {config,sources,errors}=await loadFactory(root);
  assert.equal(config.rounds.max,4,'the rest of the file still applies');
  assert.equal(config.lane.own.auto,true);
  assert.equal(config.lane.upstream.later,undefined);
  assert.equal(sources.length,1);
  assert.match(errors.join('\n'),/lane\.upstream\.later: unknown key/,'the skipped key is still reported');
  await writeFile(join(root,'factory','default.json'),JSON.stringify({version:1,rounds:{max:'many'}}));
  const bad=await loadFactory(root);
  assert.equal(bad.sources.length,0,'a wrong value still leaves the file out');
 }finally{await rm(root,{recursive:true,force:true});}
});
