import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {localInMotion,orderLive,idleSince,idleSpan,LIVE_QUIET,LIVE_UNPUSHED} from '../public/live-journey.js';

const now=Date.parse('2026-09-29T22:00:00Z'),ago=ms=>new Date(now-ms).toISOString(),h=3600e3;
const pr=(id,updated)=>({id,number:id,updatedAt:ago(updated)});

test('a worktree is in motion for 2 h, or 24 h while it holds unpushed or uncommitted work', ()=>{
  assert.equal(localInMotion(null,now),false);
  assert.equal(localInMotion({lastActivityAt:ago(LIVE_QUIET-1)},now),true);
  assert.equal(localInMotion({lastActivityAt:ago(LIVE_QUIET+1)},now),false);
  assert.equal(localInMotion({lastActivityAt:ago(5*h),ahead:1},now),true);
  assert.equal(localInMotion({lastActivityAt:ago(5*h),dirty:2},now),true);
  assert.equal(localInMotion({lastActivityAt:ago(LIVE_UNPUSHED+1),dirty:2},now),false);
});

test('in-motion PRs come first, then idle PRs by most recent update', ()=>{
  const entries=[
    {pr:pr(12490,7*h),motion:false},
    {pr:pr(3,30*h),motion:true,running:false,at:ago(40*60e3)},
    {pr:pr(1,1*h),motion:false},
    {pr:pr(12491,40*60e3),motion:true,running:false,at:ago(10*60e3)},
    {pr:pr(4,50*h),motion:true,running:true,at:ago(3*h)},
  ];
  assert.deepEqual(orderLive(entries).map(e=>e.pr.id),[4,12491,3,1,12490]);
  assert.equal(entries[0].pr.id,12490,'the input is not reordered in place');
});

test('idle time is the later of the GitHub update and the last local change', ()=>{
  assert.equal(idleSince(pr(1,7*h),null),ago(7*h));
  assert.equal(idleSince(pr(1,7*h),{lastActivityAt:ago(3*h)}),ago(3*h));
  assert.equal(idleSince({},null),null);
  assert.equal(idleSpan(ago(7*h+20*60e3),now),'7h');
  assert.equal(idleSpan(ago(45*60e3),now),'45m');
  assert.equal(idleSpan(ago(10e3),now),'1m');
  assert.equal(idleSpan(ago(3*24*h),now),'3d');
  assert.equal(idleSpan(null,now),'');
});

test('the Live tab lists every open PR and the server polls them in one batched query', async()=>{
  const app=await readFile(new URL('../public/app.js',import.meta.url),'utf8');
  const server=await readFile(new URL('../server.js',import.meta.url),'utf8');
  assert.match(app,/liveEntries\(project,\{all:true\}\)/,'the compact Live journey includes idle open PRs');
  assert.match(app,/Idle for \$\{span\}\. /,'idle captions say how long the PR has been idle');
  assert.match(app,/'none in motion'/);
  assert.match(server,/return orderLive\(entries\)\.map\(e=>e\.pr\)/,'the batched status query covers all open PRs, in-motion first');
  assert.match(server,/'\/live-journey\.js':'live-journey\.js'/,'the shared module is served to the browser');
});
