// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,readFileSync,symlinkSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {EVIDENCE_MAX,EVIDENCE_PROMPT,attachEvidence,evidenceFor,keepShots,keptShot,parseEvidence,shotFile} from '../lib/evidence.js';

const read=p=>readFileSync(new URL(`../${p}`,import.meta.url),'utf8');
const server=read('server.js'),app=read('public/app.js');
const PNG=Buffer.from([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a,1,2,3,4]);
const block=v=>`Done.\n\`\`\`warpspeed-evidence\n${JSON.stringify(v)}\n\`\`\``;

test('the agent evidence block is read with its reproduction and screenshots',()=>{
 const e=parseEvidence(block({commit:'ABCDEF1',repro:{command:'npx vitest run a.test.ts',before:'1 failed',after:'1 passed'},shots:[{path:'/w/.ws-tmp/evidence/after.png',label:'after'},{path:'relative.png'},{path:'/w/x.svg'}]}));
 assert.deepEqual(e,{commit:'abcdef1',repro:{command:'npx vitest run a.test.ts',before:'1 failed',after:'1 passed'},shots:[{path:'/w/.ws-tmp/evidence/after.png',label:'after'}]});
 assert.equal(parseEvidence(block({repro:{command:'x'}})),null,'a block without a commit is ignored');
 assert.equal(parseEvidence(block({commit:'abcdef1'})),null,'a block with nothing to show is ignored');
 assert.equal(parseEvidence('```warpspeed-evidence\n{not json}\n```'),null);
 assert.equal(parseEvidence('no block'),null);
});

test('evidence is kept per commit, an agent prefix finds Warp Speed\'s full commit, and the run keeps the newest few',()=>{
 const run={},full='abcdef1234567890abcdef1234567890abcdef12';
 evidenceFor(run,full).preflight={passed:['validate'],failed:[],skipped:[]};
 assert.equal(attachEvidence(run,{commit:'abcdef1',repro:{command:'t',before:'b',after:'a'}}),true);
 assert.deepEqual(Object.keys(run.evidence),[full]);
 assert.equal(run.evidence[full].repro.after,'a');
 assert.equal(run.evidence[full].preflight.passed[0],'validate');
 assert.equal(attachEvidence(run,null),false);
 for(let i=0;i<EVIDENCE_MAX+3;i++){run.evidence[`c${i}`]={at:new Date(Date.UTC(2026,0,1,0,i+1)).toISOString()};}
 evidenceFor(run,'newest');
 assert.equal(Object.keys(run.evidence).length,EVIDENCE_MAX);
 assert.ok(run.evidence.newest);
});

test('a screenshot is served only when it is a real image inside a scratch folder',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'ws-ev-')),scratch=join(dir,'.ws-tmp','fixture-scratch');
 const read=path=>shotFile(path,{scratch:'fixture-scratch'});
 mkdirSync(scratch,{recursive:true});
 writeFileSync(join(scratch,'after.png'),PNG);
 writeFileSync(join(scratch,'fake.png'),'not an image at all');
 writeFileSync(join(dir,'outside.png'),PNG);
 writeFileSync(join(dir,'secret.txt'),'token');
 symlinkSync(join(dir,'secret.txt'),join(scratch,'link.png'));
 symlinkSync(join(dir,'outside.png'),join(scratch,'out.png'));
 assert.equal((await read(join(scratch,'after.png'))).type,'image/png');
 for(const p of ['fake.png','link.png','out.png'])assert.equal(await read(join(scratch,p)),null,p);
 assert.equal(await read(join(dir,'outside.png')),null);
 assert.equal(await read('relative/fixture-scratch/a.png'),null);
 const run={evidence:{abcdef1234567890:{at:'x',shots:[{path:join(scratch,'after.png')},{path:join(scratch,'fake.png')}]}}},keep=join(dir,'kept');
 assert.equal(await keepShots(run,keep),1);
 const [a,b]=run.evidence.abcdef1234567890.shots;
 assert.equal(a.kept,'abcdef123456-0.png');assert.equal(b.kept,undefined);
 assert.deepEqual((await keptShot(keep,a)).body,PNG);
 assert.equal(await keptShot(keep,{kept:'../secret.txt'}),null);
 assert.equal(await keepShots(run,keep),0,'a kept screenshot is not copied again');
});

test('Warp Speed records preflight, tests, review and the push for each commit, asks agents for theirs, and shows it',()=>{
 assert.match(server,/pack\.preflight=receipts\.preflight=preflightEvidence\(plan,failed,skipped\)/);
 assert.match(server,/pack\.tests=receipts\.tests=\{command,files:files\.length,result:/);
 assert.match(server,/pack\.review=receipts\.review=\{ran:Boolean\(found\)/);
 assert.match(server,/Object\.assign\(evidenceFor\(run,head\),\{pushed:new Date\(\)\.toISOString\(\),pr:pr\.number/);
 assert.match(server,/if\(sha\)evidenceFor\(run,sha\)\.preflight=preflightEvidence/);
 assert.match(server,/if\(sha\)Object\.assign\(evidenceFor\(run,sha\),\{pushed:/);
 assert.match(server,/attachEvidence\(run,parseEvidence\(text\)\)/);
 assert.match(server,/spec\.publish&&!spec\.readOnly&&\(spec\.issueTask==='implement'\|\|\['goal','repair'\]\.includes\(spec\.command\)\)\)prompt\+=EVIDENCE_PROMPT/);
 assert.match(server,/url\.pathname==='\/api\/evidence\/shot'/);
 assert.match(EVIDENCE_PROMPT,/warpspeed-evidence/);assert.match(EVIDENCE_PROMPT,/Playwright/);assert.match(EVIDENCE_PROMPT,/\.ws-tmp\/evidence\//);
 assert.match(app,/\$\{doneCard\(run\)\}\$\{evidenceCard\(run\)\}/);
 assert.doesNotMatch(app,/onerror=/,'the page policy blocks inline handlers');
 assert.match(app,/themedPick\(\{id:`evidence-\$\{run\.id\}`,change:'evidencePick'/);
});
