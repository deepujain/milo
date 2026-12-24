// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,writeFileSync,existsSync,realpathSync} from 'node:fs';
import {execFile,execFileSync} from 'node:child_process';
import {promisify} from 'node:util';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {findCleanup,removeWorktrees,parseWorktrees,worktreePR,planTidy,applyTidy,relocate} from '../lib/worktree-tidy.js';

const env={...process.env,GIT_CONFIG_GLOBAL:'/dev/null',GIT_AUTHOR_NAME:'t',GIT_AUTHOR_EMAIL:'t@t',GIT_COMMITTER_NAME:'t',GIT_COMMITTER_EMAIL:'t@t'};
const run=promisify(execFile),exec=(c,a,o={})=>run(c,a,{...o,env});
const git=(dir,...args)=>execFileSync('git',['-C',dir,...args],{encoding:'utf8',env}).trim();
function repo(dir,remote='https://github.com/o/r'){mkdirSync(dir,{recursive:true});git(dir,'init','-q','-b','main');git(dir,'remote','add','origin',remote);writeFileSync(join(dir,'a'),'a');git(dir,'add','a');git(dir,'commit','-q','-m','a');return dir;}
const commit=(dir,name)=>{writeFileSync(join(dir,name),name);git(dir,'add',name);git(dir,'commit','-q','-m',name);return git(dir,'rev-parse','HEAD');};

test('cleanup offers worktrees of merged and closed PRs, and never the checkout, open PRs or busy ones',async()=>{
 const base=realpathSync(mkdtempSync(join(tmpdir(),'ws-clean-'))),checkout=repo(join(base,'checkout')),home=join(base,'o','r');
 const add=(name,branch)=>{git(checkout,'worktree','add','-q','-b',branch,join(home,name));return join(home,name);};
 const merged=add('pr-1','fix-1'),head1=commit(merged,'m');
 const dirty=add('pr-2','fix-2'),head2=commit(dirty,'d');writeFileSync(join(dirty,'scratch'),'x');
 const ahead=add('pr-3','fix-3'),head3=commit(ahead,'p');commit(ahead,'local');
 const open=add('pr-4','fix-4');
 const busy=add('pr-5','fix-5');
 const prs=[{repo:'o/r',number:1,state:'MERGED',headRefName:'fix-1',headRefOid:head1},{repo:'o/r',number:2,state:'CLOSED',headRefName:'fix-2',headRefOid:head2},{repo:'o/r',number:3,state:'MERGED',headRefName:'fix-3',headRefOid:head3},{repo:'o/r',number:4,state:'OPEN',headRefName:'fix-4'},{repo:'o/r',number:5,state:'MERGED',headRefName:'fix-5'}];
 const scan=await findCleanup({checkouts:[checkout],folders:[base],prs,busy:(r,p)=>p===busy,exec});
 assert.deepEqual(scan.offers.map(o=>[o.number,o.keep]).sort(),[[1,null],[2,'Has uncommitted changes'],[3,'Has commits that are not on the PR']]);
 const result=await removeWorktrees({remove:[merged,join(base,'elsewhere')],offers:scan.offers,exec});
 assert.deepEqual(result.removed.map(r=>r.path),[merged]);
 assert.match(result.failed[0].error,/No longer offered/);
 assert.equal(existsSync(merged),false);assert.equal(existsSync(dirty),true);
 assert.match(git(checkout,'branch','--list','fix-1'),/fix-1/,'the branch stays');
});

test('the scan only calls a folder ready when a safe removal would delete it',async()=>{
 const base=realpathSync(mkdtempSync(join(tmpdir(),'ws-clean-'))),checkout=repo(join(base,'checkout')),home=join(base,'o','r');
 writeFileSync(join(checkout,'.gitignore'),'node_modules/\nnotes/\n');git(checkout,'add','.gitignore');git(checkout,'commit','-q','-m','ignore');
 const add=(name,branch)=>{git(checkout,'worktree','add','-q','-b',branch,join(home,name));return join(home,name);};
 const cache=add('pr-1','fix-1');mkdirSync(join(cache,'node_modules'));writeFileSync(join(cache,'node_modules','x'),'x');
 const notes=add('pr-2','fix-2');mkdirSync(join(notes,'notes'));writeFileSync(join(notes,'notes','n'),'n');
 const prs=[1,2].map(n=>({repo:'o/r',number:n,state:'MERGED',headRefName:`fix-${n}`,headRefOid:git(checkout,'rev-parse','HEAD')}));
 const scan=await findCleanup({checkouts:[checkout],folders:[base],prs,exec});
 assert.deepEqual(scan.offers.map(o=>[o.number,o.keep,o.wait]).sort(),[[1,null,undefined],[2,'Has local files outside rebuildable caches',undefined]]);
 const safe=await removeWorktrees({remove:scan.offers.filter(o=>!o.keep).map(o=>o.path),offers:scan.offers,exec,preserveIgnored:true});
 assert.deepEqual(safe,{removed:[{path:cache,bytes:scan.offers.find(o=>o.number===1).bytes}],failed:[],freed:scan.offers.find(o=>o.number===1).bytes});
 const held=await findCleanup({checkouts:[checkout],folders:[base],prs,exec,waiting:r=>r==='o/r'});
 assert.deepEqual(held.offers.map(o=>o.wait),['Waits for running work in this project']);
});

test('a worktree made for no PR is offered once its commit is on the default branch, or unticked once it sat idle',async()=>{
 const base=realpathSync(mkdtempSync(join(tmpdir(),'ws-loose-'))),checkout=repo(join(base,'checkout')),home=join(base,'o','r');
 git(checkout,'update-ref','refs/remotes/origin/main','HEAD');
 const add=(name,flag,ref)=>{git(checkout,'worktree','add','-q',...flag,join(home,name),...ref);return join(home,name);};
 add('r7-base-check',['--detach'],['main']);
 const work=add('issue-9',['-b','issue-9'],[]);commit(work,'w');
 const dirty=add('local-e2e',['--detach'],['main']);writeFileSync(join(dirty,'scratch'),'x');
 const scan=async now=>(await findCleanup({checkouts:[checkout],folders:[base],prs:[],exec,now})).offers.map(o=>[o.path.split('/').pop(),o.state,o.keep&&o.keep.replace(/\d+ days/,'N days')]).sort();
 assert.deepEqual(await scan(Date.now()),[['issue-9','IDLE','No PR, and its commits are not on origin/main'],['local-e2e','IDLE','Has uncommitted changes'],['r7-base-check','LANDED',null]],'nothing lost: ticked; fresh work and uncommitted files are offered with what would be lost');
 assert.deepEqual(await scan(Date.now()+20*864e5),[['issue-9','IDLE','No PR, and its commits are not on origin/main; untouched for N days'],['local-e2e','IDLE','Has uncommitted changes'],['r7-base-check','LANDED',null]]);
});

test('an earlier worktree of an open PR is offered once another worktree holds the PR branch',async()=>{
 const base=realpathSync(mkdtempSync(join(tmpdir(),'ws-copy-'))),checkout=repo(join(base,'checkout')),home=join(base,'o','r');
 const add=(name,branch)=>{git(checkout,'worktree','add','-q','-b',branch,join(home,name));return join(home,name);};
 const old=add('pr-88','repair/88-old'),pushed=commit(old,'r');
 const current=add('pr-88-2','fix-88');git(current,'reset','-q','--hard',pushed);commit(current,'more');
 const lone=add('pr-99','repair/99-old');
 const prs=[{repo:'o/r',number:88,state:'OPEN',headRefName:'fix-88',headRefOid:git(current,'rev-parse','HEAD')},{repo:'o/r',number:99,state:'OPEN',headRefName:'fix-99'}];
 const scan=await findCleanup({checkouts:[checkout],folders:[base],prs,exec});
 assert.deepEqual(scan.offers.map(o=>[o.path.split('/').pop(),o.state,o.keep]),[['pr-88','COPY',null]],'its commits are on the PR, so nothing is lost; the PR branch itself and a copy with no sibling stay');
 assert.ok(lone);
});

test('while an agent runs in the project, only its folder and ones changed in the last two hours are left alone',async()=>{
 const base=realpathSync(mkdtempSync(join(tmpdir(),'ws-active-'))),checkout=repo(join(base,'checkout')),home=join(base,'o','r');
 const add=(name,branch)=>{git(checkout,'worktree','add','-q','-b',branch,join(home,name));return join(home,name);};
 add('pr-11','fix-11');add('pr-12','fix-12');const working=add('pr-13','fix-13');
 const prs=[11,12,13].map(n=>({repo:'o/r',number:n,state:'MERGED',headRefName:`fix-${n}`}));
 const scan=async now=>(await findCleanup({checkouts:[checkout],folders:[base],prs,exec,now,busy:(r,p)=>p===working,active:r=>r==='o/r'})).offers.map(o=>o.number).sort();
 assert.deepEqual(await scan(Date.now()),[],'just made: the running agent may be using them');
 assert.deepEqual(await scan(Date.now()+3*3600000),[11,12],'hours later they go; the agent\'s own folder stays');
});

test('a worktree is matched to its PR by branch, head or the PR number in its folder name',()=>{
 const prs=[{number:12,headRefName:'b',headRefOid:'h'},{number:345,headRefName:'x'}];
 assert.equal(worktreePR({path:'/w/any',branch:'b'},prs).number,12);
 assert.equal(worktreePR({path:'/w/any',head:'h'},prs).number,12);
 assert.equal(worktreePR({path:'/w/repo-345-20261001'},prs).number,345);
 assert.equal(worktreePR({path:'/w/issue-9'},prs),null);
 assert.deepEqual(parseWorktrees('worktree /a\nHEAD '+'1'.repeat(40)+'\nbranch refs/heads/m\n\nworktree /b\nHEAD '+'2'.repeat(40)+'\ndetached\nprunable gitdir file points to non-existent location\n').map(t=>[t.path,t.branch,t.prunable]),[['/a','m',false],['/b',null,true]]);
});

test('tidying puts the checkout at owner/repo/checkout and every worktree beside it, even when the checkout was the project folder',async()=>{
 const base=realpathSync(mkdtempSync(join(tmpdir(),'ws-tidy-'))),worktrees=join(base,'worktrees'),home=join(worktrees,'o','r');
 const main=repo(home);writeFileSync(join(main,'.gitignore'),'issue-*\n');
 git(main,'worktree','add','-q','-b','i1',join(home,'issue-1'));
 git(main,'worktree','add','-q','-b','s',join(worktrees,'r-fill-0553'));
 git(main,'worktree','add','-q','-b','t',join(base,'elsewhere','pr-9'));
 const plan=await planTidy({repo:'o/r',checkout:main,worktrees,exec});
 assert.equal(plan.main.to,join(home,'checkout'));
 assert.deepEqual(plan.moves.map(m=>m.to).sort(),[join(home,'pr-9'),join(home,'issue-1'),join(home,'r-fill-0553')].sort());
 const seen=[],r=await applyTidy(plan,{exec,moved:(a,b)=>seen.push([a,b])});
 assert.deepEqual(r.failed,[]);
 for(const d of ['checkout','issue-1','r-fill-0553','pr-9'])git(join(home,d),'status','--porcelain');
 assert.doesNotMatch(git(join(home,'checkout'),'worktree','list','--porcelain'),/prunable/);
 assert.equal(existsSync(join(worktrees,'r-fill-0553')),false);
 assert.deepEqual((await planTidy({repo:'o/r',checkout:join(home,'checkout'),worktrees,exec})).moves,[],'a tidy project has nothing to move');
 const state=relocate({settings:{workspaces:{'o/r':join(worktrees,'r-fill-0553')}},runs:[{workspace:join(worktrees,'r-fill-0553','sub'),dirs:[join(worktrees,'r-fill-0553')],output:`cd ${join(worktrees,'r-fill-0553')}`},{workspace:join(worktrees,'r-fill-05530')}]},join(worktrees,'r-fill-0553'),join(home,'r-fill-0553'));
 assert.equal(state.runs[0].workspace,join(home,'r-fill-0553','sub'));assert.equal(state.runs[0].dirs[0],join(home,'r-fill-0553'));
 assert.equal(state.runs[1].workspace,join(worktrees,'r-fill-05530'),'a path that only starts with the same letters stays');
 assert.match(state.runs[0].output,/^cd .*worktrees\/r-fill-0553$/,'prose keeps the path it mentioned');
});

test('a checkout whose project folder would sit inside it steps aside and moves down into place',async()=>{
 const base=realpathSync(mkdtempSync(join(tmpdir(),'ws-tidy2-'))),worktrees=join(base,'worktrees'),main=repo(join(worktrees,'r'));
 const plan=await planTidy({repo:'o/r',checkout:main,worktrees,exec});
 assert.equal(plan.main.to,join(worktrees,'o','r','checkout'));
 const r=await applyTidy(plan,{exec});assert.deepEqual(r.failed,[]);
 git(join(worktrees,'o','r','checkout'),'status');assert.equal(existsSync(main),false);
 const nested=repo(join(base,'w2','leaflet')),p2=await planTidy({repo:'leaflet/leaflet',checkout:nested,worktrees:join(base,'w2'),exec});
 assert.deepEqual((await applyTidy(p2,{exec})).failed,[]);
 git(join(base,'w2','leaflet','leaflet','checkout'),'status');
});

test('tidied worktrees take the name a run gives them: pr-N for a PR, issue-N for an issue',async()=>{
 const base=realpathSync(mkdtempSync(join(tmpdir(),'ws-tidy3-'))),worktrees=join(base,'worktrees'),main=repo(join(base,'old'));
 git(main,'worktree','add','-q','-b','fix-x',join(base,'issue-77'));
 git(main,'worktree','add','-q','-b','other',join(base,'proj-repair-812-20261001'));
 git(main,'worktree','add','-q','-b','plain',join(base,'scratch'));
 const plan=await planTidy({repo:'o/r',checkout:main,worktrees,prs:[{number:90,headRefName:'fix-x'},{number:812,headRefName:'elsewhere'}],exec});
 assert.deepEqual(plan.moves.map(m=>m.to.split('/').pop()).sort(),['pr-812','pr-90','scratch']);
});

test('the daily cleanup holds only folders an agent works in, not every folder of a project with an agent running',()=>{
 const server=execFileSync('cat',[new URL('../server.js',import.meta.url).pathname],{encoding:'utf8'});
 const auto=/async function autoCleanup\(\)\{[\s\S]*?\n\}/.exec(server)[0];
 assert.match(auto,/runningIn\(path\).*movingPath\(store.state.storageMoves,path\)/);
 assert.match(auto,/!o\.keep&&!busy\(o\.repo,o\.path\)/);
 assert.match(auto,/busy\(repo,path\)\|\|writeBusy\(repo\)/);
 assert.match(server,/event\('cleanup',`Deleted \$\{result\.removed\.map/,'a delete from the page is logged');
});

test('a finished PR leaves no scratch files or plain copies, while git folders, busy paths and other numbers stay',async()=>{
 const {dropLeftovers}=await import('../lib/worktree-tidy.js');
 const dir=mkdtempSync(join(tmpdir(),'ws-left-'));
 for(const f of ['pr-12.tmp','pr-12-before','pr-12 abc123','pr-12-round1','pr-123','pr-12-busy'])mkdirSync(join(dir,f));
 writeFileSync(join(dir,'pr-12.pr.md'),'x');writeFileSync(join(dir,'pr-12-round1','.git'),'gitdir: x');
 const gone=await dropLeftovers({dir,names:['pr-12'],inUse:p=>p.endsWith('pr-12-busy')});
 assert.deepEqual(gone.map(p=>p.split('/').pop()).sort(),['pr-12 abc123','pr-12-before','pr-12.pr.md','pr-12.tmp']);
 for(const f of ['pr-12-round1','pr-123','pr-12-busy'])assert.ok(existsSync(join(dir,f)),f);
 const server=execFileSync('cat',[new URL('../server.js',import.meta.url).pathname],{encoding:'utf8'});
 assert.match(server,/if\(finishedSeen&&!finishedHeld&&done\.every\(p=>finishedSeen\.has\(finishedKey\(p\)\)\)\)return;/,'it scans only when a PR newly finished');
 assert.match(server,/const gone=scan\.offers\.filter\(o=>\(o\.state==='MERGED'\|\|o\.state==='CLOSED'\)&&!o\.keep\)/,'only closed or merged PR worktrees with nothing to lose');
});
