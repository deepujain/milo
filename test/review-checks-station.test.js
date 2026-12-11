// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8'),server=readFileSync(new URL('../server.js',import.meta.url),'utf8');

test('a peer PR\'s gates are read on GitHub without failing on a name only the tracked path has',()=>{
 assert.match(server,/const view=\{\.\.\.fresh,evidence\};[^\n]*dispatchElsewhere:dispatchElsewhere\(view\)\}\);/);
});

test('the review\'s PR gates station has one lane per PR journey station, then whether the head is the one reviewed',()=>{
 assert.match(app,/const rjStationLanes=\(\)=>\[\[JS\.ci,[^\n]*\[JS\.images,[^\n]*\[JS\.review,l=>\/advisor\/i[^\n]*\[JS\.rabbit,[^\n]*\[JS\.e2e,/,'CI, Images, PR Advisor, CodeRabbit and E2E');
 assert.match(app,/const islands=prIslands\(pr\),unused=stationsUnused\(projectOf\(pr\)\);/,'each rolled up from the lanes its PR journey island draws, only for stations the project uses');
 assert.match(app,/lanes\.push\(\{\.\.\.plainLane\('rj-station:head','Same head'/);
 assert.match(app,/const unconfirmedLane=l=>l\.state==='pass'&&l\.agent&&l\.agent!=='confirmed green'\?/,'the head lane is GitHub\'s fact, not something the review confirms');
 assert.match(app,/\['shield','PR gates','CI to E2E, same head'\]/);
});

test('the code review station no longer names a reviewer level that was removed',()=>{
 assert.doesNotMatch(app,/\[level,verdicts,/);
 assert.doesNotMatch(app,/reviewLevels|REVIEW_LEVEL_NAME|levelChip/);
});
