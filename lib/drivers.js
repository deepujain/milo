/* Which machine drives each project. Every Starfighter checks in to one private gist on the signed-in GitHub account,
   naming the projects it drives. A project another machine checked in for within DRIVER_FRESH_MS runs there: this
   machine only watches its PRs. The first machine to claim a project keeps it until it stops checking in. A driver that
   cannot install the build tools (a Perplexity Cloud sandbox) hands its before and after tests to a machine watching it. */
import {hostname} from 'node:os';
export const DRIVERS_FILE='starfighter-drivers.json',DRIVER_FRESH_MS=30*60000;
export const placeName=({provider,platform=process.platform,host=hostname()}={})=>
 provider==='perplexity'&&platform!=='darwin'?'Perplexity Cloud':platform==='darwin'?'Mac':host||'Another machine';
const fresh=(m,now)=>now-(Date.parse(m?.at)||0)<DRIVER_FRESH_MS;
// Projects another machine drives: {projectId: place}. Ours wins only when we claimed it first.
export function drivenElsewhere(record,me,now=Date.now()){
 const machines=record?.machines||{},mine=machines[me]?.projects||{},out={};
 for(const [id,m] of Object.entries(machines)){
  if(id===me||!fresh(m,now))continue;
  for(const [p,since] of Object.entries(m.projects||{}))if(!(mine[p]&&Date.parse(mine[p])<=Date.parse(since)))out[p]=m.place||'Another machine';
 }
 return out;
}
export const handsOffTesting=provider=>provider==='perplexity';
/* The record with this machine's check-in: the projects it drives, each keeping the time it was first claimed, and the
   projects it tests for a driver that hands its tests off. tests lists those here; testedBy names who tests ours. */
export function checkedIn(record,me,{place,active,handsOff=false,now=Date.now()}){
 const elsewhere=drivenElsewhere(record,me,now),was=record?.machines?.[me]?.projects||{},at=new Date(now).toISOString();
 const projects=Object.fromEntries(active.filter(p=>!elsewhere[p]).map(p=>[p,was[p]||at]));
 const others=Object.entries(record?.machines||{}).filter(([id,m])=>id!==me&&fresh(m,now));
 // Only a project this machine has on and running takes tests: a paused one would leave them to nobody.
 const tests=Object.keys(elsewhere).filter(p=>active.includes(p)&&others.some(([,m])=>m.handsOff&&m.projects?.[p]));
 const testedBy=Object.fromEntries(handsOff?Object.keys(projects).flatMap(p=>{const t=others.find(([,m])=>m.tests?.includes(p));return t?[[p,t[1].place||'Another machine']]:[];}):[]);
 const machines=Object.fromEntries(Object.entries(record?.machines||{}).filter(([id,m])=>id!==me&&now-(Date.parse(m?.at)||0)<7*864e5));
 return {record:{machines:{...machines,[me]:{place,at,projects,...(handsOff&&{handsOff:true}),...(tests.length&&{tests})}}},elsewhere,tests,testedBy};
}
// Reads the gist, checks in and returns {elsewhere, tests, testedBy}. gh runs the GitHub CLI with these arguments.
export async function checkIn(gh,me,{place,active,handsOff,now=Date.now()}){
 const gists=JSON.parse(await gh(['api','gists?per_page=100']));
 const gist=gists.find(g=>g.files?.[DRIVERS_FILE]);
 const read=gist?JSON.parse(await gh(['api',`gists/${gist.id}`])).files?.[DRIVERS_FILE]?.content:'';
 let record={};try{record=JSON.parse(read||'{}');}catch{}
 const next=checkedIn(record,me,{place,active,handsOff,now}),content=JSON.stringify(next.record,null,1),file=`files[${DRIVERS_FILE}][content]=${content}`;
 if(gist)await gh(['api','-X','PATCH',`gists/${gist.id}`,'-f',file]);
 else await gh(['api','-X','POST','gists','-f','description=Starfighter: which machine drives each project','-F','public=false','-f',file]);
 const {elsewhere,tests,testedBy}=next;return {elsewhere,tests,testedBy};
}
// A PR of a project driven elsewhere is watched, naming the place; one whose project came back is free again.
export function applyElsewhere(prs,projectOf,elsewhere,now=new Date().toISOString()){
 let changed=false;
 for(const pr of prs){
  const place=elsewhere[projectOf(pr)?.id];
  if(place&&(!pr.watch||pr.watch.elsewhere&&pr.watch.elsewhere!==place)){pr.watch={since:pr.watch?.since||now,elsewhere:place};changed=true;}
  else if(!place&&pr.watch?.elsewhere){delete pr.watch;changed=true;}
 }
 return changed;
}
