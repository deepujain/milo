// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {loadChecks} from '../lib/preflight.js';
import {openWithReport,prepareOpeningReport,retryOpeningReport,rustcCommands} from '../lib/opening-report.js';
import {rerunTargets} from '../lib/goal.js';

const repo='owner/project',head='a'.repeat(40),body='Fixes #8';
const report='<summary>Authoring session — opening</summary>\nAuthoring evidence';
const policy={validator:'tools/ci/report.rs',workflow:'.github/workflows/metadata.yml',job:'Opening report',step:'Check the report',missing:'Author must post an opening report'};
const comment={user:{id:7,login:'author'},body:report,created_at:'2026-01-01T00:00:10Z'};
const live={number:4,state:'open',title:'Fix bug',body,draft:false,html_url:`https://github.com/${repo}/pull/4`,user:comment.user,
 head:{sha:head,ref:'fix/8',repo:{full_name:'author/project'}},base:{ref:'stable'}};
const pr={repo,number:4,headRefOid:head,baseRefName:'stable',statusCheckRollup:[{
 name:policy.job,conclusion:'FAILURE',detailsUrl:`https://github.com/${repo}/actions/runs/10/job/15`,
}]};

test('opening requires separate author input and validates it with the trusted base command',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'ws-report-test-'));
 t.after(()=>rm(dir,{recursive:true,force:true}));
 const reportFile=join(dir,'report.md'),calls=[];
 const gh=async args=>{calls.push(args);return JSON.stringify({encoding:'base64',content:Buffer.from('trusted validator').toString('base64')});};
 const exec=async(command,args)=>{
  calls.push([command,...args]);
  if(command==='rustc'){assert.equal(await readFile(args[3],'utf8'),'trusted validator');return;}
  assert.equal(args[0],'--pr');
  if((await readFile(args[1],'utf8')).includes('<summary>'))throw Error('keep the report out of the description');
  assert.equal(await readFile(args[2],'utf8'),report);
 };
 const input={gh,exec,repo,base:'stable',policy,body,reportFile};
 await assert.rejects(prepareOpeningReport(input),/author must supply a separate opening report/);
 assert.deepEqual(calls,[]);
 await writeFile(reportFile,report);
 await assert.rejects(prepareOpeningReport({...input,body:report}),/keep the report out of the description/);
 const prepared=await prepareOpeningReport(input);
 t.after(prepared.close);
 assert.equal(prepared.report,report);
 assert.ok(calls.some(a=>a.includes(`repos/${repo}/contents/tools/ci/report.rs?ref=stable`)));
});

test('the validator compiles in the worktree with a rustup proxy when rustc is not on PATH',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'ws-report-test-'));
 t.after(()=>rm(dir,{recursive:true,force:true}));
 const reportFile=join(dir,'report.md');await writeFile(reportFile,report);
 const gh=async()=>JSON.stringify({encoding:'base64',content:Buffer.from('trusted validator').toString('base64')});
 const tried=[];let compiled;
 const missing=()=>Object.assign(Error('spawn ENOENT'),{code:'ENOENT'});
 const exec=async(command,args,options)=>{
  if(args[0]==='--pr')return;
  tried.push(command);
  if(command!==rustcCommands()[2])throw missing();
  compiled=options.cwd;
 };
 const prepared=await prepareOpeningReport({gh,exec,repo,base:'stable',policy,body,reportFile,cwd:dir});
 t.after(prepared.close);
 assert.deepEqual(tried,rustcCommands().slice(0,3));
 assert.equal(compiled,dir);
 await assert.rejects(prepareOpeningReport({gh,exec:async()=>{throw missing();},repo,base:'stable',policy,body,reportFile}),/rustc is not on PATH/);
});

function publication({existing=[],comments=[],permission='write',loseResponse=false,loseCreation=false,user='author',remote=head}={}){
 const calls=[];let opened=existing,posted=false;
 const gh=async args=>{
  calls.push(args);
  const endpoint=args[args[1]==='--method'?3:args[1]==='--paginate'?3:1];
  if(endpoint==='user')return JSON.stringify({login:user});
  if(endpoint.includes('/git/ref/'))return JSON.stringify({object:{sha:remote}});
  if(endpoint.includes('/pulls?')){assert.ok(!endpoint.includes('&base='));return JSON.stringify([[],opened]);}
  if(endpoint.endsWith('/pulls/4'))return JSON.stringify(live);
  if(endpoint.endsWith('/permission'))return JSON.stringify({role_name:permission});
  if(endpoint.endsWith('/pulls')){opened=[live];assert.ok(args.includes(`body=${body}`));if(loseCreation)throw Error('lost response');return JSON.stringify(live);}
  if(endpoint.endsWith('/comments?per_page=100'))return JSON.stringify([comments,posted?[comment]:[]]);
  if(endpoint.endsWith('/comments')){posted=true;assert.ok(args.includes(`body=${report}`));if(loseResponse)throw Error('lost response');return '{}';}
  throw Error(`Unexpected call ${args.join(' ')}`);
 };
 const validate=async(text,bodies)=>{assert.equal(text,body);assert.deepEqual(bodies,[report]);};
 return {calls,open:(configured=policy)=>openWithReport({gh,repo,base:'stable',head:'author:fix/8',commit:head,title:'Fix bug',prepared:{body,report,validate},policy:configured})};
}

test('opening posts once as the PR author, verifies paginated readback and reuses an existing result',async()=>{
 const f=publication({comments:[{...comment,user:{id:9,login:'unrelated'}}],loseResponse:true,loseCreation:true});
 assert.deepEqual(await f.open(),{number:4,url:live.html_url,created:true});
 assert.equal((await f.open()).created,false);
 assert.deepEqual(f.calls.filter(a=>a.includes('POST')).map(a=>a[3]),[`repos/${repo}/pulls`,`repos/${repo}/issues/4/comments`]);
 assert.ok(f.calls.filter(a=>a.includes('--paginate')).length>=3);
});

test('a moved branch and an ineligible posting account fail before any write',async()=>{
 const moved=publication({remote:'b'.repeat(40)});
 await assert.rejects(moved.open(),/published branch differs/);
 const other=publication({existing:[live],user:'publisher'});
 await assert.rejects(other.open(),/needs its author's opening report/);
 const foreign=publication({existing:[{...live,base:{ref:'other-base'}}]});
 await assert.rejects(foreign.open(),/differs from the prepared/);
 const multiple=publication({existing:[live,{...live,number:5}]});
 await assert.rejects(multiple.open(),/multiple open PRs/);
 for(const f of [moved,other,foreign,multiple])assert.ok(!f.calls.some(a=>a.includes('POST')));
 const maintainer=publication({existing:[live],user:'publisher',permission:'maintain',comments:[{...comment,user:{id:9,login:'publisher'}}]});
 assert.equal((await maintainer.open({...policy,maintainers:true})).number,4);
 assert.ok(!maintainer.calls.some(a=>a.includes('POST')));
});

const raceLog=`2026-01-01T00:00:01Z   PR_NUMBER: 4\n2026-01-01T00:00:02Z Session report: ${policy.missing}\n`;

function retryFixture({runHead=head,prHead=head,log=raceLog,comments=[comment],permission=true,attempt=1,validate=async()=>{}}={}){
 const calls=[],reserved=new Set();
 const gh=async args=>{
  calls.push(args);
  if(args[0]==='run')return '';
  const endpoint=args.at(-1);
  if(endpoint.endsWith('/runs/10'))return JSON.stringify({head_sha:runHead,path:policy.workflow,event:'pull_request',status:'completed',run_attempt:attempt});
  if(endpoint.endsWith('/jobs/15'))return JSON.stringify({name:policy.job,conclusion:'failure',run_id:10,head_sha:head,
   steps:[{name:policy.step,conclusion:'failure',started_at:'2026-01-01T00:00:01Z'}]});
  if(endpoint.endsWith('/pulls/4'))return JSON.stringify({...live,head:{...live.head,sha:prHead}});
  if(endpoint.includes('/comments?'))return JSON.stringify([[],comments]);
  if(endpoint.endsWith('/logs'))return log;
  throw Error(`Unexpected call ${args.join(' ')}`);
 };
 return {calls,retry:()=>retryOpeningReport({pr,policy,gh,validate,canRetry:async()=>permission,reserve:key=>{
  if(reserved.has(key))return false;
  reserved.add(key);return true;
 }})};
}

test('only a failed same-head metadata job that raced the comment is retried once',async()=>{
 const f=retryFixture();
 assert.equal((await f.retry()).wait,true);
 assert.equal(await f.retry(),null);
 assert.deepEqual(f.calls.filter(a=>a[0]==='run'),[['run','rerun','--job','15','--repo',repo]]);
 for(const options of [{runHead:'b'.repeat(40)},{prHead:'b'.repeat(40)},{attempt:2},
  {log:raceLog.replace('PR_NUMBER: 4','PR_NUMBER: 5')},{log:raceLog.replace(policy.missing,'report is malformed')},
  {comments:[{...comment,created_at:'2026-01-01T00:00:00Z'}]}]){
  const invalid=retryFixture(options);
  assert.equal(await invalid.retry(),null);
  assert.ok(!invalid.calls.some(a=>a[0]==='run'));
 }
 const denied=retryFixture({permission:false});
 assert.match((await denied.retry()).reason,/write permission/);
 assert.ok(!denied.calls.some(a=>a[0]==='run'));
 const missing=retryFixture({comments:[]});
 assert.match((await missing.retry()).reason,/needs a separate opening report from its author/);
 assert.ok(!missing.calls.some(a=>a[0]==='run'));
 const malformed=retryFixture({validate:async()=>{throw Error('Malformed author input');}});
 await assert.rejects(malformed.retry(),/Malformed author input/);
 assert.ok(!malformed.calls.some(a=>a[0]==='run'));
 assert.deepEqual(rerunTargets(pr).map(t=>t.id),['10']);
 assert.deepEqual(rerunTargets(pr,{openingReportJob:policy.job}),[]);
});

test('both branch policies use the same validator with their own job and author eligibility',()=>{
 const adapter=slug=>loadChecks(new URL(`../library/projects/${slug}/SKILL.md`,import.meta.url).pathname).openingReport;
 assert.equal(adapter('nemoclaw').validator,adapter('nemoclaw-v1').validator);
 assert.equal(adapter('nemoclaw').job,'commit-lint');
 assert.equal(adapter('nemoclaw').maintainers,true);
 assert.equal(adapter('nemoclaw-v1').job,'Session report format');
 assert.equal(adapter('nemoclaw-v1').maintainers,false);
});
