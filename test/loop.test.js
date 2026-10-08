import test from 'node:test';
import assert from 'node:assert/strict';
import {loopDecision,pendingChecks,failedChecks,resumePrompt,LOOP_MAX_ROUNDS} from '../lib/loop.js';
import {agentResumeCommand} from '../lib/agent-runtime.js';

const pr=(checks=[],extra={})=>({state:'OPEN',headRefOid:'abc1234def',isDraft:false,statusCheckRollup:checks,...extra});
const run=(name,conclusion,status='COMPLETED')=>({__typename:'CheckRun',name,status,conclusion,detailsUrl:`https://ci/${name}`});
const ctx=(context,state)=>({__typename:'StatusContext',context,state,targetUrl:''});
const ready={next:'wait-review',owner:'reviewer',reason:'CI is running'};

test('checks still running or queued are pending; a pending status context is too',()=>{
 assert.deepEqual(pendingChecks(pr([run('lint','SUCCESS'),run('e2e',null,'IN_PROGRESS'),ctx('CodeRabbit','PENDING'),ctx('DCO','SUCCESS')])),['e2e','CodeRabbit']);
 assert.deepEqual(failedChecks(pr([run('unit','FAILURE'),ctx('DCO','ERROR'),run('lint','SUCCESS')])).map(f=>f.name),['unit','DCO']);
});

test('only CI left: Pulsar waits instead of resuming the agent',()=>{
 const d=loopDecision({entry:ready,pr:pr([run('e2e',null,'QUEUED')]),round:1});
 assert.equal(d.wait,true);assert.match(d.reason,/e2e on abc1234/);
});

test('a just-pushed head with no checks yet waits for CI to start, later it does not',()=>{
 assert.equal(loopDecision({entry:ready,pr:pr(),round:1,settling:true}).wait,true);
 assert.equal(loopDecision({entry:ready,pr:pr(),round:1,settling:false}).stop,'rfr');
});

test('all green with no new review activity stops at ready for review',()=>{
 const d=loopDecision({entry:ready,pr:pr([run('unit','SUCCESS'),ctx('DCO','SUCCESS')]),round:2});
 assert.equal(d.stop,'rfr');
});

test('a failed check resumes the same conversation with only the failures',()=>{
 const d=loopDecision({entry:ready,pr:pr([run('unit','FAILURE'),run('lint','SUCCESS')]),round:1});
 assert.equal(d.resume,true);assert.match(d.message,/unit \(https:\/\/ci\/unit\)/);assert.doesNotMatch(d.message,/lint/);
});

test('a new review comment resumes the agent with that comment',()=>{
 const d=loopDecision({entry:ready,pr:pr([run('unit','SUCCESS')]),round:1,activity:[{kind:'comment',author:'reviewer1',body:'Please add a test',path:'src/a.ts',line:12,url:'https://gh/c1'}]});
 assert.equal(d.resume,true);assert.match(d.message,/Comment from @reviewer1 on src\/a.ts:12: Please add a test/);
});

test('a contributor-owned fix resumes right away, even while CI runs',()=>{
 const d=loopDecision({entry:{next:'retry-repair',owner:'you',reason:'lint fails on the new file'},pr:pr([run('e2e',null,'IN_PROGRESS')]),round:1});
 assert.equal(d.resume,true);assert.match(d.message,/lint fails on the new file/);
});

test('work someone else owns ends the Loop as blocked with the owner',()=>{
 for(const next of ['wait-maintainer','wait-upstream','comment','close']){
  const d=loopDecision({entry:{next,owner:'maintainer',reason:'needs a maintainer label'},pr:pr(),round:1});
  assert.equal(d.stop,'blocked');assert.equal(d.owner,'maintainer');
 }
 assert.equal(loopDecision({entry:{outcome:'tooling',next:'retry-repair',owner:'you'},pr:pr(),round:1}).stop,'blocked');
 assert.equal(loopDecision({entry:null,pr:pr(),round:1}).stop,'blocked');
});

test('green checks on a head that now conflicts with the base resume the agent, not ready for review',()=>{
 const d=loopDecision({entry:ready,pr:pr([run('unit','SUCCESS')],{mergeable:'CONFLICTING'}),round:1});
 assert.equal(d.resume,true);assert.match(d.message,/conflicts with its base branch/);
 assert.equal(loopDecision({entry:ready,pr:pr([run('unit','SUCCESS')],{mergeable:'UNKNOWN'}),round:1}).wait,true);
 assert.equal(loopDecision({entry:ready,pr:pr([run('unit','SUCCESS')],{mergeable:'MERGEABLE'}),round:1}).stop,'rfr');
});

test('a merged or closed PR ends the Loop',()=>{
 assert.equal(loopDecision({entry:ready,pr:pr([],{state:'MERGED'}),round:1}).stop,'merged');
});

test('the round cap and a repeated problem stop the Loop',()=>{
 const entry={next:'retry-repair',owner:'you',reason:'unit fails'};
 assert.equal(loopDecision({entry,pr:pr(),round:LOOP_MAX_ROUNDS}).stop,'cap');
 const rounds=[{signature:'other'},{signature:'unit fails'},{signature:'unit fails'}];
 assert.equal(loopDecision({entry,pr:pr(),round:3,rounds}).stop,'stuck');
 assert.equal(loopDecision({entry,pr:pr(),round:3,rounds:[{signature:'unit fails'}]}).resume,true);
});

test('only the draft state left stops as ready except draft',()=>{
 assert.equal(loopDecision({entry:{next:'mark-ready',owner:'you'},pr:pr([run('unit','SUCCESS')],{isDraft:true}),round:1}).stop,'draft');
});

test('the resume prompt says the round and tells the agent not to poll CI',()=>{
 const p=resumePrompt({round:2,message:'CI and review results since your last round:'});
 assert.match(p,/round 2 of 5/);assert.match(p,/do not poll or sleep/);assert.match(p,/pulsar-prs/);
});

test('Codex resumes the same session with the sandbox as config, not -s, -C or --add-dir',()=>{
 const c=agentResumeCommand({agent:'codex',threadId:'t-1',cwd:'/w',dirs:['/w/repo'],gitDirs:['/w/repo/.git'],prompt:'go'});
 assert.deepEqual(c.args.slice(0,4),['exec','resume','--ignore-user-config','--json']);
 assert.ok(c.args.includes('sandbox_mode="workspace-write"'));
 assert.ok(c.args.includes('sandbox_workspace_write.writable_roots=["/w/repo","/w/repo/.git"]'));
 assert.ok(!c.args.some(a=>['-s','-C','--add-dir'].includes(a)));
 assert.deepEqual(c.args.slice(-2),['t-1','-']);assert.equal(c.input,'go');assert.equal(c.cwd,'/w');
 const full=agentResumeCommand({agent:'codex',threadId:'t-1',fullAccess:true,cwd:'/w',dirs:['/w/repo'],prompt:'go'});
 assert.ok(full.args.includes('sandbox_mode="danger-full-access"'));assert.ok(!full.args.some(a=>a.startsWith('sandbox_workspace_write.writable_roots')));
});

test('Cursor resumes the same chat',()=>{
 const c=agentResumeCommand({agent:'cursor',threadId:'chat-9',cwd:'/w',prompt:'go'});
 assert.deepEqual(c.args.slice(-3),['--resume','chat-9','go']);assert.ok(c.args.includes('--force'));
});

test('a Loop run exits at ready for review or names why not, and says when it waits on GitHub',async()=>{
 const {journeySteps,loopBand}=await import('../public/run-progress.js');
 const base={action:'loop',progress:[{stage:'checks',text:'Waiting'}]};
 const waiting={...base,status:'running',loop:{round:2,max:5,state:'waiting',waitingFor:'Waiting for e2e on abc1234'}};
 assert.equal(journeySteps(waiting).at(-1).label,'Ready for review');
 assert.equal(journeySteps(waiting).find(s=>s.id==='checks').note,'Waiting on GitHub');
 assert.deepEqual(loopBand(waiting),{round:2,max:5,text:'Round 2 of 5',waiting:'Waiting for e2e on abc1234'});
 const blocked=journeySteps({...base,status:'completed',loop:{round:3,state:'done',end:{kind:'blocked'}}}).at(-1);
 assert.equal(blocked.label,'Blocked');assert.equal(blocked.state,'blocked');
 assert.equal(journeySteps({...base,status:'completed',loop:{end:{kind:'rfr'}}}).at(-1).state,'finished');
 assert.equal(loopBand({action:'repair'}),null);
});

test('a repair reports its proof per PR, and unknown steps or states are dropped',async()=>{
 const {parsePrNext}=await import('../public/live-journey.js');
 const out='```pulsar-prs\n[{"number":7,"next":"wait-review","owner":"reviewer","reason":"ok","proof":[{"step":"reproduce","state":"passed","detail":"double-wrapped capsule gives two blocks on base"},{"step":"fixed","state":"passed","detail":"one block on head"},{"step":"guess","state":"passed"},{"step":"fixed","state":"probably"}]}]\n```';
 assert.deepEqual(parsePrNext(out,[7])[7].proof,[{step:'reproduce',state:'passed',detail:'double-wrapped capsule gives two blocks on base'},{step:'fixed',state:'passed',detail:'one block on head'}]);
});

test('a changelog rule comes only from a project that asks for one',async()=>{
 const {policyLabels}=await import('../lib/policy.js');
 assert.ok(policyLabels('Add a concise `CHANGELOG.md` entry under Unreleased.').some(p=>p.id==='changelog'));
 assert.ok(!policyLabels('Do not add broad docs/changelog churn for internal-only fixes.').some(p=>p.id==='changelog'));
});
