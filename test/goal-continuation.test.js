import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {dependencyLanded,codeRabbitReceipt} from '../lib/goal.js';
const source=readFileSync(new URL('../server.js',import.meta.url),'utf8');

test('automatic dependency continuation verifies landing and preserves scope and original authorization',async()=>{
 const pr={id:'p',number:7,repo:'o/r',state:'OPEN',headRefOid:'head',baseRefName:'main',dependsOn:{head:'head',numbers:[8],jobs:['audit'],at:'2026-01-01'}};
 const last={id:'old',kind:'command',action:'goal',status:'completed',prIds:['p'],scope:['o/r'],permissions:{publish:false,merge:false,fullAccess:false,markReady:false},standing:'maintainer',direction:'Only the selected PR',goal:{end:{kind:'blocked',dependsOn:[8]}}};
 const calls=[];let merged=false,refused=false;
 const context={store:{state:{prs:[pr],projects:[{id:'project',repo:'o/r'}],runs:[last]},save(){}},shuttingDown:false,CARRY_DAY:864e5,CARRY_MAX:3,SANDBOX_BLOCK:/sandbox/,dependencyLanded,
  gh:async args=>JSON.stringify(args[0]==='pr'?pr:args[1].includes('/pulls/')?{merged_at:merged?'today':null,merge_commit_sha:'fix'}:{status:'ahead'}),
  startCommand:async data=>{calls.push(data);if(refused)throw new Error('busy');return {id:'new'};},broadcast(){},event(){}};
 vm.runInNewContext(source.slice(source.indexOf('async function carryOnGoals()'),source.indexOf('setInterval(() => { void carryOnGoals();'))+'\nglobalThis.invoke=carryOnGoals;',context);
 await context.invoke();assert.equal(calls.length,0,'closed without a merged repair cannot resume');
 merged=true;refused=true;await context.invoke();assert.equal(last.carriedOn,undefined,'failed startup retains the continuation');assert.equal(pr.dependsOn.carried,undefined);
 refused=false;await context.invoke();assert.equal(calls.length,2);
 const next=calls.at(-1);assert.deepEqual(Array.from(next.prIds),['p']);assert.equal(next.target,'project');
 assert.equal(next.publish,false);assert.equal(next.merge,false);assert.equal(next.fullAccess,false);assert.equal(next.markReady,false);
 assert.equal(next.standing,last.standing);assert.equal(next.direction,last.direction);
 assert.match(next.continuationMessage,/verified on main/);assert.equal(last.carriedOn,true);assert.equal(pr.dependsOn.carried,true);
});

test('a Goal stopped on a missing CodeRabbit review carries on once that review of the same head is on the PR, days later too',async()=>{
 const rabbit=[{name:'CodeRabbit',status:'COMPLETED',conclusion:'SUCCESS',description:'Finished'}];
 const pr={id:'p',number:7,repo:'o/r',state:'OPEN',headRefOid:'head',baseRefName:'main',statusCheckRollup:rabbit,reviews:[],comments:[]};
 const last={id:'old',kind:'command',action:'goal',status:'completed',finishedAt:'2026-01-01',prIds:['p'],scope:['o/r'],permissions:{publish:true},goal:{end:{kind:'blocked',head:'head',reason:'CodeRabbit has no terminal review covering head; obtain its review before RFR.'}}};
 const calls=[];
 const context={store:{state:{prs:[pr],projects:[{id:'project',repo:'o/r'}],runs:[last]},save(){}},shuttingDown:false,CARRY_DAY:864e5,CARRY_MAX:3,SANDBOX_BLOCK:/sandbox/,dependencyLanded,codeRabbitReceipt,
  gh:async()=>'{}',startCommand:async data=>{calls.push(data);return {id:'new'};},broadcast(){},event(){}};
 vm.runInNewContext(source.slice(source.indexOf('async function carryOnGoals()'),source.indexOf('setInterval(() => { void carryOnGoals();'))+'\nglobalThis.invoke=carryOnGoals;',context);
 pr.comments=[{author:{login:'coderabbitai[bot]'},body:'Reviews paused.'}];
 await context.invoke();assert.equal(calls.length,0,'still no review');
 pr.comments=[{author:{login:'coderabbitai[bot]'},body:'Reviewing files between abc1234 and head.'}];
 await context.invoke();assert.equal(calls.length,1);assert.match(calls[0].continuationMessage,/that review is on the PR now/);assert.equal(last.carriedOn,true);
});

test('a Goal stopped before ready for review carries on once a before and after test of the same head saved evidence',async()=>{
 const pr={id:'p',number:7,repo:'o/r',state:'OPEN',headRefOid:'head',baseRefName:'main'};
 const last={id:'old',kind:'command',action:'goal',status:'completed',finishedAt:'2026-01-01T00:00:00Z',prIds:['p'],scope:['o/r'],permissions:{publish:true},goal:{end:{kind:'blocked',head:'head',reason:'Advisor E2E coverage unresolved in delivery-flow.'}}};
 const tested={id:'t',kind:'command',action:'repair',intent:'testing',status:'failed',head:'head',startedAt:'2026-01-02T00:00:00Z',prIds:['p']};
 let proof={images:[],comment:'',at:null};const calls=[];
 const context={store:{state:{prs:[pr],projects:[{id:'project',repo:'o/r'}],runs:[tested,last]},save(){}},shuttingDown:false,CARRY_DAY:864e5,CARRY_MAX:3,SANDBOX_BLOCK:/sandbox/,dependencyLanded,dataDir:'/d',
  testingDir:()=>'/d/testing',readTesting:async()=>proof,gh:async()=>'{}',startCommand:async data=>{calls.push(data);return {id:'new'};},broadcast(){},event(){},Date:{now:()=>Date.parse('2026-01-02T01:00:00Z'),parse:Date.parse}};
 vm.runInNewContext(source.slice(source.indexOf('async function carryOnGoals()'),source.indexOf('setInterval(() => { void carryOnGoals();'))+'\nglobalThis.invoke=carryOnGoals;',context);
 await context.invoke();assert.equal(calls.length,0,'a failed test carries nothing');
 tested.status='completed';await context.invoke();assert.equal(calls.length,0,'no evidence saved');
 proof={images:[{name:'7-after.png'}],comment:'Before: stuck. After: the turn completes.',at:'2026-01-02T00:30:00Z'};
 await context.invoke();assert.equal(calls.length,1);assert.match(calls[0].continuationMessage,/1 picture and a comment[\s\S]*the turn completes[\s\S]*mark the PR ready for review/);assert.equal(last.carriedOn,true);
});

test('a Goal that named the PR it waits on carries on with that reason once it lands',async()=>{
 const pr={id:'p',number:7,repo:'o/r',state:'OPEN',headRefOid:'head',baseRefName:'v1'};
 const last={id:'old',kind:'command',action:'goal',status:'completed',finishedAt:'2026-01-01',prIds:['p'],scope:['o/r'],permissions:{publish:true},goal:{end:{kind:'blocked',owner:'upstream',head:'head',reason:"Copy #8's final reporter here once #8 merges."}}};
 const calls=[];let merged=false;
 const context={store:{state:{prs:[pr],projects:[{id:'project',repo:'o/r'}],runs:[last]},save(){}},shuttingDown:false,CARRY_DAY:864e5,CARRY_MAX:3,SANDBOX_BLOCK:/sandbox/,dependencyLanded,dependencies:(r,p)=>[...r.matchAll(/#(\d+)/g)].map(m=>+m[1]).filter((n,i,a)=>n!==p.number&&a.indexOf(n)===i),
  gh:async args=>JSON.stringify(args[0]==='pr'?pr:args[1].includes('/pulls/')?{merged_at:merged?'today':null,merge_commit_sha:'fix'}:{status:'ahead'}),startCommand:async data=>{calls.push(data);return {id:'new'};},broadcast(){},event(){}};
 vm.runInNewContext(source.slice(source.indexOf('async function carryOnGoals()'),source.indexOf('setInterval(() => { void carryOnGoals();'))+'\nglobalThis.invoke=carryOnGoals;',context);
 await context.invoke();assert.equal(calls.length,0,'#8 is still open');
 merged=true;await context.invoke();assert.equal(calls.length,1);assert.match(calls[0].continuationMessage,/#8 has landed\. The previous Repair stopped waiting on #8: Copy #8's final reporter/);
});

test('saved polling continuation resumes the same run once with unchanged permissions',async()=>{
 const run={id:'r',resumeGoal:true,status:'interrupted',action:'goal',prIds:['p'],scope:['o/r'],permissions:{publish:false,merge:false,markReady:false,fullAccess:false},direction:'Original scope',standing:'maintainer'};
 const calls=[],context={quotaRunProjects:()=>[{id:'project'}],store:{state:{runs:[run],projects:[{id:'project',repo:'o/r'}]},save(){}},shuttingDown:false,
  startCommand:async data=>{calls.push(data);run.status='running';run.resumeGoal=undefined;},broadcast(){}};
 vm.runInNewContext(source.slice(source.indexOf('async function resumeGoals()'),source.indexOf('setTimeout(() => { void resumeGoals();'))+'\nglobalThis.invoke=resumeGoals;',context);
 await context.invoke();await context.invoke();assert.equal(calls.length,1);
 const next=calls[0];assert.equal(next.continueGoal,'r');assert.deepEqual(Array.from(next.prIds),['p']);assert.equal(next.publish,false);assert.equal(next.merge,false);assert.equal(next.direction,'Original scope');
});


test('a busy agent slot retains the saved polling continuation for the next attempt',async()=>{
 const run={id:'r',resumeGoal:true,status:'interrupted',action:'goal',prIds:['p'],scope:['o/r']};
 const context={quotaRunProjects:()=>[{id:'project'}],store:{state:{runs:[run],projects:[{id:'project',repo:'o/r'}]},save(){}},shuttingDown:false,
  startCommand:async()=>{throw Object.assign(new Error('slots busy'),{busy:true});},broadcast(){}};
 vm.runInNewContext(source.slice(source.indexOf('async function resumeGoals()'),source.indexOf('setTimeout(() => { void resumeGoals();'))+'\nglobalThis.invoke=resumeGoals;',context);
 await context.invoke();assert.equal(run.resumeGoal,true);assert.equal(run.status,'interrupted');
});

test('automatic continuation preserves an explicit project pause after a quota reset',async()=>{
 const run={id:'r',resumeGoal:true,status:'interrupted',action:'goal',scope:['pytorch/pytorch'],quotaHold:{until:'2026-12-01T00:00:00Z'}};
 let calls=0;
 const context={quotaRunProjects:()=>[{id:'pytorch--pytorch'}],store:{state:{runs:[run],projects:[],monitor:{pausedProjects:['pytorch--pytorch']}},save(){}},shuttingDown:false,startCommand:async()=>{calls++;},broadcast(){}};
 vm.runInNewContext(source.slice(source.indexOf('async function resumeGoals()'),source.indexOf('setTimeout(() => { void resumeGoals();'))+'\nglobalThis.invoke=resumeGoals;',context);
 await context.invoke();assert.equal(calls,0);assert.equal(run.resumeGoal,true);
});
