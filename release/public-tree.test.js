// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {bundleFor,checkTree,problems,publicPath,publicRegistry,rewrite,unnoticed} from './public-tree.mjs';

test('every tracked file that ships names no person, machine or internal host',()=>{
 assert.deepEqual(checkTree(),[]);
});

test('a personal name, home path, internal host or address is caught, and public NVIDIA endpoints are not',()=>{
 for(const line of ['by deepujain','github:deepujain/orbit#abc','see /Users/dejain/x','Deepak decided','https://gitlab-master.nvidia.com/a/b','mail someone@nvidia.com','https://nvbugs.nvidia.com/1','a@gmail.com'])
  assert.equal(problems('f',line).length,1,line);
 for(const line of ['https://integrate.api.nvidia.com/v1','https://www.nvidia.com/en-us/security/','/Users/you/src','/Users/me/w'])
  assert.deepEqual(problems('f',line),[],line);
});

test('the canonical repository and Mac bundle follow the public repository',()=>{
 assert.equal(rewrite('git clone https://github.com/deepujain/milo.git','NVIDIA/milo'),'git clone https://github.com/NVIDIA/milo.git');
 assert.equal(bundleFor('NVIDIA/milo'),'com.nvidia.milo.mac');
 assert.equal(rewrite('<string>com.deepujain.milo.mac</string>','NVIDIA/milo'),'<string>com.nvidia.milo.mac</string>');
});

test('the public registry keeps each project name and upstream cap, starts it paused, and drops internal projects',()=>{
 const mine=['| Project | Repository | Milo target/cap | Live upstream per-author cap | Evidence |','| --- | --- | ---: | --- | --- |',
  '| Gateway API | kubernetes-sigs/gateway-api | 5 | Unknown; recommends one change at a time | Contributions resumed by the user 2026-12-02. |',
  '| NemoClaw | NVIDIA/NemoClaw | 10; repair only | 10 | Repair only, set by the user. |',
  '| AI PIM Utils | ai-cli/ai-pim-utils | untracked | Unknown | Hidden by user decision |'].join('\n');
 assert.equal(publicRegistry(mine,'head\n{rows}\ntail'),['head',
  '| Gateway API | kubernetes-sigs/gateway-api | untracked | Unknown; recommends one change at a time | Dashboard visible. Contributions paused until you turn them on. |',
  '| NemoClaw | NVIDIA/NemoClaw | untracked | 10 | Dashboard visible. Contributions paused until you turn them on. |','tail'].join('\n'));
});

test('every installed dependency needs its own section in the third-party notices',()=>{
 const pkg={dependencies:{orbit:'github:a/orbit','left-pad':'1'},optionalDependencies:{'@scope/x.y':'1'}};
 assert.deepEqual(unnoticed(pkg,'# Third-party notices\n\n## left-pad\n\n## @scope/x.y\n'),['orbit']);
 assert.deepEqual(unnoticed(pkg,'## orbit-extra\n## left-pad\n## @scope/x.y\n'),['orbit']);
 assert.deepEqual(unnoticed({},''),[]);
 assert.deepEqual(unnoticed({},'## humanizer',['orbit','Inter','humanizer']),['orbit','Inter']);
});

test('release tooling, sweep history and the personal registry stay out; the rest ships',()=>{
 for(const p of ['release/config.json','docs/sweep-history/nemoclaw.md','library/references/project-contribution-limits.md'])assert.equal(publicPath(p),false,p);
 for(const p of ['server.js','library/projects/nemoclaw/SKILL.md','LICENSE'])assert.equal(publicPath(p),true,p);
});

test('the project license and all bundled license notices ship with Milo',async()=>{
 const {readFileSync}=await import('node:fs');
 const read=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8');
 const notices=read('THIRD-PARTY-NOTICES.md');
 assert.equal(JSON.parse(read('package.json')).license,'Apache-2.0');
 assert.match(read('LICENSE'),/^\s*Apache License\s+Version 2\.0/);
 assert.match(read('NOTICE'),/Copyright/);
 for(const file of ['public/orbit/LICENSE','public/fonts/OFL.txt','library/skills/humanizer/LICENSE','public/lucide-LICENSE.txt']){
  assert.ok(publicPath(file)&&notices.includes('('+file+')'),file);
  assert.ok(read(file).includes('Copyright'),file);
 }
 assert.match(read('public/lucide-LICENSE.txt'),/ISC License[\s\S]*The MIT License/);
});

test('the actual install dependencies and the original Orbit license must ship together',async()=>{
 const {readFileSync}=await import('node:fs');
 const read=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8');
 assert.deepEqual(unnoticed(JSON.parse(read('package.json')),read('THIRD-PARTY-NOTICES.md')),[]);
 const path='public/orbit/LICENSE',license=read(path);
 assert.ok(publicPath(path));
 assert.deepEqual(problems(path,license),[]);
 assert.ok(problems(path,license+'\nprivate change').length);
 assert.ok(problems('notes.md',license).length);
 assert.ok(problems(path,'MIT License\n').length);
});

test('the selected public repository may use the owner name without admitting other identifying text',()=>{
 assert.deepEqual(checkTree('deepujain/milo-oss'),[]);
 assert.throws(()=>checkTree('a/b/third'),/Invalid public repository/);
 assert.ok(checkTree('deepujain/ai-pim').some(hit=>hit.includes('ai-pim')));
 assert.ok(problems('docs/notes.md','private account deepujain').length);
});
