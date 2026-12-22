// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {lineQualifiers,issueLabel} from '../lib/projects.js';
import {mergedSearch,closedSearch,reviewedSearch,creditedItems} from '../lib/merged.js';
import {assignedQuery} from '../public/assigned-issues.js';

const main={id:'o--r',repo:'o/r'},v1={id:'o--r--v1',repo:'o/r',branch:'v1',branchOf:'o--r',issueLabel:'v1'},projects=[main,v1];

test('a branch project searches its own branch and issue label; the main project leaves both out',()=>{
 assert.equal(issueLabel('Target branch: `v1`\nmilo issue label: `v1`\n'),'v1');
 assert.equal(issueLabel('no line'),undefined);
 assert.deepEqual(lineQualifiers(v1,projects),{pr:'base:v1',issue:'label:v1'});
 assert.deepEqual(lineQualifiers(main,projects),{pr:'-base:v1',issue:'-label:v1'});
 assert.deepEqual(lineQualifiers({id:'x',repo:'x/y'},projects),{pr:'',issue:''},'a repository with one project is not narrowed');
 assert.equal(lineQualifiers({...v1,issueLabel:'area: v1'},projects).issue,'label:"area: v1"');
 assert.equal(lineQualifiers({...v1,branch:'v1 OR x'},projects).pr,'','an unexpected branch name is not put in a search');
});

test('receipts and assigned issues carry the line qualifiers into each GitHub search',()=>{
 const window={since:'2026-10-10T00:00:00Z',scope:{'o/r':'base:v1'}};
 assert.match(mergedSearch('o/r','me',window),/repo:o\/r base:v1 merged:/);
 assert.match(closedSearch('o/r','me',window),/repo:o\/r base:v1 updated:/);
 assert.match(reviewedSearch('o/r','me',window),/repo:o\/r base:v1 updated:/);
 assert.match(mergedSearch('a/b','me',window),/repo:a\/b merged:/,'other repositories are not narrowed');
 assert.match(mergedSearch('o/r','me',{all:true,scope:{'o/r':'-base:v1'}}),/repo:o\/r -base:v1 sort:/);
 assert.match(assignedQuery(['o/r'],'me','label:v1'),/repo:o\/r label:v1 is:issue/);
 assert.match(assignedQuery(['o/r'],'me'),/repo:o\/r is:issue/);
 const pr=(n,base)=>({repo:'o/r',number:n,state:'CLOSED',acceptance:{},author:{login:'me'},closedAt:'2026-10-11T00:00:00Z',baseRefName:base});
 assert.deepEqual(creditedItems([pr(1,'main'),pr(2,'v1')],{login:'me',repos:['o/r'],keep:p=>p.baseRefName==='v1'}).map(i=>i.number),[2]);
});

test('review requests and review runs belong to the project of the PR, and receipts and issues ask per project',async()=>{
 const [server,app]=await Promise.all(['../server.js','../public/app.js'].map(f=>readFile(new URL(f,import.meta.url),'utf8')));
 assert.match(server,/search\(\['--review-requested','@me','--repo',b\.repo,'--base',b\.branch\]\)/);
 assert.match(server,/lineQualifiers\(one,store\.state\.projects\)\.pr/);
 assert.match(server,/lineQualifiers\(projects\[0\],store\.state\.projects\);\n\s*try\{return json\(res,200,await assignedIssues\(projects\.map\(p=>p\.repo\),fresh,line\.issue,line\.pr\)\)/);
 assert.doesNotMatch(app,/r\.scope\?\.includes\(p\.repo\)/,'triage, research, launch and PR runs are per project, not per repository');
 assert.match(server,/triagePool\(spec\.scope\[0\]\.repo,\[\.\.\.checkedBefore,\.\.\.earlier,\.\.\.dropped,\.\.\.launchedIssues\],q\.issue,q\.pr\)\)\(lineQualifiers\(spec\.scope\[0\],store\.state\.projects\)\)/,'triage lists only the project line issues');
 assert.match(server,/const earlier=[^;]*sameLine\(r,spec\.scope\[0\]\)/,'a fresh triage skips only what this project line screened before');
 assert.match(server,/\.\.\.\(only\?\['--search',only\]:\[\]\)/);
 assert.match(server,/const launchedIssues=[^;]*sameLine\(r,spec\.scope\[0\]\)/,'triage excludes only launches on this project line');
 assert.equal((server.match(/sameLine\(r,spec\.scope\[0\]\)/g)||[]).length,4,'continued triage, earlier triage, launches and research plans stay in their project');
 assert.match(app,/function reviewRuns\(p,runs=state\.runs\)\{return runs\.filter\(r=>r\.kind==='review'&&runInProject\(r,p\)\);\}/);
 assert.match(app,/\(p\?inProject\(pr,p\):repos\.has\(pr\.repo\.toLowerCase\(\)\)\)/,'the landed count before receipts load is per project too');
});
