import test from 'node:test';
import assert from 'node:assert/strict';
import {unanswered,humanReplies,QUIET_DAYS} from '../public/pr-status.js';

const now=Date.parse('2026-10-11T12:00:00Z'),ago=d=>new Date(now-d*864e5).toISOString();
const pr=(extra={})=>({state:'OPEN',author:{login:'me'},createdAt:ago(60),comments:[],reviews:[],...extra});
const said=(login,days)=>({author:{login},createdAt:ago(days)});
const reviewed=(login,days)=>({author:{login},submittedAt:ago(days)});

test('a PR is quiet once it is 30 days old with nothing from anyone else in the last 30 days',()=>{
  assert.equal(QUIET_DAYS,30);
  assert.equal(unanswered(pr(),now),true);
  assert.equal(unanswered(pr({createdAt:ago(10)}),now),false,'too new to call quiet');
  assert.equal(unanswered(pr({comments:[said('me',2),said('Maintainer',45)],reviews:[reviewed('coderabbitai',59)]}),now),true,'only your own activity is recent');
  assert.equal(unanswered(pr({comments:[said('Maintainer',5)]}),now),false,'a person in the last 30 days');
  assert.equal(unanswered(pr({reviews:[reviewed('coderabbitai',3)]}),now),false,'a bot review in the last 30 days counts too');
  assert.equal(unanswered(pr({comments:[{author:{login:'x'}}]}),now),false,'undated activity is treated as recent');
  assert.equal(unanswered(pr({comments:[said('ME',1)]}),now),true,'the author is matched without case');
  assert.equal(unanswered(pr({reviewDecision:'APPROVED'}),now),false);
  assert.equal(unanswered(pr({state:'CLOSED'}),now),false);
  assert.equal(unanswered({state:'OPEN',author:{login:'me'},createdAt:ago(60)},now),false,'unknown until comments and reviews are loaded');
});

test('without an opening date the earliest comment or review stands in, and with none it is never quiet',()=>{
  assert.equal(unanswered(pr({createdAt:undefined,comments:[said('copy-pr-bot',50)]}),now),true);
  assert.equal(unanswered(pr({createdAt:undefined,comments:[said('me',12)]}),now),false);
  assert.equal(unanswered(pr({createdAt:undefined}),now),false);
});

test('human replies leave out the author and bots',()=>{
  assert.deepEqual(humanReplies(pr({comments:[said('a',1),said('dependabot',1),said('hadoop-yetus',1),said('svcnvidia-nemo-ci',1),said('me',1)]})).map(x=>x.author.login),['a']);
});

test('the effort line states only what GitHub reports',async()=>{
  const {effortSummary}=await import('../public/pr-status.js');
  const full=pr({createdAt:'2026-03-12T04:00:00Z',comments:[{author:{login:'me'},body:'Rebased on master.',createdAt:ago(40)},{author:{login:'me'},body:'Rebased again.',createdAt:ago(35)},{author:{login:'me'},body:'Ready for review.',createdAt:ago(31)}],recentCommits:{total:2},additions:11,deletions:1,changedFiles:3,closingIssuesReferences:[{number:9}]});
  assert.equal(effortSummary(full),'Effort: open since Mar 12, 2026, rebased 2 times, 3 updates posted, 2 commits, +11 −1 across 3 files, fixes #9.');
  assert.equal(effortSummary(pr({createdAt:undefined,comments:[said('bot-x',50)]})),`Effort: active since ${new Date(ago(50)).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'})}.`,'without an opening date it says active since, not open since');
  assert.equal(effortSummary({state:'OPEN',author:{login:'me'}}),'','nothing known, nothing said');
});
