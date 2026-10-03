import test from 'node:test';
import assert from 'node:assert/strict';
import {freeSlots,pickIssues,topUpSkip,executeTopUp} from '../lib/top-up.js';

const repo='o/r',p={id:'o--r',repo,contributionLimit:3};
const prs=[{repo,state:'OPEN'},{repo:'O/R',state:'OPEN'},{repo,state:'MERGED'},{repo:'x/y',state:'OPEN'}];
const issue=(n,status='ready')=>({url:`https://github.com/o/r/issues/${n}`,status});

test('free slots are the limit minus open PRs, and skips name the reason', () => {
  assert.equal(freeSlots(p,prs),1);
  assert.equal(freeSlots({...p,contributionLimit:2},prs),0);
  assert.equal(topUpSkip({...p,contributionLimit:2},prs),'No free slots');
  assert.equal(topUpSkip({...p,repairOnly:true},prs),'Repair-only project');
  assert.equal(topUpSkip({...p,contributionPaused:true},prs),'Contributions paused');
  assert.equal(topUpSkip(p,prs),'');
});

test('only available issues are picked, in triage order, up to the free slots', () => {
  const list={issues:[issue(1,'blocked'),issue(2),issue(3),issue(4)]};
  assert.deepEqual(pickIssues(list,2).map(i=>i.url.split('/').pop()),['2','3']);
  assert.deepEqual(pickIssues(list,0),[]);
  assert.deepEqual(pickIssues(null,2),[]);
});

test('top up triages each project, launches one run per picked issue and reports the result', async () => {
  const batch={status:'running',projects:[{projectId:'a',status:'queued'},{projectId:'b',status:'queued'},{projectId:'c',status:'skipped',reason:'No free slots'}]};
  const started=[],done=r=>Object.assign(r,{finishedAt:'t'});
  await executeTopUp(batch,{
    free:item=>({a:2,b:1})[item.projectId],
    triage:async item=>done({id:'t-'+item.projectId,status:'completed',issueShortlist:{issues:item.projectId==='a'?[issue(5),issue(6),issue(7)]:[issue(8,'blocked')]}}),
    launch:async(item,url)=>{started.push(url.split('/').pop());return done({id:'l-'+url.split('/').pop(),status:'completed'});},
    wait:async()=>{},waitSlot:async()=>{},save:()=>{},stopping:()=>false});
  assert.deepEqual(started,['5','6']);
  assert.equal(batch.projects[0].status,'completed');
  assert.match(batch.projects[0].reason,/Launched #5, #6/);
  assert.equal(batch.projects[1].status,'completed');
  assert.match(batch.projects[1].reason,/no available issues/);
  assert.equal(batch.projects[2].status,'skipped');
  assert.equal(batch.status,'completed');
});
