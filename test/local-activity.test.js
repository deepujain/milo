import test from 'node:test';
import assert from 'node:assert/strict';
import {parseWorktrees,parseShortstat,localActivity,worktreeActivity} from '../lib/local-activity.js';

test('shortstat parsing handles singular and missing parts', () => {
  assert.deepEqual(parseShortstat(' 1 file changed, 1 insertion(+)'),{files:1,additions:1,deletions:0});
  assert.deepEqual(parseShortstat(' 2 files changed, 5 deletions(-)'),{files:2,additions:0,deletions:5});
  assert.deepEqual(parseShortstat(''),{files:0,additions:0,deletions:0});
});

const porcelain=`worktree /repo
HEAD aaa
branch refs/heads/main

worktree /tmp/gone
HEAD bbb
branch refs/heads/fix/old
prunable gitdir file points to non-existent location

worktree /work/pr-12
HEAD ccc
branch refs/heads/fix/12-port

worktree /tmp/detached
HEAD ddd
detached
`;

test('worktree list keeps branch checkouts and drops prunable or detached entries', () => {
  assert.deepEqual(parseWorktrees(porcelain).map(w=>[w.path,w.branch]),[['/repo','main'],['/work/pr-12','fix/12-port']]);
});

test('local activity reports unpushed commits only for the worktree on the PR branch', async () => {
  const calls=[];
  const exec=async (cmd,args)=>{
    calls.push(args.join(' '));
    if(args.includes('worktree'))return {stdout:porcelain};
    if(args.includes('log'))return {stdout:'ccc\u00001790720944\u0000test: cover stop path'};
    if(args.includes('status'))return {stdout:''};
    if(args.includes('rev-list'))return {stdout:'2'};
    if(args.includes('cat-file'))return {stdout:''};
    if(args.includes('diff'))return {stdout:' 3 files changed, 42 insertions(+), 7 deletions(-)'};
    throw new Error('unexpected');
  };
  const prs=[{id:'p1',repo:'o/r',state:'OPEN',headRefName:'fix/12-port',headRefOid:'bbb'},{id:'p2',repo:'o/r',state:'MERGED',headRefName:'main'}];
  const [item,...rest]=await localActivity({prs,exec,checkoutFor:async ()=>'/repo'});
  assert.equal(rest.length,0);
  assert.equal(item.prId,'p1');assert.equal(item.path,'/work/pr-12');assert.equal(item.ahead,2);assert.equal(item.dirty,0);
  assert.equal(item.committedAt,'2026-09-29T22:29:04.000Z');
  assert.deepEqual(item.diff,{files:3,additions:42,deletions:7,against:'pushed head'});
  assert.ok(calls.includes('-C /work/pr-12 diff --shortstat bbb'),'diff is measured against the pushed PR head');
  assert.ok(calls.every(c=>!/push|commit |checkout|reset/.test(c)),'only read-only git commands');
});

test('receipts and runtime state agents leave in the worktree are not local work', async () => {
  const exec=async (cmd,args)=>{
    if(args.includes('log'))return {stdout:'bbb\u00001790720944\u0000fix: x'};
    if(args.includes('status'))return {stdout:'?? .warpspeed/\n?? .warpspeed-run-12491/\n?? .codex/runtime/\n M src/a.js\n'};
    if(args.includes('diff'))return {stdout:' 1 file changed, 1 insertion(+)'};
    return {stdout:''};
  };
  assert.equal((await worktreeActivity({path:'/w',prHead:'bbb',exec})).dirty,1,'only src/a.js counts');
});
