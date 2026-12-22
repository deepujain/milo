// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0
import {BRAND} from './brand.js';

/* Which machine drives each project. Every Milo checks in to one private gist on the signed-in GitHub account,
   naming the projects it drives and the ones it tests. A project you assigned to a place (cloud or local) runs
   only there, unless you explicitly authorized a standby and the owner lease expires. An unassigned project goes to
   the first machine that claims it, until that machine stops checking in for DRIVER_FRESH_MS. A driver that cannot
   install the build tools (cloud) hands its before and after tests to the tester. */
export const DRIVERS_FILE='milo-drivers.json',DRIVER_FRESH_MS=30*60000;
/* The gist file a former name wrote. It is read as the record and renamed on the next write, so a rename keeps every
   machine's assignments instead of starting an empty gist. */
export const FORMER_DRIVERS_FILES=(BRAND.former||[]).map(f=>`${f.slug}-drivers.json`);
const recordFile=files=>[DRIVERS_FILE,...FORMER_DRIVERS_FILES].find(name=>files?.[name]);
/* Places run Milo: cloud (a Perplexity or Devin sandbox) and local (your own machine, such as a MacBook). A second
   one of a kind takes its own name in MILO_PLACE, such as cloud-classic, so two clouds never share assignments. */
export const isPlace=p=>/^(cloud|local)(-[a-z0-9]+)*$/.test(String(p||''));
export const placeLabel=p=>isPlace(p)?p.replace(/-/g,' ').replace(/^./,c=>c.toUpperCase()):'Another machine';
export const placeName=({provider,platform=process.platform,place=process.env.MILO_PLACE}={})=>isPlace(place)?place:provider==='devin'&&platform!=='darwin'?'cloud-devin':provider==='perplexity'&&platform!=='darwin'?'cloud':'local';
const fresh=(m,now)=>now-(Date.parse(m?.at)||0)<DRIVER_FRESH_MS,placeOf=m=>m?.place||'local',time=a=>Date.parse(a?.at)||0;
// The newest assignment of each project wins, so a stale copy never undoes a later choice; driver '' is unassigned.
export function mergeAssignments(...lists){
 const out={};for(const list of lists)for(const [p,a] of Object.entries(list||{}))if(a&&(!out[p]||time(a)>time(out[p])))out[p]=a;
 return out;
}
const assigned=a=>Boolean(a?.driver);
// A standby has one authority: adopt a project from a primary which previously
// acknowledged this exact assignment, after its lease and a safety interval.
// Legacy machines cannot be fenced, so an ordinary heartbeat is insufficient.
export const RECOVERY_AFTER_MS=DRIVER_FRESH_MS+5*60000;
const leased=a=>Boolean(a?.standby||a?.recoveredFrom);
const validCapacity=c=>Number.isSafeInteger(c?.free)&&Number.isSafeInteger(c?.total)&&c.free>=0&&c.total>0&&c.free<=c.total;
const trusted=(m,id,a)=>m&&m.place===a.driver&&m.leases?.[id]===a.at&&time(m)>=time(a)&&time(a)>0;
export function driverFenced(state,id,now=Date.now()){
 const a=state.assignments?.[id];
 if(!leased(a))return Boolean(a?.driver&&state.drivers?.place&&a.driver!==state.drivers.place);
 const {drivers,machineId}=state,m=drivers?.machines?.[machineId];
 return Boolean(drivers?.error||drivers?.place!==a.driver||!trusted(m,id,a)||time(m)>now||
  !fresh(m,now)||m.settling?.includes(id)||a.machine&&a.machine!==machineId||
  Object.entries(drivers.machines).some(([mid,other])=>mid!==machineId&&other.place===a.driver&&fresh(other,now)));
}

function candidates(record,me,{place,active,recoverable,capacity,monitorOnly,assignments,now=Date.now()}){
 if(monitorOnly||!validCapacity(capacity)||!capacity.free||!Array.isArray(recoverable))return [];
 const machines=Object.entries(record.machines||{});
 // Places must be unique. A duplicated place must not elect two writers.
 if(machines.some(([mid,m])=>mid!==me&&m.place===place&&fresh(m,now)))return [];
 return [...new Set(recoverable)].filter(id=>{
  const a=record.assignments?.[id],cached=assignments?.[id];
  if(!active.includes(id)||a?.standby!==place||!isPlace(place)||!isPlace(a.driver)||a.driver===place)return false;
  if(cached&&(time(cached)>time(a)||time(cached)===time(a)&&(cached.driver!==a.driver||cached.standby!==a.standby)))return false;
  const owners=machines.filter(([,m])=>m.place===a.driver);
  if(!owners.length||owners.some(([mid,m])=>mid===me||!time(m)||now-time(m)<RECOVERY_AFTER_MS))return false;
  const newest=owners.sort((a,b)=>time(b[1])-time(a[1]))[0][1];
  return trusted(newest,id,a)&&!newest.settling?.includes(id)&&Array.isArray(newest.recoverable)&&newest.recoverable.includes(id);
 }).slice(0,capacity.free);
}
// Projects assigned to another place: {projectId: place}.
export const assignedAway=(assignments,place)=>Object.fromEntries(Object.entries(assignments||{}).filter(([,a])=>assigned(a)&&a.driver!==place).map(([p,a])=>[p,a.driver]));
// Projects whose agents run at another place: {projectId: place}. An unassigned one is ours only when we claimed it first.
export function runsOn(record,me,now=Date.now(),place=record?.machines?.[me]?.place){
 const machines=record?.machines||{},mine=machines[me]?.projects||{},a=record?.assignments||{},out={};
 for(const [id,m] of Object.entries(machines)){
  if(id===me||!fresh(m,now))continue;
  for(const [p,since] of Object.entries(m.projects||{}))if(!assigned(a[p])&&!(mine[p]&&Date.parse(mine[p])<=Date.parse(since)))out[p]=placeOf(m);
 }
 return {...out,...assignedAway(a,place)};
}
// A failed check-in fails closed: the last known assignments still hold, and with none known every project runs at an
// unknown place, never here.
export function unreadRunsOn({assignments,runsOn},projects,place){
 if(!assignments)return Object.fromEntries(projects.map(p=>[p,'unknown']));
 const away={...runsOn,...assignedAway(assignments,place)};
 for(const [id,a] of Object.entries(assignments))if(leased(a)&&a.driver===place)away[id]='unknown';
 return away;
}
export const handsOffTesting=provider=>provider==='perplexity';
// When the machines at a place last checked in: the newest of them, or '' when none ever did.
export const lastSeen=(record,place)=>Object.values(record?.machines||{}).filter(m=>m.place===place).map(m=>m.at).sort().at(-1)||'';
/* The record with this machine's check-in, and what follows from it. projects: what it drives, each keeping the time it
   was first claimed. tests: what it tests for a driver that hands its tests off: an assigned project naming this place
   as tester with Tests here on, paused or not, or an unassigned one it has running. watches: what it has onboarded that
   runs elsewhere and it does not test. testedBy names who tests ours;
   noTester says why nobody does; offline names the assigned drivers that stopped checking in. */
export function checkedIn(record,me,{place,active,handsOff=false,testing={},assignments:cached,capacity,recoverable=[],now=Date.now()}){
 const assignments=mergeAssignments(record?.assignments,cached),all={...record,assignments};
 const away=runsOn(all,me,now,place),was=record?.machines?.[me]?.projects||{},at=new Date(now).toISOString();
 const prior=record?.machines?.[me],leases={},settling=[];
 for(const [id,a] of Object.entries(assignments)){
  if(!leased(a)||a.driver!==place)continue;
  if(a.machine&&a.machine!==me){away[id]='unknown';continue;}
  leases[id]=a.at;
  // A primary returning after a gap first publishes a fresh heartbeat.
  // On its next check-in it must still own this project before it can write.
  if(a.standby&&(!trusted(prior,id,a)||!fresh(prior,now)))settling.push(id);
 }
 const projects=Object.fromEntries(active.filter(p=>!away[p]).map(p=>[p,was[p]||at]));
 const others=Object.entries(record?.machines||{}).filter(([id,m])=>id!==me&&fresh(m,now));
 const on=p=>testing[p]!==false,tester=p=>assignments[p]?.tester;
 const tests=[...new Set([...Object.keys(assignments).filter(p=>assigned(assignments[p])&&tester(p)===place&&on(p)),
  ...Object.keys(away).filter(p=>!assigned(assignments[p])&&active.includes(p)&&on(p)&&others.some(([,m])=>m.handsOff&&m.projects?.[p]))])].sort();
 const watches=active.filter(p=>away[p]&&!tests.includes(p)).sort(),testedBy={},noTester={};
 if(handsOff)for(const p of Object.keys(projects)){
  // A place assigned as its own tester, with Tests here on, runs the before and after test itself.
  if(tester(p)===place&&on(p))continue;
  const t=others.find(([,m])=>m.tests?.includes(p)&&(!tester(p)||m.place===tester(p)));
  if(t){testedBy[p]=placeOf(t[1]);continue;}
  const who=tester(p),seen=who&&lastSeen(record,who),up=who&&others.some(([,m])=>m.place===who);
  noTester[p]=!who?'No tester available: no machine is assigned to test this project.':up?`No tester available: Tests here is off on ${who}.`:
   seen?`No tester available: ${who} is offline since ${seen}.`:`No tester available: ${who} has not checked in.`;
 }
 const offline=Object.fromEntries(Object.entries(assignedAway(assignments,place)).filter(([,d])=>!others.some(([,m])=>m.place===d)).map(([p,d])=>[p,lastSeen(record,d)]));
 const machines=Object.fromEntries(Object.entries(record?.machines||{}).filter(([id,m])=>id!==me&&now-(Date.parse(m?.at)||0)<7*864e5));
 const allowed=active.filter(id=>leases[id]&&recoverable.includes(id));
 const participating=Object.values(assignments).some(a=>leased(a)&&(a.driver===place||a.standby===place));
 const recovery={...(participating&&validCapacity(capacity)&&{capacity:{free:capacity.free,total:capacity.total}}),
  ...(Object.keys(leases).length&&{leases}),...(settling.length&&{settling}),...(allowed.length&&{recoverable:allowed})};
 const next={machines:{...machines,[me]:{place,at,projects,...recovery,...(handsOff&&{handsOff:true}),...(tests.length&&{tests}),...(watches.length&&{watches})}},assignments};
 return {record:next,runsOn:away,tests,watches,testedBy,noTester,offline,assignments};
}
// Retry only an incomplete read. Transport and permission errors propagate unchanged.
// Never turn an unreadable assignment file into permission to replace it.
const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
async function readResponse(gh,path,decode){
 for(let attempt=0;attempt<2;attempt++){
  const raw=await gh(['api',path]);
  try{
   const value=decode(JSON.parse(raw));
   if(value!==undefined)return value;
  }catch(error){if(!(error instanceof SyntaxError))throw error;}
 }
 throw new Error('GitHub returned incomplete project assignments twice. No new assignments were accepted.');
}
const findGist=gh=>readResponse(gh,'gists?per_page=100',list=>{
 if(!Array.isArray(list)||!list.every(g=>g?.id&&object(g.files)))return;
 const gist=list.find(g=>g.files[DRIVERS_FILE])||list.find(g=>recordFile(g.files))||null;
 if(gist?.public)throw new Error('The project assignment file must be private.');
 return gist;
});
const readRecord=(gh,gist)=>readResponse(gh,`gists/${gist.id}`,response=>{
 const file=response?.files?.[recordFile(response?.files)];
 if(file?.truncated||typeof file?.content!=='string')return;
 const record=JSON.parse(file.content);
 if(!object(record))return;
 for(const key of ['machines','assignments']){
  if(key in record&&(!object(record[key])||!Object.values(record[key]).every(object)))return;
 }
 return record;
});
const writeGist=(gh,gist,record)=>{
 const content=JSON.stringify(record,null,1),from=gist&&recordFile(gist.files);
 if(from&&from!==DRIVERS_FILE)return gh(['api','-X','PATCH',`gists/${gist.id}`,'-f',`files[${from}][filename]=${DRIVERS_FILE}`,'-f',`files[${from}][content]=${content}`]);
 const file=`files[${DRIVERS_FILE}][content]=${content}`;
 return gist?gh(['api','-X','PATCH',`gists/${gist.id}`,'-f',file]):gh(['api','-X','POST','gists','-f','description=Milo: which machine drives each project','-F','public=false','-f',file]);
};
// What we wrote survived: our own entry, and no assignment older than ours. Two machines writing at once lose neither.
const kept=(record,me,mine)=>record?.machines?.[me]?.at===mine.machines?.[me]?.at&&Object.entries(mine.assignments||{}).every(([p,a])=>time(record?.assignments?.[p])>=time(a));
// A missing or older lease may indicate a lost update. Never restore
// authority from cached assignments. A deliberate reassignment can fix it.
function assertLeaseVersions(record,options){
 for(const [id,a] of Object.entries(options.assignments||{})){
  const live=record.assignments?.[id];
  if((leased(a)||leased(live))&&(!live||time(live)<time(a)))throw Error('Refresh the shared driver assignment before continuing.');
 }
}
/* Reads the gist just before writing, merges only this machine's entry and the newest assignments, and rereads once to
   retry if another machine wrote over it at the same time. gh runs the GitHub CLI with these arguments. */
export async function checkIn(gh,me,options,change){
 let gist=await findGist(gh),record=gist?await readRecord(gh,gist):{};
 const result=()=>{
  const {record:_,...out}=checkedIn(record,me,options);
  return {...out,machines:record.machines||{}};
 };
 // Monitoring reads the shared settings without publishing a worker heartbeat.
 // An explicit save changes only the requested assignment, even if the cache is stale.
 if(options.monitorOnly&&!change){assertLeaseVersions(record,options);return result();}
 for(let round=0;round<2;round++){
  let changed=change?change(record):record;
  assertLeaseVersions(changed,options);
  const ids=change?[]:candidates(record,me,options);
  if(ids.length){
   // Re-read just before changing ownership. A returning worker, a cancelled
   // standby or a newer assignment always wins over the original observation.
   const latest=await readRecord(gh,gist);
   assertLeaseVersions(latest,options);
   const assignments={...latest.assignments};
   for(const id of candidates(latest,me,options)){
    const a=assignments[id];
    if(!ids.includes(id)||record.assignments[id].at!==a.at)continue;
    assignments[id]={driver:options.place,by:options.place,at:new Date(options.now??Date.now()).toISOString(),
     tester:a.tester||'',recoveredFrom:a.driver,machine:me};
   }
   changed={...latest,assignments};
  }
  const next=options.monitorOnly?changed:checkedIn(changed,me,options).record;
  await writeGist(options.saveAssignment||gh,gist,next);
  gist||=await findGist(gh);
  if(!gist)break;
  record=await readRecord(gh,gist);
  if(kept(record,me,next)){assertLeaseVersions(record,options);return result();}
 }
 throw new Error('GitHub did not confirm the project assignments. Milo will retry at the next check-in.');
}
// Sets who drives and who tests a project, deliberately, naming the place that chose it.
export async function assign(gh,me,options,{project,driver='',tester='',standby='',by,now=options.now??Date.now()}){
 if(standby&&(!isPlace(standby)||!isPlace(driver)||standby===driver))throw Error('Choose a different standby for an assigned driver.');
 const chosen={driver,tester,...(standby&&{standby}),at:new Date(now).toISOString(),by};
 return checkIn(gh,me,options,record=>({...record,assignments:mergeAssignments(record.assignments,{[project]:chosen})}));
}
// A PR of a project whose agents run at another place is watched, naming it; one whose project came back is free again.
/* A PR into a branch that no project onboarded here tracks (another line of the same repository, run by another
   place or not at all) is only watched here, so no agent on this machine works on it. */
export function applyRunsOn(prs,projectOf,runsOn,now=new Date().toISOString(),onLine=()=>true){
 let changed=false;
 for(const pr of prs){
  if(pr.state==='OPEN'&&!onLine(pr)){if(!pr.watch?.offLine){pr.watch={since:pr.watch?.since||now,offLine:true};changed=true;}continue;}
  if(pr.watch?.offLine){delete pr.watch;changed=true;}
  const place=runsOn[projectOf(pr)?.id],w=pr.watch;
  if(w?.elsewhere){pr.watch={since:w.since,runsOn:w.elsewhere};changed=true;}
  if(place&&(!pr.watch||pr.watch.runsOn&&pr.watch.runsOn!==place)){pr.watch={since:pr.watch?.since||now,runsOn:place};changed=true;}
  else if(!place&&pr.watch?.runsOn){delete pr.watch;changed=true;}
 }
 return changed;
}
