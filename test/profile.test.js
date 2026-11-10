import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {resolveProfile,fillProfile,profileNote,validProfile,carryOverRoots,defaultCheckoutRoots} from '../lib/profile.js';

const home='/home/octo',exists=p=>p==='/home/octo/code';

test('without saved answers the profile comes from the GitHub login, git config and the first checkout folder found',()=>{
  const p=resolveProfile({},{login:'octo',git:{name:'Octo Cat',email:'octo@example.com',signingKey:'~/.ssh/k.pub',signingFormat:'ssh'},home,exists});
  assert.deepEqual([p.name,p.email,p.github,p.checkouts,p.home,p.signingFormat],['Octo Cat','octo@example.com','octo','/home/octo/code',home,'ssh']);
});

test('saved setup answers win over git config',()=>{
  const p=resolveProfile({name:'Mona',email:'mona@example.com',checkouts:'/src'},{login:'octo',git:{name:'Octo Cat',email:'octo@example.com'},home,exists});
  assert.deepEqual([p.name,p.email,p.github,p.checkouts],['Mona','mona@example.com','octo','/src']);
});

test('placeholders fill from the profile and an unknown value stays visible',()=>{
  const p={name:'Octo Cat',email:'octo@example.com',github:'octo',checkouts:'/src',home};
  assert.equal(fillProfile('git commit --author="{{you.name}} <{{you.email}}>" in {{you.checkouts}}/x for {{you.github}}',p),'git commit --author="Octo Cat <octo@example.com>" in /src/x for octo');
  assert.equal(fillProfile('fork {{you.github}}/repo',{}),'fork {{you.github}}/repo');
});

test('every agent run is told what each placeholder means and never to write one out',()=>{
  const note=profileNote({name:'Octo Cat',email:'octo@example.com',github:'octo',checkouts:'/src',home});
  for(const line of ['{{you.name}} = Octo Cat','{{you.email}} = octo@example.com','{{you.github}} = octo','{{you.checkouts}} = /src'])assert.ok(note.includes(line),line);
  assert.match(note,/Never write a placeholder into a commit, PR or comment/);
  assert.match(profileNote({}),/\{\{you.name\}\} = \(not set: ask before relying on it\)/);
});

test('setup answers are checked before they are saved',()=>{
  assert.deepEqual(validProfile({name:' Octo ',email:'octo@example.com',checkouts:'/src'}),{name:'Octo',email:'octo@example.com',checkouts:'/src'});
  assert.throws(()=>validProfile({email:'nope'}),/email address/);
  assert.throws(()=>validProfile({checkouts:'code'}),/full path/);
});

test('tracked library files name no particular person, except the repositories Warp Speed itself lives in',()=>{
  const files=execFileSync('git',['ls-files','library'],{encoding:'utf8'}).split('\n').filter(f=>f&&!/LICENSE$/.test(f));
  const hits=[];
  for(const f of files){
    let text;try{text=readFileSync(f,'utf8');}catch{continue;}
    for(const [i,line] of text.split('\n').entries())if(/deepujain(?!\/(warpspeed|dj-open-source-tracker)\b)|\/Users\/dejain|Deepak/i.test(line))hits.push(`${f}:${i+1}`);
  }
  assert.deepEqual(hits,[]);
});

test('the folders searched for clones are generic, a setup answer, and carried over for an install that never answered',()=>{
  assert.deepEqual(defaultCheckoutRoots('/h'),['/h/code','/h/src','/h/projects','/h/workspace','/h/Developer','/h/git']);
  const p=resolveProfile({checkouts:'/main',searchRoots:['/extra']},{home,exists});
  assert.deepEqual([p.checkouts,p.searchRoots],['/main',['/main','/extra']]);
  assert.deepEqual(resolveProfile({},{home:'/h',exists:()=>false}).checkouts,'/h/code','with nothing on disk it names ~/code for a clone');
  assert.deepEqual(validProfile({searchRoots:' /a/ \n\n/b\n/a'}),{searchRoots:['/a','/b']});
  assert.throws(()=>validProfile({searchRoots:'relative/path'}),/full path/);
  assert.throws(()=>validProfile({searchRoots:Array.from({length:11},(_,i)=>`/r${i}`)}),/at most 10/);
  const there=new Set(['/h/nvidia/oss','/h/Documents/ChatGPT']),on=p=>there.has(p);
  assert.deepEqual(carryOverRoots({},{hasProjects:true,home:'/h',exists:on}),{checkouts:'/h/nvidia/oss',searchRoots:['/h/Documents/ChatGPT']});
  assert.deepEqual(carryOverRoots({checkouts:'/mine'},{hasProjects:true,home:'/h',exists:on}),{checkouts:'/mine',searchRoots:['/h/nvidia/oss','/h/Documents/ChatGPT']});
  assert.equal(carryOverRoots({},{hasProjects:false,home:'/h',exists:on}),null,'a new install gets the generic folders');
  assert.equal(carryOverRoots({searchRoots:[]},{hasProjects:true,home:'/h',exists:on}),null,'a saved answer, even empty, is kept');
});
