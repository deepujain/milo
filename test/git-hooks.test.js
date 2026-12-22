// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { promisify } from 'node:util';
import { parseHookConfig, gitHooks, fetchHookCommit, hookMissingCommit, hookToolEnv, hostPublicationBlocked, publicationAuthorityDenied,restoreHookTools,hookToolchainPins,verifyHookToolchain } from '../lib/git-hooks.js';
import {classify,nudgePlan} from '../lib/monitor.js';
import {savedPublicationDecision} from '../lib/goal.js';
import {readinessStation} from '../public/pr-status.js';

test('a saved publication receipt is consumed only for the same commit, base and verified toolchain',()=>{
 const pr={repo:'o/r',number:7,headRefOid:'old',baseRefOid:'base',url:'https://github.com/o/r/pull/7'};
 const candidate={commit:'a'.repeat(40),path:'/work',toolchain:{versions:{node:'24.18.0',npm:'11.16.0'}}};
 const run={goal:{round:1,rounds:[]}},opts={canResume:true,cap:4};
 const admitted=savedPublicationDecision(run,pr,candidate,opts);
 assert.match(admitted.message,/--verify-toolchain/);
 run.goal.rounds.push({head:'old',signature:admitted.signature,publication:admitted.publication,publicationStarted:'started'});
 assert.equal(savedPublicationDecision(run,pr,candidate,opts).stop,'blocked');
 assert.equal(savedPublicationDecision(run,{...pr,baseRefOid:'new-base'},candidate,opts).resume,true);
 assert.equal(savedPublicationDecision(run,pr,{...candidate,toolchain:{versions:{node:'24.19.0'}}},opts).resume,true);
});

test('upstream churn cannot dispatch the same unchanged repair in every round',()=>{
 const head='h',pr={repo:'o/r',number:7,headRefOid:head},commit='a'.repeat(40);
 const run={goal:{round:1,rounds:[]}},opts={canResume:true,cap:12};
 const decide=(base,sha=commit)=>savedPublicationDecision(run,pr,{commit:sha,path:'/tree'+base,base},opts);
 for(const base of ['one','two']){
  const d=decide(base);assert.equal(d.resume,true);
  run.goal.rounds.push({head,signature:d.signature,publication:d.publication,publicationStarted:'started',refusal:'Missing pinned dependency.'});
 }
 const stalled=decide('three');
 assert.equal(stalled.stop,'blocked');assert.match(stalled.reason,/Missing pinned dependency/);
 assert.equal(decide('three','b'.repeat(40)).resume,true);
 run.goal.rounds[0].interrupted=true;
 assert.equal(decide('three').resume,true);
 run.prNext={7:{outcome:'local',next:'retry-repair',localReview:'changes-requested'}};
 assert.match(decide('three').signature,/repair review findings/);
});

test('a base that keeps moving never withholds the push of a validated candidate',()=>{
 const pr={repo:'o/r',number:7,headRefOid:'old',baseRefOid:'base',url:'https://github.com/o/r/pull/7'};
 const opts={canResume:true,cap:4};
 for(const candidate of [{commit:'a'.repeat(40),path:'/work'},{commit:'a'.repeat(40),path:'/work',rebase:{headRepo:'me/r',branch:'fix',base:'base2',needsRefresh:true}}]){
  const {message}=savedPublicationDecision({goal:{round:1,rounds:[]}},pr,candidate,opts);
  assert.doesNotMatch(message,/verify the base has not moved|Verify the live base SHA/);
  assert.match(message,/validated on base base2?\b/);
  assert.match(message,/none touches a file this candidate changes and the candidate still merges cleanly, publish without another rebase/);
  assert.match(message,/A moved base alone is never a reason to withhold the push\./);
 }
});

test('explicit GitHub write denial parks the exact conflict candidate without another diagnosis',()=>{
 assert.equal(publicationAuthorityDenied('remote: Permission to o/r.git denied to someone.'),true);
 assert.equal(publicationAuthorityDenied('remote: Write access to repository not granted.'),true);
 assert.equal(publicationAuthorityDenied('fatal: could not access hook cache: Permission denied'),false);
 const pr={id:'p',repo:'o/r',number:7,state:'OPEN',mergeable:'CONFLICTING',headRefOid:'head',baseRefOid:'base'};
 const run={action:'goal',permissions:{publish:true},goal:{end:{kind:'blocked',head:'head',base:'base',publication:'saved',
  publicationCode:'publication-authority',reason:'GitHub refused write access.'}}};
 const parked=classify({pr,runs:[run]});
 assert.equal(parked.owner,'maintainer');assert.equal(parked.publicationHold,true);
 assert.deepEqual(nudgePlan({cls:parked}),{act:'skip'});
 assert.equal(classify({pr:{...pr,baseRefOid:'other'},runs:[run]}).authorityHold,undefined);
 assert.equal(classify({pr:{...pr,headRefOid:'other'},runs:[run]}).authorityHold,undefined);
 Object.assign(run.goal.end,{baseRepo:pr.repo,baseBranch:'main'});
 assert.equal(classify({pr:{...pr,baseRefOid:'old'},runs:[run]}).publicationHold,true);
 assert.equal(classify({pr:{...pr,baseRefName:'release'},runs:[run]}).authorityHold,undefined);
});

test('a timed-out pin read gets one direct object read for the same commit, never a working-tree fallback',async()=>{
 const commit='a'.repeat(40),calls=[];
 const git=async(dir,args)=>{
  calls.push(args);
  if(args[0]==='ls-tree')return 'package.json';
  if(args[0]==='show')throw Object.assign(Error('timed out'),{code:'ETIMEDOUT'});
  return '{"packageManager":"npm@11.2.0"}';
 };
 assert.deepEqual(await hookToolchainPins({git,dir:'/repo',commit}),[{tool:'npm',expected:'11.2.0',file:'package.json'}]);
 assert.deepEqual(calls.at(-1),['cat-file','blob',commit+':package.json']);
 for(const code of ['ETIMEDOUT','EACCES']){
  let reads=0;
  const fail=async(dir,args)=>{if(args[0]==='ls-tree')return '.nvmrc';reads++;throw Object.assign(Error(code),{code});};
  await assert.rejects(hookToolchainPins({git:fail,dir:'/repo',commit}),{code});
  assert.equal(reads,code==='ETIMEDOUT'?2:1);
 }
});

test('the hook toolchain probes checked-in pins in the supplied environment',async()=>{
 const sha='a'.repeat(40),env={PATH:'/pinned/bin'},dir='/work',calls=[];
 const git=async(_dir,args)=>{
  assert.ok(args.includes(sha)||args[1].startsWith(sha+':'));
  return args[0]==='ls-tree'?'.nvmrc\npackage.json':args[1].endsWith('.nvmrc')?'v24.18.0':'{"packageManager":"pnpm@11.16.0+sha512.hash"}';
 };
 const exec=async(tool,args,opts)=>{
  assert.equal(opts.cwd,dir);assert.equal(opts.env,env);assert.deepEqual(args,['--version']);calls.push(tool);
  return {stdout:tool==='node'?'v24.18.0\n':'11.16.0\n'};
 };
 const receipt=await verifyHookToolchain({git,exec,dir,commit:sha,env});
 assert.deepEqual(receipt.versions,{node:'24.18.0',pnpm:'11.16.0'});assert.deepEqual(calls,['node','pnpm']);
 const limits=[];
 const cold=async(tool,args,opts)=>{
  limits.push(opts.timeout);
  if(limits.length===1)throw Object.assign(Error('timeout'),{killed:true});
  return exec(tool,args,opts);
 };
 assert.deepEqual(await verifyHookToolchain({git,exec:cold,dir,commit:sha,env}),receipt);
 assert.deepEqual(limits,[10000,30000,10000]);
 await assert.rejects(verifyHookToolchain({git,exec:async()=>({stdout:'v20'}),dir,commit:sha,env}),/pins node/);
});

test('host publication runs hooks with the worktree tools as a fallback to the host PATH',()=>{
  const env=hookToolEnv(['/pr-worktree','/checkout','/pr-worktree'],{PATH:'/usr/bin'});
  assert.equal(env.CARGO_BUILD_JOBS,'1');
  assert.equal(hookToolEnv([],{MAX_JOBS:'2'}).MAX_JOBS,'2');
  assert.deepEqual(env.PATH.split(delimiter),['/usr/bin','/pr-worktree/node_modules/.bin','/checkout/node_modules/.bin']);
  assert.equal(hostPublicationBlocked('pre-commit: line 13: exec: prek: not found'),true);
  assert.equal(hostPublicationBlocked('The host must fetch missing receipt commit 3acbec263ff0 before validation.'),true);
  assert.equal(hostPublicationBlocked('The build-sandbox-images job failed on the PR.'),false);
});

test('a host that cannot sign or name the commit author blocks publication instead of going back to the agent',()=>{
  for(const line of ['Author identity unknown',"fatal: unable to auto-detect email address (got 'user@box.(none)')",'error: gpg failed to sign the data','gpg: signing failed: No secret key',"error: Couldn't load public key /k.pub"])
   assert.equal(hostPublicationBlocked(line),true,line);
  assert.equal(hostPublicationBlocked('ruff: E501 line too long'),false);
});

test('host hook recovery checks the exact Git object and fetches only from the PR repository',async()=>{
  const sha='a'.repeat(40);
  assert.equal(hookMissingCommit(`Could not validate Pi receipt source parity: git exited 128 (fatal: bad object ${sha})`),sha);
  assert.equal(hookMissingCommit('generic test failure at aaaaaaa'),'');
  const calls=[];
  let present=false;
  const exec=async(tool,args)=>{
    assert.equal(tool,'git');
    assert.deepEqual(args.slice(0,2),['-C','/pr']);
    if(args[2]==='cat-file'){
      assert.equal(args.at(-1),`${sha}^{commit}`);
      if(!present)throw new Error('missing');
    }else{
      calls.push(args.slice(-2));
      if(args.at(-1)==='refs/pull/8/head')present=true;
    }
  };
  const gh=async args=>JSON.stringify(args[1].includes('/pulls?')?[{number:8}]:{sha});
  assert.equal(await fetchHookCommit('/pr','o/r',sha,exec,gh),true);
  assert.deepEqual(calls,[['https://github.com/o/r.git',sha],['https://github.com/o/r.git','refs/pull/8/head']]);
  present=false;calls.length=0;
  assert.equal(await fetchHookCommit('/pr','o/r',sha,exec,async()=>JSON.stringify({sha:'other'})),false);
  assert.deepEqual(calls,[]);
});

test('a staged commit runs its real hook after the host provides the worktree tool and receipt object',async t=>{
  const dir=await mkdtemp(join(tmpdir(),'warp-hook-'));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  const source=join(dir,'source'),work=join(dir,'work');
  const exec=promisify(execFile);
  const git=(where,args,env=process.env)=>exec('git',['-C',where,...args],{env});
  const init=path=>git(dir,['init','--quiet','--template=',path]);
  await init(source);await init(work);
  const commit=(where,env)=>git(where,['-c','user.name=Fixture','-c','user.email=fixture@example.test','-c','commit.gpgsign=false','commit','-m','Fixture'],env);
  await git(source,['-c','user.name=Fixture','-c','user.email=fixture@example.test','-c','commit.gpgsign=false','commit','--allow-empty','-m','Receipt source']);
  const sha=(await git(source,['rev-parse','HEAD'])).stdout.trim();
  await git(work,['config',`url.${source}.insteadOf`,'https://github.com/example/fixture.git']);
  await writeFile(join(work,'repair.txt'),'staged repair\n');
  await git(work,['add','repair.txt']);
  const hooks=join(work,'.git','hooks'),bin=join(work,'node_modules','.bin');
  await git(work,['config','core.hooksPath',hooks]);
  await mkdir(hooks,{recursive:true});await mkdir(bin,{recursive:true});
  await writeFile(join(hooks,'pre-commit'),'#!/bin/sh\nexec fixture-prek\n',{mode:0o755});
  await writeFile(join(bin,'fixture-prek'),`#!/bin/sh\ngit cat-file -e '${sha}^{commit}' 2>/dev/null && exit 0\nprintf 'fatal: bad object %s\\n' '${sha}' >&2\nexit 1\n`,{mode:0o755});
  const host={...process.env,PATH:'/usr/bin:/bin'};
  await assert.rejects(commit(work,host),/fixture-prek: not found/);
  const env=hookToolEnv([work],host);
  await assert.rejects(commit(work,env),error=>hookMissingCommit(error.stderr)===sha);
  assert.equal(await fetchHookCommit(work,'example/fixture',sha,exec,async()=>JSON.stringify({sha})),true);
  await commit(work,env);
  assert.equal((await git(work,['show','HEAD:repair.txt'])).stdout,'staged repair\n');
  assert.equal((await git(work,['status','--porcelain'])).stdout,'?? node_modules/\n');
});

const CONFIG=`default_stages:
  - pre-commit # stage-less hooks run while committing
repos:
  - repo: local
    hooks:
      - id: oxlint
        name: Oxlint
      - id: shfmt
        stages: [pre-commit]
  - repo: https://github.com/alessandrojcm/commitlint-pre-commit-hook
    hooks:
      - id: commitlint
        stages: [commit-msg]
  - repo: local
    hooks:
      - id: tsc-cli
        name: "TypeScript (CLI)"
        stages:
          - push
      - id: stale-dist-check
        stages: [post-merge, post-checkout]
`;

test('hooks are read by stage, with default_stages for stage-less hooks and legacy stage names mapped', () => {
  assert.deepEqual(parseHookConfig(CONFIG),[
    {id:'oxlint',name:'Oxlint',stages:['pre-commit']},
    {id:'shfmt',stages:['pre-commit']},
    {id:'commitlint',stages:['commit-msg']},
    {id:'tsc-cli',name:'TypeScript (CLI)',stages:['pre-push']},
    {id:'stale-dist-check',stages:['post-merge','post-checkout']},
  ]);
  assert.deepEqual(parseHookConfig('repos:\n  - repo: local\n    hooks:\n      - id: a\n'),[{id:'a',stages:['pre-commit']}],'without default_stages a hook runs at commit');
});

test('the config is read at the PR head; a repository without one is false, an unreadable one null', async () => {
  const calls=[];
  const found=await gitHooks(async a=>{calls.push(a.at(-1));return CONFIG;},'o/r','abc');
  assert.equal(found.file,'.pre-commit-config.yaml');
  assert.equal(found.hooks.length,5);
  assert.deepEqual(calls,['repos/o/r/contents/.pre-commit-config.yaml?ref=abc']);
  assert.equal(await gitHooks(async()=>{throw new Error('HTTP 404: Not Found');},'o/r','abc'),false);
  assert.equal(await gitHooks(async()=>{throw new Error('HTTP 500');},'o/r','abc'),null);
});

test('Commit and Push stations carry the hooks git runs at each, with no PR station or marker', () => {
  const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
  assert.match(app,/const HOOK_STAGES=\[\['pre-commit','Pre-commit hooks','l-commit',JS\.commit\],\['commit-msg','Commit message hooks','l-commit',JS\.commit\],\['post-commit','Post-commit hooks','l-commit',JS\.commit\],\['pre-push','Pre-push hooks','l-push',JS\.push\]\]/);
  assert.match(app,/const STATION_OF=r=>JS\[readinessStation\(r\)\]/);
  assert.equal(readinessStation({id:'signatures'}),'commit');
  for(const id of ['merge','pull-ref','push-hooks'])assert.equal(readinessStation({id}),'push');
  assert.doesNotMatch(app,/jl-pr-flag/,'there is no PR opened marker');
  assert.match(app,/ if\(landed\(pr\)\|\|s\.merged\)return \{\.\.\.base,station:JS\.main/,'a maintainer-landed close reaches Land in Live');
  assert.match(app,/if\(pr\.state!=='CLOSED'\|\|landed\(pr\)\|\|/,'and is not listed as closed without merging');
  assert.match(app,/<i class="jl-par" style="left:calc\(\$\{stationX\(g\[0\]\)\}/,'stations that run at once, as far as the project uses them, sit in one bracket that says they run together');
  assert.match(app,/const JL_GROUPS=\[\[PARALLEL,[^\]]*\],\[\[JS\.rabbit,JS\.e2e\]/,'CI with Images, and CodeRabbit with the dispatched E2E');
  assert.match(app,/if\(!forked&&p\.u\*JL_SPAN>=JS\.push\)\{forked=true;jlFork\(/,'leaving Push fans sparks out to all three at once');
  assert.match(app,/const arcs=isLive\?\[\]:m\.arcs;/,'Live draws no arrows back to Repair; the demos keep theirs');
  assert.doesNotMatch(app,/\['pr','PR','pushed'\]/,'there is no PR station');
  assert.doesNotMatch(app,/'Pre-commit','checks/,'local checks are lanes at Repair, not a station of their own');
  assert.match(app,/const JS=\{issue:0,change:1,local:1,lean:2,commit:3,/);
  assert.match(app,/const locals=onHead\(localRecord\(pr\)\?\.run\)\?localLanes\(last,pr\)\.filter\(l=>l\.word!=='no record'\)/,'checks Milo has no record of are left out of Live');
  const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
  assert.match(server,/hooks:facts\.hooks\?\?null/,'the stored readiness carries the hook config to the browser');
});

test('a git commit run again replaces the failed attempt before it on the Commit and Push hook lanes', () => {
  const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
  assert.match(app,/const all=runs\.filter\(\(\[cmd\]\)=>localKinds\(cmd\)\.some\(k=>k\[0\]===id\)\),mine=hook\?all\.slice\(-1\):all;/,'hook lanes count only the latest git commit or git push');
});

test('the timeline key shows the time each station took next to its icon', () => {
  const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
  assert.match(app,/const stageTime=k=>sum\(/,'each station sums its own runs');
  assert.match(app,/\$\{k==='agent'\?icon\('sparkles'\):''\}\$\{icon\(JOURNEY_STATIONS\[i\]\[0\]\)\}\$\{esc\(w\)\}\$\{t\?`<b>\$\{tlDur\(t\)\}<\/b>`:''\}/,'the key prints the total next to the station, with the agent icon beside Repair');
  assert.match(app,/class="k-idle"[^`]*Idle<b>\$\{tlDur\(sum\(idle\)\)\}<\/b>/,'idle time is a chip in the key');
  assert.doesNotMatch(app,/jl-tl-sum/,'no separate Agent, GitHub and Idle totals');
});

test('the timeline picks 12, 6, 3 or 1 hours back, 1 by default and after a click outside it, always with 1 hour ahead', () => {
  const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
  assert.match(app,/TL_SPANS=\[12,6,3,1\],TL_DEFAULT_SPAN=36e5,TL_AHEAD=36e5/);
  assert.match(app,/document\.addEventListener\('click',e=>\{if\(e\.composedPath\(\)\.some\(n=>n instanceof Element&&n\.matches\('\.jl-tl'\)\)\)return;[\s\S]{0,200}?tlView\.set\(id,home\)[\s\S]{0,80}?\},true\);/,'a click outside a timeline resets it to 1h');
  assert.match(app,/\(t1-t0\)\/\(span\+\(done\?TL_AFTER:TL_AHEAD\)\)/,'the chosen span plus the hour ahead fills the view, and a landed PR ends 15 minutes after it landed');
  assert.match(app,/segmented\('tlSpan',TL_SPANS\.map/,'themed buttons pick the span');
  assert.match(app,/tlSpan:t=>\{const id=t\.closest\('\[data-tl-for\]'\)/);
});

test('the timeline key has no Exit draft chip', () => {
  const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
  assert.match(app,/<span class="jl-tl-key">\$\{TL_ROWS\.filter\(\(\[i,k\]\)=>k!=='ready'&&/);
});

test('a Goal round resumed on its last push is repairing, so Live does not show the stations ahead from that push', () => {
  const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
  assert.match(app,/sent=runPushedPR\(run,pr\)&&!\(run\.goal\?\.state==='working'&&run\.goal\.rounds\?\.at\(-1\)\?\.head===pr\.headRefOid\)/);
  assert.match(app,/if\(ahead&&!pr\.isDraft\)\{\n  if\(!\(base\.islands\[JS\.e2e\]\|\|\[\]\)\.some\(c=>!c\.stale/,'an E2E failure on an earlier head does not color E2E while this head still runs');
});

test('an interrupted agent is named on the status line while checks still run, unless only reviewers are left', () => {
  const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
  assert.match(app,/const cut=run\.status==='stopped'&&!\/\^Reviewer\/\.test\(nextAction\(pr\)\?\.owner\|\|''\)/);
  assert.match(app,/if\(!cut&&!failing\)return null;/);
  assert.match(app,/haltEl\.textContent=`\$\{halt\.label\} \$\{relative\(new Date\(halt\.at\)\.toISOString\(\)\)\}`/,'the status line says how the last agent ended; Goal and Repair stay in the action dock');
  assert.doesNotMatch(app,/class="button small ghost jl-goal"/);
});

test('Record replays the stations, then the timeline from round 1 to the last, faster when there are more rounds', () => {
  const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
  assert.match(app,/const TL_PLAY_ROUND=2200,TL_PLAY_MAX=14000;/);
  assert.match(app,/slot=Math\.min\(TL_PLAY_ROUND,TL_PLAY_MAX\/n\)/,'each round gets an equal slot that shrinks with more rounds');
  assert.match(app,/play:\(\)=>\{jl\.tlQueued=e\?\.pr\.id\|\|null;jlPlayCommits\(n\);\}/,'Record queues the timeline replay');
  assert.match(app,/ready:\(\)=>\{const rp=jlRoots\.get\('guide'\)\?\.replay,ok=!rp\|\|Boolean\(rp\.begun\);if\(ok&&jl\.tlQueued\)\{[^}]*jlTimelinePlay\(id\);\}return ok;\}/,'the timeline replays together with the stations, from the start of the file');
  assert.match(app,/bursting\(\)&&!jl\.tlPlay&&!jl\.tlQueued;\}/,'the file ends after both replays');
  assert.doesNotMatch(app,/function jlTimelinePlay\(id\)\{\n cancelAnimationFrame\(jlTimelinePlay\.raf\);jl\.tlPlay=\{id,start:performance\.now\(\)\};journeyRerender/,'the timeline replay does not rebuild the card under the stations replay');
  assert.match(app,/const play=jl\.tlPlay\?\.id===pr\.id,fit=\(tlByRound\|\|gameOn\(\)\)&&!pr\.issue&&!play,z=play\?1:tlZoomOf\(pr\.id\);/,'the replay fits every round in view');
});

test('the orb takes the color and shade of the latest round\'s agent on the timeline', () => {
  const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8'),css=readFileSync(new URL('../public/styles.css',import.meta.url),'utf8');
  assert.match(app,/jl\.agentTone\.set\(pr\.id,lastRound\?\{hue:hue\(lastRound\),k:Math\.min\(3,shade\(lastRound\)\)\}:null\);/);
  assert.match(app,/--agent-hue:\$\{agentTone\.hue\};--agent-l:\$\{52\+agentTone\.k\*7\}%/);
  assert.match(css,/\.jl-stage\[style\*="--agent-hue"\] :is\(\.jl-orb,\.jl-trail,\.jl-ticket-gem\)\{--tone:hsl\(var\(--agent-hue\) 70% var\(--agent-l,52%\)\)\}/);
});

test('Images takes the image jobs inside a CI workflow, as the timeline does; a launched PR pushed again lights Repair', () => {
  const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
  assert.match(app,/const mine=\[\.\.\.fam\]\.map\(\(\[f,l\]\)=>l\.filter\(img\)\.length\*2>l\.length\?\[f,images\?l:\[\]\]:\[f,l\.filter\(x=>img\(x\)===images\)\]\)\.filter\(\(\[,l\]\)=>l\.length\);/);
  assert.match(app,/repushed=\(lapsCache\.get\(pr\.id\)\?\.data\?\.laps\?\.length\|\|0\)>1,before=from&&!last&&!repushed\?JS\.push:0;/);
  assert.match(app,/\|\|runsForPR\(pr\)\.find\(r=>r\.issueTask==='implement'&&r\.agentStartedAt\);/,'the Launch that opened the PR keeps Issue, Repair and Commit lit after it ends, found by the PRs it opened when it kept no PR ids');
});

test('stations re-read the PR once the timeline shows a result newer than their readiness', () => {
  const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
  assert.match(app,/renderSoon\(\);tlSyncStations\(pr\.id,data\);\}/,'every timeline load checks the stations');
  assert.match(app,/if\(!newest\|\|newest<=\(Date\.parse\(pr\.readiness\?\.at\|\|0\)\|\|0\)\)return;/,'only a result newer than the stored readiness');
  assert.match(app,/stationSynced\.get\(id\)===key\|\|!pageReads\(\)\)return;stationSynced\.set\(id,key\);\n stationsRefresh\(id,\['ci','images','review','rabbit','e2e'\]\);/,'once per new result');
});
test('the timeline switches between rounds as rows on one clock and rounds as columns with the stations as rows', () => {
  const app = readFileSync(new URL('../public/app.js', import.meta.url), 'utf8');
  assert.match(app, /segmented\('tlByRound',\[\['clock','Clock'\],\['rounds','Rounds'\]\]/);
  assert.match(app, /\$\{fit\?roundGrid\(\):`<div class="jl-tl-body">/, 'the Rounds view replaces the clock body');
  assert.match(app, /<div class="jl-rg" style="--cols:\$\{rows\.length\};--vis:\$\{vis\}">/, 'one column per round');
  assert.match(app, /keys\.map\(\(\[i,k\],j\)=>label\(i,k,j\)\+rows\.map\(r=>cell\(r,k,j\)\)/, 'one row per station');
  assert.match(app, /class="jl-rg-cell \$\{head\(r\)\?'head':''\} \$\{j%2\?'alt':''\}"/, 'rows alternate light and dark');
  assert.match(app, /class="jl-rg-time">\$\{tlClock\(r\.from\)\}/, 'the bottom edge gives each round its start time');
  assert.match(app, /localStorage\.setItem\('milo\.tlByRound'/, 'the choice is remembered');
  assert.match(app, /const vis=Math\.max\(1,done\?shown\.length:\(span\?rows\.filter\(r=>r\.to>=now-span\|\|head\(r\)\):rows\)\.length\)/, 'the hour range sets how many rounds fill the view');
  const grid = readFileSync(new URL('../public/styles.css', import.meta.url), 'utf8');
  assert.match(grid, /\.jl-rg\{display:grid;grid-template-columns:104px repeat\(var\(--cols\),max\(64px,calc\(\(100cqw - 104px\) \/ var\(--vis,1\)\)\)\)/, 'earlier rounds sit to the left, a scroll away');
  assert.match(app, /document\.addEventListener\('pointerdown',e=>\{const v=e\.target\.closest\?\.\('\.jl-rg-scroll\[data-rg\]'\)/, 'the grid can be dragged');
  assert.match(app, /<b class="jl-rg-bar">\$\{icon\(s\.icon\|\|JOURNEY_STATIONS\[st\]\[0\]\)\}<span>/, 'every bar carries its icon and label, an agent turn its own');
  const css = readFileSync(new URL('../public/styles.css', import.meta.url), 'utf8');
  assert.match(css, /\.jl-rg \.jl-tl-seg\{[^}]*container-type:inline-size/, 'a bar sizes its own label');
  assert.match(css, /@container \(max-width:\d+px\)\{\.jl-rg-bar span\{display:none\}\}/, 'a narrow bar shows only its icon');
});
test('the timeline reads the push history again when a check settles or a round starts', () => {
  const app = readFileSync(new URL('../public/app.js', import.meta.url), 'utf8');
  assert.match(app, /const lapsKey=pr=>\{[^\n]*\n const threads=pr\.readinessFacts\?\.threads;\n return `\$\{pr\.headRefOid\}:\$\{pr\.state\}:\$\{c\.length\}:\$\{done\}:\$\{bad\}:\$\{pr\.issue\?0:prStarts\(pr,null\)\.length\}:\$\{threads\?`\$\{threads\.unresolved\}\/\$\{threads\.rabbit\}`:''\}:\$\{headSignature\(pr\)\}`;\};/,'a review thread resolving, such as a withdrawn CodeRabbit finding, reads the push history again');
  assert.match(app, /if\(!c\?\.loading&&\(!c\|\|c\.head!==key&&pageReads\(\)\)\)/);
});
test('a round is a repair attempt: a turn that only dispatched E2E or read checks opens none, running or ended', () => {
  const app = readFileSync(new URL('../public/app.js', import.meta.url), 'utf8');
  const src=/const TURN_PAUSE=[^\n]*\nfunction noCodeTurn[\s\S]*?\n return [^\n]*\}\n/.exec(app)[0];
  const noCode=new Function(src+'return noCodeTurn;')();
  const p=(at,stage,text='')=>({at:new Date(at).toISOString(),stage,text});
  const dispatch={status:'running',progress:[p(10,'review','Round 2 of 12: resumed'),p(20,'checks','Dispatched [E2E run 1]'),p(30,'checks','Waiting for the dispatched E2E. The agent is paused; Milo checks GitHub')]};
  assert.equal(noCode(dispatch,10,Infinity),true);
  const repair={status:'running',progress:[p(10,'review','Round 3 of 12: resumed'),p(20,'repair','Fixing'),p(30,'checks','The agent is paused')]};
  assert.equal(noCode(repair,10,Infinity),false);
  const working={status:'running',progress:[p(10,'review','Round 4 of 12: resumed')]};
  assert.equal(noCode(working,10,Infinity),true,'a turn still working opens no round until it repairs, so a number never appears and then goes');
  assert.equal(noCode(working,10,Infinity,[{at:new Date(15).toISOString()}]),false,'a turn that pushed is a round');
  assert.equal(noCode(working,10,Infinity,[{at:new Date(5).toISOString()}]),true,'a push before the turn is not its own');
  assert.equal(noCode({status:'completed',progress:[p(10,'review','Round 5 of 12: resumed'),p(20,'delivery','Milo pushed 6f05875 to fix/x with every hook passing.')]},10,Infinity),false,'Milo\'s own push note is a push, older than GitHub\'s push history window');
  assert.match(app, /const until=runEnd\(r\),kept=turns\.map\(\(\[a\],i\)=>pr\.issue\|\|i===0\|\|!noCodeTurn\(r,a,at\[i\+1\]\?\?until,laps\)\)/);
});
test('a run that starts by watching checks it did not cause carries on the round before it, with no number of its own', () => {
  const app = readFileSync(new URL('../public/app.js', import.meta.url), 'utf8');
  assert.match(app, /if\(!pr\.issue\)base\.forEach\(\(s,i\)=>\{if\(i&&s\.n===1&&noCodeTurn\(s\.run,s\.a,base\.find\(\(x,j\)=>j>i&&x\.run===s\.run\)\?\.a\?\?runEnd\(s\.run\),laps\)\)s\.cont=true;\}\);/);
  const roundCount=new Function(`${/const roundCount=[^\n]*\n/.exec(app)[0]}return roundCount;`)();
  assert.equal(roundCount([{a:1},{a:2,cont:true},{a:3}]),2);
  assert.match(app, /no:Math\.max\(1,roundCount\(starts\.slice\(0,i\+1\)\)\)/,'a continued row keeps the number of the round it carries on');
  assert.match(app, /Repair Round: \$\{r\.round\.no\}\$\{r\.round\.cont\?', continued':''\}/);
  assert.match(app, /\$\{r\.round\.cont\?'Checks':'Repair'\}: /);
  assert.match(app, /const frRound=\(pr,r\)=>roundCount\(prStarts\(pr,null\)/,'failures by round count the same rounds');
  assert.match(app, /const starts=prStarts\(pr\);if\(!starts\.length\)return null;const no=roundCount\(starts\)\|\|1;/,'the PR chip numbers its round as the timeline does');
});
test('the Rounds view puts Repair in the middle row and branches each check from its push diamond', () => {
  const app = readFileSync(new URL('../public/app.js', import.meta.url), 'utf8');
  const src=app.slice(app.indexOf("  const keys=['ci','images','agent'"),app.indexOf('  const cell=(r,k,j)=>'));
  const TL_ROWS=[[1,'agent'],[4,'ci'],[5,'images'],[6,'advisor'],[7,'ready'],[8,'rabbit'],[9,'e2e']];
  const at=(r,t)=>t,pack=(r,segs)=>segs.map(s=>({s,l:s.a,w:s.b-s.a,lane:s.lane||0}));
  const {keys,mid,links}=new Function('TL_ROWS','at','pack',src+'return {keys,mid,links};')(TL_ROWS,at,pack);
  assert.deepEqual(keys.map(([,k])=>k),['ci','images','agent','advisor','rabbit','e2e']);
  assert.equal(mid,2);
  const r={from:0,pushes:[{at:10,l:{oid:'abc'}}],cells:{ci:[{a:12,b:20,oid:'abc',tone:'pass'}],images:[],advisor:[{a:15,b:30,oid:'abc',tone:'pass'}],rabbit:[],e2e:[{a:40,b:50,oid:'old',tone:'pass'}]}};
  assert.match(links(r,0,'ci'),/jl-rg-thru k-ci" style="left:10%;top:13px;bottom:0"/,'the stem reaches a check above without a line across to its bar');
  assert.doesNotMatch(links(r,0,'ci')+links(r,3,'advisor'),/jl-tl-link|width:/,'no horizontal connector');
  assert.match(links(r,1,'images'),/jl-rg-thru" style="left:10%;top:0;bottom:0"/,'a row in between carries the stem through');
  assert.match(links(r,2,'agent'),/top:0;height:13\.5px[\s\S]*top:13\.5px;bottom:0/,'the stem leaves the diamond both ways, on the repair lane');
  const late={...r,from:1,cells:{...r.cells,agent:[{a:2,b:10,lane:1}]}};
  assert.match(links(late,2,'agent'),/top:0;height:30\.5px/,'a repair run in a lower lane takes its diamond with it');
  assert.match(links(r,3,'advisor'),/jl-rg-thru k-advisor" style="left:10%;top:0;height:13px"/);
  assert.equal(links(r,4,'rabbit'),'','no stem runs past the last check that branched');
  assert.equal(links(r,5,'e2e'),'','a run on another commit does not branch from this push');
});
test('a Launch stage bar ends when the agent pauses after its push and the next round opens a new one', () => {
  const app = readFileSync(new URL('../public/app.js', import.meta.url), 'utf8');
  const pause=/const TURN_PAUSE=[^\n]*\n/.exec(app)[0],work=/function noCodeWork\(ps\)\{[\s\S]*?\n/.exec(app)[0]+/ return t\.some[^\n]*\n/.exec(app)[0],fn=/function tlStages\(run,now\)\{[\s\S]*?\n\}\n/.exec(app)[0];
  const tlStages=new Function('ISSUE_STAGE','JS',pause+work+fn+'return tlStages;')({review:['i','reading the issue'],repair:['c','implementing'],checks:['l','testing locally']},{e2e:'e',ci:'ci'});
  const p=(at,stage,text='')=>({at:new Date(at).toISOString(),stage,text});
  const run={status:'running',startedAt:new Date(0).toISOString(),progress:[p(10,'review','Round 5 of 12: resumed'),p(20,'repair','Fixing'),p(30,'checks','All tests pass'),p(40,'checks','Waiting for 22 checks on 204f2d4. The agent is paused; Milo checks GitHub every 2 minutes'),p(50,'checks','Still waiting')]};
  const segs=tlStages(run,100).map(s=>[s.stage||'wait',s.a,s.b]);
  assert.deepEqual(segs.slice(-2),[['checks',30,40],['wait',40,100]],'testing locally stops at the pause');
  run.progress.push(p(60,'review','Round 6 of 12: resumed'),p(70,'repair','Fixing again'));
  assert.deepEqual(tlStages(run,100).map(s=>[s.stage||'wait',s.a,s.b]).slice(-3),[['wait',40,60],['review',60,70],['repair',70,null]]);
  run.progress.splice(-2,2,p(60,'review','Round 6 of 12: resumed'),p(65,'checks','Reran failed jobs once.'),p(70,'checks','Waiting for the dispatched E2E. The agent is paused; Milo checks GitHub'));
  const last=tlStages(run,100).filter(s=>!s.wait).at(-1);
  assert.deepEqual([last.a,last.b,last.label,last.station,last.noCode],[60,70,'rerun E2E','e',true],'a turn after the push that only reran E2E is one E2E bar, not repair stages');
});
test('when a PR left draft on another day, the marker gives the date', () => {
  const app = readFileSync(new URL('../public/app.js', import.meta.url), 'utf8');
  const src=/const tlClock=[^\n]*\n(?:\/\/[^\n]*\n)?const tlWhen=[^\n]*\n/.exec(app)[0];
  const when=new Function(src+'return tlWhen;')();
  const now=new Date(),then=new Date(now.getFullYear(),now.getMonth(),now.getDate()-1,22,22);
  assert.equal(when(now),now.toLocaleTimeString(undefined,{hour:'numeric',minute:'2-digit'}),'today is the time alone');
  assert.equal(when(then),`${then.toLocaleDateString(undefined,{month:'short',day:'numeric'})}, ${then.toLocaleTimeString(undefined,{hour:'numeric',minute:'2-digit'})}`);
  assert.match(app, /exit\.at\?`left draft \$\{tlWhen\(exit\.at\)\}`/);
});
test('an agent turn that changed no code is named for what it did, and a dispatched E2E keeps its own bar', () => {
  const app = readFileSync(new URL('../public/app.js', import.meta.url), 'utf8');
  assert.match(app, /if\(ps\.length&&ps\.every\(p=>p\.stage&&p\.stage!=='repair'\)\)Object\.assign\(s,noCodeWork\(ps\)\);/);
  assert.match(app, /const row=s\.noCode&&TL_ROWS\.find\(\(\[i\]\)=>i===s\.station\)\?\.\[1\];/,'a turn that changed no code is drawn in the row it worked on, not Repair');
  assert.match(app, /const tip=\(k,r,s\)=>k==='agent'&&s\.label==='hooks'\?[^\n]*?:s\.noCode\?`[^`]*no code change/);
  const laps = readFileSync(new URL('../lib/laps.js', import.meta.url), 'utf8');
  assert.match(laps, /const e2e=\[\.\.\.\(l\.spans\?\.e2e\|\|\[\]\),\.\.\.\(l\.e2eSpan\|\|\[\]\)\]\.sort/, 'dispatched E2E is not merged into the PR\'s own E2E checks');
  assert.match(app, /const state=\(GATE_STATE\[m\.state\]\|\|'run'\)==='run'&&fail>0\?'fail':GATE_STATE\[m\.state\]\|\|'run';/, 'a failed job fails a run that is still running, on the chip as in the round');
  assert.match(app, /\.map\(s=>s&&s\.open&&e2eOf\(l\)==='failed'\?\{\.\.\.s,tone:'fail'\}:s\)/, 'and on its bar');
  assert.match(app, /seg\(s,s\.to!=null&&'fail' in s\?s\.fail\?'fail':'pass':TL_TONE\[e2eOf\(l\)\]\|\|'none',\{k:'e2e',oid:l\.oid,label:s\.suite\?s\.attempt>1\?`E2E attempt \$\{s\.attempt\}`:'E2E suite':'E2E checks',\.\.\.\(s\.tests&&\{tests:s\.tests\}\),fill:fillOf\(l,'e2e',s\)\}\)/, 'each E2E bar has its own result and says whether it is the PR\'s checks or the dispatched suite');
});
test('a PR whose same failure came back three rounds running is shown as looping, with a way to stop its Goal', () => {
  const app = readFileSync(new URL('../public/app.js', import.meta.url), 'utf8');
  assert.match(app, /const LOOP_ROUNDS=3,LOOP_STEP=\/\^\(dispatch E2E\|rerun failed jobs\|Overruled hand-back\|merge conflict\|Advisor after CI\$\)\//, 'a Goal\'s normal steps are not a failure that came back');
  assert.match(app, /if\(!same\|\|same\.length<LOOP_ROUNDS\)return null;/);
  assert.match(app, /if\(state\.runs\.some\(r=>r\.kind==='command'&&prWork\(r\)&&String\(r\.direction\|\|''\)\.trim\(\)&&runCoversPR\(r,pr\)&&Date\.parse\(r\.startedAt\)>Date\.parse\(same\.at\(-1\)\.at\)\)\)return null;/, 'a Goal restarted with new direction is not the same loop until the failure recurs');
  assert.match(app, /if\(\/\^E2E \/\.test\(signature\)\)\{const m=dispatchMembers\(pr\);if\(m\.length&&m\.every\(x=>x\.state==='passed'\)\)return null;\}/, 'the loop ends once the failure clears on the current head');
  assert.match(app, /<small class="jl-loop-tag"[^\n]*?>\$\{icon\('cycle'\)\}looping<\/small>/, 'the PR chip says looping');
  assert.match(app, /data-do="stopRun" data-id="\$\{esc\(l\.run\.id\)\}"[^>]*>\$\{icon\('stop'\)\}Stop the loop<\/button>/, 'the banner stops the running Goal');
  assert.match(app, /\$\{pr\.issue\?'':loopBanner\(pr\)\}/, 'the banner sits on the timeline');
});

test('the PR workspace stops the Repair running on a PR from its timeline and its readiness panel', () => {
  const app = readFileSync(new URL('../public/app.js', import.meta.url), 'utf8');
  assert.match(app, /const prRunning=pr=>runsForPR\(pr\)\.find\(r=>\['running','queued'\].includes\(r\.status\)&&!sideRun\(r\)\);/);
  assert.match(app, /class="button ghost small jl-tl-halt" data-do="stopRun" data-id="\$\{esc\(r\.id\)\}"[^>]*>\$\{icon\('stop'\)\}Stop Repair<\/button>`:''\)\(!pr\.issue&&prRunning\(pr\)\)/, 'on the Agent Timeline');
  assert.match(app, /Every check below runs on the head it pushes\.<\/p><\/div>\$\{\(r=>r\?`<button type="button" class="button ghost small" data-do="stopRun"/, 'on Repair in progress');
});

test('a launch that kept no PR ids still owns the PRs it opened, in every project', async () => {
  const {runCoversPR} = await import('../public/run-progress.js');
  const run = {issueTask:'implement', scope:['NVIDIA/SkillSpector'], prIds:[], openedPRs:[943,944], startedAt:'2026-10-28T23:16:37Z', status:'completed'};
  const pr = n => ({id:`p${n}`, number:n, repo:'NVIDIA/SkillSpector', state:'OPEN', createdAt:'2026-10-28T23:50:00Z'});
  assert.ok(runCoversPR(run, pr(943)) && runCoversPR(run, pr(944)));
  assert.ok(!runCoversPR(run, pr(915)), 'not a PR it did not open');
  assert.ok(!runCoversPR(run, {...pr(943), repo:'NVIDIA/NemoClaw'}), 'not the same number in another project');
});

test('a checkout whose prek binary was cleaned up gets its locked dependencies back before hooks run', async t => {
 const dir = await mkdtemp(join(tmpdir(), 'ws-hook-tools-'));
 t.after(() => rm(dir, { recursive: true, force: true }));
 const checkout = join(dir, 'checkout'), hooks = join(checkout, '.git', 'hooks');
 await mkdir(hooks, { recursive: true });
 await writeFile(join(checkout, 'package-lock.json'), '{}');
 await writeFile(join(hooks, 'pre-push'), `#!/bin/sh\nPREK="${join(checkout, 'node_modules', '@j178', 'prek', 'prek')}"\n`);
 await writeFile(join(hooks, 'pre-push.sample'), 'PREK="/missing/elsewhere"\n');
 const calls = [];
 const exec = async (command, args, options) => {
  calls.push([command, args[0] === '-C' ? 'rev-parse' : args[0], options.cwd]);
  return { stdout: command === 'git' ? `${join(checkout, '.git')}\n` : '' };
 };
 assert.deepEqual(await restoreHookTools([join(dir, 'issue-7'), checkout], { exec }), [checkout]);
 assert.deepEqual(calls.filter(c => c[0] === 'npm'), [['npm', 'ci', checkout]]);
 await mkdir(join(checkout, 'node_modules', '@j178', 'prek'), { recursive: true });
 await writeFile(join(checkout, 'node_modules', '@j178', 'prek', 'prek'), '');
 assert.deepEqual(await restoreHookTools([checkout], { exec }), [], 'an installed binary is left alone');
});

test('a required base refresh precedes validation and cannot publish the previous candidate',()=>{
 const pr={repo:'apache/airflow',number:7,headRefOid:'old',url:'https://github.com/apache/airflow/pull/7'};
 const candidate={commit:'a'.repeat(40),path:'/work',restore:true,rebase:{headRepo:'me/airflow',branch:'fix',base:'newbase',needsRefresh:true}};
 const {message}=savedPublicationDecision({goal:{round:1,rounds:[]}},pr,candidate,{canResume:true,cap:4});
 assert.match(message,/staged diff.*verified upstream newbase/);
 assert.match(message,/repeat validation and independent review/);
 assert.match(message,/force-with-lease.*expecting old/);
 assert.doesNotMatch(message,/publish without another rebase|Create a fresh isolated worktree at that exact commit/);
});

test('missing hook commands cannot contradict the GitHub commit and push on a running repair',()=>{
 const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
 const JS={commit:3,push:4},head='abcdef123456789',pr={headRefOid:head,repairPush:{head,runId:'live'}};
 const run={id:'live',status:'running',startedAt:'today'};
 const deps={JS,localRecord:()=>({run,cmds:[{cmd:'npm test',exit:'0'}]}),relative:String,sameCheck:String,
  LOCAL_CHECKS:[['l-commit','Commit'],['l-push','Push']],HOOK_LANES:new Set(['l-commit','l-push']),localKinds:()=>[],
  plainLane:(id,name,icon,state,word,reason)=>({id,state,word,reason})};
 const parse=name=>Function(...Object.keys(deps),'return '+app.match(new RegExp('function '+name+'\\([^]*?\\n\\}'))[0])(...Object.values(deps));
 const locals=parse('localLanes')(run,pr);
 assert.deepEqual(locals.map(l=>l.word),['no record','no record']);
 const stations=parse('publishedStations');
 assert.deepEqual(stations(pr,''),{3:'abcdef1',4:'pushed'});
 assert.equal(stations({...pr,headRefOid:'changed'},'')[4],'on GitHub');
 assert.deepEqual(stations({},''),{});
});

test('saved publication obeys daily, same-head and elapsed-time limits even when the candidate changes',()=>{
 const pr={repo:'o/r',number:7,headRefOid:'published'},now=Date.now();
 const make=i=>({head:pr.headRefOid,at:new Date(now-i*60000).toISOString(),publicationStarted:'yes',
  signature:'publish saved repair '+i,publication:{...pr,commit:String(i).repeat(40)}});
 const decide=(rounds,options={},target=pr)=>savedPublicationDecision({goal:{round:rounds.length+1,rounds}},target,
  {commit:'e'.repeat(40),path:'/tree',base:'different'},{canResume:true,cap:12,now,...options});
 const turns=[4,3,2,1].map(make);
 assert.equal(decide(turns).stop,'stuck');
 assert.equal(decide([make(241)]).stop,'stuck');
 assert.equal(decide([make(1)],{perDay:2,earlier:1}).stop,'budget');
 assert.equal(decide([make(1)],{loopHold:{why:'loop breaker'}}).reason,'loop breaker');
 assert.ok(decide(turns,{}, {...pr,headRefOid:'pushed'}).resume);
 assert.ok(decide([{...make(241),interrupted:true}]).resume);
});
