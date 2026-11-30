import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {NUDGES_PER_DAY} from '../lib/monitor.js';

test('active Goal turns protect publication from dev reload while GitHub waits remain reloadable',()=>{
 const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
 const busy=/function devBusy\(\) \{[^\n]*/.exec(server)[0];
 const run={id:'goal',action:'goal',permissions:{publish:true},goal:{state:'running'}};
 const read=new Function('processes','store','goalWaiting','storageMoving','autoStorageBusy','finishedCleaning','cleaningProjects','activeBatch','prQueueDrain','devReload',busy+'\nreturn devBusy;')(
  new Map([['goal',{}]]),{state:{runs:[run]}},r=>r.goal.state==='waiting',false,false,false,new Set(),null,null,{pending:()=>false});
 assert.equal(read().busy,true,'an active agent may own an in-flight guarded push');assert.equal(read().runs,1);
 run.goal.state='waiting';assert.equal(read().busy,false,'waiting on hosted checks holds no active agent turn');
 const shutdown=/function shutdown\(\) \{[\s\S]*?\n\}\n/.exec(server)[0];
 assert.match(shutdown,/else if \(goalTurn\(run\)\)[^\n]*run\.resumeGoal = true/,'shutdown marks the turn to resume');
});

test('Shepherd keeps carrying a PR through a day of rounds',()=>{assert.ok(NUDGES_PER_DAY>=12);});
