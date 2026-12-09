import test from 'node:test';
import assert from 'node:assert/strict';
import {drivenElsewhere,checkedIn,checkIn,applyElsewhere,placeName,DRIVERS_FILE} from '../lib/drivers.js';
import {watchReport} from '../public/pr-status.js';

const now=Date.parse('2026-12-09T03:00:00Z'),ago=m=>new Date(now-m*60000).toISOString();

test('the cloud names itself Perplexity Cloud and a Mac names itself Mac',()=>{
 assert.equal(placeName({provider:'perplexity',platform:'linux'}),'Perplexity Cloud');
 assert.equal(placeName({provider:'cursor',platform:'darwin'}),'Mac');
 assert.equal(placeName({provider:'codex',platform:'linux',host:'brev-box'}),'brev-box');
});

test('a project another machine checked in for recently runs there, and the first claim keeps it',()=>{
 const record={machines:{cloud:{place:'Perplexity Cloud',at:ago(4),projects:{v1:ago(60)}},old:{place:'Mac',at:ago(45),projects:{main:ago(90)}}}};
 assert.deepEqual(drivenElsewhere(record,'mac',now),{v1:'Perplexity Cloud'},'a machine silent for 30 minutes drives nothing');
 const {record:next,elsewhere}=checkedIn(record,'mac',{place:'Mac',active:['v1','main'],now});
 assert.deepEqual(elsewhere,{v1:'Perplexity Cloud'});
 assert.deepEqual(next.machines.mac,{place:'Mac',at:new Date(now).toISOString(),projects:{main:new Date(now).toISOString()}},'the Mac claims only what nobody else drives');
 assert.deepEqual(drivenElsewhere(next,'cloud',now+60000),{main:'Mac'});
 assert.deepEqual(checkedIn(next,'cloud',{place:'Perplexity Cloud',active:['v1','main'],now:now+60000}).record.machines.cloud.projects,{v1:ago(60)},'an earlier claim keeps its time');
});

test('a check-in creates the private gist once, then updates it',async()=>{
 const calls=[];let gists=[];
 const gh=async args=>{calls.push(args);const path=args.find(a=>/^gists/.test(a));
  if(args[1]==='-X'&&args[2]==='POST'){gists=[{id:'g1',files:{[DRIVERS_FILE]:{}}}];return '{}';}
  if(args[1]==='-X')return '{}';
  return path==='gists?per_page=100'?JSON.stringify(gists):JSON.stringify({files:{[DRIVERS_FILE]:{content:'{"machines":{}}'}}});};
 assert.deepEqual(await checkIn(gh,'cloud',{place:'Perplexity Cloud',active:['v1'],now}),{});
 const made=calls.find(a=>a[2]==='POST');
 assert.ok(made.includes('public=false'),'the gist is private');
 assert.deepEqual(JSON.parse(made.at(-1).split('=').slice(1).join('=')).machines.cloud.projects,{v1:new Date(now).toISOString()});
 await checkIn(gh,'cloud',{place:'Perplexity Cloud',active:['v1'],now});
 assert.equal(calls.filter(a=>a[2]==='POST').length,1);
 assert.ok(calls.some(a=>a[2]==='PATCH'&&a[3]==='gists/g1'));
});

test('the PRs of a project driven elsewhere are watched, naming the place, until it comes back',()=>{
 const prs=[{id:'a',p:'v1'},{id:'b',p:'main'},{id:'c',p:'main',watch:{since:'x'}}],of=pr=>({id:pr.p});
 assert.equal(applyElsewhere(prs,of,{v1:'Perplexity Cloud'},'t'),true);
 assert.deepEqual(prs.map(p=>p.watch||null),[{since:'t',elsewhere:'Perplexity Cloud'},null,{since:'x'}]);
 assert.equal(applyElsewhere(prs,of,{v1:'Perplexity Cloud'},'t'),false);
 assert.match(watchReport({...prs[0],state:'OPEN',headRefOid:'h',statusCheckRollup:[]}).detail,/Runs on Perplexity Cloud\. Starfighter there drives it/);
 applyElsewhere(prs,of,{});
 assert.deepEqual(prs.map(p=>p.watch||null),[null,null,{since:'x'}],'a watch you set yourself stays');
});
