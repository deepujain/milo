import {test} from 'node:test';import assert from 'node:assert/strict';
import {triageFrames,triageLanes,triageReason,triageReasonLabel,TJ_STATIONS,TJ_RULED} from '../public/review-journey.js';
import {readFile as readSource} from 'node:fs/promises';
import {parseShortlist} from '../lib/issue-shortlist.js';
import {commandPrompt,maintainerDirection} from '../lib/commands.js';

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

test('a finished triage walks every station it reached and ends with its shortlist',()=>{
 const f=triageFrames(run);
 assert.deepEqual(f.map(x=>x[0]),[0,1,TJ_RULED,TJ_STATIONS.length-1]);
 assert.equal(f[0][1],'50 open issues listed');
 assert.equal(f[1][3],'4 of 50');
 assert.match(f[1][2],/46 not reached/);
 assert.equal(f.at(-1)[1],'2 shortlisted');assert.equal(f.at(-1)[3],'1 ready · 1 to research');assert.equal(f.at(-1)[4],'emerald');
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

test('the triage table groups issues the way the journey counts them, and says why each was ruled out',async()=>{
 assert.equal(triageReasonLabel('Assigned to someone else.'),'Claimed');
 assert.equal(triageReasonLabel('Needs maintainer decision on the design.'),'Needs a decision');
 assert.equal(triageReasonLabel('Waiting on Fabric v0.5.0.'),'Other');
 assert.equal(triageReasonLabel('Upstream NVIDIA/NeMo-Fabric#430 remains open.'),'Waiting upstream');
 assert.equal(triageReasonLabel('The rehearsals depend on interfaces removed by merged #13369.'),'Waiting upstream');
 assert.equal(triageReasonLabel('Implementation is already substantially delivered by merged v1 PR #13369.'),'Already fixed');
 assert.equal(triageReasonLabel('The docs require coordinating the publisher first.'),'Other');
 assert.equal(triageReasonLabel('Current docs requires coordinating main first.'),'Needs a decision');
 const app=await readSource(new URL('../public/app.js',import.meta.url),'utf8');
 assert.match(app,/\['Shortlisted',handed\],\['Ruled out',own\.filter\(i=>i\.status==='blocked'\)\]/);
 assert.match(app,/`Ruled out · \$\{triageReasonLabel\(i\.reason\)\}`/);
 assert.match(app,/'needs-assessment':\['To research','amber'\]/);
 assert.match(app,/handed=discover&&i\.status!=='blocked'&&handedOff/,'a ruled-out issue says why, even when a PR mentions it');
 assert.match(app,/linked\.state==='MERGED'\?'merged':'in Live'/);
});

test('triage reports all seven gates per issue, and a failed gate rules the issue out',()=>{
 const all=v=>({ownership:v,competing:v,accepted:v,design:v,fixed:v,test:v,fits:v});
 const out=(issues)=>'```pulsar-issues\n'+JSON.stringify({error:null,summary:'s',issues})+'\n```';
 const I=(n,status,gates)=>({url:`https://github.com/o/r/issues/${n}`,title:'t',status,reason:'r',gates});
 const r=parseShortlist(out([I(1,'needs-assessment',{...all('pass'),design:'fail'}),I(2,'ready',{...all('pass'),fixed:'unsure'}),I(3,'ready',all('pass')),I(4,'ready',{ownership:'pass'}),I(5,'blocked',undefined),I(6,'ready',{...all('pass'),fits:'maybe'})]),'o/r');
 assert.deepEqual(r.issues.map(i=>i.status),['blocked','needs-assessment','ready','needs-assessment','blocked','needs-assessment']);
 assert.equal(r.issues[0].gates.design,'fail');assert.equal(r.issues[4].gates,undefined);assert.equal(r.issues[5].gates.fits,undefined,'an unknown result is dropped');
 const spec={issueTask:'discover',scope:[{repo:'o/r'}],issueUrls:[],prs:[],excluded:[]};
 const prompt=commandPrompt(spec,'/root');
 assert.match(prompt,/"gates":\{"ownership":"pass\|fail\|unsure"/);
 assert.match(prompt,/fails gate 3 or 4 and is blocked, never needs-assessment/);
 assert.doesNotMatch(maintainerDirection(spec,'me','maintain'),/blocked or needs-assessment/);
});

test('the triage table shows each issue\'s gate checks in the fourth column',async()=>{
 const app=await readSource(new URL('../public/app.js',import.meta.url),'utf8');
 assert.match(app,/<th>Title<\/th>\$\{discover\?'<th>Checks<\/th>':''\}<th>Status<\/th>/);
 assert.match(app,/Not recorded/);
});
