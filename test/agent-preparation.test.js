// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,readFile,realpath,symlink,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {fetchBase,prepareAgentBases,agentPreparationPrompt,preparationRecovery,publicationBase,verifyPublishedRefs,SLOW_GIT_MS,gitTimeout,gitRunner,retryLookup,clearStaleLocks,STALE_LOCK_MS,EMPTY_LOCK_MS} from '../lib/agent-preparation.js';

test('retry only a transient packed-refs read failure, once, after a successful local read',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'ws-packed-'));
 t.after(()=>rm(dir,{recursive:true,force:true}));
 const denied=Error("fatal: couldn't read .git/packed-refs: Operation not permitted");
 let calls=0;
 const fetch=async()=>{if(++calls===1)throw denied;return 'ok';};
 const wait=async ms=>assert.equal(ms,1000);
 await assert.rejects(fetchBase(fetch,dir,wait),e=>e===denied);
 assert.equal(calls,1,'metadata is still missing');
 await writeFile(join(dir,'packed-refs'),'# pack-refs');
 calls=0;assert.equal(await fetchBase(fetch,dir,wait),'ok');assert.equal(calls,2);
 calls=0;await assert.rejects(fetchBase(async()=>{calls++;throw denied;},dir,wait),e=>e===denied);
 assert.equal(calls,2);
 calls=0;await assert.rejects(fetchBase(async()=>{calls++;throw Error('fatal: Authentication failed');},dir,assert.fail),/Authentication/);
 assert.equal(calls,1);
});

test('a lookup that fails once is tried again, and one that keeps failing reports its last cause',async()=>{
 const waits=[],wait=async ms=>{waits.push(ms);};
 let n=0;
 assert.deepEqual(await retryLookup(async()=>{if(++n<2)throw Object.assign(Error('Command failed: gh pr view'),{stderr:'HTTP 502: Bad Gateway\nmore'});return 'monalisa/rea';},{wait}),{value:'monalisa/rea',error:''});
 assert.deepEqual(waits,[5000]);
 const down=await retryLookup(async()=>{throw Object.assign(Error('x'),{stderr:'error connecting to api.github.com'});},{wait});
 assert.deepEqual(down,{value:undefined,error:'error connecting to api.github.com'});
 assert.deepEqual(waits,[5000,5000,10000]);
});

test('a slow git step gets the time limit its caller asks for, and a kill reads as a timeout',async()=>{
 const limits=[];
 const exec=async(_cmd,args,{timeout})=>{limits.push(timeout);if(args.includes('status'))throw Object.assign(Error('Command failed: git status'),{killed:true,signal:'SIGTERM',stderr:''});return {stdout:' abc \n'};};
 const git=gitRunner(exec);
 assert.equal(await git('/w',['rev-parse','HEAD']),'abc');
 await assert.rejects(git('/w',['status','--porcelain'],SLOW_GIT_MS),e=>e.code==='ETIMEDOUT'&&/git status timed out after 15 minutes/.test(e.message));
 assert.deepEqual(limits,[120000,SLOW_GIT_MS]);
 await assert.rejects(git('/w',['status'],20000),e=>/git status timed out after 20 seconds\.$/.test(e.message),'a limit under a minute is reported as it was');
 await assert.rejects(git('/w',['status']),e=>/git status timed out after 2 minutes\.$/.test(e.message));
});
import {existsSync,utimesSync} from 'node:fs';
const exec=promisify(execFile);

test('an index lock a dead git left hours ago is removed; a recent one stays',async()=>{
 const common=await mkdtemp(join(tmpdir(),'milo-locks-'));
 try{
  await mkdir(join(common,'worktrees','old'),{recursive:true});await mkdir(join(common,'worktrees','busy'),{recursive:true});
  const old=join(common,'worktrees','old','index.lock'),busy=join(common,'worktrees','busy','index.lock'),root=join(common,'index.lock');
  for(const f of [old,busy,root])await writeFile(f,'');
  const now=Date.now(),then=(now-STALE_LOCK_MS-60000)/1000;
  utimesSync(old,then,then);utimesSync(root,then,then);
  assert.deepEqual(await clearStaleLocks(common,now),[root]);
  assert.equal(existsSync(old),true,'unrelated worktrees are untouched');
  assert.deepEqual(await clearStaleLocks(join(common,'worktrees','old'),now),[old]);
  assert.equal(existsSync(old),false);assert.equal(existsSync(root),false);
  assert.equal(existsSync(busy),true,'a lock a running git may hold is left alone');
 }finally{await rm(common,{recursive:true,force:true});}
});

test('an empty index lock a sandboxed git left behind is removed after the slowest git allowed; a written one waits hours',async()=>{
 const common=await mkdtemp(join(tmpdir(),'milo-locks-'));
 try{
  for(const n of ['empty','written','fresh'])await mkdir(join(common,'worktrees',n),{recursive:true});
  const [empty,written,fresh]=['empty','written','fresh'].map(n=>join(common,'worktrees',n,'index.lock'));
  await writeFile(empty,'');await writeFile(written,'DIRC');await writeFile(fresh,'');
  const now=Date.now(),then=(now-EMPTY_LOCK_MS-60000)/1000;
  utimesSync(empty,then,then);utimesSync(written,then,then);
  for(const name of ['written','fresh'])assert.deepEqual(await clearStaleLocks(join(common,'worktrees',name),now),[]);
  const {open,symlink}=await import('node:fs/promises');
  const held=await open(empty,'r+');
  try{assert.deepEqual(await clearStaleLocks(join(common,'worktrees','empty'),now),[]);}
  finally{await held.close();}
  await symlink(empty,join(common,'index.lock'));
  assert.deepEqual(await clearStaleLocks(common,now),[]);
  assert.deepEqual(await clearStaleLocks(join(common,'worktrees','empty'),now),[empty]);
  assert.equal(existsSync(written),true);assert.equal(existsSync(fresh),true);
 }finally{await rm(common,{recursive:true,force:true});}
});

test('a git command killed by its time limit says it timed out instead of a bare command failure',async()=>{
 const killed=await exec(process.execPath,['-e','setTimeout(()=>{},5000)'],{timeout:50}).catch(e=>e);
 const error=gitTimeout(killed,['fetch','--quiet','origin'],SLOW_GIT_MS);
 assert.equal(error.code,'ETIMEDOUT');assert.match(error.message,/^git fetch timed out after 15 minutes\.$/);
 const failed=Object.assign(Error('Command failed: git status'),{code:128});
 assert.equal(gitTimeout(failed,['status'],1000),failed,'other failures keep their git error');
});

test('host preparation refreshes every distinct saved object store, again on later turns, without changing work',async()=>{
 const temp=await mkdtemp(join(tmpdir(),'ws-agent-bases-')),dir=await realpath(temp),source=join(dir,'source'),bare=join(dir,'upstream.git'),primary=join(dir,'primary'),saved=join(dir,'saved'),linked=join(dir,'linked'),alias=join(dir,'alias'),other=join(dir,'other');
 const git=(path,args)=>exec('git',['-C',path,...args]).then(r=>r.stdout.trim());
 try{
  await mkdir(source);await git(source,['init','-q','-b','main']);
  const commit=async text=>{await writeFile(join(source,'base.txt'),text);await git(source,['add','base.txt']);await git(source,['-c','user.name=Fixture','-c','user.email=fixture@example.test','-c','commit.gpgsign=false','-c','core.hooksPath=/dev/null','commit','-qm',text]);return git(source,['rev-parse','HEAD']);};
  const head=await commit('one');await exec('git',['clone','--bare','-q',source,bare]);
  for(const path of [primary,saved,other]){await exec('git',['clone','-q',bare,path]);await git(path,['remote','set-url','origin',`https://github.com/${path===other?'unrelated/project':'owner/project'}.git`]);}
  await git(primary,['worktree','add','-q','-b','linked',linked]);await symlink(primary,alias,'dir');
  await writeFile(join(primary,'saved.patch'),'keep this candidate');await writeFile(join(saved,'uncommitted'),'keep this work');
  const tip=await commit('two');await git(source,['push',bare,'main']);
  const calls=[],timeouts=[],hostExec=async(binary,args,options)=>{
   if(args.includes('fetch')){calls.push([...args]);timeouts.push(options.timeout);const copy=[...args];copy[copy.indexOf('origin')]=bare;return exec(binary,copy,options);}
   return exec(binary,args,options);
  };
  const input={directories:[primary,alias,linked,saved,other],prs:[{repo:'owner/project',number:7,baseRefName:'main',headRefOid:head}],exec:hostExec};
  const prepared=await prepareAgentBases(input);
  assert.equal(calls.length,2,'linked aliases share a store; a standalone saved clone requires its own fetch');
  assert.ok(calls.every(c=>c.includes('--no-recurse-submodules')),'a base refresh never walks submodules');
  assert.ok(timeouts.every(t=>t===SLOW_GIT_MS),'a large checkout on an external drive gets time to fetch');
  await assert.rejects(prepareAgentBases({...input,directories:[saved],prs:[{...input.prs[0],publicationBase:head}]}),e=>/branch moved/.test(e.message)&&e.code==='base-moved');
  const followed=await prepareAgentBases({...input,directories:[saved],followAdvance:true,prs:[{...input.prs[0],publicationBase:head}]});
  assert.equal(followed.bases[0].sha,tip,'a verified fast-forward needs no second base preparation');
  assert.equal(prepared.bases.length,2);assert.ok(prepared.bases.every(b=>b.sha===tip));
  for(const path of [primary,saved,linked]){assert.equal(await git(path,['rev-parse','origin/main']),tip);assert.equal(await git(path,['rev-parse','HEAD']),head,'preparation does not rebase or reset the candidate');}
  assert.equal(await git(other,['rev-parse','origin/main']),head,'an unrelated repository never gets this base');
  assert.equal(await readFile(join(primary,'saved.patch'),'utf8'),'keep this candidate');assert.equal(await readFile(join(saved,'uncommitted'),'utf8'),'keep this work');
  const newer=await commit('three');await git(source,['push',bare,'main']);
  const next=await prepareAgentBases(input);assert.ok(next.bases.every(b=>b.sha===newer),'later agent turns receive a fresh base rather than the original startup receipt');
  await git(saved,['config','remote.origin.partialclonefilter','blob:none']);
  const hydrateCalls=[],historyCalls=[];
  const hydrationExec=(binary,args,options)=>{if(args.includes('diff'))hydrateCalls.push(args.slice(-2));if(args.includes('log'))historyCalls.push(args.at(-1));return hostExec(binary,args,options);};
  await prepareAgentBases({...input,directories:[saved],previousBases:prepared.bases,exec:hydrationExec});
  assert.deepEqual(hydrateCalls,[[tip,newer]],'the same head in the same store only needs newly introduced base blobs');
  await prepareAgentBases({...input,directories:[saved],previousBases:prepared.bases.map(b=>({...b,head:'different'})),exec:hydrationExec});
  assert.deepEqual(hydrateCalls[1],[head,newer],'a different PR head requires full hydration');
  assert.deepEqual(historyCalls,[`${newer}..${head}`],'unchanged PR history is already covered by the earlier verified receipt');
  const beforeReuse=calls.length;
  await prepareAgentBases({...input,directories:[saved],prs:[{...input.prs[0],publicationBase:newer}],previousBases:next.bases,exec:hydrationExec});
  assert.equal(calls.length,beforeReuse);
  assert.equal(hydrateCalls.length,2,'no repeated hydration for an identical prepared store and head');
  let active=0,peak=0,reads=0;
  await prepareAgentBases({...input,directories:[primary,alias,primary],exec:(binary,args,opts)=>{
   if(args.includes('--git-common-dir'))reads++;
   return hostExec(binary,args,opts);
  }});
  assert.equal(reads,1,'resolve duplicate checkout paths before probing Git');
  const slowHydration=async(binary,args,options)=>{if(!args.includes('diff'))return hostExec(binary,args,options);active++;peak=Math.max(peak,active);await new Promise(ok=>setTimeout(ok,50));try{return await hostExec(binary,args,options);}finally{active--;}};
  await Promise.all([7,8].map(number=>prepareAgentBases({...input,directories:[saved],prs:[{...input.prs[0],number}],exec:slowHydration})));
  assert.equal(peak,1,'repairs sharing a partial clone hydrate it one at a time');
  const before=calls.length,slowExec=async(binary,args,options)=>{if(args.includes('fetch'))await new Promise(ok=>setTimeout(ok,100));return hostExec(binary,args,options);};
  const parallel=await Promise.all([7,8].map(number=>prepareAgentBases({...input,directories:[primary],prs:[{...input.prs[0],number}],exec:slowExec})));
  assert.equal(calls.length-before,1,'different PRs sharing a Git store share the in-flight base fetch');
  assert.deepEqual(parallel.map(p=>p.bases[0].number),[7,8],'each repair keeps its own preparation receipt');
  let attempts=0;
  const raceExec=(binary,args,options)=>{
   if(args.includes('fetch')&&attempts++===0)throw Object.assign(Error('ref moved'),{stderr:`error: cannot lock ref 'refs/remotes/origin/main': is at ${newer} but expected ${head}`});
   return hostExec(binary,args,options);
  };
  assert.equal((await prepareAgentBases({...input,directories:[primary],exec:raceExec})).bases[0].sha,newer);
  assert.equal(attempts,2,'an external ref race is retried once using the same verified fetch');
  await assert.rejects(prepareAgentBases({...input,directories:[primary],exec:(binary,args,options)=>{if(args.includes('fetch'))throw Error('authentication failed');return hostExec(binary,args,options);}}),/authentication failed/,'an actual access failure is surfaced, never treated as a fetched base');
  // A base fetch alone does not bring in a fork's published head.
  const fork=await commit('fork change');
  await git(source,['push',bare,'HEAD:refs/pull/7/head']);
  const pub={...input,directories:[primary],prs:[{...input.prs[0],publicationBase:newer,headRefOid:fork}]};
  await prepareAgentBases(pub);
  assert.equal(await git(primary,['cat-file','-t',fork]),'commit');
  assert.equal(await git(primary,['rev-parse','HEAD']),head);
  await assert.rejects(prepareAgentBases({...pub,prs:[{...pub.prs[0],headRefOid:'f'.repeat(40)}]}),/could not verify refs\/pull\/7\/head/);
  const prompt=agentPreparationPrompt({...next,external:true,temp:join(dir,'tmp')});
  assert.match(prompt,/GOPATH and GOTMPDIR/);assert.match(prompt,/Git fixtures and temporary clones must use the configured work volume/);
  assert.match(prompt,/Configured storage: external drive/);assert.ok(prompt.includes(newer)&&prompt.includes(saved));
  assert.match(prompt,/not additional prerequisites/);assert.match(prompt,/human approval boundaries/);
 }finally{await rm(dir,{recursive:true,force:true});}
});

test('publication resolves the live base branch independently of PR metadata and rejects retargets',async()=>{
 const head='a'.repeat(40),old='b'.repeat(40),tip='c'.repeat(40);
 const pr={repo:'upstream/r',number:7,headRefName:'fix/hooks',headRefOid:head,baseRefName:'main',baseRefOid:old};
 const observed={state:'open',baseRepo:pr.repo,baseBranch:'main',headRepo:'author/r',headBranch:'fix/hooks',head};
 let fork=head;
 const gh=async([,path])=>{
  if(path==='repos/upstream/r/pulls/7')return JSON.stringify(observed);
  if(path==='repos/upstream/r/git/ref/heads/main')return tip;
  if(path==='repos/author/r/git/ref/heads/fix/hooks')return fork;
  assert.fail(path);
 };
 const read=()=>publicationBase(pr,'author/r',gh);
 assert.equal(await read(),tip);
 for(const [key,value] of Object.entries({state:'closed',baseRepo:'other/r',baseBranch:'release',headRepo:'other/r',headBranch:'other',head:tip})){
  const saved=observed[key];observed[key]=value;
  await assert.rejects(read,/no longer match/);observed[key]=saved;
 }
 fork=old;
 await assert.rejects(read,/fork branch/);
});

test('publication readback requires the fork, upstream pull ref and each GitHub signature',async()=>{
 const a='a'.repeat(40),b='b'.repeat(40),pr={repo:'up/r',number:7,baseRefName:'main',headRefName:'fix'};
 let pull=b,unsigned='';
 const gh=async([,path])=>{
  if(path.endsWith('/pulls/7'))return JSON.stringify({state:'open',baseRepo:'up/r',baseBranch:'main',headRepo:'me/r',headBranch:'fix',head:b});
  if(path.includes('/git/ref/pull/'))return pull;
  if(path.includes('/git/ref/heads/'))return b;
  const sha=path.split('/').at(-1);return JSON.stringify({sha,verified:sha!==unsigned,reason:'unsigned'});
 };
 const read=()=>verifyPublishedRefs(pr,'me/r',b,[a,b],gh);
 assert.deepEqual(await read(),{fork:b,pull:b,signatures:[a,b]});
 pull=a;await assert.rejects(read,/upstream pull ref/);
 pull=b;unsigned=a;await assert.rejects(read,/GitHub signature/);
});

test('preparation recovery is scoped, versioned and limited to typed tooling failures',()=>{
 const pr={number:7,headRefOid:'head'},run={id:'old',status:'completed',goal:{end:{kind:'blocked',head:'head'}},prNext:{7:{outcome:'tooling',reason:'The host checkout lacks live main abc, which is required to replay the preserved repair.'}}};
 assert.equal(preparationRecovery(run,pr),'host-preparation-v1:old');
 assert.equal(preparationRecovery(run,pr,[{preparationRecovery:'host-preparation-v1:old'}]),null);
 assert.equal(preparationRecovery({...run,agentPreparationVersion:1},pr),null);
 assert.equal(preparationRecovery(run,{...pr,headRefOid:'new'}),null);
 assert.equal(preparationRecovery({...run,status:'stopped'},pr),null);
 for(const outcome of [{outcome:'upstream',reason:run.prNext[7].reason},{outcome:'tooling',reason:'A human must complete the readiness declaration.'}])assert.equal(preparationRecovery({...run,prNext:{7:outcome}},pr),null);
 const live={...pr,id:'p'},failed={id:'failed',status:'failed',prHeads:{p:'head'},error:`Command failed: git -C /saved fetch --quiet origin main\nerror: cannot lock ref 'refs/remotes/origin/main': is at ${'a'.repeat(40)} but expected ${'b'.repeat(40)}`};
 assert.equal(preparationRecovery(failed,live),'host-preparation-ref-lock-v1:failed');
 assert.equal(preparationRecovery(failed,{...live,headRefOid:'changed'}),null);
 assert.equal(preparationRecovery({...failed,agentPreparationVersion:1},live),null);
 assert.equal(preparationRecovery(failed,live,[{preparationRecovery:'host-preparation-ref-lock-v1:failed'}]),null);
 const transport={...failed,error:'Command failed: git -C /saved fetch --quiet origin main\n'};
 assert.equal(preparationRecovery(transport,live),'host-preparation-fetch-v1:p:head');
 assert.equal(preparationRecovery({...transport,id:'a-later-attempt'},live,[{preparationRecovery:'host-preparation-fetch-v1:p:head'}]),null,'host transport recovery cannot repeat on the same head');
 assert.equal(preparationRecovery({...transport,error:transport.error+'fatal: authentication failed'},live),null,'access errors are not silently retried as interrupted transport');
 for(const step of [`diff --output=/dev/null ${'a'.repeat(40)} ${'b'.repeat(40)}`,`log -p --output=/dev/null ${'b'.repeat(40)}..head`])
  assert.equal(preparationRecovery({...failed,error:`Command failed: git -C /saved ${step}\n`},live),'host-preparation-fetch-v1:p:head','a cut-off partial-clone hydration is retried once like a cut-off fetch');
});

test('a pre-agent Git timeout gets one recovery on the same PR head',()=>{
 const pr={id:'p',headRefOid:'abc'},r={status:'failed',prHeads:{p:'abc'},error:'git diff timed out after 10 minutes.'};
 const key=preparationRecovery(r,pr);assert.ok(key);
 assert.equal(preparationRecovery(r,pr,[{preparationRecovery:key}]),null);
 assert.equal(preparationRecovery({...r,agentStartedAt:'yes'},pr),null);
 assert.equal(preparationRecovery(r,{...pr,headRefOid:'new'}),null);
});

test('index recovery stages only literal paths on the intended head',async t=>{
 const {stageRepair}=await import('../lib/agent-preparation.js');
 const dir=await mkdtemp(join(tmpdir(),'ws-staging-'));
 t.after(()=>rm(dir,{recursive:true,force:true}));
 const git=gitRunner(promisify(execFile)),message=join(dir,'handoff.txt');
 await git(dir,['init','-q']);
 await git(dir,['-c','user.name=Test','-c','user.email=t@example.org','-c','commit.gpgsign=false','commit','-q','--allow-empty','-m','start']);
 const head=await git(dir,['rev-parse','HEAD']);
 for(const file of ['a[1]','a1','other'])await writeFile(join(dir,file),'patch');
 for(const files of [['..'],['.'],['../other'],['a[1]']]){
  await writeFile(message+'.json',JSON.stringify({head,files}));
  assert.equal(await stageRepair(git,dir,'b'.repeat(40),message),false);
  assert.equal(await stageRepair(git,dir,head,message),files[0]==='a[1]');
 }
 assert.equal(await git(dir,['diff','--cached','--name-only']),'a[1]');
});

test('Airflow provider recovery uses the focused path before expensive environment setup',()=>{
 const advice=agentPreparationPrompt({repo:'Apache/Airflow'});
 assert.match(advice,/uv run --project .*pytest/);
 assert.match(advice,/compatible CI image/);
 assert.doesNotMatch(agentPreparationPrompt({repo:'o/r'}),/Breeze/);
});

test('publication retries lost reads but never retries a verified branch change',async()=>{
 const head='a'.repeat(40),base='b'.repeat(40),pr={repo:'o/r',number:7,headRefName:'fix',headRefOid:head};
 const observed={state:'open',baseRepo:'O/R',baseBranch:'main',headRepo:'Me/R',headBranch:'fix',head};
 let reads=0,moved=false;
 const gh=async([,path])=>{
  if(path.endsWith('/pulls/7'))return JSON.stringify(observed);
  if(path.endsWith('/main'))return base;
  reads++;
  if(moved)return base;
  if(reads===1)throw Error('connection reset');
  return head;
 };
 assert.equal(await publicationBase(pr,'me/r',gh),base);
 assert.equal(reads,2);
 moved=true;
 await assert.rejects(publicationBase(pr,'me/r',gh),{code:'published-head'});
 assert.equal(reads,3);
 await assert.rejects(publicationBase(pr,'me/r',async()=>{throw Error('GitHub rate limit exceeded');}),{code:'ref-unavailable'});
});
