import test from 'node:test';
import assert from 'node:assert/strict';
import {diskUsage} from '../lib/disk-usage.js';
import {treemap} from '../public/treemap.js';

test('disk use splits each project into its clone, worktrees of PRs being worked on, and older worktrees',async()=>{
 const porcelain=['worktree /w/o/r/checkout\nHEAD '+'a'.repeat(40)+'\nbranch refs/heads/main','worktree /w/o/r/pr-1\nHEAD '+'b'.repeat(40)+'\nbranch refs/heads/fix-1',
  'worktree /w/o/r/pr-2\nHEAD '+'c'.repeat(40)+'\nbranch refs/heads/fix-2','worktree /w/o/r/issue-9\nHEAD '+'d'.repeat(40),'worktree /w/o/r/run-x\nHEAD '+'e'.repeat(40),'worktree /w/o/r/gone\nHEAD '+'f'.repeat(40)+'\nprunable gitdir file points to non-existent location'].join('\n\n');
 const sizes={'/w/o/r/checkout':100,'/w/o/r/pr-1':10,'/w/o/r/pr-2':20,'/w/o/r/issue-9':5,'/w/o/r/run-x':7};
 const [row]=await diskUsage({workspaces:{'o/r':'/w/o/r/checkout'},prs:[{repo:'o/r',number:1,state:'OPEN',headRefName:'fix-1'},{repo:'o/r',number:2,state:'MERGED',headRefName:'fix-2'}],
  busy:(r,p)=>p==='/w/o/r/run-x',exec:async()=>({stdout:porcelain}),size:async p=>sizes[p]??999});
 assert.deepEqual(row,{repo:'o/r',checkout:100,active:17,older:25,activeTrees:2,olderTrees:2},'an open PR and a running agent are being worked on; a merged PR and an issue worktree are older; a gone folder is not counted');
});

test('the treemap gives each project a box whose area matches its share and fills the frame',()=>{
 const boxes=treemap([{id:'a',value:60},{id:'b',value:30},{id:'c',value:10},{id:'z',value:0}],300,100);
 assert.deepEqual(boxes.map(b=>b.item.id),['a','b','c'],'an empty project gets no box');
 const area=id=>{const b=boxes.find(x=>x.item.id===id);return b.w*b.h;};
 assert.ok(Math.abs(area('a')-18000)<1e-6&&Math.abs(area('b')-9000)<1e-6&&Math.abs(area('c')-3000)<1e-6);
 for(const b of boxes)assert.ok(b.x>=-1e-9&&b.y>=-1e-9&&b.x+b.w<=300+1e-9&&b.y+b.h<=100+1e-9,'inside the frame');
 assert.deepEqual(treemap([],300,100),[]);
});
