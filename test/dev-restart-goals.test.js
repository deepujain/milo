// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {NUDGES_PER_DAY} from '../lib/monitor.js';

test('single-PR Goal turns resume after a dev reload, while other agent runs hold it',()=>{
 const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
 const busy=/function devBusy\(\) \{[^\n]*/.exec(server)[0],turn=/function goalTurn\(run\) \{[^\n]*/.exec(server)[0],resumes=/function resumesAfterRestart\(run, child\) \{[^\n]*/.exec(server)[0];
 const run={id:'goal',action:'goal',prIds:['pr'],permissions:{publish:true},goal:{state:'running'}};
 const hostCommits=new Set(),active=new Set();
 const read=new Function('processes','store','goalWaiting','storageMoving','activeBatch','prQueueDrain','devReload','hostCommits','builds',[turn,resumes,busy,'return devBusy;'].join('\n'))(
  new Map([['goal',{}]]),{state:{runs:[run]}},r=>r.goal.state==='waiting',0,null,null,{pending:()=>false},hostCommits,{running:id=>active.has(id)});
 assert.equal(read().busy,false,'shutdown marks the turn to resume, so it does not hold the reload');
 active.add('goal');assert.equal(read().busy,true,'a running local check must finish before a reload');active.clear();
 hostCommits.add('goal');assert.equal(read().busy,true,'a reload waits for running commit hooks instead of restarting them');hostCommits.clear();
 run.prIds=['a','b'];assert.equal(read().busy,true,'a multi-PR run cannot resume and holds the reload');assert.equal(read().runs,1);
 run.goal.state='waiting';assert.equal(read().busy,false,'waiting on hosted checks holds no active agent turn');
 const shutdown=/function shutdown\(\) \{[\s\S]*?\n\}\n/.exec(server)[0];
 assert.match(shutdown,/else if \(goalTurn\(run\)\)[^\n]*run\.resumeGoal = true/,'shutdown marks the turn to resume');
});

test('Shepherd keeps carrying a PR through a day of rounds',()=>{assert.ok(NUDGES_PER_DAY>=12);});
