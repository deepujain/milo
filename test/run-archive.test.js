// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readdir,readFile,mkdir,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {archiveRun,runTargets,runWord,writePRRecord,selfImprovePrompt,selfApplyPrompt,recordLearning,learningFile,learnBlock} from '../lib/run-archive.js';
import {commandSpec} from '../lib/commands.js';

const projects=[{id:'nvidia--nemoclaw',repo:'NVIDIA/NemoClaw',name:'NemoClaw'}];
const prs=[{id:'p1',repo:'NVIDIA/NemoClaw',number:12490,url:'https://github.com/NVIDIA/NemoClaw/pull/12490',state:'MERGED'},{id:'p2',repo:'NVIDIA/NemoClaw',number:12491,url:'https://github.com/NVIDIA/NemoClaw/pull/12491',state:'OPEN'}];

test('a run is filed under each PR it names, or under the project when it names none',()=>{
 assert.deepEqual(runTargets({prIds:['p1','p2']},{prs,projects}),[{project:'nvidia--nemoclaw',pr:'12490'},{project:'nvidia--nemoclaw',pr:'12491'}]);
 assert.deepEqual(runTargets({reviewUrls:['https://github.com/NVIDIA/NemoClaw/pull/12763'],command:'Warp Speed review https://github.com/NVIDIA/NemoClaw/pull/12763'},{prs,projects}),[{project:'nvidia--nemoclaw',pr:'12763'}]);
 assert.deepEqual(runTargets({scope:['NVIDIA/NemoClaw'],command:'Warp Speed status NemoClaw'},{prs,projects}),[{project:'nvidia--nemoclaw',pr:'project'}]);
 assert.equal(runWord({kind:'command',action:'goal'}),'goal');
 assert.equal(runWord({kind:'review',action:'status'}),'review');
 assert.equal(runWord({kind:'command',action:'learn',intent:'self-improve'}),'self-improve');
});

test('runs are archived as project/pr/date/action-n with the log, report and run record',async()=>{
 const dataDir=await mkdtemp(join(tmpdir(),'warpspeed-archive-'));
 await mkdir(join(dataDir,'logs'));await writeFile(join(dataDir,'logs','r1.log'),'[t] command\nnpm test\n');
 const at='2026-10-08T18:00:00.000Z',day=(d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`)(new Date(at));
 const one={id:'r1',kind:'command',action:'repair',status:'completed',startedAt:at,prIds:['p1'],report:'Fixed it.',progress:[{text:'x'}]};
 const two={id:'r2',kind:'command',action:'repair',status:'failed',startedAt:at,prIds:['p1'],report:''};
 const a=await archiveRun(one,{dataDir,root:dataDir,prs,projects});
 const b=await archiveRun(two,{dataDir,root:dataDir,prs,projects});
 assert.deepEqual(a,[join(dataDir,'archive','nvidia--nemoclaw','12490',day,'repair-1')]);
 assert.deepEqual(b,[join(dataDir,'archive','nvidia--nemoclaw','12490',day,'repair-2')]);
 assert.deepEqual((await readdir(a[0])).sort(),['agent-log.txt','report.md','run.json']);
 assert.match(await readFile(join(a[0],'agent-log.txt'),'utf8'),/npm test/);
 const meta=JSON.parse(await readFile(join(a[0],'run.json'),'utf8'));
 assert.equal(meta.id,'r1');assert.equal(meta.progress,undefined);
 one.archive=a;assert.deepEqual(await archiveRun(one,{dataDir,root:dataDir,prs,projects}),a,'a rerun rewrites the same folder');
 assert.deepEqual(await archiveRun({...one,status:'running',archive:undefined},{dataDir,root:dataDir,prs,projects}),[],'a running run is not archived');
});

test('self-improve takes one landed PR and points the agent at its archive',async()=>{
 const spec=commandSpec({command:'learn',target:'nvidia--nemoclaw',prIds:['p1'],intent:'self-improve'},projects,'',prs);
 assert.equal(spec.selfImprove,true);
 assert.equal(spec.display,'Warp Speed self-improve https://github.com/NVIDIA/NemoClaw/pull/12490');
 assert.equal(spec.standing,null);
 assert.throws(()=>commandSpec({command:'learn',target:'nvidia--nemoclaw',prIds:['p2'],intent:'self-improve'},projects,'',prs),/one landed PR/);
 assert.throws(()=>commandSpec({command:'repair',target:'nvidia--nemoclaw',prIds:['p2'],intent:'self-improve'},projects,'',prs),/one landed PR/);
 const dataDir=await mkdtemp(join(tmpdir(),'warpspeed-archive-'));
 const dir=await writePRRecord(prs[0],{dataDir,projects});
 assert.equal(dir,join(dataDir,'archive','nvidia--nemoclaw','12490'));
 assert.equal(JSON.parse(await readFile(join(dir,'pr.json'),'utf8')).number,12490);
 const text=selfImprovePrompt(dir,prs[0],'/warpspeed',{timeline:join(dir,'timeline.json'),rollup:'/data/learning/nvidia--nemoclaw.jsonl'});
 assert.match(text,/has merged/);assert.match(text,/continuous-learning\.md/);assert.match(text,/warpspeed-learn/);
 assert.match(text,/timeline\.json first/);assert.match(text,/nvidia--nemoclaw\.jsonl/);
 for(const lens of [/Stalemates/,/Early hand-backs/,/Unbatched repairs/,/Speed is the lesson/,/engine \(Warp Speed's own Goal behavior/,/Findings \(one line each: problem, recommended fix/,/what its fix saves/,/savesTokens/,/under a tenth of its finding's cost/,/Never change Warp Speed's code/])assert.match(text,lens);
 assert.match(selfImprovePrompt(dir,prs[0],'/warpspeed'),/could not build a timeline/);
 assert.doesNotMatch(text,/\u2014/);
});

test('Self-improve only analyzes, and fixes apply in a separate validated run',()=>{
 const text=selfImprovePrompt('/a',prs[0],'/warpspeed');
 assert.match(text,/This run only analyzes: edit nothing/);assert.match(text,/"problem":/);assert.match(text,/"file":/);
 const fix={fix:'engine',problem:'Goal sat idle after a push',proposal:'Resume the Goal when checks finish',file:'server.js',evidence:'run 3'};
 const spec=commandSpec({command:'learn',target:'nvidia--nemoclaw',prIds:['p1'],intent:'self-apply',fixes:[fix,{...fix,fix:'library',file:'',evidence:''}]},projects,'',prs);
 assert.equal(spec.selfApply,true);assert.equal(spec.selfImprove,false);assert.equal(spec.fixes.length,2);
 assert.equal(spec.display,'Warp Speed self-improve apply https://github.com/NVIDIA/NemoClaw/pull/12490');
 for(const bad of [[],[{...fix,fix:'none'}],[{...fix,proposal:''}],Array(11).fill(fix)])assert.throws(()=>commandSpec({command:'learn',target:'nvidia--nemoclaw',prIds:['p1'],intent:'self-apply',fixes:bad},projects,'',prs),/1 to 10 fixes/);
 assert.throws(()=>commandSpec({command:'learn',target:'nvidia--nemoclaw',prIds:['p2'],intent:'self-apply',fixes:[fix]},projects,'',prs),/one landed PR/);
 const apply=selfApplyPrompt(prs[0],'/warpspeed',spec.fixes);
 assert.match(apply,/1\. \[engine\] Goal sat idle after a push\n   Fix: Resume the Goal when checks finish\n   File: server\.js/);
 assert.match(apply,/warpspeed-apply/);assert.match(apply,/--test-concurrency=2/);assert.match(apply,/Do not push/);assert.match(apply,/never git add -A/);assert.doesNotMatch(apply,/\u2014/);
});

test('a finished Self-improve appends its findings to the project rollup once',async()=>{
 const dataDir=await mkdtemp(join(tmpdir(),'warpspeed-learn-'));
 const report='Done.\n```warpspeed-learn\n{"pr":12490,"findings":[{"kind":"stalemate","fix":"engine","cause":"hand-back repeated on one head"}],"lessons":[]}\n```';
 const run={id:'s1',intent:'self-improve',status:'completed',finishedAt:'2026-10-20T00:00:00Z',selfTimeline:{ledger:{agentMins:5}}};
 assert.equal(await recordLearning(run,prs[0],{dataDir,projects,report}),true);
 assert.equal(await recordLearning(run,prs[0],{dataDir,projects,report}),false,'written once');
 assert.equal(await recordLearning({...run,id:'s2'},prs[0],{dataDir,projects,report:'no block'}),false);
 const file=learningFile(dataDir,prs[0],projects);assert.equal(file,join(dataDir,'learning','nvidia--nemoclaw.jsonl'));
 const lines=(await readFile(file,'utf8')).trim().split('\n').map(l=>JSON.parse(l));
 assert.equal(lines.length,1);assert.equal(lines[0].findings[0].fix,'engine');assert.equal(lines[0].measured.agentMins,5);
 assert.deepEqual(learnBlock(report).findings[0].kind,'stalemate');
});
