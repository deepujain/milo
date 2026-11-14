import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {LANE_DEFAULT,LANE_TRIAGE_MS,laneConfig,laneNext,laneOf,readyToday} from '../lib/lane.js';
import {checkFactory} from '../lib/factory.js';

const read=p=>readFileSync(new URL(`../${p}`,import.meta.url),'utf8');
const now=Date.parse('2026-11-14T15:00:00Z'),since=Date.parse('2026-11-14T00:00:00Z'),ago=ms=>new Date(now-ms).toISOString();
const project={id:'ws',name:'Warp Speed',repo:'me/warpspeed'};
const cfg={...LANE_DEFAULT.own,auto:true};
const triage=(issues,at=ago(36e5))=>({id:'t',scope:['me/warpspeed'],issueTask:'discover',status:'completed',startedAt:at,finishedAt:at,issueShortlist:{issues}});
const base={project,cfg,prs:[],now,since,free:1};

test('a repository is the own lane when the account owns or maintains it',()=>{
 assert.equal(laneOf({repo:'DeepuJain/warpspeed',login:'deepujain'}),'own');
 assert.equal(laneOf({repo:'org/ts-mono',login:'deepujain',role:'maintain'}),'own');
 assert.equal(laneOf({repo:'org/ts-mono',login:'deepujain',role:'admin'}),'own');
 assert.equal(laneOf({repo:'NVIDIA/NemoClaw',login:'deepujain',role:''}),'upstream');
 assert.deepEqual(laneConfig({lane:{own:{auto:true}}}).own,{auto:true,rfrPerDay:20,open:10});
 assert.equal(laneConfig({}).own.auto,false,'auto launch is off until turned on');
});

test('ready today counts each PR once whose Goal reached ready for review since midnight',()=>{
 const runs=[{scope:['me/warpspeed'],prIds:['a'],goal:{end:{kind:'rfr'}},finishedAt:ago(36e5)},{scope:['me/warpspeed'],prIds:['a'],goal:{end:{kind:'rfr'}},finishedAt:ago(2e6)},
  {scope:['me/warpspeed'],prIds:['b'],goal:{end:{kind:'rfr'}},finishedAt:ago(20*36e5)},{scope:['me/warpspeed'],prIds:['c'],goal:{end:{kind:'blocked'}},finishedAt:ago(1e5)},{scope:['o/x'],prIds:['d'],goal:{end:{kind:'rfr'}},finishedAt:ago(1e5)}];
 assert.equal(readyToday(runs,'ME/warpspeed',since),1);
});

test('the own lane launches a ready issue, skips one already taken, closed by a PR or dropped, and triages when none is left',()=>{
 const issues=[{url:'https://github.com/me/warpspeed/issues/1',status:'ready'},{url:'https://github.com/me/warpspeed/issues/2',status:'ready'},{url:'https://github.com/me/warpspeed/issues/3',status:'ready'},{url:'https://github.com/me/warpspeed/issues/4',status:'needs-assessment'},{url:'https://github.com/me/warpspeed/issues/5',status:'ready'}];
 const taken={scope:['me/warpspeed'],issueTask:'implement',status:'completed',issueUrls:[issues[0].url]};
 const prs=[{repo:'me/warpspeed',state:'MERGED',closingIssuesReferences:[{number:2}]}];
 assert.deepEqual(laneNext({...base,prs,runs:[triage(issues),taken],dropped:{[issues[2].url]:{}}}),{launch:issues[4].url});
 assert.deepEqual(laneNext({...base,runs:[triage([issues[3]])]}),{wait:'The last triage found nothing ready; it triages again in two hours'});
 assert.deepEqual(laneNext({...base,runs:[triage([issues[3]],ago(LANE_TRIAGE_MS+1))]}),{triage:true});
 assert.deepEqual(laneNext({...base,runs:[triage(issues,ago(13*36e5))]}),{triage:true},'a shortlist from yesterday is triaged again');
 assert.deepEqual(laneNext({...base,runs:[]}),{triage:true});
});

test('the own lane waits when it is off, paused, busy, full or at the day\'s target',()=>{
 const runs=[triage([{url:'u/1',status:'ready'}])];
 assert.match(laneNext({...base,runs,cfg:{...cfg,auto:false}}).wait,/off/);
 assert.match(laneNext({...base,runs,project:{...project,contributionPaused:true}}).wait,/paused/);
 assert.match(laneNext({...base,runs,project:{...project,repairOnly:true}}).wait,/Repair only/);
 assert.match(laneNext({...base,runs,free:0}).wait,/kept for repairs/);
 assert.match(laneNext({...base,runs:[...runs,{scope:['me/warpspeed'],issueTask:'implement',status:'running'}]}).wait,/running/);
 assert.match(laneNext({...base,runs,prs:Array.from({length:10},()=>({repo:'me/warpspeed',state:'OPEN'}))}).wait,/10 open PRs/);
 assert.match(laneNext({...base,runs:[...runs,...Array.from({length:20},(_,i)=>({scope:['me/warpspeed'],prIds:[`p${i}`],goal:{end:{kind:'rfr'}},finishedAt:ago(1000)}))]}).wait,/20 ready for review today/);
});

test('the factory checks lane settings, and the server ticks the own lane and reports both lanes on Tokenomics',()=>{
 assert.deepEqual(checkFactory(JSON.parse(read('factory/default.json'))),[]);
 assert.deepEqual(checkFactory({version:1,lane:{own:{auto:'yes',open:0,x:1},upstream:{rfrPerDay:9999}}}),['lane.own.x: unknown key','lane.own.auto: true or false','lane.own.open: a whole number from 1 to 100','lane.upstream.rfrPerDay: a whole number from 1 to 500']);
 assert.equal(JSON.parse(read('factory/default.json')).lane.own.auto,true,'on for the repos the account owns or maintains');
 const server=read('server.js'),app=read('public/app.js');
 assert.match(server,/free:maxAgents\(\)-1-processes\.size/);
 assert.match(server,/issueTask:'implement',issueUrls:\[next\.launch\],publish:true,merge:false/);
 assert.match(server,/setInterval\(\(\)=>\{void laneTick\(\)\.catch\(\(\)=>\{\}\);\},LANE_EVERY_MS\)/);
 assert.match(server,/previous:factoryMetrics\(\{\.\.\.args,now:now-days\*864e5\}\)\.totals,lanes\}/);
 assert.match(app,/\$\{qualityCard\}\$\{lanesCard\}<\/div>/);
 assert.match(read('docs/factory.md'),/\| `lane\.own` \|/);
});
