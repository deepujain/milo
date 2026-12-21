// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,readFile,rm,realpath,symlink,chmod} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFile,spawn} from 'node:child_process';
import {promisify} from 'node:util';
import {openManifest,recordEntry,closeManifest,readEntries,cwdProtect} from '../lib/run-manifest.js';
import {sweepDisk} from '../lib/disk-sweep.js';
import {createDiskAdmission} from '../lib/disk-admission.js';

const run=promisify(execFile),GiB=2**30;
const repo=new URL('..',import.meta.url).pathname;
const CLEANUP=join(repo,'library','scripts','cleanup-run.sh'),BOUNDED=join(repo,'library','scripts','run-bounded.sh'),SHIM=join(repo,'scripts','agent-shim.mjs');

/* A docker that logs every call and answers the label queries a run's cleanup makes. */
async function fakeDocker(dir,{containers='',images='',volumes='',rows={}}={}){
 const bin=join(dir,'bin'),log=join(dir,'docker.log');await mkdir(bin,{recursive:true});
 await writeFile(join(bin,'docker'),`#!/bin/sh
echo "$*" >> '${log}'
case "$*" in
 "info"*) exit 0;;
 "ps -aq --filter label="*) printf '${containers}';;
 "images -q --filter label="*) printf '${images}';;
 "volume ls -q --filter label="*) printf '${volumes}';;
 "image inspect -f"*) echo 1073741824;;
 "ps -a --filter label="*) printf '${rows.containers||''}';;
 "images --filter label="*) printf '${rows.images||''}';;
 "volume ls --filter label="*) printf '${rows.volumes||''}';;
esac
exit 0
`);await chmod(join(bin,'docker'),0o755);
 await writeFile(join(bin,'colima'),'#!/bin/sh\nexit 1\n');await chmod(join(bin,'colima'),0o755);
 const env={...process.env,PATH:`${bin}:${process.env.PATH}`};
 const exec=(c,a,o={})=>run(c,a,{...o,env});
 return {bin,log,env,exec,calls:async()=>(await readFile(log,'utf8').catch(()=>'')).split('\n').filter(Boolean)};
}
async function fixture(t){
 const root=await realpath(await mkdtemp(join(tmpdir(),'sf-disk-')));t.after(()=>rm(root,{recursive:true,force:true}));
 const dataDir=join(root,'data');await mkdir(dataDir,{recursive:true});return {root,dataDir};
}

test('a run that fails mid-E2E leaves no image, container, volume or temporary folder, and writes its Cleanup line',async t=>{
 const {root,dataDir}=await fixture(t),d=await fakeDocker(root,{containers:'c1\n',images:'i1\n',volumes:'v1\n'});
 const ix=await openManifest({dataDir,run:{id:'run-e2e-1'},scratchRoot:join(dataDir,'scratch')});
 await mkdir(join(ix.scratch,'e2e','node_modules'),{recursive:true});await writeFile(join(ix.scratch,'e2e','out.log'),'x');
 const temp=join(root,'work','tmp-e2e');await mkdir(temp,{recursive:true});
 await recordEntry(ix.file,{kind:'path',path:temp});
 for(const e of [{kind:'label'},{kind:'image',ref:'e2e:test'},{kind:'container',name:'e2e-db'},{kind:'volume',name:'e2e-data'}])await recordEntry(ix.file,e);
 const closed=await closeManifest({dataDir,id:'run-e2e-1',exec:d.exec,cleanupScript:CLEANUP});
 assert.equal(existsSync(ix.scratch),false,'scratch is gone');
 assert.equal(existsSync(temp),false,'temporary folder is gone');
 const calls=await d.calls();
 for(const want of ['rm -f -v c1','rm -f -v e2e-db','image rm i1','image rm e2e:test','volume rm v1','volume rm e2e-data','builder prune -f'])assert.ok(calls.includes(want),`docker ${want}`);
 assert.ok(calls.indexOf('builder prune -f')>calls.indexOf('volume rm v1'),'builder prune runs after the run\'s objects are removed');
 assert.match(closed.line,/^Cleanup: (✅|🔴) /);
 assert.equal(closed.icon,'✅');
 const again=await closeManifest({dataDir,id:'run-e2e-1',exec:d.exec,cleanupScript:CLEANUP});
 assert.equal(again.line,closed.line,'closing twice reports the same receipt');
});

test('a run that created nothing reports ➖ and one that cannot remove something reports 🔴 with the reason',async t=>{
 const {root,dataDir}=await fixture(t),d=await fakeDocker(root);
 const a=await openManifest({dataDir,run:{id:'run-empty'},scratchRoot:join(dataDir,'scratch')});
 assert.match((await closeManifest({dataDir,id:'run-empty',exec:d.exec,cleanupScript:CLEANUP})).line,/^Cleanup: ✅ removed 1 folder/,'only its own scratch');
 const b=await openManifest({dataDir,run:{id:'run-kept'},scratchRoot:join(dataDir,'scratch')});
 const live=join(root,'live-work');await mkdir(live,{recursive:true});await recordEntry(b.file,{kind:'path',path:live});
 const closed=await closeManifest({dataDir,id:'run-kept',exec:d.exec,cleanupScript:CLEANUP,protect:async p=>p===live?'a live process works in this folder':null});
 assert.equal(closed.icon,'🔴');assert.match(closed.line,/live-work \(a live process works in this folder\)/);
 assert.equal(existsSync(live),true);assert.ok(a);
});

test('killing the agent during a Docker build: the next startup sweep ends its processes and removes the build leftovers',async t=>{
 const {root,dataDir}=await fixture(t),d=await fakeDocker(root,{images:'buildlayer1\n'});
 const ix=await openManifest({dataDir,run:{id:'run-killed'},scratchRoot:join(dataDir,'scratch')});
 const agent=spawn('sh',['-c','sleep 300 & sleep 300'],{detached:true,stdio:'ignore'});agent.unref();
 const started=(await run('ps',['-o','lstart=','-p',String(agent.pid)])).stdout.trim();
 await recordEntry(ix.file,{kind:'pgroup',pgid:agent.pid,started});
 await recordEntry(ix.file,{kind:'label'});await recordEntry(ix.file,{kind:'image',ref:'app:build'});
 const out=await sweepDisk({dataDir,exec:d.exec,cleanupScript:CLEANUP,alive:()=>false,docker:join(d.bin,'docker')});
 assert.equal(out.closed.length,1);
 assert.throws(()=>process.kill(-agent.pid,0),'the killed run\'s process group is gone');
 const calls=await d.calls();
 assert.ok(calls.includes('image rm buildlayer1')&&calls.includes('image rm app:build')&&calls.includes('builder prune -f'));
 assert.equal(existsSync(ix.scratch),false);
});

test('with a 50 GB floor and 45 GB free a new run refuses to start and the sweep is asked to run',async()=>{
 let asked=0;
 const disk=createDiskAdmission({probe:async()=>45*GiB,onShort:()=>asked++,floor:50*GiB});
 await assert.rejects(disk.reserve('r1',{command:'launch'}),e=>e.diskHold&&/below the 50\.0 GiB floor/.test(e.message));
 assert.ok(asked>0);
 const ok=createDiskAdmission({probe:async()=>60*GiB,onShort:()=>asked=-100,floor:50*GiB});
 await ok.reserve('r2',{command:'launch'});assert.ok(asked>0,'above the floor nothing is swept');
});

test('a hanging turbo is killed at its limit with no stray child processes, and only a distinct check can follow',async t=>{
 const {root,dataDir}=await fixture(t),bin=join(root,'tools');await mkdir(bin,{recursive:true});
 const marker=`sfhang${process.pid}${Date.now()}`;
 await writeFile(join(bin,'turbo'),`#!/bin/sh\nexport SFMARK=${marker}\nsleep 300 &\nsleep 301\n`);await chmod(join(bin,'turbo'),0o755);
 const ix=await openManifest({dataDir,run:{id:'run-hang'},scratchRoot:join(dataDir,'scratch')});
 const shims=join(root,'shims');await mkdir(shims,{recursive:true});
 const env={...process.env,PATH:`${shims}:${bin}:${process.env.PATH}`,MILO_SHIMS:shims,MILO_MANIFEST:ix.file,MILO_RUN:'run-hang',MILO_RUN_BOUNDED:BOUNDED,MILO_BOUND_MINUTES:'3s'};
 const started=Date.now();
 const code=await new Promise(ok=>spawn(process.execPath,[SHIM,'turbo','run','build'],{env,stdio:'ignore'}).on('exit',ok));
 assert.equal(code,124);assert.ok(Date.now()-started<20000);
 const entries=await readEntries(ix.file);
 assert.ok(entries.some(e=>e.kind==='commandTimeout'&&/turbo run build/.test(e.cmd)),'the timeout is recorded for the worker');
 assert.ok(entries.some(e=>e.kind==='heavyDone'));
 assert.ok(!entries.some(e=>e.kind==='timeout'),'a draining older server must not kill the worker');
 await writeFile(join(bin,'turbo'),'#!/bin/sh\necho checked\n');
 const check=(...args)=>run(process.execPath,[SHIM,'turbo',...args],{env,timeout:6000});
 await assert.rejects(check('run','build'),e=>e.code===124&&/already timed out/.test(e.stderr));
 assert.equal((await check('run','focused')).stdout.trim(),'checked');
 await recordEntry(ix.file,{kind:'timeout',cmd:'turbo run legacy',minutes:30});
 await assert.rejects(check('run','legacy'),e=>e.code===124&&/already timed out/.test(e.stderr));
 assert.equal((await readEntries(ix.file)).filter(e=>e.kind==='heavy').length,2);
 const left=await run('sh',['-c',`ps -Eww -ax -o pid=,command= | grep SFMARK=${marker} | grep -v grep || true`]);
 assert.equal(left.stdout.trim(),'','no child of the timed-out command is left');
});

test('docker builds are labelled and recorded; a clone onto the internal drive is refused; the PR checkout is allowed',async t=>{
 const {root,dataDir}=await fixture(t),d=await fakeDocker(root);
 const ix=await openManifest({dataDir,run:{id:'run-shim'},scratchRoot:join(dataDir,'scratch')});
 const shims=join(root,'shims');await mkdir(shims,{recursive:true});
 const home=join(root,'worktrees','o','r');await mkdir(home,{recursive:true});
 const env={...d.env,PATH:`${shims}:${d.env.PATH}`,MILO_SHIMS:shims,MILO_MANIFEST:ix.file,MILO_RUN:'run-shim',MILO_PR:'o/r#5',MILO_CHECKOUT_HOMES:home};
 const shim=(name,args,cwd=root)=>new Promise(ok=>{let err='';const c=spawn(process.execPath,[SHIM,name,...args],{env,cwd});c.stderr.on('data',b=>err+=b);c.on('exit',code=>ok({code,err}));});
 assert.equal((await shim('docker',['build','-t','app:pr5','.'])).code,0);
 assert.ok((await d.calls()).includes('build --label milo.run=run-shim --label milo.pr=o/r#5 -t app:pr5 .'));
 const refused=await shim('git',['clone','https://github.com/o/r',join(root,'r-base')]);
 assert.equal(refused.code,1);assert.match(refused.err,/internal drive, which is not allowed/);
 assert.equal(existsSync(join(root,'r-base')),false);
 const src=join(root,'src');await run('git',['init','-q',src]);await run('git',['-C',src,'-c','user.email=t@t','-c','user.name=t','commit','-q','--allow-empty','-m','x']);
 assert.equal((await shim('git',['-C',src,'worktree','add','-q','--detach',join(home,'pr-5')])).code,0);
 assert.equal((await shim('git',['-C',src,'worktree','add','-q','-b','fix/7',join(home,'issue-7-2')])).code,0);
 const entries=await readEntries(ix.file);
 assert.ok(entries.some(e=>e.kind==='checkout'&&e.path.endsWith('/o/r/issue-7-2')),'a numbered launch checkout survives cleanup');
 assert.ok(entries.some(e=>e.kind==='image'&&e.ref==='app:pr5'));
 assert.ok(entries.some(e=>e.kind==='checkout'&&e.path.endsWith('/o/r/pr-5')),'the PR checkout is recorded as lasting');
 assert.equal((await shim('git',['-C',src,'worktree','add','-q','--detach',join(home,'pr-5-base')])).code,1,'a base copy beside it is refused');
});

test('only local fixture clones inside the same run scratch are allowed on internal storage',async t=>{
 const {root,dataDir}=await fixture(t);
 const ix=await openManifest({dataDir,run:{id:'run-local'},scratchRoot:join(dataDir,'scratch')});
 const env={...process.env,MILO_MANIFEST:ix.file,MILO_RUN:ix.run,TMPDIR:ix.scratch};
 const dir=(await run(process.execPath,[SHIM,'mktemp','-d'],{env})).stdout.trim(),remote=join(dir,'remote.git');
 assert.equal(join(dir,'..'),ix.scratch);
 await run('git',['init','-q','--bare',remote]);
 const clone=(...args)=>run(process.execPath,[SHIM,'git','clone',...args],{cwd:dir,env});
 for(const flag of ['-q','-qn']){
  const dest=join(dir,'checkout'+flag);
  await clone(flag,'--no-local',remote,dest);
  assert.ok(existsSync(join(dest,'.git')));
  assert.ok((await readEntries(ix.file)).some(e=>e.kind==='clone'&&e.path===dest));
 }
 await symlink(root,join(dir,'escape'));
 await assert.rejects(run(process.execPath,[SHIM,'git','-c','protocol.file.allow=always','clone','--no-local',remote,'copy'],{cwd:dir,env}),e=>e.code===1&&/internal drive/.test(e.stderr));
 await run(process.execPath,[SHIM,'git','-C',dir,'clone','-qn','--no-local',remote,'local'],{env});
 const outside=join(root,'outside.git');
 await run('git',['init','-q','--bare',outside]);
 for(const args of [['--no-local',remote,join(root,'copy')],['--no-local',remote,'escape/copy'],
    ['--no-local',outside,'copy'],['--no-local','https://example.invalid/repo','copy'],['--no-local',remote,'escape/../copy'],
    ['--separate-git-dir',join(root,'meta'),'--no-local',remote,'copy'],['--no-local',remote,'checkout-q']]){
  await assert.rejects(clone(...args),e=>e.code===1&&/internal drive/.test(e.stderr));
 }
 assert.ok(!existsSync(join(root,'copy')));
});

test('merging a PR deletes its checkouts and images within one sweep',async t=>{
 const {root,dataDir}=await fixture(t);
 const d=await fakeDocker(root,{rows:{images:'img5\\t\\to/r#5\\nimg6\\t\\to/r#6\\n'}});
 const src=join(root,'src'),wt=join(root,'worktrees','o','r','pr-5');
 await run('git',['init','-q',src]);await run('git',['-C',src,'-c','user.email=t@t','-c','user.name=t','commit','-q','--allow-empty','-m','x']);
 await mkdir(join(root,'worktrees','o','r'),{recursive:true});await run('git',['-C',src,'worktree','add','-q','--detach',wt]);
 const ix=await openManifest({dataDir,run:{id:'run-pr5'},scratchRoot:join(dataDir,'scratch'),prs:['o/r#5']});
 await recordEntry(ix.file,{kind:'checkout',path:wt});
 await closeManifest({dataDir,id:'run-pr5',exec:d.exec,cleanupScript:CLEANUP});
 assert.equal(existsSync(wt),true,'the checkout stays while the PR is open');
 const out=await sweepDisk({dataDir,exec:d.exec,cleanupScript:CLEANUP,alive:()=>false,prs:[{repo:'o/r',number:5,state:'MERGED'},{repo:'o/r',number:6,state:'OPEN'}],docker:join(d.bin,'docker')});
 assert.equal(existsSync(wt),false,'merged PR checkout deleted');
 const calls=await d.calls();
 assert.ok(calls.includes('image rm img5'),'merged PR image deleted');
 assert.ok(!calls.includes('image rm img6'),'open PR image kept');
 assert.deepEqual(out.checkouts,[wt]);
});

test('Milo scratch goes after a week untouched, unless a file inside changed or it is the live temp folder',async t=>{
 const {root,dataDir}=await fixture(t);
 const ws=join(root,'.ws-tmp'),stale=join(ws,'recover-1'),fresh=join(ws,'native-2'),tmp=join(ws,'tmp');
 for(const p of [stale,fresh,tmp])await mkdir(p,{recursive:true});
 await writeFile(join(stale,'a'),'a');await writeFile(join(fresh,'b'),'b');
 for(const p of [join(stale,'a'),stale,join(fresh,'b'),tmp])await run('touch',['-t','202001010000',p]);
 await writeFile(join(fresh,'new'),'n');await run('touch',['-t','202001010000',fresh]);
 const out=await sweepDisk({dataDir,exec:run,cleanupScript:CLEANUP,alive:()=>false,scratchDirs:[ws],docker:'/nonexistent-docker'});
 assert.equal(existsSync(stale),false);
 assert.equal(existsSync(fresh),true,'a recent write one level down keeps the folder');
 assert.equal(existsSync(tmp),true,'the shared temp folder is never swept');
 assert.ok(out.scratch.includes(stale));
});

test('the latest Spark image, links into the external drive and a live run folder all survive a sweep',async t=>{
 const {root,dataDir}=await fixture(t);
 const d=await fakeDocker(root,{rows:{images:'sparkimg\\tdead\\t\\nother\\tdead\\t\\n'}});
 const worktrees=join(root,'worktrees'),ext=join(root,'Volumes','TimeMachine','Milo');
 await mkdir(join(ext,'o','far','pr-1'),{recursive:true});await writeFile(join(ext,'o','far','pr-1','.git'),'gitdir: /nowhere/.git/worktrees/pr-1\n');
 await mkdir(join(worktrees,'o'),{recursive:true});await symlink(join(ext,'o','far'),join(worktrees,'o','far'),'dir');
 const liveTree=join(worktrees,'o','near','pr-2'),orphan=join(worktrees,'o','near','pr-3');
 for(const p of [liveTree,orphan]){await mkdir(p,{recursive:true});await writeFile(join(p,'.git'),'gitdir: /nowhere/.git/worktrees/x\n');}
 const scratch=join(dataDir,'scratch','oldrun');await mkdir(scratch,{recursive:true});
 await run('touch',['-t','202001010000',scratch]);
 const protect=async p=>cwdProtect([join(liveTree,'src')])(p);
 const out=await sweepDisk({dataDir,exec:d.exec,cleanupScript:CLEANUP,alive:()=>false,worktrees,externalRoot:ext,protect,protectImage:async id=>id==='sparkimg'?'latest deployable image':null,docker:join(d.bin,'docker')});
 const calls=await d.calls();
 assert.ok(!calls.includes('image rm sparkimg'),'latest Spark image kept');
 assert.ok(calls.includes('image rm other'));
 assert.equal(existsSync(join(ext,'o','far','pr-1')),true,'nothing behind a link into the external drive is swept');
 assert.equal(existsSync(join(worktrees,'o','far')),true,'the link itself stays');
 assert.equal(existsSync(liveTree),true,'the folder a live process works in stays');
 assert.equal(existsSync(orphan),false,'a worktree whose repository is gone is removed');
 assert.equal(existsSync(scratch),false,'scratch older than a week is removed');
 assert.deepEqual(out.orphans,[orphan]);
});

test('cleanup protects only folders that hold a live working folder, not everything beneath one',()=>{
 const p=cwdProtect(['/Users/me','/Users/me/w/pr-1/src']);
 assert.ok(p('/Users/me/w/pr-1'));assert.ok(p('/Users/me/w/pr-1/src'));
 assert.equal(p('/Users/me/w/pr-2'),null);
});

test('a nested lint command losing the shim variable skips another generated wrapper on PATH',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'ws-shim-loop-'));t.after(()=>rm(dir,{recursive:true,force:true}));
 const stub=join(dir,'git');
 await writeFile(stub,'#!/bin/sh\n# /another/scripts/agent-shim.mjs git\nexit 99\n',{mode:0o755});
 const env={...process.env,PATH:dir+':'+process.env.PATH};delete env.MILO_SHIMS;
 const result=await run(process.execPath,[SHIM,'git','--version'],{env,timeout:5000});
 assert.match(result.stdout,/git version/);
 await assert.rejects(run(process.execPath,[SHIM,'git','--version'],{env:{...env,MILO_SHIM_DEPTH:'24'}}),/recursive tool dispatch/);
});

test('only a matching PR and SHA allow the managed detached publication checkout',async t=>{
 const {root,dataDir}=await fixture(t),d=await fakeDocker(root);
 const ix=await openManifest({dataDir,run:{id:'publication'},scratchRoot:join(dataDir,'scratch')});
 const home=join(root,'repo'),sha='a'.repeat(40);
 await mkdir(home);
 await writeFile(join(d.bin,'git'),'#!/bin/sh\nexit 0\n',{mode:0o755});
 const env={...d.env,MILO_MANIFEST:ix.file,MILO_CHECKOUT_HOMES:home,MILO_PR:'org/repo#5'};
 const add=(pr,oid,flag='--detach')=>run(process.execPath,[SHIM,'git','worktree','add',flag,join(home,`pr-${pr}-publish-${sha.slice(0,12)}`),oid],{env});
 await add(5,sha);
 await assert.rejects(add(6,sha),/internal drive/);
 await assert.rejects(add(5,'b'.repeat(40)),/internal drive/);
 await assert.rejects(add(5,sha,'--force'),/internal drive/);
 assert.equal((await readEntries(ix.file)).filter(e=>e.kind==='checkout').length,1);
});
test('Breeze checks fail fast when Docker is unavailable, while help still works',async t=>{
 const {root,dataDir}=await fixture(t),d=await fakeDocker(root);
 const ix=await openManifest({dataDir,run:{id:'breeze'},scratchRoot:join(dataDir,'scratch')});
 const breeze=join(d.bin,'breeze');
 await writeFile(breeze,'#!/bin/sh\necho invoked\n',{mode:0o755});
 const call=(...args)=>run(process.execPath,[SHIM,...args],{env:{...d.env,MILO_MANIFEST:ix.file}});
 await assert.rejects(call('breeze','run','pytest'),e=>e.code===75&&/prerequisite/.test(e.stderr));
 await assert.rejects(call('milo-bound','30',breeze,'testing','helm-tests'),e=>e.code===75);
 assert.match((await call('breeze','run','--help')).stdout,/invoked/);
 await writeFile(join(d.bin,'docker'),'#!/bin/sh\necho 27.0\n');
 assert.match((await call('breeze','run','pytest')).stdout,/invoked/);
});

test('an interrupted Git switch leaves the worker free to inspect and recover the checkout',async t=>{
 const {root,dataDir}=await fixture(t),bin=join(root,'tools');
 await mkdir(bin);
 const git=join(bin,'git');
 await writeFile(git,'#!/bin/sh\nsleep 60\n',{mode:0o755});
 const ix=await openManifest({dataDir,run:{id:'git-hang'},scratchRoot:join(dataDir,'scratch')});
 const env={...process.env,PATH:bin+':'+process.env.PATH,MILO_MANIFEST:ix.file,MILO_RUN_BOUNDED:BOUNDED,MILO_BOUND_MINUTES:'1s',MILO_CHECKOUT_HOMES:root};
 const call=(...args)=>run(process.execPath,[SHIM,'git','-C',root,...args],{env,timeout:8000});
 const change=['switch','-c','repair','base'];
 await assert.rejects(call(...change),e=>e.code===124&&/Inspect HEAD/.test(e.stderr));
 await writeFile(git,'#!/bin/sh\necho "$MILO_HEAVY_HELD"\n');
 await assert.rejects(call(...change),e=>e.code===124&&/already timed out/.test(e.stderr));
 for(const args of [['status'],['checkout','-p'],['checkout','--pathspec-from-file=-'],['push','origin','head']])
  assert.equal((await call(...args)).stdout.trim(),'');
 env.MILO_BOUND_MINUTES='30';
 const wrapper=join(bin,'limit');
 await writeFile(wrapper,'#!/bin/sh\necho "$1"\n',{mode:0o755});
 env.MILO_RUN_BOUNDED=wrapper;
 assert.equal((await call('checkout','other')).stdout.trim(),'15');
 assert.equal((await call('worktree','add','pr-7','HEAD')).stdout.trim(),'15');
 assert.equal((await readEntries(ix.file)).filter(e=>e.kind==='commandTimeout').length,1);
});

test('legacy temporary worktree entries cannot remove a numbered launch checkout',async t=>{
 const {root,dataDir}=await fixture(t),d=await fakeDocker(root);
 const ix=await openManifest({dataDir,run:{id:'retry-work'},scratchRoot:join(dataDir,'scratch')});
 const tree=join(root,'issue-42-2');
 await mkdir(tree);await writeFile(join(tree,'pending'),'reviewed change');
 await recordEntry(ix.file,{kind:'worktree',path:tree});
 await closeManifest({dataDir,id:ix.run,exec:d.exec,cleanupScript:CLEANUP});
 assert.equal(await readFile(join(tree,'pending'),'utf8'),'reviewed change');
});
