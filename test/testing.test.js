import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdir,mkdtemp,readdir,readFile,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import vm from 'node:vm';
import {pngSize,readTesting,retryAutoTest,savedTestingComparison,savedTestingPlan,settleTesting,testingDir,TESTING_IMAGE} from '../lib/testing.js';

test('failed testing setup is retried after cooldown without retrying completed, stopped or running tests',()=>{
 const now=Date.parse('2026-11-26T18:00:00Z'),head='a'.repeat(40);
 const pr={id:'pr',headRefOid:head,autoTest:{head,runId:'failed'}};
 const run={id:'failed',intent:'testing',prIds:['pr'],head,status:'failed',error:'ENOSPC creating testing-next',startedAt:new Date(now-3600000).toISOString(),finishedAt:new Date(now-3500000).toISOString()};
 assert.equal(retryAutoTest(pr,[run],now),true,'a test that never reached its agent is not completed evidence');
 for(const status of ['completed','running','queued','stopped'])assert.equal(retryAutoTest(pr,[{...run,status}],now),false,status);
 const cut={...run,status:'interrupted',error:'Starfighter restarted. Start a new run to continue.',finishedAt:new Date(now-60000).toISOString()};
 assert.equal(retryAutoTest(pr,[cut],now),true,'a test a restart cut short starts again at once');
 assert.equal(retryAutoTest(pr,[{...cut,resumeTest:true}],now),false,'a test paused for quota resumes itself');
 assert.equal(retryAutoTest(pr,[run,{...cut,id:'cut1'},{...cut,id:'cut2'}],now),true,'restarts do not spend failure attempts');
 assert.equal(retryAutoTest(pr,[{...run,finishedAt:new Date(now-60000).toISOString()}],now),false,'a crash must not create a tight retry loop');
 assert.equal(retryAutoTest(pr,[{...run,prIds:['another']}],now),false,'another PR cannot authorize a retry');
 assert.equal(retryAutoTest({...pr,headRefOid:'b'.repeat(40)},[run],now),false,'a new head has its own eligibility');
 assert.equal(retryAutoTest({...pr,autoTest:{head,covered:true}},[run],now),false,'a verified coverage stamp is retained');
 const attempts=[run,{...run,id:'second'},{...run,id:'third'}];
 assert.equal(retryAutoTest(pr,attempts,now),false,'three attempts in a day is the limit');
 assert.equal(retryAutoTest(pr,[...attempts.slice(0,2),{...run,id:'old',startedAt:new Date(now-2*86400000).toISOString()}],now),true,'old attempts expire');
 assert.equal(retryAutoTest(pr,[run,{...run,id:'other-head',head:'b'.repeat(40)},{...run,id:'other-pr',prIds:['another']}],now),true);
});

test('a testing run without pictures keeps the pictures an earlier run saved, and one with pictures replaces them', async()=>{
 const root=await mkdtemp(join(tmpdir(),'starfighter-settle-')),dir=join(root,'testing'),next=join(root,'testing-next');
 await mkdir(dir);await writeFile(join(dir,'1-before.png'),'x');await writeFile(join(dir,'comment.md'),'old');
 await mkdir(next);await writeFile(join(next,'problem.md'),'blocked');
 assert.equal(await settleTesting(next,dir),false);
 assert.deepEqual((await readdir(dir)).sort(),['1-before.png','comment.md']);
 assert.deepEqual(await readdir(root),['testing']);
 await mkdir(next);await writeFile(join(next,'1-after.png'),'y');
 assert.equal(await settleTesting(next,dir),true);
 assert.deepEqual(await readdir(dir),['1-after.png']);
 await mkdir(next);await writeFile(join(next,'problem.md'),'blocked');
 const empty=join(root,'none');
 assert.equal(await settleTesting(next,empty),true);
 assert.deepEqual(await readdir(empty),['problem.md']);
});

test('testing evidence lists before before after, keeps the problem and the comment, and ignores other files', async()=>{
 const dir=await mkdtemp(join(tmpdir(),'starfighter-testing-'));
 for(const n of ['14049-after.png','14049-before.png','notes.txt','extra.jpg'])await writeFile(join(dir,n),'x');
 await writeFile(join(dir,'comment.md'),'Before and after.\n');
 await writeFile(join(dir,'problem.md'),'Calls fail and the docs do not say why.\n');
 const t=await readTesting(dir);
 assert.deepEqual(t.images.map(f=>[f.name,f.side]),[['14049-before.png','before'],['14049-after.png','after'],['extra.jpg','']]);
 assert.equal(t.comment,'Before and after.');
 assert.equal(t.problem,'Calls fail and the docs do not say why.');
 assert.ok(t.at);
});

test('a PR with no testing folder has no evidence', async()=>{
 const t=await readTesting(join(tmpdir(),'starfighter-testing-missing-'+Date.now()));
 assert.deepEqual([t.images,t.problem,t.comment,t.at],[[],'','',null]);
});

test('saved testing comments use the same format in the API as copying and publication',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'starfighter-testing-format-'));t.after(()=>rm(dir,{recursive:true,force:true}));
 const original='> AI-assisted local testing ran the same case.\n>\n> Before (base of this PR): failed.\n>\n> After (this PR): returned the expected value.\n';
 await writeFile(join(dir,'comment.md'),original);await writeFile(join(dir,'problem.md'),'The real problem.\n');
 const saved=await readTesting(dir);
 assert.equal(saved.comment,'Local testing ran the same case.\n\nBefore (base of this PR): failed.\n\nAfter (this PR): returned the expected value.');
 assert.equal(saved.problem,'The real problem.');
 assert.equal(await readFile(join(dir,'comment.md'),'utf8'),original,'a read does not rewrite agent evidence');
});

test('a saved comparison uses only a complete pair belonging to this PR and exact head',async()=>{
 const root=await mkdtemp(join(tmpdir(),'starfighter-testing-evidence-'));
 const head='a'.repeat(40),pr={id:'pr',number:7,headRefOid:head},id='run';
 const before=Buffer.alloc(24);before.writeUInt32BE(0x89504e47,0);before.write('IHDR',12);before.writeUInt32BE(40,16);before.writeUInt32BE(20,20);
 const after=Buffer.from(before);after[23]=19;
 const dir=join(root,'evidence',id),names=[`${head.slice(0,12)}-0.png`,`${head.slice(0,12)}-1.png`];
 const shots=[{kept:names[0],label:'Before: canvas crop'},{kept:names[1],label:'After: app cursor rendered at its hotspot'}];
 const run={id,status:'completed',prIds:[pr.id],evidence:{[head]:{shots}}};
 try{
  await mkdir(dir,{recursive:true});await writeFile(join(dir,names[0]),before);
  assert.equal(await savedTestingComparison(root,pr,[run]),null,'one available image is not a comparison');
  await writeFile(join(dir,names[1]),before);
  assert.equal(await savedTestingComparison(root,pr,[run]),null,'identical frames do not show a change');
  await writeFile(join(dir,names[1]),after);
  const comparison=await savedTestingComparison(root,pr,[run]);
  assert.equal(comparison.head,head);
  assert.deepEqual(comparison.images.map(f=>[f.name,f.label,f.width,f.height]),[
   ['7-before.png',shots[0].label,40,20],['7-after.png',shots[1].label,40,19]
  ]);
  assert.deepEqual(comparison.images[1].body,after);
  assert.equal(await savedTestingComparison(root,{...pr,headRefOid:'b'.repeat(40)},[run]),null);
  assert.equal(await savedTestingComparison(root,pr,[{...run,prIds:['other']}]),null);
 }finally{await rm(root,{recursive:true,force:true});}
});

test('automatic testing reuses a same-head app comparison and regression and scopes a partial follow-up',async t=>{
 const root=await mkdtemp(join(tmpdir(),'starfighter-auto-test-'));
 t.after(()=>rm(root,{recursive:true,force:true}));
 const head='a'.repeat(40),pr={id:'pr',number:7,headRefOid:head,state:'OPEN',readiness:{head,state:'handoff'}};
 const repro={command:'test hover',before:'Failed: ordinary hover returned the wrong cursor.',after:'Passed: 1 test, 0 failures.'};
 const kept=['aaaaaaaaaaaa-0.png','aaaaaaaaaaaa-1.png'];
 const launch={id:'launch',status:'completed',prIds:[pr.id],evidence:{[head]:{repro,shots:kept.map((name,i)=>({kept:name,label:i?'After: app cursor output':'Before: app canvas'}))}}};
 const dir=join(root,'evidence',launch.id);
 await mkdir(dir,{recursive:true});
 await Promise.all(kept.map((name,i)=>writeFile(join(dir,name),Buffer.from([i]))));
 const before=[launch],starts=[],source=await readFile(new URL('../server.js',import.meta.url),'utf8');
 const context={dataDir:root,shuttingDown:false,store:{state:{prs:[pr],runs:before},save(){}},
  githubIdentity:async()=>'',prProject:()=>({id:'project'}),retryAutoTest,savedTestingPlan,e2eCovered:()=>false,testingCovered:()=>false,
  event(){},startCommand:async (...args)=>{starts.push(args);return {id:'new-test'};}};
 vm.runInNewContext(source.slice(source.indexOf('const AUTO_TESTS_AT_ONCE'),source.indexOf('setInterval(() => { void autoTest();'))+
  '\nglobalThis.invoke=autoTest;',context);
 assert.equal(await savedTestingPlan(root,pr,[{...launch,prIds:['other']}]),null);
 assert.equal(await savedTestingPlan(root,{...pr,headRefOid:'b'.repeat(40)},before),null);
 await context.invoke();
 assert.equal(pr.autoTest.covered,true);
 assert.equal(starts.length,0);
 delete pr.autoTest;
 launch.prNext={7:{proof:[{step:'acceptance',state:'not-run',detail:'Check compositor rendering on the required platform.'}]}};
 before.push({id:'old-test',intent:'testing',head:'b'.repeat(40),status:'completed',finishedAt:new Date().toISOString(),prIds:[pr.id],prNext:{7:{outcome:'nothing-to-fix'}}});
 await context.invoke();
 assert.equal(starts.length,1);
 assert.equal(starts[0][0].publish,false);
 assert.deepEqual(starts[0][2].testingFollowUp,{head,regression:repro,comparison:true,gaps:['Check compositor rendering on the required platform.']});
 assert.equal(pr.autoTest.runId,'new-test');
 const rejected=[
  {before:'Passed: 1 test, 0 failures.'},
  {before:'Failed: permission denied before the test ran.'},
  {after:'Passed: 1 test. Failed: assertion on the second case.'},
  {after:'Permission denied before the test ran.'}
 ];
 for(const patch of rejected){
  const invalid={...launch,evidence:{[head]:{...launch.evidence[head],repro:{...repro,...patch}}}};
  assert.equal(await savedTestingPlan(root,pr,[invalid]),null,JSON.stringify(patch));
 }
});

test('only plain image names can be served from the folder', ()=>{
 assert.ok(TESTING_IMAGE.test('14049-before.png'));
 for(const n of ['../pr.json','a/b.png','comment.md','x.svg'])assert.equal(TESTING_IMAGE.test(n),false,n);
 assert.match(testingDir('/d',{repo:'NVIDIA/NemoClaw',number:14049},[{id:'nvidia--nemoclaw',repo:'NVIDIA/NemoClaw'}]),/archive\/nvidia--nemoclaw\/14049\/testing$/);
});

test('a PNG header gives the picture size the window lays out with', ()=>{
 const buf=Buffer.alloc(24);buf.writeUInt32BE(0x89504e47,0);buf.write('IHDR',12,'latin1');buf.writeUInt32BE(2200,16);buf.writeUInt32BE(1102,20);
 assert.deepEqual(pngSize(buf),{width:2200,height:1102});
 assert.equal(pngSize(Buffer.from('not a png at all, really')),null);
});

test('with no pictures, the testing comment shows the scenarios that ran on the head, not check status or excuses',async()=>{
 const {testingDraft}=await import('../lib/testing.js');
 const run=(extra)=>({status:'completed',url:'https://github.com/o/r/actions/runs/7/attempts/1',list:[{name:'generate-matrix',state:'passed',phase:'setup'},{name:'hermes-e2e',state:'passed',phase:'runtime'},{name:'onboard-resume',state:'failed',phase:'runtime'},{name:'gpu',state:'skipped',phase:'runtime'}],...extra});
 const pr={headRefOid:'1274fd8efb32aa',statusCheckRollup:[{name:'unit',conclusion:'SUCCESS'}],evidence:{head:'1274fd8efb32aa',dispatched:[run(),run({earlier:true,url:'old'})]}};
 const runs=[{evidence:{'1274fd8efb32aa':{repro:{command:'npm test',before:'2 tests failed',after:'all pass \u2014 green'},preflight:{passed:['CLI type check']}}}}];
 const d=testingDraft({pr,runs});
 assert.equal(d.body,'Testing on 1274fd8:\n\nThe E2E dispatched for this change ran 2 scenarios in GitHub Actions; 1 failed ([run](https://github.com/o/r/actions/runs/7/attempts/1)).\n\n**Other**\n- Hermes-e2e\n- Onboard-resume: failed\n\nReproduced locally with `npm test`: before the change, 2 tests failed; after it, all pass, green');
 assert.doesNotMatch(d.body,/CI on|checks passed|Checks run locally|not possible|screenshots|old/);
 const noted=testingDraft({pr:{headRefOid:'1274fd8'},runs:[{evidence:{'1274fd8':{repro:{command:'npm test',before:'the description cited old files',after:'all pass'}}}}]});
 assert.equal(noted.body,'Testing on 1274fd8:\n\nReproduced locally with `npm test`: all pass');
 assert.equal(testingDraft({pr:{...pr,evidence:{head:'old',dispatched:[run()]}},runs:[]}),null,'a run on another head tests nothing here');
 assert.equal(testingDraft({pr:{headRefOid:'abc',statusCheckRollup:[{name:'unit',conclusion:'SUCCESS'}]},runs:[]}),null,'passing checks alone are not a testing comment');
});

test('a passing E2E on the head covers Testing, so no separate test is started',async()=>{
 const {e2eCovered}=await import('../public/readiness.js');
 const job=(name,state,phase='runtime')=>({name,state,phase});
 const pr=list=>({headRefOid:'h',evidence:{head:'h',dispatched:[{status:'completed',url:'u',list}]}});
 assert.deepEqual(e2eCovered(pr([job('m','passed','setup'),job('hermes','passed'),job('gpu','skipped')])),{url:'u',names:['hermes']});
 assert.equal(e2eCovered(pr([job('hermes','passed'),job('resume','failed')])),null,'a failed scenario is not coverage');
 assert.equal(e2eCovered(pr([job('m','passed','setup')])),null,'setup alone tests nothing');
 assert.equal(e2eCovered({...pr([job('hermes','passed')]),headRefOid:'new'}),null,'another head is not covered');
 const server=(await import('node:fs')).readFileSync(new URL('../server.js',import.meta.url),'utf8');
 assert.match(server,/if \(testingCovered\(pr\)\) \{ pr\.autoTest = \{[^}]*covered: true \}/);
});

test('E2E scenarios group by area and merge the same check across runtimes',async()=>{
 const {e2eScenarios}=await import('../public/readiness.js');
 const g=e2eScenarios(['Onboarding: repairs a missing sandbox (podman) / no provider credential','Onboarding: repairs a missing sandbox (docker) / no provider credential','Onboarding: Hermes resumes its sandbox (docker) / no provider credential','Portable Hermes finalization (Podman 5.7, NVIDIA GPU)']);
 assert.deepEqual(g,[{area:'Onboarding',items:[{what:'Repairs a missing sandbox',tags:['podman','docker'],when:['no provider credential'],failed:false},{what:'Hermes resumes its sandbox',tags:['docker'],when:['no provider credential'],failed:false}]},{area:'Other',items:[{what:'Portable Hermes finalization',tags:['Podman 5.7, NVIDIA GPU'],when:[],failed:false}]}]);
});

test('the testing comment says why the scenarios test the fix, from a turn that names only listed scenarios',async()=>{
 const {testingDraft,parseExplain,explainPrompt}=await import('../lib/testing.js');
 const {e2eScenarios}=await import('../public/readiness.js');
 const groups=e2eScenarios(['Onboarding: repairs a missing sandbox (docker)','Hermes E2E (docker)']);
 const text='```json\n{"summary":"The fix makes resume recognize the proxy \u2014 so onboarding completes.","scenarios":{"Repairs a missing sandbox":"Runs the resume path the PR changes.","Made up":"x"}}\n```';
 const why=parseExplain(text,groups);
 assert.deepEqual(why,{covers:false,summary:'The fix makes resume recognize the proxy, so onboarding completes.',scenarios:{'Repairs a missing sandbox':'Runs the resume path the PR changes.'}});
 assert.equal(parseExplain('no json',groups),null);
 assert.match(explainPrompt({pr:{repo:'o/r',number:1,title:'t'},diff:'+x',problem:'p',groups}),/- Repairs a missing sandbox\n- Hermes E2E/);
 const pr={headRefOid:'h1234567',evidence:{head:'h1234567',dispatched:[{status:'completed',url:'u',list:[{name:'Onboarding: repairs a missing sandbox (docker)',state:'passed',phase:'runtime'},{name:'Hermes E2E (docker)',state:'passed',phase:'runtime'}]}]}};
 const body=testingDraft({pr,runs:[],explain:{head:'h1234567',...why,covers:true}}).body;
 assert.match(body,/all passed \(\[run\]\(u\)\)\. The fix makes resume recognize the proxy, so onboarding completes\./);
 assert.match(body,/- Repairs a missing sandbox \(docker\)\. Runs the resume path the PR changes\./);
 assert.match(body,/- Hermes E2E \(docker\)$/);
 assert.doesNotMatch(testingDraft({pr,runs:[],explain:{head:'old',...why,covers:true}}).body,/recognize the proxy/,'an explanation for another head is not used');
});

test('a passing E2E stands in for Testing only when the check says it reaches the fix',async()=>{
 const {testingCovered}=await import('../public/readiness.js');
 const {testingDraft}=await import('../lib/testing.js');
 const pr={headRefOid:'h1234567',evidence:{head:'h1234567',dispatched:[{status:'completed',url:'u',list:[{name:'Hermes E2E (docker)',state:'passed',phase:'runtime'}]}]}};
 assert.equal(testingCovered(pr),null,'not checked yet');
 assert.equal(testingCovered({...pr,testingWhy:{head:'h1234567',covers:false}}),null);
 assert.ok(testingCovered({...pr,testingWhy:{head:'h1234567',covers:true}}));
 assert.equal(testingDraft({pr,runs:[],explain:{head:'h1234567',covers:false,summary:'misses it',scenarios:{}}}),null,'scenarios that miss the fix are not posted as its testing');
 const server=(await import('node:fs')).readFileSync(new URL('../server.js',import.meta.url),'utf8');
 assert.match(server,/if \(testingCovered\(pr\)\) \{ pr\.autoTest/);
});

test('a paused project starts no automatic testing or testing explanation',async()=>{
 const head='a'.repeat(40),pr={id:'pr',number:7,headRefOid:head,state:'OPEN',readiness:{head,state:'handoff'}},starts=[],explained=[];
 const source=await readFile(new URL('../server.js',import.meta.url),'utf8');
 const context={dataDir:'/nowhere',shuttingDown:false,store:{state:{prs:[pr],runs:[],monitor:{pausedProjects:['project']}},save(){}},
  githubIdentity:async()=>'',prProject:()=>({id:'project'}),retryAutoTest,savedTestingPlan:async()=>null,e2eCovered:()=>true,testingCovered:()=>false,
  explainTesting:p=>explained.push(p.id),event(){},startCommand:async(...a)=>{starts.push(a);return {id:'t'};}};
 vm.runInNewContext(source.slice(source.indexOf('const AUTO_TESTS_AT_ONCE'),source.indexOf('setInterval(() => { void autoTest();'))+'\nglobalThis.invoke=autoTest;',context);
 await context.invoke();
 assert.deepEqual([explained,starts],[[],[]]);
 context.store.state.monitor.pausedProjects=[];await context.invoke();
 assert.deepEqual(explained,['pr']);
});
