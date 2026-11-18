import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {NUDGES_PER_DAY} from '../lib/monitor.js';

test('a running Goal turn does not hold a dev restart, because it carries on after one',()=>{
 const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
 const busy=/function devBusy\(\) \{[^\n]*/.exec(server)[0];
 assert.match(busy,/!\(run && goalTurn\(run\) && run\.permissions\)/);
 const shutdown=/function shutdown\(\) \{[\s\S]*?\n\}\n/.exec(server)[0];
 assert.match(shutdown,/else if \(goalTurn\(run\)\)[^\n]*run\.resumeGoal = true/,'shutdown marks the turn to resume');
});

test('Shepherd keeps carrying a PR through a day of rounds',()=>{assert.ok(NUDGES_PER_DAY>=12);});
