import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readdir,readFile,mkdir,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {archiveRun,runTargets,runWord,writePRRecord,selfImprovePrompt} from '../lib/run-archive.js';
import {commandSpec} from '../lib/commands.js';

const projects=[{id:'nvidia--nemoclaw',repo:'NVIDIA/NemoClaw',name:'NemoClaw'}];
const prs=[{id:'p1',repo:'NVIDIA/NemoClaw',number:12490,url:'https://github.com/NVIDIA/NemoClaw/pull/12490',state:'MERGED'},{id:'p2',repo:'NVIDIA/NemoClaw',number:12491,url:'https://github.com/NVIDIA/NemoClaw/pull/12491',state:'OPEN'}];

test('a run is filed under each PR it names, or under the project when it names none',()=>{
 assert.deepEqual(runTargets({prIds:['p1','p2']},{prs,projects}),[{project:'nvidia--nemoclaw',pr:'12490'},{project:'nvidia--nemoclaw',pr:'12491'}]);
 assert.deepEqual(runTargets({reviewUrls:['https://github.com/NVIDIA/NemoClaw/pull/12763'],command:'pulsar review https://github.com/NVIDIA/NemoClaw/pull/12763'},{prs,projects}),[{project:'nvidia--nemoclaw',pr:'12763'}]);
 assert.deepEqual(runTargets({scope:['NVIDIA/NemoClaw'],command:'pulsar status NemoClaw'},{prs,projects}),[{project:'nvidia--nemoclaw',pr:'project'}]);
 assert.equal(runWord({kind:'command',action:'goal'}),'goal');
 assert.equal(runWord({kind:'review',action:'status'}),'review');
 assert.equal(runWord({kind:'command',action:'learn',intent:'self-improve'}),'self-improve');
});

test('runs are archived as project/pr/date/action-n with the log, report and run record',async()=>{
 const dataDir=await mkdtemp(join(tmpdir(),'pulsar-archive-'));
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
 assert.equal(spec.display,'pulsar self-improve https://github.com/NVIDIA/NemoClaw/pull/12490');
 assert.equal(spec.standing,null);
 assert.throws(()=>commandSpec({command:'learn',target:'nvidia--nemoclaw',prIds:['p2'],intent:'self-improve'},projects,'',prs),/one landed PR/);
 assert.throws(()=>commandSpec({command:'repair',target:'nvidia--nemoclaw',prIds:['p2'],intent:'self-improve'},projects,'',prs),/one landed PR/);
 const dataDir=await mkdtemp(join(tmpdir(),'pulsar-archive-'));
 const dir=await writePRRecord(prs[0],{dataDir,projects});
 assert.equal(dir,join(dataDir,'archive','nvidia--nemoclaw','12490'));
 assert.equal(JSON.parse(await readFile(join(dir,'pr.json'),'utf8')).number,12490);
 const text=selfImprovePrompt(dir,prs[0],'/pulsar');
 assert.match(text,/has merged/);assert.match(text,/continuous-learning\.md/);assert.match(text,/pulsar-learn/);
 assert.doesNotMatch(text,/\u2014/);
});
