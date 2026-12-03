import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,existsSync,realpathSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {stateDir,currentName} from '../lib/state-dir.js';
import {migrateOldInstall,currentText} from '../lib/old-install.js';

const OLD='.'+'kokoro';
const git=(dir,...args)=>execFileSync('git',['-C',dir,...args],{encoding:'utf8',env:{...process.env,GIT_CONFIG_GLOBAL:'/dev/null',GIT_AUTHOR_NAME:'t',GIT_AUTHOR_EMAIL:'t@t',GIT_COMMITTER_NAME:'t',GIT_COMMITTER_EMAIL:'t@t'}});
function repo(dir){mkdirSync(dir,{recursive:true});git(dir,'init','-q','-b','main');writeFileSync(join(dir,'a'),'a');git(dir,'add','a');git(dir,'commit','-q','-m','a');}

test('Starfighter keeps its state in .starfighter',()=>{assert.equal(stateDir('/x'),'/x/.starfighter');});

test('an install from before the rename moves to .starfighter and every git link into or out of it still works',()=>{
 const base=realpathSync(mkdtempSync(join(tmpdir(),'ws-old-'))),root=join(base,'app'),old=join(root,OLD);
 repo(join(old,'checkouts','inside'));
 git(join(old,'checkouts','inside'),'worktree','add','-q','-b','out',join(base,'outside-tree'));
 repo(join(base,'outside'));
 git(join(base,'outside'),'worktree','add','-q','-b','in',join(old,'worktrees','pr-1'));
 writeFileSync(join(old,'state.json'),JSON.stringify({settings:{workspaces:{'o/inside':join(old,'checkouts','inside')}},runs:[{output:`[${'KOKORO'}_STAGE:review] ${'Kokoro'} read it`,report:'```'+'kokoro'+'-learn\n{}\n```',owner:'kokoro'}],prs:[{ledger:{[`kokoroClearAt`]:1}}]}));
 mkdirSync(join(root,'.starfighter','scratch'),{recursive:true});writeFileSync(join(root,'.starfighter','scratch','x.txt'),'kept');
 assert.equal(migrateOldInstall(root),true);
 const now=join(root,'.starfighter');
 assert.equal(existsSync(old),false);
 assert.equal(readFileSync(join(now,'scratch','x.txt'),'utf8'),'kept','scratch files an agent left in .starfighter are kept');
 const state=readFileSync(join(now,'state.json'),'utf8');
 assert.doesNotMatch(state,/kokoro/i);
 assert.deepEqual(JSON.parse(state),{settings:{workspaces:{'o/inside':join(now,'checkouts','inside')}},runs:[{output:'[STARFIGHTER_STAGE:review] Starfighter read it',report:'```starfighter-learn\n{}\n```',owner:'starfighter'}],prs:[{ledger:{starfighterClearAt:1}}]});
 for(const dir of [join(now,'checkouts','inside'),join(base,'outside-tree'),join(base,'outside'),join(now,'worktrees','pr-1')])git(dir,'status','--porcelain');
 assert.match(git(join(now,'checkouts','inside'),'worktree','list'),new RegExp(`outside-tree`));
 assert.match(git(join(base,'outside'),'worktree','list'),new RegExp(`\\.starfighter/worktrees/pr-1`));
 assert.doesNotMatch(git(join(base,'outside'),'worktree','list','--porcelain'),/prunable/);
 assert.equal(migrateOldInstall(root),false,'it runs once');
});

test('a clone that borrows objects from a checkout in the moved folder still reads them',()=>{
 const base=realpathSync(mkdtempSync(join(tmpdir(),'ws-old-'))),root=join(base,'app'),old=join(root,OLD);
 repo(join(old,'checkouts','inside'));
 execFileSync('git',['clone','-q','--shared',join(old,'checkouts','inside'),join(old,'worktrees','pr-2')]);
 writeFileSync(join(old,'state.json'),'{}');
 assert.equal(migrateOldInstall(root),true);
 const now=join(root,'.starfighter');
 assert.equal(readFileSync(join(now,'worktrees','pr-2','.git','objects','info','alternates'),'utf8').trim(),join(now,'checkouts','inside','.git','objects'));
 assert.match(git(join(now,'worktrees','pr-2'),'log','--oneline'),/ a$/m);
});

test('a finished move does not rerun because an agent wrote the old name into a later run',()=>{
 const root=realpathSync(mkdtempSync(join(tmpdir(),'ws-done-'))),now=join(root,'.starfighter');
 mkdirSync(now,{recursive:true});
 writeFileSync(join(now,'state.json'),JSON.stringify({runs:[{output:`Starfighter was called ${'kokoro'} before`}]}));
 assert.equal(migrateOldInstall(root),false);
 writeFileSync(join(now,'state.json'),JSON.stringify({settings:{workspaces:{a:join(root,OLD,'checkouts','a')}}}));
 assert.equal(migrateOldInstall(root),true,'a saved path into the old folder still resumes the move');
});

test('an interrupted move resumes as the move of the folder it started from',()=>{
 const root=realpathSync(mkdtempSync(join(tmpdir(),'ws-half-'))),now=join(root,'.starfighter'),lines=[];
 mkdirSync(now,{recursive:true});
 writeFileSync(join(now,'state.json'),JSON.stringify({settings:{workspaces:{a:join(root,'.'+'warpspeed','checkouts','a')}}}));
 writeFileSync(join(now,'.renaming'),'warpspeed');
 assert.equal(migrateOldInstall(root,{log:l=>lines.push(l)}),true);
 assert.equal(lines.length,2);
 assert.match(lines[0],/\.warpspeed to /);
 assert.equal(existsSync(join(now,'.renaming')),false);
 assert.deepEqual(JSON.parse(readFileSync(join(now,'state.json'),'utf8')),{settings:{workspaces:{a:join(now,'checkouts','a')}}});
});

test('a path to a folder outside the data folder keeps its old name',()=>{
 assert.equal(currentText(`${'Kokoro'} kept /Volumes/Drive/${'Kokoro'}/pytorch and /repo/.${'kokoro'}/x`),`Starfighter kept /Volumes/Drive/${'Kokoro'}/pytorch and /repo/.${'kokoro'}/x`);
});

test('the text-to-speech model keeps its own name',()=>{
 assert.equal(currentText('the Kokoro TTS model in kokoro-v1.0.onnx via kokoro_onnx'),'the Kokoro TTS model in kokoro-v1.0.onnx via kokoro_onnx');
});

test('records written while the app was named Pulsar read as Starfighter',()=>{
 assert.equal(currentName('Pulsar declared RFR'),'Starfighter declared RFR');
 assert.equal(currentName(null),'');
});
