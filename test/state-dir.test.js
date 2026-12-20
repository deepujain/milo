// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,existsSync,realpathSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {stateDir,driveDataDir,currentName} from '../lib/state-dir.js';
import {migrateOldInstall,currentText} from '../lib/old-install.js';
import {BRAND} from '../lib/brand.js';

const OLD='.'+'kokoro';
const git=(dir,...args)=>execFileSync('git',['-C',dir,...args],{encoding:'utf8',env:{...process.env,GIT_CONFIG_GLOBAL:'/dev/null',GIT_AUTHOR_NAME:'t',GIT_AUTHOR_EMAIL:'t@t',GIT_COMMITTER_NAME:'t',GIT_COMMITTER_EMAIL:'t@t'}});
function repo(dir){mkdirSync(dir,{recursive:true});git(dir,'init','-q','-b','main');writeFileSync(join(dir,'a'),'a');git(dir,'add','a');git(dir,'commit','-q','-m','a');}

test('Milo keeps its state in .warpspeed',()=>{assert.equal(stateDir('/x'),'/x/.warpspeed');});

test('an install from before the rename moves to .warpspeed and every git link into or out of it still works',()=>{
 const base=realpathSync(mkdtempSync(join(tmpdir(),'ws-old-'))),root=join(base,'app'),old=join(root,OLD);
 repo(join(old,'checkouts','inside'));
 git(join(old,'checkouts','inside'),'worktree','add','-q','-b','out',join(base,'outside-tree'));
 repo(join(base,'outside'));
 git(join(base,'outside'),'worktree','add','-q','-b','in',join(old,'worktrees','pr-1'));
 writeFileSync(join(old,'state.json'),JSON.stringify({settings:{workspaces:{'o/inside':join(old,'checkouts','inside')}},runs:[{output:`[${'KOKORO'}_STAGE:review] ${'Kokoro'} read it`,report:'```'+'kokoro'+'-learn\n{}\n```',owner:'kokoro'}],prs:[{ledger:{[`kokoroClearAt`]:1}}]}));
 mkdirSync(join(root,'.warpspeed','scratch'),{recursive:true});writeFileSync(join(root,'.warpspeed','scratch','x.txt'),'kept');
 assert.equal(migrateOldInstall(root),true);
 const now=join(root,'.warpspeed');
 assert.equal(existsSync(old),false);
 assert.equal(readFileSync(join(now,'scratch','x.txt'),'utf8'),'kept','scratch files an agent left in .warpspeed are kept');
 const state=readFileSync(join(now,'state.json'),'utf8');
 assert.doesNotMatch(state,/kokoro/i);
 assert.deepEqual(JSON.parse(state),{settings:{workspaces:{'o/inside':join(now,'checkouts','inside')}},runs:[{output:'[WARPSPEED_STAGE:review] Milo read it',report:'```warpspeed-learn\n{}\n```',owner:'warpspeed'}],prs:[{ledger:{warpspeedClearAt:1}}]});
 for(const dir of [join(now,'checkouts','inside'),join(base,'outside-tree'),join(base,'outside'),join(now,'worktrees','pr-1')])git(dir,'status','--porcelain');
 assert.match(git(join(now,'checkouts','inside'),'worktree','list'),new RegExp(`outside-tree`));
 assert.match(git(join(base,'outside'),'worktree','list'),new RegExp(`\\.warpspeed/worktrees/pr-1`));
 assert.doesNotMatch(git(join(base,'outside'),'worktree','list','--porcelain'),/prunable/);
 assert.equal(migrateOldInstall(root),false,'it runs once');
});

test('a clone that borrows objects from a checkout in the moved folder still reads them',()=>{
 const base=realpathSync(mkdtempSync(join(tmpdir(),'ws-old-'))),root=join(base,'app'),old=join(root,OLD);
 repo(join(old,'checkouts','inside'));
 execFileSync('git',['clone','-q','--shared',join(old,'checkouts','inside'),join(old,'worktrees','pr-2')]);
 writeFileSync(join(old,'state.json'),'{}');
 assert.equal(migrateOldInstall(root),true);
 const now=join(root,'.warpspeed');
 assert.equal(readFileSync(join(now,'worktrees','pr-2','.git','objects','info','alternates'),'utf8').trim(),join(now,'checkouts','inside','.git','objects'));
 assert.match(git(join(now,'worktrees','pr-2'),'log','--oneline'),/ a$/m);
});

test('a finished move does not rerun because an agent wrote the old name into a later run',()=>{
 const root=realpathSync(mkdtempSync(join(tmpdir(),'ws-done-'))),now=join(root,'.warpspeed');
 mkdirSync(now,{recursive:true});
 writeFileSync(join(now,'state.json'),JSON.stringify({runs:[{output:`Milo was called ${'kokoro'} before`}]}));
 assert.equal(migrateOldInstall(root),false);
 writeFileSync(join(now,'state.json'),JSON.stringify({settings:{workspaces:{a:join(root,OLD,'checkouts','a')}}}));
 assert.equal(migrateOldInstall(root),true,'a saved path into the old folder still resumes the move');
});

test('an interrupted move resumes as the move of the folder it started from',()=>{
 const root=realpathSync(mkdtempSync(join(tmpdir(),'ws-half-'))),now=join(root,'.warpspeed'),lines=[];
 mkdirSync(now,{recursive:true});
 const last=BRAND.former.filter(f=>f.slug!==BRAND.slug).at(-1).slug;
 writeFileSync(join(now,'state.json'),JSON.stringify({settings:{workspaces:{a:join(root,'.'+last,'checkouts','a')}}}));
 writeFileSync(join(now,'.renaming'),last);
 assert.equal(migrateOldInstall(root,{log:l=>lines.push(l)}),true);
 assert.equal(lines.length,2);
 assert.ok(lines[0].includes(`.${last} to `));
 assert.equal(existsSync(join(now,'.renaming')),false);
 assert.deepEqual(JSON.parse(readFileSync(join(now,'state.json'),'utf8')),{settings:{workspaces:{a:join(now,'checkouts','a')}}});
});

test('a drive keeps the data folder it was set up with, under the newest name it has',()=>{
 const last=`/d/.${BRAND.former.filter(f=>f.slug!==BRAND.slug).at(-1).slug}`,first=`/d/.${BRAND.former[0].slug}`;
 assert.equal(driveDataDir('/d',()=>false),stateDir('/d'),'a new drive takes the current name');
 assert.equal(driveDataDir('/d',p=>p===last||p===first),last);
 assert.equal(driveDataDir('/d',p=>p===last||p===stateDir('/d')),stateDir('/d'));
});

test('a path to a folder outside the data folder keeps its old name',()=>{
 assert.equal(currentText(`${'Kokoro'} kept /Volumes/Drive/${'Kokoro'}/pytorch and /repo/.${'kokoro'}/x`),`Milo kept /Volumes/Drive/${'Kokoro'}/pytorch and /repo/.${'kokoro'}/x`);
});

test('a former name in code takes the unspaced form npm run rebrand writes, and in prose the spaced name',()=>{
 assert.equal(currentText(`${'KOKORO'}_DIR for the${'Kokoro'}App; ${'Kokoro'} ready; ${'KOKORO'} GOAL; ${'kokoro'}ClearAt`),
  `${BRAND.env}_DIR for the${BRAND.pascal}App; ${BRAND.name} ready; ${BRAND.upper} GOAL; ${BRAND.slug}ClearAt`);
 assert.equal(currentText(JSON.stringify(`a\n${'KOKORO'} E2E COMPARISON\n${'Kokoro'} compared`)),JSON.stringify(`a\n${BRAND.upper} E2E COMPARISON\n${BRAND.name} compared`),'a newline saved as an escape is not code');
});

test('the text-to-speech model keeps its own name',()=>{
 assert.equal(currentText('the Kokoro TTS model in kokoro-v1.0.onnx via kokoro_onnx'),'the Kokoro TTS model in kokoro-v1.0.onnx via kokoro_onnx');
});

test('records written while the app was named Pulsar read as Milo',()=>{
 assert.equal(currentName('Pulsar declared RFR'),'Milo declared RFR');
 assert.equal(currentName(null),'');
});

test('changing only the display name never moves live data onto itself',()=>{
 const root=realpathSync(mkdtempSync(join(tmpdir(),'ws-same-folder-'))),now=stateDir(root);
 mkdirSync(now);
 const saved=JSON.stringify({settings:{workspaces:{repo:join(now,'checkouts','repo')}}});
 writeFileSync(join(now,'state.json'),saved);
 assert.equal(migrateOldInstall(root),false);
 assert.equal(readFileSync(join(now,'state.json'),'utf8'),saved);
});
