// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,readFile,chmod} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync,spawnSync} from 'node:child_process';
import {priorityCommand,remoteExecutor} from '../lib/compute.js';

test('a lower priority wraps the agent so it still is the process Warp Speed stops',()=>{
 assert.deepEqual(priorityCommand('codex',['exec'],'normal','darwin'),{binary:'codex',args:['exec']});
 assert.deepEqual(priorityCommand('codex',['exec'],'low','darwin'),{binary:'/usr/sbin/taskpolicy',args:['-c','utility','codex','exec']});
 assert.deepEqual(priorityCommand('codex',['exec'],'background','darwin'),{binary:'/usr/sbin/taskpolicy',args:['-b','codex','exec']});
 assert.deepEqual(priorityCommand('codex',['exec'],'low','linux'),{binary:'nice',args:['-n','10','codex','exec']});
 assert.deepEqual(priorityCommand('codex',['exec'],'low','win32'),{binary:'codex',args:['exec']});
});

test('taskpolicy runs the agent itself under the clamp on this Mac',{skip:process.platform!=='darwin'},()=>{
 const {binary,args}=priorityCommand('/bin/sh',['-c','echo $$'],'low');
 const r=spawnSync(binary,args,{encoding:'utf8'});
 assert.equal(r.status,0);assert.match(r.stdout.trim(),/^\d+$/);
});

/* The remote machine is a directory here and ssh a stand-in that runs the remote command locally, so the turn's git
   push, fetch, patches and the rsync of Warp Speed's guidance all really run. */
async function rig(){
 const top=await mkdtemp(join(tmpdir(),'remote-')),bin=join(top,'bin');await mkdir(bin);
 const ssh=join(bin,'ssh');
 await writeFile(ssh,'#!/bin/sh\nwhile [ "$1" = "-o" ]; do shift 2; done\nshift\nexec /bin/sh -c "$*"\n');await chmod(ssh,0o755);
 const git=(cwd,...a)=>execFileSync('git',['-C',cwd,...a],{encoding:'utf8'}).trim();
 const origin=join(top,'origin');await mkdir(origin);git(origin,'init','-q','-b','fix');git(origin,'config','user.email','t@t');git(origin,'config','user.name','t');
 await writeFile(join(origin,'a.txt'),'one\n');git(origin,'add','.');git(origin,'commit','-qm','one');
 const warpspeedRoot=join(top,'warpspeed');await mkdir(join(warpspeedRoot,'library'),{recursive:true});
 await writeFile(join(warpspeedRoot,'SKILL.md'),'skill\n');await writeFile(join(warpspeedRoot,'library','ref.md'),'ref\n');
 return {top,ssh,git,worktree:origin,warpspeedRoot,remoteRoot:join(top,'box')};
}

test('a remote turn takes the worktree there as git and brings the agent\'s commits and edits back',async()=>{
 const {ssh,git,worktree,warpspeedRoot,remoteRoot}=await rig();
 await writeFile(join(worktree,'a.txt'),'one\nlocal edit\n');await writeFile(join(worktree,'new.txt'),'untracked\n');
 const x=remoteExecutor({host:'box',root:remoteRoot},{warpspeedRoot,worktree,ssh});
 const {dir,branch}=await x.prepare();
 assert.equal(branch,'fix');
 assert.equal(await readFile(join(dir,'a.txt'),'utf8'),'one\nlocal edit\n','uncommitted edits go over');
 assert.equal(await readFile(join(dir,'new.txt'),'utf8'),'untracked\n','new files go over');
 assert.equal(await readFile(join(x.warpspeed,'library','ref.md'),'utf8'),'ref\n','Warp Speed\'s guidance is mirrored');
 const c=x.command({args:['exec','-C',worktree,'--add-dir',warpspeedRoot,'-'],input:`Read ${warpspeedRoot}/SKILL.md in ${worktree}`});
 assert.equal(c.binary,ssh);
 assert.ok(c.args.at(-1).includes(`'-C' '${dir}'`)&&!c.args.at(-1).includes(worktree),'paths are made remote');
 assert.equal(c.input,`Read ${x.warpspeed}/SKILL.md in ${dir}`);
 // The agent commits one change and leaves another uncommitted, there.
 git(dir,'config','user.email','t@t');git(dir,'config','user.name','t');
 await writeFile(join(dir,'b.txt'),'agent commit\n');git(dir,'add','b.txt');git(dir,'commit','-qm','agent');
 await writeFile(join(dir,'c.txt'),'agent edit\n');
 const head=git(dir,'rev-parse','HEAD');
 const r=await x.collect();
 assert.equal(r.moved,true);assert.equal(r.after,head);
 assert.equal(git(worktree,'rev-parse','HEAD'),head,'the agent\'s commit is fast-forwarded in');
 assert.equal(await readFile(join(worktree,'c.txt'),'utf8'),'agent edit\n');
 assert.equal(await readFile(join(worktree,'a.txt'),'utf8'),'one\nlocal edit\n','the local edits come back through the turn');
 assert.equal(await readFile(join(worktree,'new.txt'),'utf8'),'untracked\n');
 assert.match(git(worktree,'stash','list'),/warpspeed remote turn/,'and a copy of them is kept');
 assert.deepEqual(await x.check('git'),{reachable:true,git:true,agent:true});
});

test('a second turn reuses the clone, and a turn with no commit still brings its edits back',async()=>{
 const {ssh,git,worktree,warpspeedRoot,remoteRoot}=await rig();
 const x=remoteExecutor({host:'box',root:remoteRoot},{warpspeedRoot,worktree,ssh});
 await x.prepare();await writeFile(join(x.dir,'stale.txt'),'left from before\n');
 await x.prepare();
 assert.equal(existsSync(join(x.dir,'stale.txt')),false,'the clone is reset to the worktree each turn');
 await writeFile(join(x.dir,'a.txt'),'one\nedited there\n');
 const before=git(worktree,'rev-parse','HEAD'),r=await x.collect();
 assert.equal(r.moved,false);assert.equal(r.uncommitted,true);
 assert.equal(git(worktree,'rev-parse','HEAD'),before);
 assert.equal(await readFile(join(worktree,'a.txt'),'utf8'),'one\nedited there\n');
 const down=remoteExecutor({host:'box',root:remoteRoot},{warpspeedRoot,worktree,ssh:'/nonexistent/ssh'});
 assert.equal((await down.check()).reachable,false);
});

test('the Codex conversation goes over before a turn and comes back after it',async()=>{
 const {top,ssh,worktree,warpspeedRoot,remoteRoot}=await rig();
 const here=join(top,'here-codex'),there=join(top,'there-home'),id='019e0000-aaaa-bbbb-cccc-000000000001';
 const rel=`sessions/2026/11/03/rollout-2026-11-03T10-00-00-${id}.jsonl`;
 await mkdir(join(here,'sessions/2026/11/03'),{recursive:true});await writeFile(join(here,rel),'{"turn":1}\n');
 const x=remoteExecutor({host:'box',root:remoteRoot},{warpspeedRoot,worktree,ssh,env:{...process.env,HOME:there}});
 await x.sessionTo(join(here,rel),here);
 assert.equal(await readFile(join(there,'.codex',rel),'utf8'),'{"turn":1}\n');
 await writeFile(join(there,'.codex',rel),'{"turn":1}\n{"turn":2,"text":"é"}\n');
 assert.equal(await x.sessionFrom(id,here),join(here,rel));
 assert.equal(await readFile(join(here,rel),'utf8'),'{"turn":1}\n{"turn":2,"text":"é"}\n');
 assert.equal(await x.sessionFrom('bad id;rm',here),null);
 assert.equal(await x.sessionFrom('019e0000-none',here),null);
 await x.sessionTo(join(top,'elsewhere.jsonl'),here);
});

test('the scheduled daytime Mac policy can execute a local worker',{skip:process.platform!=='darwin'},async()=>{
 const {localPriority}=await import('../lib/worker-pool.js');
 const priority=localPriority({workerPool:{schedule:true}},'low',new Date(2026,11,14,11));
 const {binary,args}=priorityCommand('/usr/bin/true',[],priority);
 assert.equal(priority,'background');
 const result=spawnSync(binary,args,{encoding:'utf8'});
 assert.equal(result.status,0,result.stderr);
});
