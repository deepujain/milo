// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {execFile} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {mkdtemp,realpath,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {basename,join} from 'node:path';
import {promisify} from 'node:util';
import {parseWorktrees,parseShortstat,localActivity,worktreeActivity,prWorktree,prNamedCheckout} from '../lib/local-activity.js';
import {baseRemote,ownFork,verifySavedCandidate} from '../lib/push-target.js';
import {prCheckouts} from '../lib/checkouts.js';
import {publicationHookBlocker,savedRepairCommit} from '../public/live-journey.js';
import {hookToolchainPins} from '../lib/git-hooks.js';
import {savedPublicationDecision} from '../lib/goal.js';
import {gitRunner,retryLookup} from '../lib/agent-preparation.js';
Object.assign(globalThis,{gitRunner,retryLookup});

test('shortstat parsing handles singular and missing parts', () => {
  assert.deepEqual(parseShortstat(' 1 file changed, 1 insertion(+)'),{files:1,additions:1,deletions:0});
  assert.deepEqual(parseShortstat(' 2 files changed, 5 deletions(-)'),{files:2,additions:0,deletions:5});
  assert.deepEqual(parseShortstat(''),{files:0,additions:0,deletions:0});
});

const porcelain=`worktree /repo
HEAD aaa
branch refs/heads/main

worktree /tmp/gone
HEAD bbb
branch refs/heads/fix/old
prunable gitdir file points to non-existent location

worktree /work/pr-12
HEAD ccc
branch refs/heads/fix/12-port

worktree /tmp/detached
HEAD ddd
detached
`;

test('worktree list keeps branch checkouts and drops prunable or detached entries', () => {
  assert.deepEqual(parseWorktrees(porcelain).map(w=>[w.path,w.branch]),[['/repo','main'],['/work/pr-12','fix/12-port']]);
});

test('local activity reports unpushed commits only for the worktree on the PR branch', async () => {
  const calls=[];
  const exec=async (cmd,args)=>{
    calls.push(args.join(' '));
    if(args.includes('worktree'))return {stdout:porcelain};
    if(args.includes('log'))return {stdout:'ccc\u00001790720944\u0000test: cover stop path'};
    if(args.includes('status'))return {stdout:''};
    if(args.includes('rev-list'))return {stdout:'2'};
    if(args.includes('cat-file'))return {stdout:''};
    if(args.includes('diff'))return {stdout:' 3 files changed, 42 insertions(+), 7 deletions(-)'};
    throw new Error('unexpected');
  };
  const prs=[{id:'p1',repo:'o/r',state:'OPEN',headRefName:'fix/12-port',headRefOid:'bbb'},{id:'p2',repo:'o/r',state:'MERGED',headRefName:'main'}];
  const [item,...rest]=await localActivity({prs,exec,checkoutFor:async ()=>'/repo'});
  assert.equal(rest.length,0);
  assert.equal(item.prId,'p1');assert.equal(item.path,'/work/pr-12');assert.equal(item.ahead,2);assert.equal(item.dirty,0);
  assert.equal(item.committedAt,'2026-09-29T22:29:04.000Z');
  assert.deepEqual(item.diff,{files:3,additions:42,deletions:7,against:'pushed head'});
  assert.ok(calls.includes('--no-optional-locks -C /work/pr-12 diff --shortstat bbb'),'diff is measured against the pushed PR head');
  assert.ok(calls.every(c=>!/push|commit |checkout|reset/.test(c)),'only read-only git commands');
});

test('passive scans bound simultaneous Git status calls across repositories and leave index locks alone',async()=>{
 let busy=0,peak=0;
 const calls=[];
 const exec=async(cmd,args)=>{
  if(args.includes('worktree'))return {stdout:porcelain};
  if(args.includes('log'))return {stdout:'ccc'};
  if(args.includes('status')){
   calls.push(args);peak=Math.max(peak,++busy);
   await new Promise(resolve=>setImmediate(resolve));busy--;
  }
  return {stdout:''};
 };
 const prs=Array.from({length:8},(_,id)=>({id,repo:'org/'+id,state:'OPEN',headRefName:'fix/12-port',headRefOid:'ccc'}));
 const items=await localActivity({prs,exec,checkoutFor:async repo=>'/'+repo});
 assert.deepEqual(items.map(i=>i.prId),prs.map(p=>p.id));
 assert.ok(peak>0&&peak<=2,`peak Git status calls: ${peak}`);
 assert.ok(calls.every(args=>args.includes('--no-optional-locks')));
});

test('receipts and runtime state agents leave in the worktree are not local work', async () => {
  const exec=async (cmd,args)=>{
    if(args.includes('log'))return {stdout:'bbb\u00001790720944\u0000fix: x'};
    if(args.includes('status'))return {stdout:'?? .warpspeed/\n?? .warpspeed-run-12491/\n?? .codex/runtime/\n M src/a.js\n'};
    if(args.includes('diff'))return {stdout:' 1 file changed, 1 insertion(+)'};
    return {stdout:''};
  };
  assert.equal((await worktreeActivity({path:'/w',prHead:'bbb',exec})).dirty,1,'only src/a.js counts');
});

test('the publisher finds the reported signed commit in a detached worktree and hands it to guarded publication',async t=>{
 const root=await mkdtemp(join(await realpath(tmpdir()),'warp-detached-'));
 t.after(()=>rm(root,{recursive:true,force:true}));
 const checkout=join(root,'checkout'),candidate=join(root,'pr-7-repair'),key=join(root,'key'),signers=join(root,'allowed_signers');
 const execute=promisify(execFile),calls=[];
 const exec=async(command,args,options)=>{calls.push([command,...args]);return execute(command,args,options);};
 const git=(path,...args)=>exec('git',['-C',path,...args]).then(r=>r.stdout.trim());
 await git(root,'init','--quiet','--template=',checkout);
 await git(checkout,'config','user.name','Fixture');
 await git(checkout,'config','user.email','fixture@example.test');
 await git(checkout,'remote','add','origin','https://github.com/me/r.git');
 await git(checkout,'remote','add','upstream','https://github.com/o/r.git');
 await git(checkout,'-c','commit.gpgsign=false','commit','--allow-empty','-m','Published head');
 const head=await git(checkout,'rev-parse','HEAD');
 await git(checkout,'worktree','add','--detach',join(root,'pr-7'),head);
 await git(checkout,'worktree','add','--detach',candidate,head);
 await exec('ssh-keygen',['-q','-t','ed25519','-N','','-f',key]);
 await writeFile(signers,`fixture@example.test ${readFileSync(`${key}.pub`,'utf8')}`);
 await git(checkout,'config','gpg.format','ssh');
 await git(checkout,'config','user.signingkey',key);
 await git(checkout,'config','gpg.ssh.allowedSignersFile',signers);
 await git(candidate,'commit','-S','--allow-empty','-m','Saved repair');
 const commit=await git(candidate,'rev-parse','HEAD');
 await git(checkout,'worktree','add','--detach',join(root,'pr-70-old'),commit);
 const pr={id:'fixture',number:7,repo:'o/r',state:'OPEN',headRefName:'fix/7',headRefOid:head,url:'https://github.com/o/r/pull/7'};
 const run={permissions:{publish:true},goal:{round:1,rounds:[]},prNext:{7:{outcome:'local',reason:`Signed commit ${commit} awaits independent review.`}}};
 const source=readFileSync(new URL('../server.js',import.meta.url),'utf8');
 const publishSource=source.slice(source.indexOf('async function publishSaved'),source.indexOf('/* CI tests a PR merged with its base'));
 const publish=new Function('prCheckouts','worktreeHome','worktreeBase','exec','parseWorktrees','prWorktree','prNamedCheckout','savedRepairCommit','publicationHookBlocker','basename','headRepoOf','githubIdentity','ownFork','baseRemote','verifySavedCandidate','branchHead','hookToolchainPins','publicationBase','prepareAgentBases','gh',`${publishSource}\nreturn publishSaved;`)(prCheckouts,()=>root,()=>root,exec,parseWorktrees,prWorktree,prNamedCheckout,savedRepairCommit,publicationHookBlocker,basename,async(_pr,g)=>{Object.assign(g,{headOid:head,prState:'OPEN',headBranch:'fix/7',baseBranch:'main',baseOid:head});return 'me/r';},async()=> 'me',ownFork,baseRemote,verifySavedCandidate,async()=>head,hookToolchainPins,async()=>head,async()=>({bases:[{sha:head}]}),null);
 const before=calls.length;
 assert.deepEqual(await publish(run,pr,[checkout]),{publication:{commit,path:candidate,base:head,toolchain:{pins:[]}}});
 assert.equal(calls.slice(before).filter(call=>call.includes('worktree')&&call.includes('list')).length,1,'linked worktrees share one Git inventory');
 const local=await localActivity({prs:[pr],checkoutFor:async()=>checkout,exec});
 assert.ok(local.some(item=>item.path===candidate&&item.ahead===1));
 assert.ok(local.every(item=>!item.path.endsWith('/pr-70-old')));
 const next=savedPublicationDecision(run,pr,{commit,path:candidate},{canResume:true,cap:4});
 assert.equal(next.resume,true);assert.match(next.message,/independent review and guarded publication/);
 run.goal.rounds.push({head,signature:next.signature});
 assert.match(savedPublicationDecision(run,pr,{commit,path:candidate},{canResume:true,cap:4}).reason,/still awaits guarded publication/);
 run.prNext[7]={outcome:'local',next:'retry-repair',localCommit:commit,localReview:'changes-requested',reason:'The archive does not preserve the selected route.'};
 const fix=savedPublicationDecision(run,pr,{commit,path:candidate},{canResume:true,cap:4});
 assert.equal(fix.resume,true);assert.match(fix.message,/Independent review requested changes.*independent re-review/);
 run.goal.rounds.push({head,signature:fix.signature});
 assert.equal(savedPublicationDecision(run,pr,{commit,path:candidate},{canResume:true,cap:4}).stop,'blocked');
 run.prNext[7]={outcome:'local',next:'wait-upstream',owner:'upstream',localCommit:commit,reason:'The trusted hardware route in #42 must land.'};
 assert.deepEqual(savedPublicationDecision(run,pr,{commit,path:candidate},{canResume:true,cap:4}),{
  stop:'blocked',owner:'upstream',reason:run.prNext[7].reason,dependsOn:[42],jobs:[]
 });
 run.prNext[7]={outcome:'local',next:'wait-maintainer',owner:'maintainer',localCommit:commit,reason:'A maintainer must authorize the qualification runner.'};
 assert.deepEqual(savedPublicationDecision(run,pr,{commit,path:candidate},{canResume:true,cap:4}),{
  stop:'blocked',owner:'maintainer',reason:run.prNext[7].reason
 });
 run.prNext[7]={outcome:'local',next:'wait-review',localCommit:'e'.repeat(40)};
 assert.match(savedPublicationDecision(run,pr,{commit:'e'.repeat(40),path:candidate},{canResume:true,cap:4}).signature,/^publish saved repair /);
 // The worker rebased or moved its checkout, but its receipt names the original object.
 await git(candidate,'checkout','--detach',head);
 await execute('git',['-C',candidate,'commit','-S','--allow-empty','-m','An unrelated replacement tip']);
 const replacement=await git(candidate,'rev-parse','HEAD');
 run.goal.rounds=[];
 run.prNext[7]={outcome:'local',next:'wait-review',localCommit:commit};
 const movedTip=(await publish(run,pr,[checkout])).publication;
 assert.deepEqual(movedTip,{commit,path:join(root,'pr-7'),restore:true,base:head,toolchain:{pins:[]}});
 assert.equal(await git(candidate,'rev-parse','HEAD'),replacement);
 assert.match(savedPublicationDecision(run,pr,movedTip,{canResume:true,cap:4}).message,/fresh isolated worktree at that exact commit/);
 assert.equal((await publish(run,{...pr,headRefOid:replacement},[checkout])).publication.code,'published-head');
 const dispatched={head,signature:next.signature,publication:next.publication,refusal:'The trusted validator could not load the locked provider.'};
 const decide=round=>savedPublicationDecision({...run,goal:{round:1,rounds:[round]}},pr,{commit,path:candidate},{canResume:true,cap:4});
 assert.equal(decide(dispatched).resume,true,'publication had not been admitted');
 const replay=decide({...dispatched,publicationStarted:'at-start'});
 assert.deepEqual(next.publication,{repo:pr.repo,number:pr.number,head,path:candidate,commit});
 assert.equal(replay.stop,'blocked');
 assert.match(replay.reason,/trusted validator could not load the locked provider/);
 assert.equal((await publish({...run,permissions:{publish:false}},pr,[checkout])).publication.code,'publish-permission');
 const absent='f'.repeat(40);
 run.prNext[7].localCommit=absent;
 assert.equal((await publish(run,pr,[checkout])).publication.code,'saved-object');
 await git(checkout,'worktree','remove',candidate);
 await git(checkout,'worktree','remove',join(root,'pr-7'));
 run.prNext[7].localCommit=commit;
 assert.equal((await publish(run,pr,[checkout])).publication.code,'saved-object','a project checkout alone cannot bind an arbitrary repair to this PR');
 Object.assign(run,{prIds:[pr.id],prHeads:{[pr.id]:head},scope:[pr.repo]});
 assert.deepEqual((await publish(run,pr,[checkout])).publication,{commit,path:checkout,restore:true,base:head,toolchain:{pins:[]}});
 run.prHeads[pr.id]=replacement;
 assert.equal((await publish(run,pr,[checkout])).publication.code,'saved-object','a receipt for another head must not authorize restoration');
 const reason='The pre-push hook received EPERM opening .ws-tmp/prek/config-tracking.json.';
 run.savedRepairRecovery=`hook:${head}:${commit}`;
 run.goal.rounds=[];
 run.prNext[7]={outcome:'tooling',reported:'local',next:'wait-review',localCommit:commit,reason};
 const restored=(await publish(run,pr,[checkout])).publication;
 assert.deepEqual(restored,{commit,path:checkout,restore:true,base:head,toolchain:{pins:[]}});
 const retry=savedPublicationDecision(run,pr,restored,{canResume:true,cap:4});
 assert.match(retry.message,/fresh isolated worktree at that exact commit.*verify the installed hook and its child processes/s);
 run.goal.rounds.push({head,signature:retry.signature,publication:retry.publication,publicationStarted:'started',refusal:reason});
 const refused=savedPublicationDecision(run,pr,restored,{canResume:true,cap:4});
 assert.equal(refused.stop,'blocked');assert.ok(refused.reason.endsWith(reason));
 const moved={...pr,headRefOid:'f'.repeat(40)};
 assert.match((await publish(run,moved,[checkout])).publication.blocked,/no longer matches/);
 assert.ok(calls.slice(before).every(call=>!['push','commit'].includes(call[3])));
});

test('a saved repair is looked for in the PR-named checkout even after a review run switched its branch',async()=>{
 const pr={number:14465,headRefName:'fix/hermes-archive'};
 const switched={path:'/w/nvidia/nemoclaw/pr-14465',branch:'warpspeed/14465-review-main-0f5582e'};
 assert.equal(prWorktree(switched,pr),false,'a checkout on another branch is not the publish candidate');
 assert.equal(prNamedCheckout(switched,pr),true,'but it is still the PR\'s checkout and may hold the saved commit');
 assert.equal(prNamedCheckout({path:'/w/nvidia/nemoclaw/pr-14465-base',branch:'x'},pr),true);
 assert.equal(prNamedCheckout({path:'/w/nvidia/nemoclaw/pr-144650',branch:'x'},pr),false,'another PR number is never matched');
 const src=readFileSync(new URL('../server.js',import.meta.url),'utf8');
 assert.match(src,/const sources=\[\.\.\.trees\.values\(\)\]\.filter\(tree=>prWorktree\(tree,pr\)\|\|prNamedCheckout\(tree,pr\)\)/);
});
