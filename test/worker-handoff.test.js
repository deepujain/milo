// SPDX-License-Identifier: Apache-2.0
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {mkdtemp,mkdir,rm,writeFile,readFile,realpath} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {beginDispatch,checkpointTrees,interruptDispatch} from '../lib/worker-checkpoint.js';
import {handoffPrompt} from '../lib/worker-handoff.js';

const exec=promisify(execFile);
async function fixture(t){
 const home=await realpath(await mkdtemp(join(tmpdir(),'milo-checkpoint-')));
 t.after(()=>rm(home,{recursive:true,force:true}));
 const path=join(home,'pr-42-2');
 await mkdir(path);
 const git=async(...args)=>(await exec('git',['-C',path,...args],{env:{...process.env,GIT_CONFIG_GLOBAL:'/dev/null',GIT_CONFIG_NOSYSTEM:'1'}})).stdout.trim();
 await git('init','-q');
 await git('remote','add','origin','https://github.com/org/repo.git');
 await writeFile(join(path,'main.js'),'original');
 await git('add','main.js');
 const commit=()=>git('-c','user.name=Test','-c','user.email=test@example.com','commit','-qm','fixture','--allow-empty');
 await commit();
 const upstream=await git('rev-parse','HEAD');
 await commit();
 const head=await git('rev-parse','HEAD');
 const run={agent:'codex',prHeads:{foo:upstream},prIds:['foo'],progress:[
  {stage:'checks',kind:'command',text:'$ go test ./... -secret=SECRET\nExit: 0'},
  {stage:'checks',kind:'command',text:'$ npm run lint\nSECRET\nExit: 1'},
  {stage:'checks',kind:'command',text:'$ pytest tests/SECRET\nExit: 124'},
  {stage:'checks',kind:'command',text:'$ npm test | tail -n 1\nExit: 0'},
  {stage:'checks',kind:'message',text:'$ npm test\nExit: 0'},
 ]};
 const args={exec,run,ticket:beginDispatch(run),home,repo:'org/repo',tasks:[{path,label:'PR #42'}],
  prs:[{id:'foo',number:42,headRefOid:upstream}]};
 return {args,git,path,head,upstream,commit};
}

test('a new worker recovers a verified local commit and changes with bounded historical checks only',async t=>{
 const {args,path,head,upstream,git}=await fixture(t);
 await writeFile(join(path,'main.js'),'staged SECRET');
 await git('add','main.js');
 await writeFile(join(path,'main.js'),'unstaged SECRET');
 await writeFile(join(path,'SECRET.txt'),'local SECRET');
 await checkpointTrees(args);
 const {run}=args,h=run.checkpoint.handoff;
 assert.equal(h.trees[0].dirty,true);
 assert.equal(h.trees[0].changes,2);
 assert.equal(h.trees[0].head,head);
 assert.deepEqual(h.checks.map(c=>c.outcome),['passed','failed','timed out']);
 assert.doesNotMatch(JSON.stringify(h),/SECRET/);
 const before=await git('status','--porcelain');
 interruptDispatch(run);
 const prior=JSON.parse(JSON.stringify(run));
 const next={agent:'claude',prIds:['foo'],prHeads:{foo:upstream}};
 args.tasks[0].path=join(args.home,'pr-42');
 const notes=await checkpointTrees({...args,run:next,ticket:beginDispatch(next,prior),restore:true});
 assert.equal(args.tasks[0].path,path);
 assert.match(notes,/Go tests passed/);
 assert.match(notes,/lint failed/);
 assert.match(notes,/Python tests timed out/);
 assert.match(notes,/2 local changes/);
 assert.ok(notes.includes(head)&&notes.includes(upstream));
 assert.doesNotMatch(notes,/SECRET/);
 assert.equal(await git('status','--porcelain'),before);
 assert.equal(await git('show',':main.js'),'staged SECRET');
 assert.equal(await readFile(join(path,'main.js'),'utf8'),'unstaged SECRET');
 assert.equal(await readFile(join(path,'SECRET.txt'),'utf8'),'local SECRET');
});

test('a different upstream head suppresses historical checks and a different local commit rejects restore',async t=>{
 const {args,commit}=await fixture(t);
 await checkpointTrees(args);
 const next={agent:'cursor',prIds:['foo']};
 const ticket=beginDispatch(next,args.run);
 args.prs[0].headRefOid='a'.repeat(40);
 const restore=()=>checkpointTrees({...args,ticket,run:next,restore:true});
 const notes=await restore();
 assert.match(notes,/head changed/);
 assert.doesNotMatch(notes,/Go tests passed/);
 await commit();
 assert.equal(await restore(),'');
 assert.equal(handoffPrompt(next),'');
});

test('bounded outcomes cannot inject instructions and a delayed dispatch cannot overwrite a new owner',async t=>{
 const {args}=await fixture(t);
 args.run.progress.push(...Array(30).fill({stage:'checks',kind:'command',text:'$ pytest test\nExit: 124'}));
 await checkpointTrees(args);
 const h=args.run.checkpoint.handoff;
 assert.equal(h.checks.length,8);
 assert.match(handoffPrompt(args.run),/narrower regression/);
 h.checks.push({kind:'SECRET',outcome:'passed'});h.stage=h.next='SECRET';
 assert.doesNotMatch(handoffPrompt(args.run),/SECRET/);
 await checkpointTrees({...args,exec:(cmd,argv,opts)=>{
  if(argv.includes('status'))beginDispatch(args.run);
  return exec(cmd,argv,opts);
 }});
 assert.equal(args.run.checkpoint.handoff,undefined);
});
