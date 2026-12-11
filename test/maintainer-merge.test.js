// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parseReviews,recheckHeld} from '../lib/review-results.js';
import {REVIEW_AREAS} from '../public/review-journey.js';

const read=p=>readFileSync(new URL(`../${p}`,import.meta.url),'utf8');
const areas=REVIEW_AREAS.map(([area])=>({area,verdict:'pass'}));
const review=extra=>parseReviews('```warpspeed-reviews\n'+JSON.stringify({reviews:[{url:'https://github.com/o/r/pull/1',verdict:'ready-not-posted',recommendation:'approve',comment:'LGTM. Clean fix.',areas,...extra}]})+'```','o/r').reviews[0];

test('a maintainer who would not merge it holds the approval; one who would lifts no other hold',()=>{
 const no=review({maintainer:{merge:'no',reason:'It adds a config flag nobody asked for.'}});
 assert.equal(no.recommendation,'comment');
 assert.equal(no.held,'Not approved: as the maintainer, the review would not merge it: it adds a config flag nobody asked for.');
 assert.match(no.comment,/^Not approved yet: as the maintainer/,'no approving first line on a held approval');
 assert.deepEqual(no.maintainer,{merge:'no',reason:'It adds a config flag nobody asked for.'});
 const yes=review({maintainer:{merge:'yes',reason:'Small and in the right place.'}});
 assert.equal(yes.recommendation,'approve');assert.equal(yes.held,undefined);
 const failing=parseReviews('```warpspeed-reviews\n'+JSON.stringify({reviews:[{url:'https://github.com/o/r/pull/1',verdict:'ready-not-posted',recommendation:'approve',comment:'LGTM.',areas:areas.map((a,i)=>i?a:{...a,verdict:'fail'}),maintainer:{merge:'yes'}}]})+'```','o/r').reviews[0];
 assert.equal(failing.recommendation,'comment','a yes never overrides a failed area');
 assert.equal(review({maintainer:{merge:'maybe'}}).maintainer,undefined,'only yes or no counts');
 assert.equal(recheckHeld(no).held,no.held,'a saved unposted review stays held under the rule');
});

test('every review asks the maintainer question and reports it, and NemoClaw\'s instructions ask it too',()=>{
 const cmd=read('lib/commands.js');
 assert.match(cmd,/ask yourself as the maintainer of this repository: would you merge this PR as it stands\? Judge what tests cannot:/);
 assert.match(cmd,/A no is never an approval: request changes for a defect or the wrong approach, comment for scope, fit, upkeep or a missing test or doc\. A yes never overrides a failed gate, proof or area\./);
 assert.match(cmd,/"maintainer":\{"merge":"yes\|no","reason":"the one main reason, as the maintainer would say it"\},"areas":\[/);
 const std=read('library/standing-instructions/nemoclaw-pr-review.md'),skill=read('library/projects/nemoclaw/skills/github-pr-review/SKILL.md');
 for(const t of [std,skill]){
  assert.match(t,/would you merge this PR as it stands\?/);
  assert.match(t,/- As the maintainer, you would merge it as it stands\./,'an approval condition');
  assert.match(t,/\*\*Would I merge this as maintainer:\*\* <yes or no>: <the one main reason>\./,'shown to the user');
 }
 assert.match(std,/9\. \*\*Would you merge it\?\*\*[^\n]*\n10\. \*\*Verdict and draft\.\*\*/,'asked just before the verdict');
});

test('the Agent Decision station shows what the decision rests on, the maintainer\'s answer last',()=>{
 const app=read('public/app.js');
 assert.match(app,/\[RJ_DECISION\]:rjDecisionLanes\(r,github,said\)\}/);
 assert.match(app,/const lanes=\[rollLane\('decision:gates','Gates'[^\n]*\n\s*rollLane\('decision:proof','Proof'[^\n]*\n\s*rollLane\('decision:areas','Areas'/);
 assert.match(app,/plainLane\('decision:maintainer','Would a maintainer merge it','user','skip','not asked'/,'older reviews were never asked');
 assert.match(app,/x\.maintainer&&`Would a maintainer merge it: \$\{x\.maintainer\.merge\}/,'and the caption says the answer');
 assert.match(app,/return lanes\.map\(l=>Object\.assign\(l,\{detail\}\)\)/,'each lane carries what its window shows');
 assert.match(app,/\$\{c\.detail\?laneOpen\(c\):/,'a lane with a detail opens a window instead of a tooltip');
 assert.match(app,/laneDetail:t=>\{const c=laneDetails\.get\(t\.dataset\.key\);if\(!c\)return;openModal\(laneDetailDialog\(c\)/);
});
