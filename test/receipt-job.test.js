import test from 'node:test';
import assert from 'node:assert/strict';
import {printJob,jobPhase,keyTicks,WARM_MS,TEAR_MS,PRINT_CAP_MS,KEY_CHASE_MS,KEY_CYCLE_MS,KEY_FLASH_MS} from '../public/receipt.js';

// Mirrors the Receipt tab: every render reads the phase and keeps at most one timer for the next change.
function machine(){
  const seen=[];let timer=null,job=null;
  const render=()=>{
    clearTimeout(timer);timer=null;
    const ph=jobPhase(job,Date.now());
    seen.push(ph.phase==='ready'?`ready ${ph.countdown}`:ph.phase);
    if(ph.next!=null)timer=setTimeout(render,ph.next);
  };
  return {seen,render,start(rows){job=printJob({rows,now:Date.now()});render();return job;},get job(){return job;},leave(){clearTimeout(timer);timer=null;}};
}
const compact=list=>list.filter((x,i)=>x!==list[i-1]);

test('warm up 3 s, print, count down 3 s, then tear off',t=>{
  t.mock.timers.enable({apis:['setTimeout','Date'],now:1_000_000});
  const m=machine(),job=m.start(40);
  assert.equal(WARM_MS,3000);assert.equal(TEAR_MS,3000);
  assert.equal(job.step,60);assert.equal(job.total,(40+3)*60);
  t.mock.timers.tick(2999);assert.deepEqual(compact(m.seen),['warming']);
  t.mock.timers.tick(1);assert.equal(m.seen.at(-1),'printing','the paper feeds when the warm-up ends');
  t.mock.timers.tick(job.total);assert.equal(m.seen.at(-1),'ready 3');
  t.mock.timers.tick(1000);assert.equal(m.seen.at(-1),'ready 2');
  t.mock.timers.tick(1000);assert.equal(m.seen.at(-1),'ready 1');
  t.mock.timers.tick(1000);assert.equal(m.seen.at(-1),'torn');
  assert.deepEqual(compact(m.seen),['warming','printing','ready 3','ready 2','ready 1','torn']);
  const n=m.seen.length;t.mock.timers.tick(60000);assert.equal(m.seen.length,n,'nothing fires after the tear');
});

test('Reprint cancels the pending timers and starts a fresh warm-up',t=>{
  t.mock.timers.enable({apis:['setTimeout','Date'],now:1_000_000});
  const m=machine();m.start(40);
  t.mock.timers.tick(WARM_MS+500);assert.equal(m.seen.at(-1),'printing');
  m.leave();const job=m.start(40);m.seen.length=0;m.render();
  assert.equal(m.seen.at(-1),'warming','Reprint warms up again');
  for(let ms=0;ms<WARM_MS+job.total+TEAR_MS;ms+=100)t.mock.timers.tick(100);
  assert.deepEqual(compact(m.seen),['warming','printing','ready 3','ready 2','ready 1','torn'],'one timeline, never doubled');
  const tore=m.seen.filter(x=>x==='torn').length;assert.equal(tore,1,'torn once');
  m.start(40);m.leave();const quiet=m.seen.length;t.mock.timers.tick(20000);assert.equal(m.seen.length,quiet,'leaving the tab stops the timer');
});

test('a manual tear during the countdown tears at once, never before printing ends',()=>{
  const job=printJob({rows:10,now:0});
  job.tearAt=1000;assert.equal(jobPhase(job,1000).phase,'warming','an early tear waits for the paper');
  const done=job.warm+job.total;job.tearAt=done+500;
  assert.equal(jobPhase(job,done+400).phase,'ready');assert.equal(jobPhase(job,done+500).phase,'torn');assert.equal(jobPhase(job,done+900).tornFor,400);
});

test('long receipts print within the cap and reduced motion skips the warm-up',()=>{
  const long=printJob({rows:2500,now:0});
  assert.ok(long.step*2500<=PRINT_CAP_MS+1&&long.total<=PRINT_CAP_MS+50,'thousands of rows still feed in about 7 s');
  const short=printJob({rows:30,now:0});assert.equal(short.step,60);
  const calm=printJob({rows:30,now:50000,reduced:true});
  assert.equal(calm.warm,0);assert.equal(jobPhase(calm,50000).phase,'ready','printed at once, then the countdown');
  assert.equal(jobPhase(calm,50000+TEAR_MS).phase,'torn');
  assert.equal(printJob({rows:30,now:5000,start:4000}).at,4000,'the warm-up starts at the click, not when data arrives');
});

test('the keypad self-test ticks follow the chase and stop before the final flash',()=>{
  assert.equal(KEY_CHASE_MS.length,8,'one offset per key');
  const ticks=keyTicks();
  assert.ok(ticks.every(ms=>ms<WARM_MS-KEY_FLASH_MS));
  assert.deepEqual(ticks.slice(0,8),KEY_CHASE_MS);assert.equal(ticks[8],KEY_CYCLE_MS);
  const gaps=KEY_CHASE_MS.slice(1).map((d,i)=>d-KEY_CHASE_MS[i]);assert.ok(new Set(gaps).size>2,'uneven, like a real self-test');
});
