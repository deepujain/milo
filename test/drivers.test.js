// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {driverFenced,runsOn,unreadRunsOn,checkedIn,checkIn,assign,applyRunsOn,placeName,mergeAssignments,DRIVERS_FILE,DRIVER_FRESH_MS} from '../lib/drivers.js';
import {watchReport} from '../public/pr-status.js';

const now=Date.parse('2026-12-09T03:00:00Z'),ago=m=>new Date(now-m*60000).toISOString(),iso=t=>new Date(t).toISOString();
const v1={driver:'cloud',tester:'local',at:ago(10),by:'cloud'};
// A gist the fake GitHub CLI reads and writes; each call waits a tick, so two check-ins at once interleave.
const fakeGist=(record={})=>{
 const g={content:JSON.stringify(record),calls:[]};
 g.gh=async args=>{g.calls.push(args);await new Promise(r=>setImmediate(r));
  if(args[1]==='-X'){if(g.fail)throw new Error('HTTP 404');g.content=args.at(-1).split('=').slice(1).join('=');return '{}';}
  if(g.fail)throw new Error('HTTP 404');
  return args[1]==='gists?per_page=100'?JSON.stringify([{id:'g1',files:{[DRIVERS_FILE]:{}}}]):JSON.stringify({files:{[DRIVERS_FILE]:{content:g.content}}});};
 g.record=()=>JSON.parse(g.content);return g;
};

test('the cloud names itself cloud and every other machine names itself local',()=>{
 assert.equal(placeName({provider:'perplexity',platform:'linux'}),'cloud');
 assert.equal(placeName({provider:'cursor',platform:'darwin'}),'local');
 assert.equal(placeName({provider:'perplexity',platform:'darwin'}),'local');
 assert.equal(placeName({provider:'perplexity',platform:'linux',place:'cloud-classic'}),'cloud-classic','a second cloud takes its own name');
 assert.equal(placeName({provider:'perplexity',platform:'linux',place:'Somewhere'}),'cloud','a name that is not a place is ignored');
});

test('an unassigned project goes to the first claim, and a machine silent for 30 minutes gives it up',()=>{
 const record={machines:{cloud:{place:'cloud',at:ago(4),projects:{v1:ago(60)}},old:{place:'local',at:ago(45),projects:{main:ago(90)}}}};
 assert.deepEqual(runsOn(record,'mac',now,'local'),{v1:'cloud'});
 const {record:next,runsOn:away}=checkedIn(record,'mac',{place:'local',active:['v1','main'],now});
 assert.deepEqual(away,{v1:'cloud'});
 assert.deepEqual(next.machines.mac.projects,{main:iso(now)},'local claims only what nobody else runs');
 assert.deepEqual(checkedIn(next,'cloud',{place:'cloud',active:['v1','main'],now:now+60000}).record.machines.cloud.projects,{v1:ago(60)},'an earlier claim keeps its time');
});

test('Monitor Only refreshes assignments and edits just one project without claiming work',async()=>{
 const original={machines:{other:{place:'cloud',at:ago(1),projects:{v1:ago(10)}}},assignments:{v1}};
 const g=fakeGist(original);
 const options={place:'local',active:['main','v1'],now,monitorOnly:true,assignments:{cached:{driver:'local',at:ago(2)}}};
 const before=await checkIn(g.gh,'mac',options);
 assert.deepEqual(before.runsOn,{v1:'cloud'});
 assert.ok(g.calls.every(a=>a[1]!=='-X'));
 const after=await assign(g.gh,'mac',options,{project:'main',driver:'cloud-b',tester:'local',by:'local'});
 assert.deepEqual(after.runsOn,{v1:'cloud',main:'cloud-b'});
 assert.deepEqual(g.record(),{...original,assignments:{v1,main:{driver:'cloud-b',tester:'local',by:'local',at:iso(now)}}});
});

test('Monitor Only creates private settings on explicit save only and rejects a public file',async()=>{
 const options={place:'local',active:['main'],monitorOnly:true,now};
 const choice={project:'main',driver:'cloud',tester:'cloud',by:'local'};
 let content,listed=false,writes=0;
 const gh=async args=>{
  if(args[1]==='-X'){
   assert.deepEqual(args.slice(0,4),['api','-X','POST','gists']);
   assert.ok(args.includes('public=false'));
   content=args.at(-1).split('=').slice(1).join('=');listed=true;writes++;return '{}';
  }
  if(args[1].includes('?'))return JSON.stringify(listed?[{id:'g1',public:false,files:{[DRIVERS_FILE]:{}}}]:[]);
  return JSON.stringify({files:{[DRIVERS_FILE]:{content}}});
 };
 await checkIn(gh,'mac',options);
 assert.equal(writes,0);
 assert.equal((await assign(gh,'mac',options,choice)).assignments.main.driver,'cloud');
 assert.equal(writes,1);
 const publicGh=async args=>args[1].includes('?')?JSON.stringify([{id:'g1',public:true,files:{[DRIVERS_FILE]:{}}}]):assert.fail('unexpected call');
 await assert.rejects(assign(publicGh,'mac',options,choice),/private/);
});

test('local with an assigned project resumed and the cloud checking in only watches it and tests it',()=>{
 const record={machines:{cloud:{place:'cloud',at:ago(2),projects:{v1:ago(60)},handsOff:true}},assignments:{v1}};
 const mac=checkedIn(record,'mac',{place:'local',active:['v1','main'],now});
 assert.deepEqual(mac.runsOn,{v1:'cloud'});
 assert.deepEqual(mac.record.machines.mac.projects,{main:iso(now)},'local never claims v1');
 assert.deepEqual(mac.tests,['v1']);
});

test('local still runs nothing on an assigned project when the cloud has been silent for 2 hours',()=>{
 const record={machines:{cloud:{place:'cloud',at:ago(120),projects:{v1:ago(600)},handsOff:true}},assignments:{v1}};
 const mac=checkedIn(record,'mac',{place:'local',active:['v1'],now});
 assert.deepEqual([mac.runsOn,mac.record.machines.mac.projects,mac.tests],[{v1:'cloud'},{},['v1']]);
 assert.deepEqual(mac.offline,{v1:ago(120)},'it shows the cloud offline since its last check-in');
 assert.deepEqual(checkedIn({machines:{},assignments:{v1}},'mac',{place:'local',active:['v1'],now}).offline,{v1:''});
});

test('a gist that cannot be read fails the check-in, and the last known assignment keeps holding',async()=>{
 const g=fakeGist();g.fail=true;
 await assert.rejects(checkIn(g.gh,'mac',{place:'local',active:['v1'],now}),/404/);
 assert.deepEqual(unreadRunsOn({},['v1','main'],'local'),{v1:'unknown',main:'unknown'},'with no cache nothing runs here');
 assert.deepEqual(unreadRunsOn({assignments:{v1},runsOn:{}},['v1','main'],'local'),{v1:'cloud'},'a cached assignment still holds');
 const fresh=fakeGist({machines:{}});
 const out=await checkIn(fresh.gh,'mac',{place:'local',active:['v1'],assignments:{v1},now});
 assert.deepEqual(out.runsOn,{v1:'cloud'},'a gist that lost the assignment does not undo the cached one');
 assert.deepEqual(fresh.record().assignments,{v1},'and the check-in writes it back');
});

test('local tests an assigned project while paused there, and with Tests here off the cloud reports no tester',()=>{
 let record={assignments:{v1}};
 record=checkedIn(record,'cloud',{place:'cloud',active:['v1'],handsOff:true,now}).record;
 const on=checkedIn(record,'mac',{place:'local',active:[],now:now+1000});
 assert.deepEqual(on.tests,['v1'],'paused on local, it still tests v1');
 assert.deepEqual(checkedIn(on.record,'cloud',{place:'cloud',active:['v1'],handsOff:true,now:now+2000}).testedBy,{v1:'local'});
 const off=checkedIn(record,'mac',{place:'local',active:['v1'],testing:{v1:false},now:now+1000});
 assert.deepEqual(off.tests,[]);
 const cloud=checkedIn(off.record,'cloud',{place:'cloud',active:['v1'],handsOff:true,now:now+2000});
 assert.deepEqual([cloud.testedBy,cloud.noTester],[{},{v1:'No tester available: Tests here is off on local.'}]);
 assert.match(checkedIn(on.record,'cloud',{place:'cloud',active:['v1'],handsOff:true,now:now+1000+DRIVER_FRESH_MS}).noTester.v1,/local is offline since/);
});

test('two clouds with their own names each run only the project assigned to them',()=>{
 const record={machines:{a:{place:'cloud',at:ago(1),projects:{v1:ago(60)}}},assignments:{v1,main:{driver:'cloud-classic',tester:'local',at:ago(5),by:'cloud-classic'}}};
 const b=checkedIn(record,'b',{place:'cloud-classic',active:['v1','main'],handsOff:true,now});
 assert.deepEqual([b.runsOn,Object.keys(b.record.machines.b.projects)],[{v1:'cloud'},['main']]);
 const a=checkedIn(b.record,'a',{place:'cloud',active:['v1','main'],handsOff:true,now});
 assert.deepEqual([a.runsOn,Object.keys(a.record.machines.a.projects)],[{main:'cloud-classic'},['v1']]);
 assert.deepEqual(checkedIn(a.record,'mac',{place:'local',active:[],now}).tests,['main','v1'],'local tests for both clouds');
});

test('two machines checking in at once keep both entries and the assignments',async()=>{
 const g=fakeGist({});
 await Promise.all([assign(g.gh,'cloud',{place:'cloud',active:['v1'],handsOff:true,now},{project:'v1',driver:'cloud',tester:'local',by:'cloud'}),
  checkIn(g.gh,'mac',{place:'local',active:['main'],now})]);
 const r=g.record();
 assert.deepEqual(Object.keys(r.machines).sort(),['cloud','mac']);
 assert.equal(r.assignments.v1.driver,'cloud');
 assert.ok(g.calls.filter(a=>a[2]==='PATCH').length>=3,'the machine that lost its write retried once');
});

test('the newest assignment wins, so a stale copy never undoes a later choice',()=>{
 const older={driver:'local',at:ago(30)},newer={driver:'cloud',at:ago(5)};
 assert.deepEqual(mergeAssignments({v1:newer},{v1:older}),{v1:newer});
 assert.deepEqual(mergeAssignments({v1:older},{v1:newer}),{v1:newer});
});

test('the PRs of a project run at another place are watched, naming it, until it comes back',()=>{
 const prs=[{id:'a',p:'v1'},{id:'b',p:'main'},{id:'c',p:'main',watch:{since:'x'}},{id:'d',p:'v1',watch:{since:'y',elsewhere:'Perplexity Cloud'}}],of=pr=>({id:pr.p});
 assert.equal(applyRunsOn(prs,of,{v1:'cloud'},'t'),true);
 assert.deepEqual(prs.map(p=>p.watch||null),[{since:'t',runsOn:'cloud'},null,{since:'x'},{since:'y',runsOn:'cloud'}]);
 assert.equal(applyRunsOn(prs,of,{v1:'cloud'},'t'),false);
 assert.match(watchReport({...prs[0],state:'OPEN',headRefOid:'h',statusCheckRollup:[]}).detail,/Runs on cloud\. Milo there runs its agents/);
 applyRunsOn(prs,of,{});
 assert.deepEqual(prs.map(p=>p.watch||null),[null,null,{since:'x'},null],'a watch you set yourself stays');
});

test('an open PR into a branch no onboarded project tracks is only watched, until a project tracks it',()=>{
 const prs=[{id:'a',base:'v1',state:'OPEN'},{id:'b',base:'v0',state:'OPEN'},{id:'c',base:'main',state:'MERGED'}],of=()=>({id:'classic'});
 let lines=['v0'];const on=pr=>lines.includes(pr.base);
 assert.equal(applyRunsOn(prs,of,{},'t',on),true);
 assert.deepEqual(prs.map(p=>p.watch||null),[{since:'t',offLine:true},null,null]);
 assert.equal(applyRunsOn(prs,of,{},'t',on),false);
 lines=['v0','v1'];applyRunsOn(prs,of,{},'t',on);
 assert.deepEqual(prs.map(p=>p.watch||null),[null,null,null]);
});

test('a machine records only the projects it has onboarded and watches, so other machines never seem to watch them',()=>{
 const record={machines:{cloud:{place:'cloud',at:ago(2),projects:{v1:ago(60)},handsOff:true},other:{place:'cloud-x',at:ago(3),projects:{x:ago(60)},handsOff:true}},assignments:{v1}};
 const mac=checkedIn(record,'mac',{place:'local',active:['v1'],testing:{v1:false},now});
 assert.deepEqual(mac.watches,['v1']);assert.deepEqual(mac.record.machines.mac.watches,['v1']);
 assert.equal(mac.record.machines.other.watches,undefined,'a machine that never onboarded v1 does not watch it');
 assert.equal(checkedIn(record,'mac',{place:'local',active:['v1'],now}).record.machines.mac.watches,undefined,'a tester tests, it does not only watch');
});

test('an incomplete gist list, file or verification read retries only the read',async()=>{
 for(const fault of ['list','file','verify']){
  const g=fakeGist({assignments:{v1}});let failed=false,writes=0;
  const gh=async args=>{
   if(args[1]==='-X')writes++;
   else if(!failed&&(args[1].includes('?')?'list':writes?'verify':'file')===fault){
    failed=true;return fault==='file'?JSON.stringify({files:{[DRIVERS_FILE]:{content:'{"machines":'}}}):'';
   }
   return g.gh(args);
  };
  const out=await checkIn(gh,'mac',{place:'local',active:['main','v1'],now});
  assert.ok(failed);assert.equal(writes,1);assert.deepEqual(out.runsOn,{v1:'cloud'});
  assert.deepEqual(g.record().assignments,{v1});
 }
});

test('invalid assignment reads never erase the record or claim remote work',async()=>{
 for(const file of [undefined,{content:''},{content:'{'},{content:'[]'},{content:'{"assignments":[]}'},{content:'{}',truncated:true}]){
  const g=fakeGist({assignments:{v1}});let reads=0;
  const gh=async args=>{
   if(args[1]==='gists/g1'){reads++;return JSON.stringify({files:{[DRIVERS_FILE]:file}});}
   return g.gh(args);
  };
  await assert.rejects(checkIn(gh,'mac',{place:'local',active:['v1'],now}),/project assignments/i);
  assert.equal(reads,2);assert.equal(g.calls.filter(a=>a[1]==='-X').length,0);
 }
});

test('unconfirmed check-ins never report success or repeat a create',async()=>{
 for(const existing of [true,false]){
  let writes=0;
  const gh=async args=>{
   if(args[1]==='-X'){writes++;return '{}';}
   if(args[1].includes('?'))return JSON.stringify(existing?[{id:'g1',files:{[DRIVERS_FILE]:{}}}]:[]);
   return JSON.stringify({files:{[DRIVERS_FILE]:{content:'{}'}}});
  };
  await assert.rejects(checkIn(gh,'mac',{place:'local',active:['main'],now}),/confirm/i);
  assert.equal(writes,existing?2:1);
 }
});

test('a gist written under a former name keeps its assignments and is renamed on the next check-in',async()=>{
 const old='starfighter-drivers.json';
 const g={files:{[old]:{content:JSON.stringify({assignments:{v1}})}},writes:[]};
 const gh=async args=>{
  if(args[1]==='-X'){g.writes.push(args);const fields=Object.fromEntries(args.filter((_,i)=>args[i-1]==='-f').map(f=>{const at=f.indexOf('=');return [f.slice(0,at),f.slice(at+1)];}));
   const name=fields[`files[${old}][filename]`]||DRIVERS_FILE,content=fields[`files[${old}][content]`]??fields[`files[${DRIVERS_FILE}][content]`];g.files={[name]:{content}};return '{}';}
  return args[1]==='gists?per_page=100'?JSON.stringify([{id:'g1',files:Object.fromEntries(Object.keys(g.files).map(k=>[k,{}]))}]):JSON.stringify({files:g.files});
 };
 const result=await checkIn(gh,'cloud',{place:'cloud',active:['v1'],now});
 assert.deepEqual(result.runsOn,{},'the former assignment still names this cloud');
 assert.ok(g.writes.length>=1&&!g.writes.some(a=>a.includes('POST')),'the existing gist is updated, never a new one');
 assert.deepEqual(Object.keys(g.files),[DRIVERS_FILE],'the file now carries the current name');
 assert.deepEqual(JSON.parse(g.files[DRIVERS_FILE].content).assignments,{v1});
});

test('a hands-off driver assigned as its own tester tests its project instead of reporting itself offline',()=>{
 const record={machines:{},assignments:{v0:{driver:'cloud-a',tester:'cloud-a',at:ago(1),by:'cloud-a'}}};
 const out=checkedIn(record,'me',{place:'cloud-a',active:['v0'],handsOff:true,now});
 assert.deepEqual(out.noTester,{},'no "offline" reason about this very machine');
 assert.deepEqual(out.tests,['v0']);
 const off=checkedIn(record,'me',{place:'cloud-a',active:['v0'],handsOff:true,testing:{v0:false},now});
 assert.match(off.noTester.v0,/No tester available/,'with Tests here off it still says why nobody tests');
});

const primary={place:'cloud',active:['v1'],recoverable:['v1'],now:now-45*60000};
const backup={place:'local',active:['v1'],recoverable:['v1'],capacity:{free:1,total:4},now};
const recoverableAssignment={...v1,at:ago(60),standby:'local'};
const fencedState=(out,machineId,place)=>({assignments:out.assignments,machineId,drivers:{place,machines:out.machines}});
async function recoveryFixture(){
 const g=fakeGist({assignments:{v1:recoverableAssignment}});
 const first=await checkIn(g.gh,'owner',primary);
 const owner=await checkIn(g.gh,'owner',{...primary,now:primary.now+5*60000});
 return {g,first,owner};
}

test('standby takes ownership only after the primary lease expires and the safety interval passes',async()=>{
 const {g,first,owner}=await recoveryFixture();
 const old=fencedState(owner,'owner','cloud');
 assert.equal(driverFenced(fencedState(first,'owner','cloud'),'v1',primary.now),true);
 assert.equal(driverFenced(old,'v1',primary.now+6*60000),false);
 assert.equal(driverFenced(old,'v1',now),true);
 assert.equal((await checkIn(g.gh,'mac',{...backup,now:now-6*60000})).runsOn.v1,'cloud');
 const out=await checkIn(g.gh,'mac',backup);
 const next={driver:'local',by:'local',recoveredFrom:'cloud',tester:'local',at:iso(now),machine:'mac'};
 assert.deepEqual(g.record().assignments.v1,next);
 assert.deepEqual(out.assignments.v1,next);
 assert.deepEqual(out.runsOn,{});
 assert.equal(driverFenced(fencedState(out,'mac','local'),'v1',now),false);
 assert.equal(driverFenced(fencedState(out,'copy','local'),'v1',now),true);
 assert.equal(driverFenced(fencedState(out,'mac','local'),'v1',now+DRIVER_FRESH_MS),true);
 assert.equal((await checkIn(g.gh,'owner',{...primary,now:now+3600000,assignments:owner.assignments})).runsOn.v1,'local');
 assert.deepEqual(unreadRunsOn({assignments:{v1:next}},['v1'],'local'),{v1:'unknown'});
 assert.deepEqual(g.record().assignments.v1,next,'a returning owner never reclaims the recovered project');
});

test('unknown, paused, busy and unapproved machines cannot take over',async()=>{
 const {g,owner}=await recoveryFixture();
 const paused=fencedState(owner,'owner','cloud');
 paused.drivers.error={message:'offline'};
 assert.equal(driverFenced(paused,'v1',primary.now+6*60000),true);
 for(const options of [{monitorOnly:true},{active:[]},{recoverable:[]},{capacity:undefined},
  {capacity:{free:2,total:1}},{capacity:{free:0,total:2}},{place:'cloud-another'}]){
  assert.equal((await checkIn(g.gh,'mac',{...backup,...options})).runsOn.v1,'cloud');
 }
 for(const machine of [{place:'cloud',at:ago(50)},{...owner.machines.owner,at:'bad'},
  {...owner.machines.owner,at:ago(2)},{...owner.machines.owner,recoverable:[]},undefined]){
  const missing=fakeGist({assignments:owner.assignments,machines:{owner:machine}});
  assert.equal((await checkIn(missing.gh,'mac',backup)).runsOn.v1,'cloud');
 }
 await assert.rejects(assign(g.gh,'mac',backup,{project:'v1',driver:'local',standby:'local'}),/different standby/);
});

test('ordinary projects publish no recovery telemetry and an explicit reassignment fences the old machine',()=>{
 const options={...backup,place:'local'};
 const {record}=checkedIn({},'mac',options);
 assert.equal(record.machines.mac.capacity,undefined);
 assert.equal(record.machines.mac.recoverable,undefined);
 const state={assignments:{v1:{driver:'cloud',at:iso(now)}},drivers:{place:'local'}};
 assert.equal(driverFenced(state,'v1',now),true);
 state.assignments.v1.driver='local';
 assert.equal(driverFenced(state,'v1',now),false);
});

test('standby honors available capacity and a heartbeat racing with takeover',async()=>{
 const {g}=await recoveryFixture();
 const record=g.record();
 record.assignments.two=record.assignments.v1;
 record.machines.owner.leases.two=record.assignments.v1.at;
 record.machines.owner.recoverable.push('two');
 const options={...backup,active:['v1','two'],recoverable:['two','v1']};
 const limited=fakeGist(record);
 assert.deepEqual((await checkIn(limited.gh,'mac',options)).runsOn,{v1:'cloud'});
 assert.deepEqual(limited.record().machines.mac.capacity,backup.capacity);
 let reads=0;
 const racing=async args=>{
  if(args[1]==='gists/g1'&&++reads===2){
   const fresh=g.record();fresh.machines.owner.at=ago(1);g.content=JSON.stringify(fresh);
  }
  return g.gh(args);
 };
 assert.equal((await checkIn(racing,'mac',backup)).runsOn.v1,'cloud');
 const missing=fakeGist({});
 await assert.rejects(checkIn(missing.gh,'mac',{...backup,assignments:{v1:recoverableAssignment}}),/Refresh/);
 assert.ok(!missing.calls.some(a=>a[1]==='-X'));
});
