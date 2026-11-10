import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,writeFileSync,existsSync,realpathSync} from 'node:fs';
import {execFile,execFileSync} from 'node:child_process';
import {promisify} from 'node:util';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {moveCheckout,findCleanup,removeWorktrees,parseWorktrees,worktreePR} from '../lib/worktree-tidy.js';

const env={...process.env,GIT_CONFIG_GLOBAL:'/dev/null',GIT_AUTHOR_NAME:'t',GIT_AUTHOR_EMAIL:'t@t',GIT_COMMITTER_NAME:'t',GIT_COMMITTER_EMAIL:'t@t'};
const run=promisify(execFile),exec=(c,a,o={})=>run(c,a,{...o,env});
const git=(dir,...args)=>execFileSync('git',['-C',dir,...args],{encoding:'utf8',env}).trim();
function repo(dir,remote='https://github.com/o/r'){mkdirSync(dir,{recursive:true});git(dir,'init','-q','-b','main');git(dir,'remote','add','origin',remote);writeFileSync(join(dir,'a'),'a');git(dir,'add','a');git(dir,'commit','-q','-m','a');return dir;}
const commit=(dir,name)=>{writeFileSync(join(dir,name),name);git(dir,'add',name);git(dir,'commit','-q','-m',name);return git(dir,'rev-parse','HEAD');};

test('a checkout outside the worktree folder moves in and its worktrees stay linked',async()=>{
 const base=realpathSync(mkdtempSync(join(tmpdir(),'ws-move-'))),from=repo(join(base,'nat')),worktrees=join(base,'worktrees');mkdirSync(worktrees);
 git(from,'worktree','add','-q','-b','side',join(base,'nat-side'));
 const to=await moveCheckout({repo:'o/r',from,worktrees,exec});
 assert.equal(to,join(worktrees,'o','r','checkout'));
 assert.equal(existsSync(from),false);
 assert.equal(git(join(base,'nat-side'),'rev-parse','--abbrev-ref','HEAD'),'side');
 assert.doesNotMatch(git(to,'worktree','list','--porcelain'),/prunable/);
 await assert.rejects(moveCheckout({repo:'o/r',from:join(base,'nat-side'),worktrees,exec}),/already exists/);
});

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

test('a worktree is matched to its PR by branch, head or the PR number in its folder name',()=>{
 const prs=[{number:12,headRefName:'b',headRefOid:'h'},{number:345,headRefName:'x'}];
 assert.equal(worktreePR({path:'/w/any',branch:'b'},prs).number,12);
 assert.equal(worktreePR({path:'/w/any',head:'h'},prs).number,12);
 assert.equal(worktreePR({path:'/w/repo-345-20261001'},prs).number,345);
 assert.equal(worktreePR({path:'/w/issue-9'},prs),null);
 assert.deepEqual(parseWorktrees('worktree /a\nHEAD '+'1'.repeat(40)+'\nbranch refs/heads/m\n\nworktree /b\nHEAD '+'2'.repeat(40)+'\ndetached\nprunable gitdir file points to non-existent location\n').map(t=>[t.path,t.branch,t.prunable]),[['/a','m',false],['/b',null,true]]);
});
