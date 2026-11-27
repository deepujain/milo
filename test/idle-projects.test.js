import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,rm,realpath,symlink} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {findIdleProjects,removeIdleResources} from '../lib/idle-projects.js';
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
 f.setOpen(false);const deleted=await removeIdleResources({...f.args,offers:scan.offers,remove:[f.checkout]});assert.equal(deleted.removed.length,1);assert.ok(deleted.freed>0);assert.equal(existsSync(f.checkout),false);
});
test('local changes, unpublished commits, active work and GitHub errors protect idle project files',async t=>{
 const f=await fixture(t),initial=await f.scan();
 f.setActive(true);assert.equal((await f.scan()).offers.length,0);f.setActive(false);
 f.setUnavailable(true);assert.equal((await f.scan()).offers.length,0);assert.equal((await f.scan()).errors.length,1);f.setUnavailable(false);
 await writeFile(join(f.checkout,'source'),'local work');assert.match((await f.scan()).idleProjects[0].reason,/local changes/);
 assert.equal((await removeIdleResources({...f.args,offers:initial.offers,remove:[f.checkout]})).removed.length,0);
 await f.git('add','.');await f.git('commit','-qm','unpublished');assert.match((await f.scan()).idleProjects[0].reason,/unpublished/);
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
