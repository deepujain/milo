// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import { readFileSync } from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {commandSpec,commandPrompt} from '../lib/commands.js';
import {parseDecision,prHistory,decisionSkillPath} from '../lib/pr-decision.js';

const projects=[{id:'p',name:'P',repo:'owner/repo'}];
const prs=[{id:'one',number:1,repo:'owner/repo',url:'https://github.com/owner/repo/pull/1',state:'OPEN'},{id:'two',number:2,repo:'owner/repo',url:'https://github.com/owner/repo/pull/2',state:'OPEN'}];

test('Decide is one PR, read-only, and loads the stalled-pr-decision skill with the PR history',()=>{
  const spec=commandSpec({command:'status',intent:'decide',target:'p',prIds:['one'],publish:true,merge:true},projects,'',prs);
  assert.equal(spec.decide,true);assert.equal(spec.readOnly,true);assert.equal(spec.publish,false);assert.equal(spec.merge,false);
  assert.match(spec.display,/^Warp Speed decide/);
  assert.throws(()=>commandSpec({command:'status',intent:'decide',target:'p',prIds:['one','two']},projects,'',prs),/one PR/);
  assert.throws(()=>commandSpec({command:'repair',intent:'decide',target:'p',prIds:['one']},projects,'',prs),/one PR/);
  const skill=readFileSync(decisionSkillPath,'utf8');
  assert.match(skill,/name: stalled-pr-decision/);assert.match(skill,/A red check is a code defect only when a code change can turn it green/);
  const prompt=commandPrompt(spec,'/warpspeed',{decisionSkill:skill,history:[{action:'repair',pushed:0}],author:'@me',maintainer:'maintain'});
  assert.match(prompt,/\/warpspeed\/library\/skills\/stalled-pr-decision\/SKILL\.md/);
  assert.match(prompt,/--- stalled-pr-decision skill ---/);
  assert.match(prompt,/"action":"repair","pushed":0/);
  assert.match(prompt,/holds maintain permission on owner\/repo/);
  assert.match(prompt,/Read-only: no edits, pushes, comments, review requests, workflow dispatches/);
  assert.match(prompt,/warpspeed-decision JSON/);
  assert.match(prompt,/"focus":"For a handoff only, one sentence/);assert.match(prompt,/"comment":"For close only: /,'a comment is drafted only to close, never for a handoff');
});

test('a decision keeps a one-line focus note and drops local paths from it',()=>{
  const url='https://github.com/owner/repo/pull/1';
  const block=d=>`\`\`\`warpspeed-decision\n${JSON.stringify({url,decision:'handoff-review',...d})}\n\`\`\``;
  assert.equal(parseDecision(block({focus:'Lifecycle handling in `src/lib/tunnel/`,\n  overlapping #12566.'}),url).focus,'Lifecycle handling in `src/lib/tunnel/`, overlapping #12566.');
  assert.equal(parseDecision(block({focus:'See /Users/me/work/x.js for the trace.'}),url).focus,'');
  assert.equal(parseDecision(block({}),url).focus,'');
});

test('decision parsing keeps only a known decision for the right PR and drops malformed fields',()=>{
  const url='https://github.com/owner/repo/pull/1',sha='a'.repeat(40);
  const good={url,head:sha,base:'nope',constraint:'tooling-gap',decision:'handoff-review',summary:'Advisor cannot select the manual E2E.',evidence:['run 1',5],notBlockers:['advisor check not required'],actions:[{kind:'request-review',detail:'@cv'},{detail:'no kind'}],reviewers:[{login:'cv',why:'top committer'},{login:'bad login!'}],comment:'Requesting review.',aiCommentsAllowed:false};
  const text=`report\n\`\`\`warpspeed-decision\n${JSON.stringify({...good,decision:'merge-it'})}\n\`\`\`\n\`\`\`warpspeed-decision\n${JSON.stringify(good)}\n\`\`\``;
  const d=parseDecision(text,url);
  assert.equal(d.decision,'handoff-review');assert.equal(d.constraint,'tooling-gap');assert.equal(d.head,sha);assert.equal(d.base,null);
  assert.deepEqual(d.evidence,['run 1']);assert.equal(d.actions.length,1);assert.deepEqual(d.reviewers.map(r=>r.login),['cv']);assert.equal(d.aiCommentsAllowed,false);
  assert.equal(parseDecision(text,'https://github.com/owner/repo/pull/9'),null,'a decision for another PR is ignored');
  assert.equal(parseDecision('no block',url),null);
});

test('PR history lists the runs on that PR with whether each pushed',()=>{
  const runs=[{id:'r2',action:'repair',prIds:['one'],status:'completed',startedAt:'2',prResults:[{prId:'one',pushed:0,headBefore:'h1',headAfter:'h1'}],prNext:{1:{next:'wait-maintainer',reason:'advisor'}}},{id:'x',action:'repair',prIds:['two'],status:'completed'},{id:'r1',action:'repair',prIds:['one'],status:'completed',startedAt:'1',prResults:[{prId:'one',pushed:2}]}];
  const h=prHistory(runs,prs[0]);
  assert.equal(h.length,2);assert.deepEqual([h[0].pushed,h[0].next,h[0].reason],[0,'wait-maintainer','advisor']);assert.equal(h[1].pushed,2);
});
