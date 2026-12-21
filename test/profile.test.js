// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {resolveProfile,fillProfile,profileNote,validProfile,defaultCheckoutRoots,unreadProjects} from '../lib/profile.js';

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
  assert.match(profileNote({}),/check Git in the working checkout first/);
  assert.match(profileNote({}),/git config --get user.name and git config --get user.email/);
});

test('setup answers are checked before they are saved',()=>{
  assert.deepEqual(validProfile({name:' Octo ',email:'octo@example.com',checkouts:'/src'}),{name:'Octo',email:'octo@example.com',checkouts:'/src'});
  assert.throws(()=>validProfile({email:'nope'}),/email address/);
  assert.throws(()=>validProfile({checkouts:'code'}),/full path/);
});

test('the folders searched for clones are generic or a setup answer',()=>{
  assert.deepEqual(defaultCheckoutRoots('/h'),['/h/code','/h/src','/h/projects','/h/workspace','/h/Developer','/h/git']);
  const p=resolveProfile({checkouts:'/main',searchRoots:['/extra']},{home,exists});
  assert.deepEqual([p.checkouts,p.searchRoots],['/main',['/main','/extra']]);
  assert.deepEqual(resolveProfile({},{home:'/h',exists:()=>false}).checkouts,'/h/code','with nothing on disk it names ~/code for a clone');
  assert.deepEqual(validProfile({searchRoots:' /a/ \n\n/b\n/a'}),{searchRoots:['/a','/b']});
  assert.throws(()=>validProfile({searchRoots:'relative/path'}),/full path/);
  assert.throws(()=>validProfile({searchRoots:Array.from({length:11},(_,i)=>`/r${i}`)}),/at most 10/);
});

test('picking only a branch project keeps its repository project, paused, so the branch PRs load',async()=>{
 const {setupPicks}=await import('../lib/profile.js');
 const found=[{id:'o--r'},{id:'o--r--v1',branchOf:'o--r'},{id:'x--y'}];
 assert.deepEqual(setupPicks(found,['o--r--v1']),{skip:['x--y'],paused:['o--r'],known:['o--r','o--r--v1','x--y']});
 assert.deepEqual(setupPicks(found,['o--r','o--r--v1']),{skip:['x--y'],paused:[],known:['o--r','o--r--v1','x--y']});
 assert.deepEqual(setupPicks(found,['x--y','gone']),{skip:['o--r','o--r--v1'],paused:[],known:['o--r','o--r--v1','x--y']});
});

test('a project that reaches the library after setup stays off unless this machine adds it',async()=>{
 const {libraryArrivals}=await import('../lib/profile.js');
 const found=[{id:'a',repo:'o/a'},{id:'b',repo:'o/b'},{id:'new',repo:'o/new'}];
 assert.deepEqual(libraryArrivals(found,{skip:['b'],known:['a','b']}),{skip:['b','new'],known:['a','b','new']});
 assert.deepEqual(libraryArrivals(found,{skip:['b'],known:['a','b']},p=>p.repo==='o/new'),{skip:['b'],known:['a','b','new']});
 // A profile saved before the known list keeps everything it shows today and starts the list.
 assert.deepEqual(libraryArrivals(found,{skip:['b']}),{skip:['b'],known:['a','b','new']});
 // Once known, a later arrival on that profile stays off too.
 assert.deepEqual(libraryArrivals([...found,{id:'later'}],{skip:['b'],known:['a','b','new']}).skip,['b','later']);
});

test('setup reads each onboarded repository project this machine has never read, and no branch line or read one',()=>{
  const projects=[{id:'a--superset',provider:'github'},{id:'a--read',provider:'github',observedAt:'2026-12-18T00:00:00Z'},{id:'a--superset--v1',provider:'github',branchOf:'a--superset'},{id:'g--lab',provider:'gitlab'}];
  assert.deepEqual(unreadProjects(projects).map(p=>p.id),['a--superset']);
});
