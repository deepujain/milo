// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {mkdtemp,mkdir,writeFile,utimes,rm,stat} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {adoptStrays,staleCopies,writeShellProfiles} from '../lib/stray-copies.js';
import {sweepClosedPRs} from '../lib/disk-sweep.js';
import {fileURLToPath} from 'node:url';
const CLEANUP=fileURLToPath(new URL('../library/scripts/cleanup-run.sh',import.meta.url));

const run=promisify(execFile);
const exec=(cmd,args,o)=>run(cmd,args,o);
const git=(cwd,...a)=>run('git',['-C',cwd,...a]);
const old=new Date(Date.now()-5*3600000);

async function repo(){
 const home=await mkdtemp(join(tmpdir(),'stray-'));
 const main=join(home,'pr-12');
 await mkdir(main);await git(main,'init','-q','-b','main');
 await git(main,'-c','user.email=t@t','-c','user.name=t','commit','-q','--allow-empty','-m','base');
 return {home,main};
}
const age=async p=>{await utimes(p,old,old);};

test('sandboxed Mac worker shells stop Playwright browser spawns before startup', {skip:process.platform!=='darwin'},async t=>{
 const dir=await mkdtemp(join(tmpdir(),'milo-chrome-'));
 t.after(()=>rm(dir,{recursive:true,force:true}));
 const profiles=await writeShellProfiles(join(dir,'zsh'));
 const env={HOME:dir,ZDOTDIR:profiles,PATH:'/usr/bin:/bin',MILO_RUN:'fixture',CODEX_SANDBOX:'seatbelt',NODE_OPTIONS:'--no-warnings'};
 const probe=`
  const {spawn}=require('node:child_process');
  const assert=require('node:assert/strict');
  assert.equal(process.env.NODE_OPTIONS.split('mac-browser-guard.cjs').length,2);
  assert.ok(process.env.NODE_OPTIONS.includes('--no-warnings'));
  for(const file of ['Google Chrome','Google Chrome for Testing','chrome-headless-shell','Chromium','headless_shell']){
   assert.throws(()=>spawn('/missing/'+file,[],{env:{}}),{code:'MILO_BROWSER_UNAVAILABLE'});
  }
  const child=spawn('/bin/echo',['ok']);
  child.on('exit',code=>assert.equal(code,0));
 `;
 await run('zsh',['-lc','exec "$1" -e "$2"','probe',process.execPath,probe],{env});
 for(const patch of [{CODEX_SANDBOX:''},{MILO_RUN:''}]){
  const {stdout}=await run('zsh',['-lc','print -r -- "$NODE_OPTIONS"'],{env:{...env,...patch}});
  assert.equal(stdout.trim(),'--no-warnings');
 }
});

test('a login zsh puts the run shims ahead of path_helper and the user profile',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'zdot-')),shims=join(dir,'shims');t.after(()=>rm(dir,{recursive:true,force:true}));
 await mkdir(shims);await writeShellProfiles(join(dir,'zsh'));
 const {stdout}=await run('zsh',['-lc','print -r -- $PATH'],{env:{HOME:dir,PATH:`/usr/bin:/bin`,ZDOTDIR:join(dir,'zsh'),MILO_SHIMS:shims}});
 const parts=stdout.trim().split(':');
 assert.equal(parts[0],shims);
 assert.equal(parts.filter(p=>p===shims).length,1);
});

test('a closed PR leaves nothing on disk: checkout, copies, notes, branches and pictures go; open and held PRs stay',async t=>{
 const {home,main}=await repo();t.after(()=>rm(home,{recursive:true,force:true}));
 const checkout=join(home,'checkout');await run('mv',[main,checkout]);
 await git(checkout,'worktree','add','-q','-b','ws/pr-12-round3',join(home,'pr-12'));
 await git(checkout,'worktree','add','-q','--detach',join(home,'pr-12-before'));
 for(const b of ['milo/12-repair-ab12','fix/feature-x','ws/pr-120-other','milo/77-repair','ws/pr-55-hold'])await git(checkout,'branch',b);
 await writeFile(join(home,'pr-12-06aa-validation.commit.txt'),'x');
 await git(checkout,'worktree','add','-q','-b','ws/pr-77-live',join(home,'pr-77'));
 await mkdir(join(home,'pr-55'));
 const pics=join(home,'archive','12','testing');await mkdir(pics,{recursive:true});await writeFile(join(pics,'12-before.png'),'p');
 const prs=[{id:'a',repo:'O/R',number:12,state:'CLOSED',headRefName:'fix/feature-x'},{id:'b',repo:'o/r',number:77,state:'OPEN'},{id:'c',repo:'o/r',number:55,state:'MERGED'},{id:'d',repo:'o/r',number:120,state:'OPEN'}];
 const r=await sweepClosedPRs({prs,workspaces:{'o/r':checkout},exec,cleanupScript:CLEANUP,held:pr=>pr.id==='c',extras:pr=>pr.number===12?[pics]:[]});
 assert.deepEqual(r.errors,[]);
 for(const p of ['pr-12','pr-12-before','pr-12-06aa-validation.commit.txt'])assert.equal(await stat(join(home,p)).then(()=>true,()=>false),false,p);
 assert.equal(await stat(pics).then(()=>true,()=>false),false,'testing pictures go with the closed PR');
 const left=(await git(checkout,'for-each-ref','--format=%(refname:short)','refs/heads')).stdout.trim().split('\n').sort();
 assert.deepEqual(left,['main','milo/77-repair','ws/pr-120-other','ws/pr-55-hold','ws/pr-77-live']);
 assert.equal(await stat(join(home,'pr-77')).then(()=>true,()=>false),true,'an open PR keeps its checkout');
 assert.equal(await stat(join(home,'pr-55')).then(()=>true,()=>false),true,'a PR a live run holds is left alone');
});

test('a run adopts the copies it made of its own PR and leaves other PRs alone',async t=>{
 const {home}=await repo();t.after(()=>rm(home,{recursive:true,force:true}));
 const since=new Date(Date.now()-1000).toISOString();
 for(const n of ['pr-12-testing','pr-12-before','pr-99-before','scratch-build','.hidden','issue-12-2'])await mkdir(join(home,n));
 const got=(await adoptStrays({homes:[home],since,own:['12']})).map(e=>e.path.split('/').pop()).sort();
 assert.deepEqual(got,['pr-12-before','pr-12-testing','scratch-build']);
 const shared=(await adoptStrays({homes:[home],since,own:['12'],othersBusy:true})).map(e=>e.path.split('/').pop()).sort();
 assert.deepEqual(shared,['pr-12-before','pr-12-testing']);
});

test('the sweep removes an idle detached copy, keeps its commit, and reports clones and branches',async t=>{
 const {home,main}=await repo();t.after(()=>rm(home,{recursive:true,force:true}));
 const detached=join(home,'pr-12-before'),branch=join(home,'pr-12-work'),clone=join(home,'pr-12-clone'),plain=join(home,'pr-12.tmp');
 await git(main,'worktree','add','-q','--detach',detached);
 await git(detached,'-c','user.email=t@t','-c','user.name=t','commit','-q','--allow-empty','-m','only here');
 const head=(await git(detached,'rev-parse','HEAD')).stdout.trim();
 await git(main,'worktree','add','-q','-b','work',branch);
 await git(home,'clone','-q',main,clone);
 await mkdir(plain);await writeFile(join(plain,'x'),'x');
 for(const p of [detached,branch,clone,plain])await age(p);
 const gd=join(main,'.git','worktrees');
 for(const w of ['pr-12-before','pr-12-work'])for(const f of ['index','HEAD','logs/HEAD'])await stat(join(gd,w,f)).then(()=>age(join(gd,w,f)),()=>{});

 const r=await staleCopies({home,repo:'o/r',exec});
 assert.deepEqual(r.remove.map(c=>c.path).sort(),[detached,plain].sort());
 assert.equal(r.remove.find(c=>c.path===detached).recoveryRef,`refs/recovery/${head}`);
 assert.equal((await git(main,'rev-parse',`refs/recovery/${head}`)).stdout.trim(),head);
 assert.deepEqual(r.left.map(c=>c.path).sort(),[branch,clone].sort());

 assert.deepEqual((await staleCopies({home,repo:'o/r',exec,busy:k=>k==='o/r#12'})).remove,[]);
 assert.deepEqual((await staleCopies({home,repo:'o/r',exec,now:Date.now()-4*3600000})).remove,[]);
});
