// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import { parseReviews } from '../lib/review-results.js';
import { commandSpec, commandPrompt } from '../lib/commands.js';

const projects=[{id:'nc',name:'NemoClaw',repo:'NVIDIA/NemoClaw',adapter:'library/projects/nemoclaw/SKILL.md'}];
const spec=extra=>commandSpec({command:'status',target:'nc',reviewTask:'review',prUrls:'https://github.com/NVIDIA/NemoClaw/pull/11870 https://github.com/NVIDIA/NemoClaw/pull/12250',...extra},projects);

test('review runs accept only pasted PRs from the selected project and stay read-only by default', () => {
  const s=spec();
  assert.equal(s.reviewTask,'review');
  assert.equal(s.readOnly,true);
  assert.equal(s.postReviews,false);
  assert.deepEqual(s.prs.map(p=>p.number),[11870,12250]);
  assert.throws(()=>commandSpec({command:'status',target:'nc',reviewTask:'review',prUrls:'https://github.com/other/repo/pull/1'},[...projects,{id:'o',repo:'other/repo'}]),/this project only/);
  assert.throws(()=>commandSpec({command:'status',target:'nc',reviewTask:'review'},projects),/at least one PR/);
  const prompt=commandPrompt(s,'/root',{reviewSkill:'/skills/assigned-pr-review/SKILL.md',author:'monalisa'});
  assert.match(prompt,/do not submit reviews/);
  assert.match(prompt,/never approve them/);
  assert.match(commandPrompt(spec({postReviews:true}),'/root',{}),/Posting is authorized/);
  assert.match(commandPrompt(s,'/root',{scratch:'/data/reviews/r1',reference:'/src/nemoclaw'}),/git clone --reference \/src\/nemoclaw[\s\S]*exact reviewed head and at current main[\s\S]*do not build reproduction harnesses/);
  assert.match(commandPrompt(spec({standing:'none'}),'/root',{scratch:'/data/reviews/r1',reference:'/src/nemoclaw'}),/git clone --reference \/src\/nemoclaw[\s\S]*exact reviewed head SHA/);
  assert.match(commandPrompt(s,'/root',{}),/GitHub data only/);
});

test('NemoClaw reviews carry the standing review instructions, the way repairs and loops carry theirs', () => {
  const s=spec();
  assert.equal(s.standing.id,'nemoclaw-pr-review');
  const p=commandPrompt(s,'/root',{reviewSkill:'/skills/assigned-pr-review/SKILL.md'});
  assert.match(p,/STANDING INSTRUCTIONS \(NemoClaw PR review\)[\s\S]*Standing instruction: GitHub PR review[\s\S]*## Verdict rules/);
  assert.match(p,/This run's permissions replace their "post it" step[\s\S]*Return the warpspeed-reviews JSON block/);
  assert.doesNotMatch(p,/This run is read-only and these instructions never widen it/,'review runs get review wording, not the status report\'s');
  assert.doesNotMatch(p,/github-pr-review\/SKILL\.md/,'the older skill is not read as well');
  assert.doesNotMatch(p,/Follow the assigned-pr-review workflow|humanizer|Conventional Comments|prove the change by its kind|principal engineer|Review level/i,'the standing instructions alone set the procedure, proof, format and depth');
  assert.match(p,/Google-style formats[\s\S]*Decide by the standing instructions' verdict rules/);
  const off=commandPrompt(spec({standing:'none'}),'/root',{reviewSkill:'/skills/assigned-pr-review/SKILL.md'});
  assert.match(off,/Follow the assigned-pr-review workflow[\s\S]*humanizer[\s\S]*Conventional Comments/,'with standing instructions off, the built-in procedure and format apply');
  assert.equal(spec({standing:'none'}).standing,null);
  assert.match(commandPrompt(spec({standing:'none'}),'/root',{reviewSkill:'/skills/assigned-pr-review/SKILL.md'}),/github-pr-review\/SKILL\.md/,'with standing instructions off, the skill applies');
  const other=[{id:'o',name:'Other',repo:'owner/a'}];
  assert.equal(commandSpec({command:'status',target:'o',reviewTask:'review',prUrls:'https://github.com/owner/a/pull/7'},other).standing,null,'projects without a review set review as before');
});

test('review results keep only well-formed PRs from the project', () => {
  const ok=parseReviews('done\n```warpspeed-reviews\n{"error":null,"summary":"Two reviewed.","reviews":[{"url":"https://github.com/NVIDIA/NemoClaw/pull/11870","verdict":"ready-not-posted","summary":"Looks good.","comment":"LGTM","reviewUrl":"https://evil.example/x"}]}\n```','NVIDIA/NemoClaw');
  assert.equal(ok.reviews[0].number,11870);
  assert.equal(ok.reviews[0].reviewUrl,null);
  assert.equal(parseReviews('no block','NVIDIA/NemoClaw'),null);
  assert.equal(ok.reviews[0].recommendation,'comment');
  assert.match(ok.reviews[0].held,/no verdict on Intent and scope, Design fit/);
  const area=(a,verdict)=>({area:a,verdict,detail:`${a} checked`});
  const core=['intent','design','correctness','tests','compatibility','operations','security','performance','docs'];
  const judged=v=>parseReviews('```warpspeed-reviews\n'+JSON.stringify({reviews:[{url:'https://github.com/NVIDIA/NemoClaw/pull/9',verdict:'ready-not-posted',areas:v}]})+'\n```','NVIDIA/NemoClaw').reviews[0];
  const all=judged([...core.map(a=>area(a,a==='performance'?'n/a':'pass')),area('security: input validation','concern'),{area:'docs',verdict:'fail'},{area:'x',verdict:'great'}]);
  assert.equal(all.recommendation,'approve');assert.equal(all.held,undefined);
  assert.deepEqual(all.areas.map(a=>a.area),[...core,'security: input validation']);
  const bad=judged([...core.map(a=>area(a,a==='design'?'fail':'pass'))]);
  assert.equal(bad.recommendation,'comment');assert.equal(bad.held,'Not approved: Design fit failed.');
  const proved=parseReviews('```warpspeed-reviews\n'+JSON.stringify({reviews:[{url:'https://github.com/NVIDIA/NemoClaw/pull/9',verdict:'ready-not-posted',proof:{kind:'bug',state:'reproduced-and-fixed',detail:'',steps:[{step:'reproduce',state:'passed',detail:'fails on base'},{step:'fixed',state:'passed'},{step:'deploy',state:'passed'},{step:'fixed',state:'maybe'}]}}]})+'\n```','NVIDIA/NemoClaw').reviews[0];
  assert.deepEqual(proved.proof.steps,[{step:'reproduce',state:'passed',detail:'fails on base'},{step:'fixed',state:'passed',detail:''}]);
  const parse=r=>parseReviews('```warpspeed-reviews\n'+JSON.stringify({reviews:[{url:'https://github.com/NVIDIA/NemoClaw/pull/9',verdict:'ready-not-posted',...r}]})+'\n```','NVIDIA/NemoClaw').reviews[0];
  const merge=parse({merge:{state:'update-branch',detail:'One commit behind v1 \u2014 it touches config/mod.rs.'},outsideArea:true});
  assert.equal(merge.merge.state,'update-branch');assert.equal(merge.merge.detail,'One commit behind v1, it touches config/mod.rs.');
  assert.match(merge.merge.unjustified,/needs a reason/,'a branch update without a reason is flagged');
  const why=parse({merge:{state:'update-branch',detail:'Behind v1.',update:{reason:'policy'}}}).merge;
  assert.equal(why.unjustified,undefined,'the ruleset requiring up-to-date branches is a reason');
  assert.equal(merge.outsideArea,true);
  const plain=parse({merge:{state:'soon'},outsideArea:'yes'});
  assert.equal(plain.merge,undefined);assert.equal(plain.outsideArea,undefined);
  const rec=parseReviews('```warpspeed-reviews\n{"reviews":[{"url":"https://github.com/NVIDIA/NemoClaw/pull/2","head":"ABCDEF1234567","recommendation":"comment","verdict":"ready-not-posted"},{"url":"https://github.com/NVIDIA/NemoClaw/pull/3","head":"nope","verdict":"blocked"}]}\n```','NVIDIA/NemoClaw');
  assert.deepEqual(rec.reviews.map(r=>[r.head,r.recommendation]),[['abcdef1234567','comment'],[null,'comment']]);
  assert.deepEqual(rec.reviews[0].skills,[]);
  const used=parseReviews('```warpspeed-reviews\n{"reviews":[{"url":"https://github.com/NVIDIA/NemoClaw/pull/4","verdict":"commented","skills":["assigned-pr-review","nemoclaw-skills-guide","assigned-pr-review","<script>"]}]}\n```','NVIDIA/NemoClaw');
  assert.deepEqual(used.reviews[0].skills,['assigned-pr-review','nemoclaw-skills-guide']);
  assert.throws(()=>parseReviews('```warpspeed-reviews\n{"reviews":[{"url":"https://github.com/x/y/pull/1","verdict":"approved"}]}\n```','NVIDIA/NemoClaw'),/Invalid reviewed PR URL/);
  assert.throws(()=>parseReviews('```warpspeed-reviews\n{"reviews":[{"url":"https://github.com/NVIDIA/NemoClaw/pull/1","verdict":"merged"}]}\n```','NVIDIA/NemoClaw'),/Invalid review verdict/);
});

test('only NemoClaw reviews read the peer-review reference, and the file exists', async () => {
  const {peerReviewText} = await import('../lib/commands.js');
  const {access} = await import('node:fs/promises');
  assert.match(peerReviewText('NVIDIA/NemoClaw', '/p'), /\/p\/library\/projects\/nemoclaw\/references\/peer-review\.md/);
  assert.match(peerReviewText('NVIDIA/NemoClaw', '/p'), /GitHub PR review skill at \/p\/library\/projects\/nemoclaw\/skills\/github-pr-review\/SKILL\.md[\s\S]*replace its "post it" step/);
  assert.equal(peerReviewText('apache/airflow', '/p'), '');
  assert.doesNotMatch(peerReviewText('NVIDIA/NemoClaw', '/p', true), /github-pr-review/,'standing review instructions take the skill\'s place');
  await access(new URL('../library/projects/nemoclaw/references/peer-review.md', import.meta.url));
});

test('the imported GitHub PR review skill ships with the NemoClaw notes it is wired to',async()=>{
  const {readFile}=await import('node:fs/promises');
  const skill=await readFile(new URL('../library/projects/nemoclaw/skills/github-pr-review/SKILL.md',import.meta.url),'utf8');
  assert.match(skill,/^---\nname: github-pr-review\n/);assert.match(skill,/## Verdict rules/);
  const notes=await readFile(new URL('../library/projects/nemoclaw/references/peer-review.md',import.meta.url),'utf8');
  assert.match(notes,/skills\/github-pr-review\/SKILL\.md/);assert.doesNotMatch(notes,/issue \(blocking\)/,'the old comment format is gone');
});
