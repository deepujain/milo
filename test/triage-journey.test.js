import {test} from 'node:test';import assert from 'node:assert/strict';
import {triageFrames,triageLanes,triageReason,TJ_STATIONS,TJ_RULED} from '../public/review-journey.js';

const issue=(number,status,reason='')=>({number,url:`https://github.com/o/r/issues/${number}`,title:`Issue ${number}`,status,reason});
const run={status:'completed',issueTask:'discover',issueShortlist:{summary:'50 open issues listed; 0 skipped as assigned; 4 screened, 46 not reached; 1 ready.',issues:[
 issue(1,'blocked','Claimed by @a with an active open PR #749.'),
 issue(2,'blocked','Active open PR #725 covers this; competing work.'),
 issue(3,'needs-assessment','Needs a look on current main.'),
 issue(4,'ready'),
]}};

test('triage reasons sort into one category each, claims before competing PRs',()=>{
 assert.equal(triageReason('Claimed by @a with an active open PR #749.'),'claimed');
 assert.equal(triageReason('Active open PR #725 covers this; competing work.'),'overlap');
 assert.equal(triageReason('Needs maintainer agreement on the design.'),'decision');
 assert.equal(triageReason('Already fixed on main by #700.'),'fixed');
 assert.equal(triageReason('No details: the issue has no description.'),'blank');
 assert.equal(triageReason('Something else entirely.'),'other');
});

test('ruled-out lanes count the blocked issues by reason',()=>{
 const lanes=triageLanes(run.issueShortlist.issues);
 assert.deepEqual(lanes.map(l=>[l.label,l.word]),[['Claimed','1 issue'],['Competing PR','1 issue']]);
 assert.ok(lanes.every(l=>l.gate&&l.state==='warn'));
 assert.match(lanes[0].reason,/#1 Issue 1/);
});

test('a finished triage walks every station it reached and ends by handing issues to Research',()=>{
 const f=triageFrames(run);
 assert.deepEqual(f.map(x=>x[0]),[0,1,TJ_RULED,TJ_STATIONS.length-1]);
 assert.equal(f[0][1],'50 open issues listed');
 assert.equal(f[1][3],'4 of 50');
 assert.match(f[1][2],/46 not reached/);
 assert.equal(f.at(-1)[1],'2 handed to Research');assert.equal(f.at(-1)[3],'1 ready · 1 to research');assert.equal(f.at(-1)[4],'emerald');
});

test('no candidates says what to do next, and a running triage shows where it is',()=>{
 const none=triageFrames({...run,issueShortlist:{...run.issueShortlist,issues:run.issueShortlist.issues.filter(i=>i.status!=='ready')}});
 assert.equal(none.at(-1)[3],'1 to research');assert.match(none.at(-1)[2],/Research first: #3/);
 const live=triageFrames({status:'running',progress:[{kind:'message',text:'Checking #12'}]});
 assert.equal(live.at(-1)[1],'Screening…');assert.equal(live.at(-1)[2],'Checking #12');
});

test('the ruled-out caption breaks the count down by reason',()=>{
 assert.equal(triageFrames(run)[2][2],'Claimed: 1 · Competing PR: 1');
});
