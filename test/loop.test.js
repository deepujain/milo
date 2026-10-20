import test from 'node:test';
import assert from 'node:assert/strict';
import {loopDecision,loopOnly,gateState,pendingChecks,failedChecks,resumePrompt,e2eSplit,e2eBrief,LOOP_MAX_ROUNDS,LOOP_FIRST} from '../lib/loop.js';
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

test('failed E2E jobs that pass on the base go back to the agent to repair, even after it called them upstream',()=>{
 const base={state:'failed',at:'2026-10-19T20:50:00Z',url:'https://x/main',jobs:{all:['Install','MCP bridge','Perf'],failed:['Install','Perf']}};
 assert.deepEqual(e2eSplit(['Install','MCP bridge','Resume  setup'],base),{both:['Install'],passes:['MCP bridge'],unrun:['Resume  setup']});
 assert.equal(e2eSplit(['Install'],{state:'failed'}),null,'no base jobs, no split');
 const green=pr([run('unit','SUCCESS')],{baseRefName:'main'}),failed={state:'failed',members:[{name:'E2E PR',state:'failed'}]};
 const handed={outcome:'upstream',next:'wait-maintainer',owner:'maintainer',reason:'DNS and 503s.'};
 const d=loopDecision({entry:handed,pr:green,round:2,now:Date.parse('2026-10-19T21:00:00Z'),e2e:failed,baseE2E:base,e2eFailedJobs:['Install','MCP bridge']});
 assert.equal(d.resume,true);assert.match(d.message,/Pass on main .*MCP bridge/);assert.match(d.message,/Also fail on main.*Install/);assert.match(d.message,/Repair every job that does not also fail on main/);
 const all=loopDecision({entry:handed,pr:green,round:2,now:Date.parse('2026-10-19T21:00:00Z'),e2e:failed,baseE2E:base,e2eFailedJobs:['Install','Perf']});
 assert.equal(all.wait,true,'every failed job also fails on the base: wait for it');
 const brief=e2eBrief({split:e2eSplit(['Install','MCP bridge'],base),base,ref:'main',head:'f8d8e8e',failed:2});
 assert.match(brief,/PULSAR E2E COMPARISON: the E2E dispatched for f8d8e8e failed 2 jobs/);assert.match(brief,/Pass on main .*MCP bridge/);assert.match(brief,/Repair every job that does not also fail on main in this round/);
 assert.equal(e2eBrief({split:e2eSplit(['Install'],base),base,ref:'main',head:'f8d8e8e',failed:1}),'','nothing to repair when every job fails on the base');
});

test('E2E failing outside the PR waits for the base to pass again, reruns, and looks again if only the PR still fails',()=>{
 const now=Date.parse('2026-10-19T21:00:00Z'),green=pr([run('unit','SUCCESS')],{baseRefName:'main'}),failed={state:'failed',members:[{name:'deepagents',state:'failed'}]};
 const handed={outcome:'upstream',next:'wait-maintainer',owner:'maintainer',reason:'DNS pins and route health fail before the parser runs.'};
 const rounds=[{round:2,signature:'dispatched E2E failed: deepagents',at:'2026-10-19T20:13:00Z',ended:'2026-10-19T20:18:00Z'}];
 const red=loopDecision({entry:handed,pr:green,round:3,rounds,now,e2e:failed,baseE2E:{state:'failed',at:'2026-10-19T18:35:00Z'}});
 assert.equal(red.wait,true);assert.equal(red.long,true);assert.match(red.reason,/Waiting for E2E on main to pass again/);
 assert.equal(loopDecision({entry:handed,pr:green,round:3,rounds,now,e2e:failed,baseE2E:{state:'passed',at:'2026-10-19T19:00:00Z'}}).wait,true,'a pass from before the diagnosis is not a recovery');
 const back=loopDecision({entry:handed,pr:green,round:3,rounds,now,e2e:failed,baseE2E:{state:'passed',at:'2026-10-19T20:40:00Z',url:'https://x/main'}});
 assert.equal(back.resume,true);assert.match(back.message,/passed again \(https:\/\/x\/main\).*Rerun the failed jobs/s);
 const reran=[...rounds,{round:3,signature:back.signature,at:'2026-10-19T20:41:00Z',ended:'2026-10-19T20:45:00Z'}];
 const again=loopDecision({entry:{...handed,next:'wait-review'},pr:green,round:4,rounds:reran,now,e2e:failed,baseE2E:{state:'passed',at:'2026-10-19T20:40:00Z'}});
 assert.equal(again.resume,true);assert.match(again.message,/passes on main/);
 assert.equal(loopDecision({entry:handed,pr:green,round:3,rounds,now,e2e:failed}).stop,'blocked','without a base run to watch, the handoff stands');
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

test('a review gate after CI is waited for, and its blocking findings resume the agent instead of stopping at ready',()=>{
 const green=pr([{...run('unit','SUCCESS'),completedAt:'2026-10-18T10:00:00Z'}]),now=Date.parse('2026-10-18T10:03:00Z');
 const advisor=(status,conclusion,extra={})=>({name:'PR Advisor after CI PR #1 abc1234',status,conclusion,url:'https://gh/run/9',...extra});
 assert.match(loopDecision({entry:ready,pr:green,round:1,gates:[advisor('in_progress',null)],now}).reason,/Waiting for PR Advisor after CI on abc1234/);
 // Not started yet, but other PRs on this base run it: wait a short while after the last check, then stop waiting.
 assert.match(loopDecision({entry:ready,pr:green,round:1,expected:['PR Advisor after CI'],now}).reason,/PR Advisor after CI to start/);
 assert.equal(loopDecision({entry:ready,pr:green,round:1,expected:['PR Advisor after CI'],now:now+3600000}).stop,'rfr');
 const d=loopDecision({entry:ready,pr:green,round:1,now,gates:[advisor('completed','failure',{blockers:{count:2,areas:['operability-recovery','verification-mistake-proofing']}})]});
 assert.equal(d.resume,true);
 assert.match(d.message,/PR Advisor after CI: 2 blocking findings \(operability-recovery, verification-mistake-proofing\).*\(https:\/\/gh\/run\/9\)/);
 assert.match(gateState({pr:green,gates:[advisor('completed','failure',{incomplete:true,jobs:{failedNames:['Specialist / Security']}})]}).failed[0].detail,/did not finish \(Specialist \/ Security failed\).*not a code finding/);
 assert.equal(loopDecision({entry:ready,pr:green,round:1,now,gates:[advisor('completed','success')]}).stop,'rfr');
});

test('an Advisor that only recommends E2E is not a failure: E2E runs next with its recommendations, and passing E2E finishes',()=>{
 const green=pr([{...run('unit','SUCCESS'),completedAt:'2026-10-18T10:00:00Z'}]),now=Date.parse('2026-10-18T11:00:00Z');
 const asks=[{name:'PR Advisor after CI PR #1 abc1234',status:'completed',conclusion:'failure',url:'https://gh/run/9',updatedAt:'2026-10-18T10:20:00Z',blockers:{count:0,areas:[],e2e:{count:2,areas:['operability-recovery','verification-mistake-proofing']}}}];
 const dispatch=loopDecision({entry:ready,pr:green,round:1,now,gates:asks,e2e:{state:'pending',members:[]},canDispatch:true});
 assert.equal(dispatch.resume,true);assert.equal(dispatch.signature,'dispatch E2E on abc1234');
 assert.match(dispatch.message,/recommends E2E for operability-recovery, verification-mistake-proofing.*Dispatch it now for this exact head/s);
 assert.doesNotMatch(dispatch.message,/Checks that failed/,'the Advisor is not handed to the agent as a failure');
 assert.equal(loopDecision({entry:ready,pr:green,round:1,now,gates:asks,e2e:null,canDispatch:true}).signature,'dispatch E2E on abc1234','no dispatch history yet still dispatches');
 assert.match(loopDecision({entry:ready,pr:green,round:1,now,gates:asks,e2e:{state:'running',members:[]},canDispatch:true}).reason,/Waiting for the dispatched E2E/);
 assert.equal(loopDecision({entry:ready,pr:green,round:2,now,gates:asks,e2e:{state:'passed',members:[{name:'Selected E2E',state:'passed'}]},canDispatch:true}).stop,'rfr','no Advisor rerun: passing E2E completes the journey');
 assert.equal(loopDecision({entry:ready,pr:green,round:2,now,gates:asks,e2e:{state:'failed',members:[{name:'Selected E2E',state:'failed'}]},canDispatch:true}).resume,true,'a failed E2E is repaired');
});

test('an agent that hands back over Advisor E2E recommendations does not end the Loop: E2E is dispatched',()=>{
 const green=pr([{...run('unit','SUCCESS'),completedAt:'2026-10-18T10:00:00Z'}]),now=Date.parse('2026-10-18T11:00:00Z');
 const asks=[{name:'PR Advisor after CI PR #1 abc1234',status:'completed',conclusion:'failure',url:'https://gh/run/9',blockers:{count:0,areas:[],e2e:{count:2,areas:['operability-recovery','verification-mistake-proofing']}}}];
 const handed={outcome:'upstream',next:'wait-maintainer',owner:'maintainer',reason:'E2E dispatch is excluded from this round.'};
 assert.equal(loopDecision({entry:handed,pr:green,round:1,now,gates:asks,e2e:{state:'pending',members:[]},canDispatch:true}).signature,'dispatch E2E on abc1234');
 assert.equal(loopDecision({entry:handed,pr:pr([run('unit','SUCCESS')],{isDraft:true}),round:1,now,gates:asks,e2e:{state:'pending',members:[]},canDispatch:true,markReady:true}).promote,true);
 // A real finding, or a failing check, still lets the hand-back stand.
 assert.equal(loopDecision({entry:handed,pr:pr([run('unit','FAILURE')]),round:1,now,gates:asks,e2e:{state:'pending',members:[]},canDispatch:true}).stop,'blocked');
 // A no-progress closing proposal does not end it either while only the Loop's own E2E is left.
 assert.equal(loopDecision({entry:{...handed,next:'close'},pr:green,round:1,now,gates:asks,e2e:{state:'pending',members:[]},canDispatch:true}).signature,'dispatch E2E on abc1234');
 assert.equal(loopOnly({pr:green,gates:asks,now,e2e:{state:'pending',members:[]}}),true);
 assert.equal(loopOnly({pr:pr([run('unit','FAILURE')]),gates:asks,now,e2e:{state:'pending',members:[]}}),false);
 assert.doesNotMatch(LOOP_FIRST,/Do not dispatch E2E in this round:/);assert.match(LOOP_FIRST,/E2E recommendations are not a blocker to hand back/);
});

test('after an E2E repair push the agent leaves the next dispatch to Pulsar',()=>{
 const src=(m=>m)(loopDecision.toString());
 assert.doesNotMatch(src,/dispatch it again if the head changed/);
 assert.match(src,/After a push, do not dispatch E2E yourself/);
});

test('each round repairs in one evidence-based batch and pushes once',()=>{
 const p=resumePrompt({round:2,message:'x'});
 assert.match(p,/Repair in one evidence-based batch/);
 assert.match(p,/cancelled, superseded, flaky or infrastructure ones, which need a rerun or a note, not code/);
 assert.match(p,/reproduce each one this PR caused locally/);
 assert.match(p,/push once.*never push a partial fix/s);
});

test('a cancelled check that passed on its rerun is not a failure for the Loop',()=>{
 const lint=(conclusion,startedAt)=>({...run('commit-lint',conclusion),workflowName:'Governance',startedAt});
 assert.deepEqual(failedChecks(pr([lint('CANCELLED','2026-10-19T04:46:45Z'),lint('SUCCESS','2026-10-19T04:47:23Z')])),[]);
 assert.deepEqual(failedChecks(pr([lint('CANCELLED','2026-10-19T04:46:45Z')])).map(f=>f.name),['commit-lint']);
});

test('a green draft leaves draft only with permission, then waits for CodeRabbit',()=>{
 const green=pr([run('unit','SUCCESS')],{isDraft:true}),now=Date.parse('2026-10-19T06:00:00Z');
 assert.equal(loopDecision({entry:ready,pr:green,round:1,now}).stop,'draft');
 assert.match(loopDecision({entry:ready,pr:green,round:1,now}).reason,/Every station is green.*still a draft/);
 assert.equal(loopDecision({entry:ready,pr:green,round:1,now,markReady:true}).promote,true);
 const promoted=pr([run('unit','SUCCESS')]);
 assert.match(loopDecision({entry:ready,pr:promoted,round:1,now,promotedAt:now-60000}).reason,/Waiting for CodeRabbit on/);
 assert.equal(loopDecision({entry:ready,pr:promoted,round:1,now,promotedAt:now-3600000}).stop,'rfr');
 // A failing check on a draft is repaired first; promotion waits for green.
 assert.equal(loopDecision({entry:ready,pr:pr([run('unit','FAILURE')],{isDraft:true}),round:1,now,markReady:true}).resume,true);
});

test('dispatched E2E is the last station: asked for once on a green ready PR, waited for, repaired on failure',()=>{
 const now=Date.parse('2026-10-19T08:00:00Z'),green=pr([run('unit','SUCCESS')]),unrun={state:'pending',members:[]};
 const ask=loopDecision({entry:ready,pr:green,round:1,now,e2e:unrun,canDispatch:true});
 assert.equal(ask.resume,true);assert.match(ask.signature,/^dispatch E2E on /);
 assert.match(ask.message,/manual PR E2E procedure[\s\S]*exact head|exact head[\s\S]*manual PR E2E procedure/);assert.match(ask.message,/Do not change code/);
 // Draft is not a station: a draft the Loop may promote leaves draft, and one it may not still gets its E2E.
 assert.equal(loopDecision({entry:ready,pr:pr([run('unit','SUCCESS')],{isDraft:true}),round:1,now,e2e:unrun,canDispatch:true,markReady:true}).promote,true);
 assert.match(loopDecision({entry:ready,pr:pr([run('unit','SUCCESS')],{isDraft:true}),round:1,now,e2e:unrun,canDispatch:true}).signature,/^dispatch E2E on /);
 assert.equal(loopDecision({entry:ready,pr:pr([run('unit','SUCCESS')],{isDraft:true}),round:1,now,e2e:{state:'running',members:[]},canDispatch:true}).wait,true);
 // Right after the dispatch round the run may not be listed yet.
 const asked=[{round:2,signature:ask.signature,at:'2026-10-19T07:40:00Z',ended:'2026-10-19T07:55:00Z'}];
 assert.match(loopDecision({entry:ready,pr:green,round:2,rounds:asked,now,e2e:unrun,canDispatch:true}).reason,/Waiting for the dispatched E2E to start/);
 assert.match(loopDecision({entry:ready,pr:green,round:2,rounds:asked,now,e2e:{state:'running',members:[]},canDispatch:true}).reason,/Waiting for the dispatched E2E on/);
 const failed=loopDecision({entry:ready,pr:green,round:2,rounds:asked,now,e2e:{state:'failed',members:[{name:'E2E PR #1',state:'failed',url:'https://x/1'}]},canDispatch:true});
 assert.equal(failed.resume,true);assert.match(failed.message,/E2E PR #1 \(https:\/\/x\/1\)/);
 assert.equal(loopDecision({entry:ready,pr:green,round:2,now,e2e:{state:'passed',members:[]},canDispatch:true}).stop,'rfr');
 const cannot=loopDecision({entry:ready,pr:green,round:1,now,e2e:unrun});
 assert.equal(cannot.stop,'blocked');assert.equal(cannot.owner,'maintainer');
 assert.equal(loopDecision({entry:ready,pr:green,round:1,now}).stop,'rfr');
 assert.match(LOOP_FIRST,/Do not dispatch E2E yourself in this round: Pulsar asks you to/);
});

test('an E2E failure the agent called upstream and reran is waited on, and stops only if the rerun fails the same way',()=>{
 const now=Date.parse('2026-10-19T17:00:00Z'),green=pr([run('unit','SUCCESS')]),job=url=>({name:'deepagents',state:'failed',url});
 const upstream={outcome:'upstream',next:'wait-review',owner:'upstream',reason:'Hosted inference returned 503.'};
 const before=loopDecision({entry:ready,pr:green,round:2,now,e2e:{state:'failed',members:[job('https://x/attempts/1')]}});
 const rounds=[{round:2,signature:before.signature,at:'2026-10-19T16:44:00Z',ended:'2026-10-19T16:51:00Z'}];
 assert.match(loopDecision({entry:upstream,pr:green,round:3,rounds,now,e2e:{state:'running',members:[]}}).reason,/Waiting for the dispatched E2E/);
 const same=loopDecision({entry:upstream,pr:green,round:3,rounds,now,e2e:{state:'failed',members:[job('https://x/attempts/2')]}});
 assert.equal(same.stop,'blocked');assert.equal(same.owner,'upstream');assert.match(same.reason,/rerun failed the same way/);
 assert.equal(loopDecision({entry:upstream,pr:green,round:3,rounds,now,e2e:{state:'failed',members:[job(''),{name:'other',state:'failed'}]}}).resume,true,'a new failure is diagnosed');
 assert.equal(loopDecision({entry:upstream,pr:green,round:3,rounds,now,e2e:{state:'passed',members:[]}}).stop,'rfr');
 assert.equal(loopDecision({entry:{...upstream,next:'wait-upstream'},pr:green,round:3,rounds,now}).stop,'blocked','an upstream owner with nothing queued still ends the Loop');
});

test('the Loop reads and writes the PR object the store holds now, so evidence read while waiting reaches the page', async () => {
 const src=(await import('node:fs')).readFileSync(new URL('../server.js',import.meta.url),'utf8');
 const body=src.slice(src.indexOf('async function loopRounds('),src.indexOf('let stateCache=null;'));
 assert.match(body,/for\(;;\)\{\s*if\(stopped\(\)\)return;[\s\S]{0,300}pr=store\.state\.prs\.find\(p=>p\.url===spec\.prs\[0\]\.url\)\|\|pr;/);
});

test('a Loop started while checks run and nothing failed waits for them before starting the agent', async () => {
 const {loopPrewait}=await import('../lib/loop.js');
 const run={__typename:'CheckRun',name:'activation',status:'IN_PROGRESS'},ok={__typename:'CheckRun',name:'lint',status:'COMPLETED',conclusion:'SUCCESS'},bad={__typename:'CheckRun',name:'unit',status:'COMPLETED',conclusion:'FAILURE'};
 const pr=x=>({state:'OPEN',headRefOid:'1fb8f397abc',mergeable:'MERGEABLE',statusCheckRollup:x});
 assert.equal(loopPrewait(pr([ok,run])),'Waiting for activation on 1fb8f39');
 assert.equal(loopPrewait(pr([ok])),'','nothing running: the agent starts');
 assert.equal(loopPrewait(pr([bad,run])),'','a failure is the agent\'s to fix now');
 assert.equal(loopPrewait({...pr([run]),mergeable:'CONFLICTING'}),'','a conflict is the agent\'s to fix now');
 assert.equal(loopPrewait({...pr([run]),reviewDecision:'CHANGES_REQUESTED'}),'','requested changes are the agent\'s now');
 assert.equal(loopPrewait(pr([run]),{e2eFailed:true}),'','a failed E2E is the agent\'s now');
 const server=(await import('node:fs')).readFileSync(new URL('../server.js',import.meta.url),'utf8');
 assert.match(server,/if\(spec\.command==='loop'&&spec\.prs\.length===1\)await loopWaitFirst\(run,spec\);\n   if\(run\.status==='stopped'\|\|shuttingDown\)return;\n   const direct=[^\n]*\n[^\n]*\n   const code=direct\?0:await once\(cmd,/,'the wait comes before the agent starts');
 assert.match(server,/const code=await once\(run\.threadId\?agentResumeCommand\([^\n]*:fresh\(prompt\)/,'a Loop that skipped its agent round starts the agent fresh for its first step');
 assert.match(server,/if\(direct\)run\.prNext=\{\.\.\.run\.prNext,\[direct\.number\]:direct\.entry\};/);
 // The readiness sweep skips PRs with a running run, so each wait poll stores readiness for the stations itself.
 assert.match(server,/async function loopPoll\(pr\)\{\n try\{await liveReadiness\(pr,false,\{only:\{evidence:true,facts:true\}\}\);\}/);
 assert.equal((server.match(/await loopPoll\(pr\);/g)||[]).length,2,'both Loop waits refresh the stations');
 assert.doesNotMatch(server,/nap\(LOOP_POLL_MS\);if\(stopped\(\)\)return;try\{Object\.assign\(pr,await fetchPR\(pr\)\)/);
});
