// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,rm,realpath,symlink} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {findIdleProjects,findBuildCaches,removeIdleResources,pruneIdleProjects} from '../lib/idle-projects.js';
import {resolveCheckout} from '../lib/checkouts.js';
import {removeWorktrees} from '../lib/worktree-tidy.js';
import {sourceRemoved} from '../lib/checkout-storage.js';
import {forgetStorage} from '../public/storage-usage.js';

async function fixture(t){
 const root=await realpath(await mkdtemp(join(tmpdir(),'ws-idle-project-'))),checkout=join(root,'o','r','checkout');
 t.after(()=>rm(root,{recursive:true,force:true}));await mkdir(checkout,{recursive:true});
 const env={...process.env,GIT_CONFIG_GLOBAL:'/dev/null',GIT_AUTHOR_NAME:'t',GIT_AUTHOR_EMAIL:'t@t',GIT_COMMITTER_NAME:'t',GIT_COMMITTER_EMAIL:'t@t'},run=promisify(execFile),exec=(c,a,o={})=>run(c,a,{...o,env});
 const git=(...a)=>exec('git',['-C',checkout,...a]).then(r=>r.stdout.trim());
 await git('init','-q','-b','main');await git('remote','add','origin','https://github.com/o/r');
 await writeFile(join(checkout,'source'),'code');await writeFile(join(checkout,'.gitignore'),'node_modules/\n.cache/\n.env\n');
 await git('add','.');await git('commit','-qm','initial');await git('update-ref','refs/remotes/origin/main','HEAD');
 let open=false,active=false,unavailable=false;
 const args={workspaces:{'o/r':checkout},projects:[{repo:'o/r',openCount:0}],worktrees:root,exec,gh:async()=>{if(unavailable)throw Error('offline');return open?'[{"number":7}]':'[]';},busy:()=>active};
 return {root,checkout,git,args,setOpen:v=>open=v,setActive:v=>active=v,setUnavailable:v=>unavailable=v,scan:()=>findIdleProjects(args)};
}
test('idle managed checkouts are offered with live zero-PR proof and removed only after a fresh check',async t=>{
 const f=await fixture(t);await mkdir(join(f.checkout,'node_modules'));await writeFile(join(f.checkout,'node_modules','cache'),'rebuild');
 const scan=await f.scan();assert.equal(scan.offers[0].kind,'checkout');assert.ok(scan.idleProjects[0].reclaimable>0);
 f.setOpen(true);const held=await removeIdleResources({...f.args,offers:scan.offers,remove:[f.checkout]});assert.match(held.failed[0].error,/open PRs/);assert.ok(existsSync(f.checkout));
 f.setOpen(false);const deleted=await removeIdleResources({...f.args,offers:scan.offers,remove:[f.checkout]});assert.equal(deleted.removed.length,1);assert.ok(deleted.freed>0);assert.equal(existsSync(join(f.checkout,'source')),false);assert.ok(existsSync(join(f.checkout,'.git')));assert.ok(await sourceRemoved(f.checkout));
 const notes=[];await resolveCheckout({repo:'o/r',configured:f.checkout,saved:true,exec:f.args.exec,onProgress:m=>notes.push(m)});
 assert.ok(existsSync(join(f.checkout,'source')));assert.equal(await sourceRemoved(f.checkout),null);assert.match(notes[0],/Restoring/);
});
test('local changes, active work and GitHub errors protect idle project files',async t=>{
 const f=await fixture(t),initial=await f.scan();
 f.setActive(true);assert.equal((await f.scan()).offers.length,0);f.setActive(false);
 f.setUnavailable(true);assert.equal((await f.scan()).offers.length,0);assert.equal((await f.scan()).errors.length,1);f.setUnavailable(false);
 await writeFile(join(f.checkout,'source'),'local work');assert.match((await f.scan()).idleProjects[0].reason,/local changes/);
 assert.equal((await removeIdleResources({...f.args,offers:initial.offers,remove:[f.checkout]})).removed.length,0);
 await f.git('add','.');await f.git('commit','-qm','unpublished');assert.equal((await f.scan()).offers[0].keepGit,true);
 await f.git('update-ref','refs/remotes/origin/main','HEAD');await writeFile(join(f.checkout,'.env'),'private');assert.match((await f.scan()).idleProjects[0].reason,/local files/);
});
test('linked worktrees and user checkouts stay; only ignored untracked caches can be reclaimed',async t=>{
 const f=await fixture(t),tree=join(f.root,'o','r','pr-12');await f.git('worktree','add','-q','-b','local',tree);
 await mkdir(join(f.checkout,'node_modules'));await writeFile(join(f.checkout,'node_modules','cache'),'rebuild');
 await mkdir(join(f.checkout,'.cache'));await writeFile(join(f.checkout,'.cache','source'),'tracked');await f.git('add','-f','.cache/source');await f.git('commit','-qm','tracked cache-like source');
 const scan=await f.scan();assert.match(scan.idleProjects[0].reason,/linked worktrees/);assert.deepEqual(scan.offers.map(o=>o.path),[join(f.checkout,'node_modules')]);
 const deleted=await removeIdleResources({...f.args,offers:scan.offers,remove:[join(f.checkout,'node_modules')]});assert.equal(deleted.removed.length,1);assert.ok(existsSync(tree)&&existsSync(join(f.checkout,'.cache','source')));
 assert.equal((await findIdleProjects({...f.args,worktrees:join(f.root,'elsewhere')})).offers.length,0);
 await symlink(tree,join(f.checkout,'node_modules'));assert.equal((await f.scan()).offers.length,0);
});
test('changes after an idle scan and a foreign repository are never deleted',async t=>{
 const f=await fixture(t),scan=await f.scan();await f.git('branch','new-local-ref');
 assert.match((await removeIdleResources({...f.args,offers:scan.offers,remove:[f.checkout]})).failed[0].error,/changed since/);
 await f.git('remote','set-url','origin','https://github.com/another/repo');assert.equal((await f.scan()).offers.length,0);
});
test('project and cache deletion update checkout totals consistently without dropping neighboring worktrees',()=>{
 const disk={projects:[{repo:'o/r',checkout:100,cache:60,active:20,older:0,trees:[{path:'/tree',bytes:20,kind:'open'}]}]};
 const cache=forgetStorage(disk,[{repo:'o/r',kind:'cache',bytes:40,path:'/checkout/node_modules'}]);assert.equal(cache.projects[0].checkout,60);assert.equal(cache.projects[0].cache,20);assert.equal(cache.projects[0].trees.length,1);assert.equal(disk.projects[0].checkout,100);
 const all=forgetStorage({projects:[{...disk.projects[0],trees:[]}]},[{repo:'o/r',kind:'checkout',path:'/checkout'}]);assert.equal(all.projects[0].checkout,0);assert.equal(all.projects[0].cache,0);
});

test('idle cleanup retains unpublished branches, reflogs and user changes made before restoration',async t=>{
 const f=await fixture(t);await f.git('checkout','-qb','unpublished');await writeFile(join(f.checkout,'new-source'),'only local');await f.git('add','.');await f.git('commit','-qm','local commit');
 const refs=await f.git('show-ref'),head=await f.git('rev-parse','HEAD');const scan=await f.scan();
 const result=await removeIdleResources({...f.args,offers:scan.offers,remove:[f.checkout]});assert.equal(result.failed.length,0);assert.equal(result.removed[0].keepGit,true);assert.ok(result.removed[0].retainedBytes>0);
 assert.equal(await f.git('show-ref'),refs);assert.equal(await f.git('rev-parse','HEAD'),head);assert.equal((await f.scan()).idleProjects[0].dormant,true);
 await writeFile(join(f.checkout,'source'),'new user edit');await Promise.all([resolveCheckout({repo:'o/r',configured:f.checkout,exec:f.args.exec}),resolveCheckout({repo:'o/r',configured:f.checkout,exec:f.args.exec})]);
 const {readFile}=await import('node:fs/promises');assert.equal(await readFile(join(f.checkout,'source'),'utf8'),'new user edit');assert.equal(await readFile(join(f.checkout,'new-source'),'utf8'),'only local');
});
test('inactive open-PR worktrees offer ignored dependencies while busy, tracked and symlink files stay',async t=>{
 const f=await fixture(t),tree=join(f.root,'o','r','pr-7');await f.git('worktree','add','-q','-b','pr-7',tree);f.setOpen(true);f.args.projects[0].openCount=1;
 await mkdir(join(tree,'node_modules'));await writeFile(join(tree,'node_modules','rebuild'),'cache');
 const scan=await findBuildCaches(f.args);assert.deepEqual(scan.offers.map(o=>o.path),[join(tree,'node_modules')]);
 f.setActive(true);assert.equal((await findBuildCaches(f.args)).offers.length,0);
 assert.equal((await removeIdleResources({...f.args,offers:scan.offers,remove:[join(tree,'node_modules')]})).removed.length,0);
 f.setActive(false);const removed=await removeIdleResources({...f.args,offers:scan.offers,remove:[join(tree,'node_modules')]});assert.equal(removed.removed.length,1);assert.ok(existsSync(join(tree,'source')));assert.equal(existsSync(join(tree,'node_modules')),false);
});
test('nested Cargo caches require generated-output markers and keep scratch work, evidence and symlink targets',async t=>{
 const f=await fixture(t),tree=join(f.root,'o','r','pr-9');await f.git('worktree','add','-q','-b','pr-9',tree);
 await writeFile(join(tree,'.gitignore'),'.ws-tmp/\n');
 for(const name of ['target','webtarget','cargo-target','vm-home','evidence'])await mkdir(join(tree,'.ws-tmp',name),{recursive:true});
 const tag='Signature: 8a477f597d28d172789f06886806bc55\n';
 await writeFile(join(tree,'.ws-tmp','target','CACHEDIR.TAG'),tag);
 await writeFile(join(tree,'.ws-tmp','target','compiled'),'rebuildable');
 for(const name of ['deps','.fingerprint'])await mkdir(join(tree,'.ws-tmp','cargo-target','debug',name),{recursive:true});
 await writeFile(join(tree,'.ws-tmp','cargo-target','.rustc_info.json'),JSON.stringify({rustc_fingerprint:123,outputs:{},successes:{}}));
 await writeFile(join(tree,'.ws-tmp','cargo-target','debug','.cargo-lock'),'');
 await writeFile(join(tree,'.ws-tmp','vm-home','CACHEDIR.TAG'),tag);
 await writeFile(join(tree,'.ws-tmp','evidence','before.png'),'saved evidence');
 let scan=await findBuildCaches(f.args);assert.deepEqual(scan.offers.map(o=>o.path),[join(tree,'.ws-tmp','target'),join(tree,'.ws-tmp','cargo-target')]);
 const removed=await removeIdleResources({...f.args,offers:scan.offers,remove:scan.offers.map(o=>o.path)});
 assert.equal(removed.removed.length,2);assert.ok(existsSync(join(tree,'.ws-tmp','evidence','before.png')));
 assert.ok(existsSync(join(tree,'.ws-tmp','vm-home','CACHEDIR.TAG')));assert.ok(existsSync(join(tree,'.ws-tmp','webtarget')));
 const outside=join(f.root,'outside');await mkdir(join(outside,'target'),{recursive:true});await writeFile(join(outside,'target','CACHEDIR.TAG'),tag);
 await rm(join(tree,'.ws-tmp'),{recursive:true});await symlink(outside,join(tree,'.ws-tmp'));
 scan=await findBuildCaches(f.args);assert.equal(scan.offers.length,0,'a symlinked parent must never expose another folder for cleanup');
});
test('cache accounting reduces the matching open worktree and keeps the main checkout measurement',()=>{
 const disk={projects:[{repo:'o/r',checkout:100,cache:60,active:80,older:0,trees:[{path:'/tree',bytes:80,cache:60,kind:'open'}]}]};
 const out=forgetStorage(disk,[{repo:'o/r',kind:'cache',checkout:'/tree',path:'/tree/node_modules',bytes:60}]).projects[0];
 assert.equal(out.checkout,100);assert.equal(out.active,20);assert.equal(out.trees[0].bytes,20);assert.equal(out.cache,0);
 const idle=forgetStorage(disk,[{repo:'o/r',kind:'checkout',path:'/checkout',bytes:60,retainedBytes:40}]).projects[0];assert.equal(idle.checkout,40);assert.equal(idle.active,80);
});

test('automatic worktree cleanup keeps ignored personal files, while still freeing ignored dependencies',async t=>{
 const f=await fixture(t),tree=join(f.root,'o','r','pr-8');await f.git('worktree','add','-q','-b','pr-8',tree);
 await writeFile(join(tree,'.env'),'personal');const offer={path:tree,repo:'o/r',checkout:f.checkout,head:await f.git('rev-parse','HEAD'),branch:'pr-8',verified:true};
 const held=await removeWorktrees({remove:[tree],offers:[offer],exec:f.args.exec,lookup:async()=>null,preserveIgnored:true});assert.match(held.failed[0].error,/local files/);assert.ok(existsSync(join(tree,'.env')));
});

test('a project with no open PR loses all its code and its next clone lands on the external drive',async t=>{
 const root=await realpath(await mkdtemp(join(tmpdir(),'ws-prune-')));t.after(()=>rm(root,{recursive:true,force:true}));
 const base=join(root,'worktrees'),ext=join(root,'ext');
 const exec=(c,a,o={})=>promisify(execFile)(c,a,o);
 for(const d of ['idle/a/checkout/.git','idle/a/issue-1','open/b/checkout','busy/c/checkout','core/d/checkout','gone/e/x','live/i/checkout'])await mkdir(join(base,d),{recursive:true});
 await mkdir(join(ext,'far','f','checkout'),{recursive:true});await mkdir(join(base,'far'),{recursive:true});await symlink(join(ext,'far','f'),join(base,'far','f'),'dir');
 await mkdir(join(ext,'bare','j'),{recursive:true});await mkdir(join(base,'bare'),{recursive:true});await symlink(join(ext,'bare','j'),join(base,'bare','j'),'dir');
 await mkdir(join(base,'legacy-g'),{recursive:true});await writeFile(join(base,'legacy-g','x'),'x');
 await mkdir(join(root,'mine'),{recursive:true});
 const asked=[];
 const r=await pruneIdleProjects({base,exec,self:join(root,'warpspeed'),
  projects:[...['idle/a','open/b','busy/c','core/d','gone/e','far/f','lost/g','user/h','bare/j'].map(repo=>({repo,repairOnly:true})),{repo:'live/i'}],
  prs:[{repo:'open/b',state:'OPEN'},{repo:'idle/a',state:'CLOSED'}],
  workspaces:{'lost/g':join(base,'legacy-g'),'user/h':join(root,'mine'),'idle/a':join(base,'idle','a','checkout')},
  external:{connected:true,root:ext},core:repo=>repo==='core/d',busy:repo=>repo==='busy/c',
  openOnGitHub:async repo=>{asked.push(repo);if(repo==='gone/e')throw Error('offline');return 0;}});
 assert.deepEqual(r.removed.map(x=>x.repo).sort(),['core/d','far/f','idle/a','lost/g']);
 assert.equal(existsSync(join(base,'idle','a','checkout')),false,'checkout, worktrees and Git history go');
 assert.equal(existsSync(join(ext,'idle','a')),true,'a project that is not core is cloned on the external drive next time');
 assert.equal(await realpath(join(base,'idle','a')),await realpath(join(ext,'idle','a')));
 assert.deepEqual(Object.keys(r.placements).sort(),['idle/a','lost/g']);
 assert.equal(existsSync(join(base,'core','d')),false,'a core project is deleted and later cloned on the internal disk');
 assert.equal(existsSync(join(ext,'far','f','checkout')),false,'an external project is emptied');
 assert.equal(await realpath(join(base,'far','f')),await realpath(join(ext,'far','f')),'and keeps its link to the drive');
 assert.equal(existsSync(join(base,'legacy-g')),false,'a saved checkout elsewhere in the managed folder goes too');
 assert.ok(r.removed.find(x=>x.repo==='idle/a').clearWorkspace&&r.removed.find(x=>x.repo==='lost/g').clearWorkspace);
 assert.equal(existsSync(join(root,'mine')),true,'a checkout outside the managed folder is never touched');
 assert.equal(existsSync(join(base,'open','b','checkout'))&&existsSync(join(base,'busy','c','checkout'))&&existsSync(join(base,'gone','e','x')),true,'open PRs, a working agent or an unverified GitHub answer keep the code');
 assert.equal(asked.includes('open/b')||asked.includes('busy/c'),false,'GitHub is asked only when nothing local keeps the project');
 assert.equal(existsSync(join(base,'live','i','checkout')),true,'a project that opens new PRs keeps its code for the next launch');
 assert.equal(r.kept.find(x=>x.repo==='live/i')?.reason,'Opens new PRs');
 assert.equal(asked.includes('bare/j'),false,'an already empty project folder on the drive is not deleted again');
});

test('Warp Speed source is never pruned',async t=>{
 const root=await realpath(await mkdtemp(join(tmpdir(),'ws-prune-self-')));t.after(()=>rm(root,{recursive:true,force:true}));
 const base=join(root,'worktrees');await mkdir(join(base,'o','sf','src'),{recursive:true});
 const r=await pruneIdleProjects({base,exec:(c,a,o={})=>promisify(execFile)(c,a,o),self:join(base,'o','sf','src'),projects:[{repo:'o/sf',repairOnly:true}],openOnGitHub:async()=>0});
 assert.equal(r.removed.length,0);assert.equal(existsSync(join(base,'o','sf','src')),true);
});
