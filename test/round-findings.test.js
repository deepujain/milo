// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {classifyRounds,rabbitTitle,rabbitBlocks} from '../lib/round-findings.js';
import {lapFailed} from '../lib/laps.js';

const f=(interest,title,line=10,path='docs/ca.mdx')=>({interest,title,path,line,severity:'P1'});

test('each push\'s findings are new, on text the push before added, or back from an earlier push', () => {
 const rounds=classifyRounds([
  {oid:'a',findings:[f('docs','The guide says rebuild applies a changed CA',10)]},
  {oid:'b',touched:{'docs/ca.mdx':[[20,40]]},findings:[f('ops','The replacement procedure has no scheduler handoff',30),f('security','Credentials replay through the host shell',90)]},
  {oid:'c',touched:{'docs/ca.mdx':[[50,55]]},findings:[f('docs','The guide still says rebuild applies a changed CA',12)]},
  {oid:'d',touched:{'docs/other.mdx':null},findings:[f('docs','A link targets a missing page',3,'docs/other.mdx')]}]);
 assert.deepEqual(rounds.map(r=>r.findings.map(x=>x.kind)),[['new'],['last','new'],['again'],['last']]);
 assert.equal('touched' in rounds[1],false,'the added lines stay on the server');
});

test('the timeline shows the findings strip with a play control, and the server serves it', () => {
 const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8'),server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
 assert.match(app,/\$\{pr\.issue\?'':roundFindingsStrip\(pr\)\}\n <\/section>/);
 assert.doesNotMatch(app,/costStrip|Cost of this PR/,'the journey shows no cost section');
 assert.match(app,/data-do="frPlay"/);
 assert.match(server,/\/\^\\\/api\\\/prs\\\/\(\[\\w-\]\+\)\\\/findings\$\//);
});

test('a round lists failed checks by name, and a check failing again comes back rather than being new', () => {
 const ctx=(name,conclusion,workflow='CI')=>({__typename:'CheckRun',name,conclusion,status:'COMPLETED',detailsUrl:`https://gh/${name}`,checkSuite:{workflowRun:{workflow:{name:workflow}}}});
 assert.deepEqual(lapFailed([ctx('unit','FAILURE'),ctx('lint','SUCCESS')]).map(c=>[c.station,c.name]),[['ci','unit']]);
 const rounds=classifyRounds([{findings:[{source:'CI',title:'unit'}]},{findings:[{source:'CI',title:'unit'},{source:'CI',title:'lint'}]}]);
 assert.deepEqual(rounds[1].findings.map(x=>x.kind),['again','new']);
});

test('a CodeRabbit thread is named and judged as its station reads it, in the old and the new comment format', () => {
 const old='_⚠️ Potential issue_ | _🟠 Major_\n\n**Guard the `null` profile before reading it.**\n\nMore text';
 assert.equal(rabbitTitle(old),'Guard the `null` profile before reading it');assert.equal(rabbitBlocks(old),true);
 assert.equal(rabbitBlocks('_🧹 Nitpick_ | _🔵 Trivial_\n\n**Rename x.**'),false);
 const now='<!-- coderabbit-ai-generated:v1 -->\n\n**<picture><img src="https://x/amber-16.svg" alt=""></picture> Minor** · **Functional Correctness** · **Quick win**\n\n**Remove the stale instruction.**\n\nWhy';
 assert.equal(rabbitTitle(now),'Remove the stale instruction');assert.equal(rabbitBlocks(now),false,'a minor thread is advice, never a round failure');
 assert.equal(rabbitBlocks(now.replace('amber-16.svg','red-16.svg').replace(' Minor**',' Major**')),true);
});

test('a blocking CodeRabbit thread an earlier push started and still open fails the head in the chart, as on the timeline',async()=>{
 const {roundFindings}=await import('../lib/round-findings.js');
 const a='a'.repeat(40),b='b'.repeat(40),lap=oid=>({oid,at:'2026-11-06T02:00:00Z',stations:{ci:'passed',images:'passed'},failed:[]});
 const thread=(oid,sev,isResolved=false,isOutdated=false)=>({isResolved,isOutdated,comments:{nodes:[{author:{login:'coderabbitai'},originalCommit:{oid},path:'SKILL.md',originalLine:84,body:`<!-- coderabbit-ai-generated:v1 -->\n\n**<picture><img alt=""></picture> ${sev}** · **Data Integrity & Integration** · **Quick win**\n\n**Name the path.**`,url:`https://gh/${sev}${isResolved}${isOutdated}`}]}});
 const gh=async args=>{if(String(args[3]||'').includes('reviewThreads'))return JSON.stringify({data:{repository:{pullRequest:{reviewThreads:{nodes:[
  thread(a,'Major'),thread(a,'Major',true),thread(a,'Major',false,true),thread(b,'Minor')]}}}}});throw new Error('none');};
 const {rounds}=await roundFindings({repo:'o/r',number:1,headRefOid:b},gh,{laps:[lap(a),lap(b)]});
 assert.deepEqual(rounds.map(r=>r.state),['failed','failed']);
 assert.equal(rounds[0].findings.length,3,'its own push keeps every blocking thread it started');
 assert.deepEqual(rounds[1].findings.map(f=>f.url),['https://gh/Majorfalsefalse'],'the head carries only the open, current one; a minor thread stays advice');
});

test('on the timeline, the latest round on the head reads CodeRabbit now and an earlier round on that push keeps what it found',()=>{
 const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
 assert.match(app,/return \{\.\.\.l,hist:\{rabbit:l\.stations\?\.rabbit,findings:l\.findings\},stations,fails,findings:reviewed\?st\.rabbit\.n:null/);
 assert.match(app,/if\(!l\?\.hist\|\|!t\.has\('rabbit'\)\|\|rows\.filter\(x=>x\.rabbitOid===r\.rabbitOid\)\.at\(-1\)===r\)continue;\n  t\.set\('rabbit',l\.hist\.rabbit==='partial'\?0:Number\(l\.hist\.findings\)\|\|0\);/);
 assert.match(app,/\(r\.round\|\|r\.outside\?roundStatus\(r,end\):null\)/,'the clock view states a round the way the rounds view does');
 assert.match(app,/const st=roundStatus\(rows\.at\(-1\),endOf\(rows\.at\(-1\)\)\);if\(st\)tlHeads\.set/,'the round chip says what the latest round says');
 assert.match(app,/const hs=headNow\(pr\);if\(hs\)return \{no,/,'a chip for a PR not on screen applies the same rules');
});
