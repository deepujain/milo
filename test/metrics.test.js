import test from 'node:test';
import assert from 'node:assert/strict';
import {agentRound,prMetrics,factoryMetrics,revertedFrom} from '../lib/metrics.js';

const now=Date.parse('2026-11-03T12:00:00Z'),at=h=>new Date(now-h*36e5).toISOString();
const pr={id:'p1',number:7,repo:'Org/Repo',title:'Fix it',state:'MERGED',url:'u'};
const runs=[
 {id:'a',prIds:['p1'],startedAt:at(30),agentStartedAt:at(30),finishedAt:at(20),status:'completed',goal:{end:{kind:'stuck'},rounds:[{round:1,at:at(29),signature:'cli-tests'},{round:2,at:at(25),signature:'rerun failed jobs on abc'}]}},
 {id:'b',prIds:['p1'],startedAt:at(19),agentStartedAt:at(19),finishedAt:at(10),status:'completed',goal:{end:{kind:'rfr'},rounds:[{round:1,at:at(18),signature:'coderabbitai[bot]:review'},{round:2,at:at(15),signature:'dispatch E2E on abc'}]}},
 {id:'c',prIds:['p1'],startedAt:at(9),agentStartedAt:at(9),finishedAt:at(8),status:'completed',goal:{end:{kind:'merged'},rounds:[{round:1,at:at(8.5),signature:'merge conflict with main'}]}},
 {id:'d',prIds:['p1'],startedAt:at(40),status:'failed'}
];

test('agent rounds leave out the reruns and dispatches Warp Speed does itself',()=>{
 assert.equal(agentRound({signature:'rerun failed jobs on x'}),false);
 assert.equal(agentRound({signature:'dispatch E2E on x'}),false);
 assert.equal(agentRound({signature:'local review of x'}),true);
});

test('a PR is measured from its first agent run to the run that reached ready for review',()=>{
 const m=prMetrics(pr,runs);
 assert.equal(m.hoursToRfr,20);
 assert.equal(m.roundsToRfr,2);
 assert.equal(m.agentRounds,3);
 assert.equal(m.warpspeedSteps,2);
 assert.equal(m.touches,3,'a run whose agent never started is not a touch');
 assert.deepEqual(m.ends,{stuck:1,rfr:1,merged:1});
 assert.equal(prMetrics({...pr,id:'none'},runs),null);
});

test('factory totals, weeks, reverts and spend over a window and a repository',()=>{
 const other={...pr,id:'p2',number:8,repo:'Org/Other'};
 const m=factoryMetrics({prs:[pr,other],runs:[...runs,{...runs[1],id:'e',prIds:['p2']}],repos:['org/repo'],days:7,now,reverted:new Set(['org/repo#7']),spend:new Map([['p1',{usd:3.5,unmeasured:0}]])});
 assert.equal(m.totals.prs,1);
 assert.equal(m.totals.merged,1);
 assert.equal(m.totals.revertRate,100);
 assert.equal(m.totals.usd,3.5);
 assert.equal(m.prs[0].reverted,true);
 assert.equal(m.weeks.length,1);
 assert.equal(m.weeks[0].ready,1);
 assert.equal(factoryMetrics({prs:[pr],runs,days:1,now}).totals.prs,0,'a PR first worked on before the window is left out');
 assert.equal(factoryMetrics({prs:[pr],runs,days:1,now:Date.parse(at(31))}).totals.prs,0,'a PR first worked on after the window ends is left out, so an earlier now measures the period before');
 assert.deepEqual(m.totals.kinds,{ci:1,review:1,conflict:1},'agent rounds by what started them; reruns and dispatches are not agent rounds');
 assert.deepEqual(m.weeks[0].kinds,m.totals.kinds);
});

test('a merged revert names the reverted PR by its title or number',()=>{
 const prs=[pr,{...pr,id:'p3',number:9,title:'Other'},{...pr,id:'p4',number:10,state:'OPEN'}];
 const items=[{title:'Revert "Fix it"',body:'',repository_url:'https://api.github.com/repos/org/repo'},
  {title:'revert: bad change',body:'Reverts Org/Repo#9',repository_url:'https://api.github.com/repos/Org/Repo'},
  {title:'Revert "Something"',body:'Reverts Org/Repo#10',repository_url:'https://api.github.com/repos/Org/Repo'},
  {title:'Revert "Fix it"',body:'',repository_url:'https://api.github.com/repos/Org/Elsewhere'}];
 assert.deepEqual([...revertedFrom(items,prs)].sort(),['org/repo#7','org/repo#9']);
});
