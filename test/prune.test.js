// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PRUNE_MIN_BYTES,adapterSections,pruneDue,pruneFix,pruneReport} from '../lib/prune.js';
import {exemplarPrompt,exemplars,prRounds} from '../lib/exemplars.js';
import {selfApplyPrompt} from '../lib/run-archive.js';
import {checkFactory} from '../lib/factory.js';

const read=p=>readFileSync(new URL(`../${p}`,import.meta.url),'utf8');
const server=read('server.js');
const pad=n=>'filler words here. '.repeat(Math.ceil(n/19));
const adapter=`---\nname: x\n---\n# X\n## Build\nRun \`npm run validate:pr -- --pre-push\` before pushing.\n${pad(PRUNE_MIN_BYTES)}\n## Old trick\nUse \`legacy-flag-zzz\` when it breaks.\n${pad(PRUNE_MIN_BYTES)}\n## Daily\nUse \`gh pr checks\`.\n${pad(PRUNE_MIN_BYTES)}\n## Security policy\nNever post \`secret-token-zz\`.\n${pad(PRUNE_MIN_BYTES)}\n## Small\nUse \`tiny-zz\`.\n`;
const checks={preflight:[{name:'Hooks',run:'npm run validate:pr -- --pre-push'}],stations:[]};

test('an adapter splits into sections with their size and the commands and names they mention',()=>{
 const s=adapterSections(adapter);
 assert.deepEqual(s.map(x=>x.heading),['Build','Old trick','Daily','Security policy','Small']);
 assert.deepEqual(s[0].tokens,['npm run validate:pr -- --pre-push']);
 assert.ok(s[0].bytes>PRUNE_MIN_BYTES);
});

test('pruning names sections a check now enforces and sections almost no run used, and keeps policy',()=>{
 const messages=Array.from({length:40},(_,i)=>i<20?'ran gh pr checks':'done');
 const r=pruneReport({text:adapter,checks,messages});
 assert.deepEqual(r.enforced.map(s=>s.heading),['Build']);
 assert.deepEqual(r.rare.map(s=>s.heading),['Old trick'],'used sections, policy and small sections stay');
 assert.equal(r.runs,40);
 const once=pruneReport({text:adapter,checks,messages:[...messages.slice(0,39),'used legacy-flag-zzz']});
 assert.deepEqual(once.rare.map(s=>s.heading),['Old trick'],'one mention in forty runs is still rare');
 const f=pruneFix({file:'library/projects/x/SKILL.md',report:r});
 assert.equal(f.fix,'project');
 assert.match(f.proposal,/one line that names the check: "Build"[\s\S]*"Old trick" \(\d\.\d KB, used by 0 of 40 runs\)/);
 assert.equal(pruneFix({file:'f',report:{enforced:[],rare:[]}}),null);
});

test('the pruning pass runs weekly per project, through Self-apply, removing guidance and never adding it',()=>{
 assert.ok(pruneDue(undefined));
 assert.ok(!pruneDue({at:new Date().toISOString()}));
 assert.match(server,/if\(\(f\.prune\?\?f\.weekly\)&&project\.adapter&&pruneDue\(imp\.prune\?\.\[project\.id\],now\)/);
 assert.match(server,/intent:'self-apply',fixes:\[fix\],autoImprove:'prune'/);
 assert.match(server,/\['land','weekly','prune','project'\]\.includes\(data\.autoImprove\)/);
 const p=selfApplyPrompt({url:'u'},'/r',[{fix:'project',problem:'p',proposal:'x'}],'prune');
 assert.match(p,/Pruning only removes or shrinks guidance: add no new rule/);
 assert.match(p,/shorten it, do not remove it/);
 assert.deepEqual(checkFactory({version:1,improve:{prune:false}}),[]);
 assert.deepEqual(checkFactory({version:1,improve:{prune:'yes'}}),['improve.prune: true or false']);
});

test('exemplars are the PRs Warp Speed landed in the fewest rounds, on the same line of the repository',()=>{
 const prs=[{id:'a',number:1,repo:'o/r',state:'MERGED',mergedAt:'2026-11-01',baseRefName:'main',title:'fix: a',url:'u1',additions:10,deletions:2,changedFiles:2},
  {id:'b',number:2,repo:'o/r',state:'MERGED',mergedAt:'2026-11-02',baseRefName:'main',title:'fix: b',url:'u2'},
  {id:'c',number:3,repo:'o/r',state:'MERGED',mergedAt:'2026-11-03',baseRefName:'main',title:'fix: c',url:'u3'},
  {id:'d',number:4,repo:'o/r',state:'OPEN',baseRefName:'main'},{id:'e',number:5,repo:'o/r',state:'MERGED',baseRefName:'v1',url:'u5'},
  {id:'f',number:6,repo:'o/r',state:'MERGED',baseRefName:'main',url:'u6'}];
 const runs=[{prIds:['a'],agentStartedAt:'x',goal:{rounds:[{},{local:true},{by:'warpspeed'}]}},
  {prIds:['b'],agentStartedAt:'x',goal:{rounds:[{},{}]}},{prIds:['c'],agentStartedAt:'x',goal:{rounds:[{},{},{}]}},
  {prIds:['e'],agentStartedAt:'x'},{prIds:['a'],agentStartedAt:'x',intent:'self-improve'}];
 assert.equal(prRounds(prs[0],runs),1,'local, Warp Speed and Self-improve rounds are not agent rounds');
 assert.deepEqual(exemplars(prs,runs,'o/r',{others:['v1']}).map(x=>x.number),[1,2],'three rounds is not an exemplar; unworked and v1 PRs are out');
 assert.deepEqual(exemplars(prs,runs,'o/r',{branch:'v1'}).map(x=>x.number),[5]);
 const p=exemplarPrompt(exemplars(prs,runs,'o/r',{others:['v1']}),'o/r');
 assert.match(p,/landed in one or two rounds[\s\S]*Do not copy their wording\.\n- #1 fix: a \(1 round, \+10 -2 in 2 files\) u1\n- #2 fix: b \(2 rounds\) u2/);
 assert.equal(exemplarPrompt([],'o/r'),'');
 assert.match(server,/prompt\+=exemplarPrompt\(exemplars\(store\.state\.prs,store\.state\.runs,spec\.scope\[0\]\.repo,\{branch:spec\.scope\[0\]\.branch\|\|null,/);
});
