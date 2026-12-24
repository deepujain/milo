// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {isRepoRemote,pushTarget,fetchedPrompt,ownFork,baseRemote} from '../lib/push-target.js';
import {execFileSync} from 'node:child_process';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

test('the base remote skips the url-named entries a partial clone leaves after fetching by URL', async ()=>{
  const dir=mkdtempSync(join(tmpdir(),'milo-remote-'));
  try{
    const run=args=>execFileSync('git',['-C',dir,...args],{encoding:'utf8'}).trim();
    run(['init','-q']);
    run(['config','remote.git@github.com:openclaw/openclaw.git.promisor','true']);
    run(['config','remote.https://github.com/openclaw/openclaw.git.promisor','true']);
    run(['remote','add','origin','https://github.com/openclaw/openclaw.git']);
    const git=async(cwd,args)=>run(args);
    assert.equal(await baseRemote(git,dir,'openclaw/openclaw'),'origin');
  }finally{rmSync(dir,{recursive:true,force:true});}
});

test('a fork PR is pushed to the fork in origin\'s URL form, a same-repository PR to origin', ()=>{
  assert.equal(pushTarget('git@github.com:kubernetes/kubernetes.git','kubernetes/kubernetes','monalisa/kubernetes'),'git@github.com:monalisa/kubernetes.git');
  assert.equal(pushTarget('https://github.com/kubernetes/kubernetes','kubernetes/kubernetes','monalisa/kubernetes'),'https://github.com/monalisa/kubernetes');
  assert.equal(pushTarget('git@github.com:NVIDIA/NemoClaw.git','NVIDIA/NemoClaw','nvidia/nemoclaw'),'origin');
  assert.equal(pushTarget('git@github.com:NVIDIA/NemoClaw.git','NVIDIA/NemoClaw',''),'origin','an unknown head repository is the repository itself');
  assert.equal(pushTarget('git@github.com:someone/fork.git','kubernetes/kubernetes','monalisa/kubernetes'),'','origin is not the repository, so nothing is pushed');
  assert.equal(isRepoRemote('git@github.com:kubernetes/kubernetes.git\n','kubernetes/kubernetes'),true);
  assert.equal(isRepoRemote('git@github.com:kubernetes/kubernetes-sigs.git','kubernetes/kubernetes'),false);
});

test('the agent is told which refs Milo fetched for it, and to not fetch itself', ()=>{
  assert.equal(fetchedPrompt([]),'');
  assert.match(fetchedPrompt([{number:1,base:'main',sha:'a'.repeat(40)}]),/stage the change and write its complete commit message to a file named after your worktree with \.commit\.txt appended/);
  assert.match(fetchedPrompt([{number:143725,base:'master',sha:'0123456789abcdef'}]),/origin\/master at 0123456789ab for #143725[\s\S]*do not fetch, pull or push/);
  // A base fix is consumed without waiting for direction, by merge where published history must not be rewritten.
  assert.match(fetchedPrompt([{number:1,base:'main',sha:'a'.repeat(40)}]),/already fixed on the fetched base, bring that base in during this turn without waiting for direction[\s\S]*git merge -S --signoff/);
});

test('Milo fetches each PR\'s base before the agent starts and pushes to the PR\'s own branch repository', async ()=>{
  const server=await readFile(new URL('../server.js',import.meta.url),'utf8');
  const preparation=await readFile(new URL('../lib/agent-preparation.js',import.meta.url),'utf8');
  assert.match(server,/preparation=await prepareAgentBases\(/);
  assert.match(preparation,/'fetch','--quiet','--no-tags','--no-auto-maintenance','--no-recurse-submodules',remote,`\+refs\/heads\/\$\{pr\.baseRefName\}:\$\{base\}`\],SLOW_GIT_MS/);
  assert.equal(server.match(/await refreshPreparation\(\)/g)?.length,1);
  assert.match(server,/replace\(baseMarker,\(\)=>fetchedPrompt\(prepared.bases\)\)/);
  assert.match(server,/if\(publication\).*replace\(baseMarker,''\)/);
  assert.match(preparation,/'diff','--no-ext-diff','--no-textconv','--no-renames','--output=\/dev\/null',from,prepared\.sha\]/,'a partial clone gets the contents a rebase needs before the agent starts');
  assert.match(server,/remote=pushTarget\(baseUrl,pr\.repo,headRepo,baseRemoteName\);if\(!remote\)\{reject\('push-target',[^;]+;continue;\}/);
  assert.match(server,/\['ls-remote',remote,/);
  assert.match(server,/'push',\.\.\.\(rebased\|\|saved\)\?.*?remote,`\$\{head\}:refs\/heads\/\$\{pr\.headRefName\}`/);
  assert.match(server,/spendingLimit\(run,'',\{ahead:true\}\)/,'a Goal stops before a turn that would pass its dollar limit');
});

test('only a branch on a fork the signed-in account owns may be rebased, and the push is leased on the PR head', async ()=>{
  assert.equal(ownFork('kubernetes/kubernetes','monalisa/kubernetes','MonaLisa'),true);
  assert.equal(ownFork('kubernetes/kubernetes','someone/kubernetes','monalisa'),false,'another person\'s fork');
  assert.equal(ownFork('NVIDIA/NemoClaw','NVIDIA/NemoClaw','NVIDIA'),false,'a branch in the repository itself');
  assert.equal(ownFork('kubernetes/kubernetes','','monalisa'),false);
  assert.match(fetchedPrompt([{number:1,base:'master',sha:'a'.repeat(40),own:true}]),/#1 is on a fork the signed-in account owns[\s\S]*git rebase -S/);
  assert.doesNotMatch(fetchedPrompt([{number:1,base:'master',sha:'a'.repeat(40)}]),/rebase -S/);
  const server=await readFile(new URL('../server.js',import.meta.url),'utf8');
  assert.match(server,/if\(!own\)\{reject\('unowned-rebase',[^;]+;continue;\}/);
  assert.match(server,/marks\.some\(m=>m!=='G'\)\)\{reject\('signature',[^;]+;continue;\}/,'every rebased commit is signed');
  assert.match(server,/\(rebased\|\|saved\)\?\[`--force-with-lease=refs\/heads\/\$\{pr\.headRefName\}:\$\{pr\.headRefOid\}`\]:\[\]/);
});

test('saved rebases use the upstream repository and stop if the fork, base or signatures no longer verify', async () => {
  const old='a'.repeat(40), candidate='b'.repeat(40), base='c'.repeat(40), prior='d'.repeat(40);
  const pr={repo:'apache/airflow',baseRefName:'main',headRefName:'fix/42',headRefOid:old};
  const {verifySavedCandidate}=await import('../lib/push-target.js');
  let liveHead=old, liveBase=base, signature='G',forward=false,point=prior;
  const git=async (_path,args)=>{
    if(args[0]==='remote')return args.length===1?'origin\nmirror\nupstream':{origin:'https://github.com/me/airflow.git',mirror:'https://other.example/apache/airflow.git',upstream:'git@github.com:apache/airflow.git'}[args[2]];
    if(args[0]==='rev-parse')return candidate;
    if(args[0]==='log')return args.at(-1)===candidate?'G':signature;
    if(args[0]==='merge-base'&&args[1]==='--is-ancestor'){
      if(forward)return '';
      throw new Error('not an ancestor');
    }
    if(args[0]==='merge-base')return point;
    if(args[0]==='ls-remote'){assert.deepEqual(args,['ls-remote','--refs','upstream','refs/heads/main']);return liveBase?`${liveBase}\trefs/heads/main`:'';}
    if(args[0]==='cat-file')return args.at(-1)===base?'commit':'';
    throw new Error(`Unexpected git call ${args}`);
  };
  const verify=(headRepo='me/airflow')=>verifySavedCandidate({git,path:'/repair',pr,commit:candidate,headRepo,own:ownFork(pr.repo,headRepo,'me'),readHead:async()=>liveHead});
  assert.deepEqual((await verify()).rebase,{base,headRepo:'me/airflow',branch:'fix/42',needsRefresh:true});
  assert.equal((await verify('other/airflow')).code,'unowned-rebase');
  liveHead=candidate;assert.equal((await verify()).code,'published-head');liveHead=old;
  const changed=await verifySavedCandidate({git,path:'/repair',pr,commit:candidate,headRepo:'me/airflow',own:true,readHead:async()=>liveHead,expectedBase:prior});
  assert.equal(changed.code,'base-moved');
  liveBase='';assert.equal((await verify()).code,'base-unverified');liveBase='f'.repeat(40);
  assert.equal((await verify()).code,'base-unverified');liveBase=base;
  signature='G\nN';assert.equal((await verify()).code,'signature');
  signature='G';forward=true;
  assert.equal((await verify()).rebase.needsRefresh,true,'descending from the PR head does not prove the base is current');
  assert.equal((await verify('other/airflow')).code,'unowned-rebase');
  point=base;
  assert.deepEqual(await verify(),{commit:candidate,path:'/repair',base});
});

test('a moving tip is followed only for a verified fast-forward and overlap forces revalidation',async()=>{
 const {verifySavedCandidate}=await import('../lib/push-target.js');
 const expectedBase='a'.repeat(40),tip='b'.repeat(40),commit='c'.repeat(40),head='d'.repeat(40);
 const pr={repo:'o/r',headRefOid:head,headRefName:'fix',baseRefName:'main'};
 let changed='other',clean=true,forward=true,available=false,signature='G',point=expectedBase;
 const git=async(_,args)=>{
  const [cmd,flag]=args;
  if(cmd==='remote')return flag?'git@github.com:o/r.git':'origin';
  if(cmd==='rev-parse')return commit;
  if(cmd==='log')return flag==='--format='?changed+'\0':flag==='-1'?'G':signature;
  if(cmd==='ls-remote')return tip+' refs/heads/main';
  if(cmd==='cat-file')return available?'commit':'';
  if(cmd==='fetch'){assert.equal(args.at(-1),tip);available=true;return '';}
  if(cmd==='merge-base'){
   if(flag!=='--is-ancestor')return point;
   if(args[2]===head||!forward)throw Error('diverged');
   return '';
  }
  if(cmd==='diff')return args.at(-1)===commit?'fix.js\0':'other\0';
  if(cmd==='merge-tree'&&clean)return 'e'.repeat(40);
  throw Error('cannot verify');
 };
 const check=(readHead=async()=>head)=>verifySavedCandidate({git,pr,path:'/repo',commit,headRepo:'me/r',own:true,readHead,expectedBase,followAdvance:true});
 assert.equal((await check()).rebase.needsRefresh,false);
 assert.equal(available,true);
 pr.mergeStateStatus='BEHIND';
 assert.equal((await check()).rebase.needsRefresh,true,'strict branches must refresh even for unrelated edits');
 delete pr.mergeStateStatus;
 point='f'.repeat(40);
 assert.equal((await check()).rebase.needsRefresh,true,'the candidate predates the prepared base');
 point=expectedBase;
 changed='fix.js';assert.equal((await check()).rebase.needsRefresh,true);
 changed='other';clean=false;assert.equal((await check()).rebase.needsRefresh,true);
 forward=false;assert.equal((await check()).code,'base-unverified');
 forward=true;let reads=0;assert.equal((await check(async()=>reads++?tip:head)).code,'published-head');
 reads=0;
 const unknown=await check(async()=>reads++?'':head);
 assert.equal(unknown.code,'ref-unavailable');
 assert.doesNotMatch(unknown.blocked,/fork changed/);
 assert.equal((await check(async()=>{throw Error('connection reset');})).code,'ref-unavailable');
 signature='G\nN';assert.equal((await check()).code,'signature');
});
