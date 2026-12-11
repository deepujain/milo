// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import {test} from 'node:test';import {readFileSync,mkdtempSync,readdirSync,rmSync} from 'node:fs';import {join as pjoin} from 'node:path';import assert from 'node:assert/strict';
import {normalizeChecks,normalizeFindings,normalizeGates,normalizeMerge,findingHistory,contradictions,outcomes,tallyText,approveAnywayText} from '../public/review-evidence.js';

test('an approval past the review names what must still be green, the overridden gate and the re-review rule',()=>{
 const r={comment:'Code looks good. Approval waits on the trusted checker.\n\nThe fallback stays in the same thread group. No inline comments follow.\n\nnote: The checker reports incomplete evidence.\n\nTested: unit tests.',
  policy:{gates:[{name:'CI green',state:'passed'},{name:'Trusted checker',state:'failed'}]},
  readiness:{e2e:{items:[{name:'onboard-repair',applies:true,state:'not-run'},{name:'switch',applies:true,state:'passed'},{name:'other',applies:false,state:'not-run'}]}}};
 const text=approveAnywayText(r,{failing:[{name:'lint'}],running:[{name:'e2e-shard'}]});
 assert.match(text,/^LGTM\. The fallback stays in the same thread group\.\n/);
 assert.doesNotMatch(text,/No inline comments|note:|Tested:/);
 assert.match(text,/Still failing on this head: lint\. Merge only after it is green\./);
 assert.match(text,/Merge only after these are green on this head: e2e-shard and onboard-repair\./);
 assert.match(text,/Trusted checker is not passing\. I'm approving past it as a maintainer decision\./);
 assert.match(text,/please re-request review so the approval covers what actually merges\. A branch update from main is fine\.$/);
 assert.doesNotMatch(text,/[\u2013\u2014]/);
 const clean=approveAnywayText({comment:'LGTM.',policy:{gates:[]}});
 assert.equal(clean,'LGTM.\n\nIf you push code changes after this, please re-request review so the approval covers what actually merges. A branch update from main is fine.');
});
import {rjChecks,rjGates,rjProofSteps,rjTally,rjCoverage} from '../public/review-journey.js';
import {parseReviews} from '../lib/review-results.js';
import {postReview,PostError,liveCi,gateDrift} from '../lib/review-post.js';
import {previousReviews,previousReviewText} from '../lib/re-review.js';

const HEAD='15d8bc09'+'a'.repeat(32),BASE='b'.repeat(40);
const CORE_AREAS=['intent','design','correctness','tests','compatibility','operations','security','performance','docs'].map(area=>({area,verdict:'pass',detail:'ok'}));
const parse=(r,repo='NVIDIA/NemoClaw')=>parseReviews('```warpspeed-reviews\n'+JSON.stringify({error:null,summary:'',reviews:[{url:'https://github.com/NVIDIA/NemoClaw/pull/12562',head:HEAD,verdict:'ready-not-posted',recommendation:'approve',summary:'',comment:'The fix looks right.',areas:CORE_AREAS,...r}]})+'\n```',repo).reviews[0];

// The shape of #12562 round 10: one of five acceptance checks failed and a regression test reproduced a defect.
const round10={
 proof:{kind:'feature',state:'exercised',detail:'',steps:[
  {step:'exercised',state:'passed',detail:'nemoclaw onboard ran'},
  ...[1,2,3,4].map(i=>({step:'acceptance',state:'passed',detail:`criterion ${i} met`})),
  {step:'acceptance',state:'failed',detail:'criterion 5: the Podman socket is still ignored'}]},
 checks:[...['cargo ci','schema tests','sdk tests','cli tests','lint'].map(name=>({name,state:'passed'})),
  {name:'podman socket regression',state:'defect-reproduced',detail:'shows the socket ignored on the head'},
  {name:'e2e onboard',state:'failed',origin:'inherited',detail:'times out'}],
 findings:[{id:'podman-socket-ignored',title:'Podman socket ignored',severity:'blocking',state:'found',where:'src/config/mod.rs:88'}],
};

test('a failed acceptance step among passes fails the lane, and the approval is held',()=>{
 const r=parse(round10);
 const acc=rjProofSteps(r).find(l=>l.id==='proof-acceptance');
 assert.equal(acc.state,'fail','4 passed and 1 failed is not "acceptance met"');
 assert.equal(acc.word,'1 of 5 failed');
 assert.equal(r.recommendation,'comment','an approval over a failed acceptance check and an open blocker is held');
 assert.match(r.held,/^Not approved: /);
 assert.equal(outcomes(r).code,'held');
});

test('a reproduced defect is counted as a defect, never as a pass',()=>{
 const r=parse(round10);
 const lanes=rjChecks({progress:[]},r);
 const defect=lanes.find(l=>l.name==='podman socket regression');
 assert.equal(defect.state,'fail');assert.equal(defect.word,'defect reproduced');assert.ok(defect.defect);
 const tally=rjTally(lanes);
 assert.doesNotMatch(tally,/^7\/7 passed/);
 assert.match(tally,/^5\/7 passed/);assert.match(tally,/1 defect reproduced/);
 assert.equal(tallyText(r.checks),'5 passed · 1 failed · 1 defect reproduced');
});

test('an inherited failure needs the same test failing on a named base, with evidence',()=>{
 const [bare,proven,missing]=normalizeChecks([
  {name:'e2e onboard',state:'failed',origin:'inherited'},
  {name:'e2e onboard',state:'failed',origin:'inherited',base:BASE,baseResult:'failed',evidence:'run 123 failed the same way on the base'},
  {name:'new flag test',state:'failed',origin:'inherited',base:BASE,baseResult:'lacks-feature',evidence:'flag not on base'}],HEAD);
 assert.equal(bare.origin,'unclassified');assert.match(bare.note,/without the same test failing/);
 assert.equal(proven.origin,'inherited');
 assert.equal(missing.origin,'unclassified');assert.match(missing.note,/base lacks this feature/);
 const lanes=rjChecks({progress:[]},{checks:[bare,proven]});
 assert.equal(lanes[0].word,'origin unproven');assert.equal(lanes[0].state,'fail','an unproven inherited claim still fails the PR tally');
 assert.equal(lanes[1].word,'fails on base too');assert.match(lanes[1].reason,/bbbbbbb/);
 const said=contradictions({comment:'The E2E failure is pre-existing on main.',checks:[bare]},{event:'COMMENT'});
 assert.ok(said.some(c=>c.id==='inherited-unproven'&&c.blocks.includes('COMMENT')),'the comment cannot call it inherited');
});

test('older reviews: a base run of other targets is not "fails on base too"',()=>{
 const cmd=(at,text)=>({kind:'command',at:`2026-10-05T04:${at}Z`,text});
 const run={progress:[
  cmd('10:00.000',"/bin/zsh -lc 'node_modules/.bin/vitest run test/onboard.test.ts > ../head.log 2>&1'\nExit: 1"),
  cmd('11:00.000',"/bin/zsh -lc 'node_modules/.bin/vitest run test/policy.test.ts > ../base-tests.log 2>&1'\nExit: 1")]};
 const [l]=rjChecks(run,{});
 assert.equal(l.state,'fail');assert.notEqual(l.word,'fails on base too');assert.match(l.reason,/other targets/);
 run.progress.push(cmd('12:00.000',"/bin/zsh -lc 'node_modules/.bin/vitest run test/onboard.test.ts > ../base-tests.log 2>&1'\nExit: 1"));
 assert.equal(rjChecks(run,{})[0].word,'fails on base too','the same targets failing on the base is the evidence');
});

test('bot gates: paused, stale and not started, and unreported bots stay off the journey',()=>{
 const gates=normalizeGates([
  {name:'CodeRabbit',state:'paused',check:'success',detail:'status green, review paused'},
  {name:'PR Advisor',state:'passed',covers:'c'.repeat(40),detail:'ran on an older head'},
  {name:'CI',state:'failed',detail:'unit tests'}],HEAD);
 assert.equal(gates[0].state,'paused');assert.equal(gates[0].check,'success');
 assert.equal(gates[1].state,'stale','a pass on another head is stale');assert.match(gates[1].note,/ccccccc/);
 const lanes=Object.fromEntries(rjGates({progress:[]},{gates}).map(g=>[g.name,g.word||g.state]));
 assert.equal(lanes.CodeRabbit,'paused');assert.equal(lanes['PR Advisor'],'stale');
 const waits=normalizeGates([{name:'PR Advisor',state:'not-started',prerequisite:'CI / Pull Request'}],HEAD);
 assert.equal(rjGates({progress:[]},{gates:waits}).find(g=>g.name==='PR Advisor').word,'not started');
 const only=rjGates({progress:[]},{gates:[{name:'CI',state:'passed',detail:''}]}).map(g=>g.name);
 assert.deepEqual(only,['CI'],'CodeRabbit and the Advisor show only when the review reported them');
});

test('a branch update needs a reason, and an upstream repair names its commit and fixes',()=>{
 assert.match(normalizeMerge({state:'update-branch',detail:'behind'}).unjustified,/needs a reason/);
 assert.equal(normalizeMerge({state:'update-branch',update:{reason:'policy'}}).unjustified,undefined);
 assert.match(normalizeMerge({state:'update-branch',update:{reason:'upstream-repair',repair:{fixes:['e2e onboard']}}}).unjustified,/name its commit/);
 const ok=normalizeMerge({state:'update-branch',update:{reason:'upstream-repair',repair:{commit:BASE,fixes:['e2e onboard']}},blockers:[{kind:'branch',detail:'1 behind'},{kind:'nope'}]});
 assert.equal(ok.unjustified,undefined);assert.deepEqual(ok.blockers,[{kind:'branch',detail:'1 behind'}]);
 const c=contradictions({merge:normalizeMerge({state:'update-branch'}),comment:'Please update the branch before merge.'},{event:'COMMENT'});
 assert.ok(c.some(x=>x.id==='update-unjustified'));
});

test('findings keep stable ids across rounds and settled fixes stay fixed',()=>{
 const f=normalizeFindings([
  {id:'socket-ignored',title:'Socket ignored',state:'introduced',severity:'blocking'},
  {id:'doc-gap',title:'Doc gap',state:'fixed'},
  {id:'old-check',title:'Old check',state:'superseded'},
  {id:'BAD id',title:'x',state:'found'}]);
 assert.deepEqual(f.map(x=>[x.id,x.state]),[['socket-ignored','found'],['doc-gap','unresolved'],['old-check','unresolved']],'states need their evidence');
 const h=Object.fromEntries(findingHistory([
  {head:'a1',findings:[{id:'socket',title:'Socket',state:'found'},{id:'docs',title:'Docs',state:'found'},{id:'naming',title:'Naming',state:'found'}]},
  {head:'a2',findings:[{id:'socket',title:'Socket',state:'fixed'},{id:'docs',title:'Docs',state:'unresolved'}]},
  {head:'a3',findings:[{id:'socket',title:'Socket',state:'unresolved'},{id:'docs',title:'Docs',state:'fixed'},{id:'cache',title:'Cache',state:'found'}]},
  {head:'a4',findings:[{id:'docs',title:'Docs',state:'reopened',evidence:{validation:'docs test fails again'}}]},
 ]).map(x=>[x.id,x]));
 assert.equal(h.socket.state,'fixed','a later "still open" without reopening evidence does not undo a settled fix');
 assert.equal(h.docs.state,'reopened');
 assert.equal(h.naming.steps[1].state,'not-rechecked','an open finding a round leaves out is not fixed');
 assert.equal(h.cache.firstRound,3);assert.equal(h.cache.steps[0].state,'found');
 const [noFix]=findingHistory([{findings:[{id:'x-y-z',title:'X',state:'reopened'}]}]);
 assert.equal(noFix.state,'found','reopened with no earlier fix is just found');
});

test('re-reviews carry earlier findings so the agent reuses their ids',()=>{
 const runs=[{id:'r1',kind:'review',status:'completed',startedAt:'2026-10-01',reviewUrls:['https://github.com/o/r/pull/7'],reviewResults:{reviews:[{number:7,head:'a'.repeat(40),comment:'Needs a fix.',posted:{event:'COMMENT',head:'a'.repeat(40)},findings:[{id:'socket-ignored',title:'Socket ignored',state:'found',severity:'blocking',where:'a.rs:1',evidence:{}}]}]}}];
 const [prev]=previousReviews(runs,['https://github.com/o/r/pull/7']);
 assert.deepEqual(prev.findings,[{id:'socket-ignored',title:'Socket ignored',state:'found',severity:'blocking',where:'a.rs:1'}]);
 assert.match(previousReviewText([prev]),/reuse each earlier finding's id/);
});

test('contradictions name the events they stop',()=>{
 const open=[{id:'a-b-c',title:'Socket ignored',severity:'blocking',state:'found'}];
 const ids=(r,event)=>contradictions(r,{event}).filter(c=>c.blocks.includes(event)).map(c=>c.id);
 assert.deepEqual(ids({findings:open},'APPROVE'),['approve-open']);
 assert.deepEqual(ids({findings:open},'COMMENT'),[],'commenting about an open finding is fine');
 assert.deepEqual(ids({checks:[{name:'t',state:'defect-reproduced'}]},'APPROVE'),['approve-defect']);
 assert.deepEqual(ids({},'REQUEST_CHANGES'),['changes-nothing-open']);
 assert.deepEqual(ids({findings:open},'REQUEST_CHANGES'),[]);
 assert.deepEqual(ids({findings:open,proof:{steps:[{step:'acceptance',state:'passed'}]}},'APPROVE'),['approve-open','acceptance-open']);
 const clean=parse({});assert.equal(clean.recommendation,'approve','a review with nothing against it stays an approval');
});

// A stand-in for gh: records every call, never touches GitHub.
function fakeGh({author='alice',head=HEAD,state='OPEN',rollup=[],recorded}={}){
 const calls=[],payloads=[],STATE={APPROVE:'APPROVED',COMMENT:'COMMENTED',REQUEST_CHANGES:'CHANGES_REQUESTED'};let saved=null;
 const review=()=>JSON.stringify({id:9,url:'https://github.com/NVIDIA/NemoClaw/pull/12562#pullrequestreview-9',state:saved});
 const gh=async args=>{calls.push(args);
  if(args[0]==='pr')return JSON.stringify({headRefOid:head,state,author:{login:author},statusCheckRollup:rollup});
  if(args[0]==='api'&&args[1]==='-X'){const i=args.indexOf('--input');if(i>0)payloads.push(JSON.parse(readFileSync(args[i+1],'utf8')));
   saved=recorded||STATE[i>0?payloads.at(-1).event:args.find(a=>a.startsWith('event=')).slice(6)];return review();}
  if(args[0]==='api')return review();
  throw Error('unexpected');};
 return {gh,calls,payloads,posted:()=>calls.filter(c=>c[1]==='-X')};
}
const RUN={scope:['NVIDIA/NemoClaw'],output:''};
const post=({review={},...over}={},fake=fakeGh())=>postReview({run:RUN,event:'COMMENT',body:'Comment text.',gh:fake.gh,identity:async()=>'me',...over,review:{number:12562,url:'https://github.com/NVIDIA/NemoClaw/pull/12562',head:HEAD,gates:[],...review}}).then(r=>({r,fake}));

test('comment and request changes are different GitHub events, and the result is read back',async()=>{
 const c=await post({event:'COMMENT'});
 assert.equal(c.fake.posted().length,1);assert.ok(c.fake.posted()[0].includes('event=COMMENT'));
 assert.ok(c.fake.posted()[0].includes(`commit_id=${HEAD}`),'the review is bound to the reviewed head');
 assert.equal(c.r.posted.state,'COMMENTED');assert.equal(c.r.posted.verified,true);
 const rc=await post({event:'REQUEST_CHANGES',body:'Blocking: Socket is ignored.',review:{findings:[{id:'a-b-c',title:'Socket',severity:'blocking',state:'found'}]}});
 assert.ok(rc.fake.posted()[0].includes('event=REQUEST_CHANGES'));
 assert.equal(rc.r.posted.state,'CHANGES_REQUESTED');assert.match(rc.r.posted.url,/pullrequestreview-9$/);
 const off=await post({event:'APPROVE'},fakeGh({recorded:'COMMENTED'}));
 assert.equal(off.r.posted.verified,false,'GitHub recording something else is reported, not hidden');
 assert.match(off.r.message,/reports the review as COMMENTED/);
});

test('posting refuses own-PR approvals, changed heads and unacknowledged contradictions',async()=>{
 await assert.rejects(post({event:'APPROVE'},fakeGh({author:'me'})),e=>e instanceof PostError&&e.status===403);
 const own=await post({event:'COMMENT'},fakeGh({author:'me'}));assert.equal(own.r.posted.event,'COMMENT','commenting on your own PR is allowed');
 const moved=fakeGh({head:'d'.repeat(40)});
 await assert.rejects(post({},moved),e=>e.status===409&&/changed since this review/.test(e.message));
 assert.equal(moved.posted().length,0,'nothing is posted for a changed head');
 const open={findings:[{id:'a-b-c',title:'Socket ignored',severity:'blocking',state:'found'}]};
 const held=fakeGh();
 await assert.rejects(post({event:'APPROVE',body:'Socket ignored is minor.',review:open},held),e=>e.status===409&&e.contradictions.length===1);
 assert.equal(held.posted().length,0);
 const ack=await post({event:'APPROVE',body:'Socket ignored is minor.',review:open,acknowledged:true});
 assert.deepEqual(ack.r.posted.acknowledged,['Approving while "Socket ignored" is still open.']);
 await assert.rejects(post({event:'MERGE'}),e=>e.status===400);
 await assert.rejects(post({body:'See /Users/x/notes.md',localReference:t=>/\/Users\//.test(t)?'/Users/x/notes.md':null}),e=>e.status===400);
});

test('the dock offers only the recommended action, and a comment is never folded into another event',async()=>{
 const app=await (await import('node:fs/promises')).readFile(new URL('../public/app.js',import.meta.url),'utf8');
 assert.match(app,/const actions=post\(want,tone,REVIEW_EVENT\[want\]\.button\)/);assert.doesNotMatch(app,/<span>Edit comment<\/span>/);
 for(const b of ['Post comment','Request changes','Approve'])assert.ok(app.includes(`button:'${b}'`),b);
 assert.match(app,/without approving or requesting changes/);
 assert.match(app,/name="acknowledged"/);assert.match(app,/body,inline,acknowledged\}/);
});

test('CI that changed since the review needs acknowledgement before posting',async()=>{
 const rollup=[{name:'unit',conclusion:'SUCCESS',completedAt:'2026-10-05T01:00:00Z'},{name:'unit',conclusion:'FAILURE',completedAt:'2026-10-05T02:00:00Z'},{name:'lint',status:'IN_PROGRESS'}];
 assert.deepEqual(liveCi(rollup),{state:'failed',failing:['unit'],running:['lint']},'the newest run of each check counts');
 assert.match(gateDrift({gates:[{name:'CI',state:'passed'}]},liveCi(rollup)),/now fails: unit/);
 assert.equal(gateDrift({gates:[{name:'CI',state:'failed'}]},liveCi(rollup)),null);
 const fake=fakeGh({rollup});
 await assert.rejects(post({review:{gates:[{name:'CI',state:'passed'}]}},fake),e=>e.status===409&&/now fails/.test(e.contradictions[0]));
 assert.equal(fake.posted().length,0);
});

// The shape of #12562 round 11: native E2E evidence never ran on the head, CodeRabbit paused, acceptance blocked.
const round11={recommendation:'comment',comment:'Not approved: one blocking docs finding.\n\nFindings:\n1. Blocking: docs/inference.md:40 names the wrong flag.',
 gates:[{name:'Native inference E2E evidence',state:'missing',detail:'No exact-head result for openclaw-inference-switch at /Users/me/clone/logs/run.txt. Second sentence.'},
  {name:'CodeRabbit',state:'paused',detail:'Reviews are paused on this PR.'},{name:'Signatures',state:'passed'}],
 proof:{kind:'feature',state:'exercised',detail:'',steps:[{step:'exercised',state:'passed',detail:'ran'},
  {step:'acceptance',state:'env-blocked',detail:'Real provider installation and credential isolation were not established.'},
  {step:'acceptance',state:'not-run',detail:'Live collision denial was not exercised.'}]},
 checks:[{name:'SDK cache preparation',state:'env-blocked',detail:'cache would not install'}]};

test('the comment carries every unverified gate and proof step, and nothing local',()=>{
 const r=parse(round11);
 assert.equal(r.notVerifiedAdded,4);
 assert.match(r.comment,/\n\nnote: Native inference E2E evidence \(missing\): Second sentence\./,'a sentence naming a local path is dropped');
 assert.match(r.comment,/\nnote: CodeRabbit \(paused\)/);
 assert.match(r.comment,/\nnote: Acceptance \(environment blocked\): Real provider installation/);
 assert.match(r.comment,/\nnote: Acceptance \(not run\): Live collision denial/);
 assert.doesNotMatch(r.comment,/\/Users\/|SDK cache/,'reviewer tooling stays out');
 assert.ok(r.comment.startsWith(round11.comment),'the agent text stays as written');
});

test('items already under "Not verified:" are kept, and only the rest are added there',()=>{
 const comment=round11.comment+'\n\nNot verified:\n- CodeRabbit is paused; resume it.\n\nChecked: unit tests passed.';
 const r=parse({...round11,comment});
 assert.equal(r.notVerifiedAdded,3);
 assert.match(r.comment,/- CodeRabbit is paused; resume it\.\n- Native inference E2E evidence/);
 assert.match(r.comment,/\n\nChecked: unit tests passed\.$/);
});

test('a posted review is left as GitHub has it',()=>{
 const r=parse({...round11,verdict:'commented'});
 assert.equal(r.comment,round11.comment);assert.equal(r.notVerifiedAdded,undefined);
});

test('posting a comment that leaves out unverified items needs an acknowledgement',async()=>{
 const review={...round11,proof:round11.proof,gates:round11.gates};
 await assert.rejects(post({review,body:round11.comment}),e=>e instanceof PostError&&e.status===409&&/leaves out Not verified: Native inference E2E evidence \(missing\)/.test(e.message));
 const {r}=await post({review,body:round11.comment,acknowledged:true});
 assert.ok(r.posted.acknowledged.some(t=>/Acceptance \(not run\)/.test(t)));
 const full=parse(round11).comment;
 const ok=await post({review,body:full});
 assert.equal(ok.r.posted.acknowledged,undefined,'the composed comment covers everything');
});

// #12562 under NemoClaw's own approval rule: every hard gate passes; Warp Speed's extra evidence is missing.
const ruled={...round11,recommendation:'approve',comment:'The change looks right. Native provider routing keeps identity across rotation.',
 policy:{source:'nemoclaw-maintainer-day MERGE-GATE.md',gates:[{name:'Product scope',state:'passed'},{name:'Contributor compliance',state:'passed'},{name:'Required CI',state:'passed',detail:'required checks pass; OpenClaw startup fails on base too'},{name:'No unresolved correctness or security finding',state:'passed'}]},
 areas:[...CORE_AREAS.filter(a=>a.area!=='docs'),{area:'docs',verdict:'fail',detail:'view-active-inference-route.mdx:14 misdescribes recorded output.'}],
 findings:[{id:'docs-recorded-route',title:'Explain recorded native routes',severity:'major',state:'found',where:'docs/inference/view-active-inference-route.mdx:14'}],
 proof:{kind:'feature',state:'exercised',detail:'',steps:[{step:'exercised',state:'passed',detail:'ran'},{step:'acceptance',state:'passed',detail:'unit'},{step:'acceptance',state:'failed',detail:'live run failed'}]}};

test("under the project's approval rule, only that rule decides; Warp Speed's extra evidence is advice",()=>{
 const r=parse(ruled);
 assert.equal(r.recommendation,'approve','a failed docs area, a major finding, mixed proof and missing E2E evidence do not hold it');
 assert.equal(r.held,undefined);
 assert.equal(r.notVerifiedAdded,undefined,'Warp Speed adds nothing the rule does not need to the comment');
 assert.deepEqual(rjCoverage(r).filter(c=>c.actionable!==false).map(c=>c.name),[],'nothing advisory is demanded in the comment');
 assert.deepEqual(contradictions(r,{event:'APPROVE'}).filter(c=>c.blocks.includes('APPROVE')),[]);
});

test('a failed or pending gate of the rule holds the approval and is the only thing the comment must carry',()=>{
 const gates=ruled.policy.gates.map(g=>g.name==='Required CI'?{...g,state:'pending',detail:'checks still running on this head'}:g);
 const r=parse({...ruled,policy:{...ruled.policy,gates}});
 assert.equal(r.recommendation,'comment');assert.match(r.held,/approval rule shows Required CI pending/);
 assert.match(r.comment,/\n\nnote: Required CI \(pending\): checks still running on this head\./);
 assert.doesNotMatch(r.comment,/Native inference|CodeRabbit|Acceptance/);
 const blocked=parse({...ruled,findings:[{...ruled.findings[0],severity:'blocking'}]});
 assert.equal(blocked.recommendation,'comment','a finding the rule blocks on still holds it');
});

test('a review that does not approve while the rule passes is flagged for the user',()=>{
 const r=parse({...ruled,recommendation:'comment'});
 assert.ok(contradictions(r).some(c=>c.id==='policy-passes'));
});

test('notes go before the Tested line, and an upstream repair keeps the PRs that carry it',()=>{
 const comment='Not yet: one blocking issue below.\n\nWhy it matters.\n\nissue (blocking): src/a.ts:3 drops the token. Keep it and assert it in a.test.ts.\n\nTested: focused suites pass.';
 const r=parse({...round11,comment,merge:{state:'blocked',detail:'inherited',update:{reason:'upstream-repair',repair:{commit:'c'.repeat(40),fixes:['PR build and direct managed startup (OpenClaw)'],prs:['#12702','12701','x']}}}});
 assert.match(r.comment,/issue \(blocking\)[^\n]*\n\nnote: Native inference E2E evidence[\s\S]*\nnote: Acceptance \(not run\)[^\n]*\n\nTested: focused suites pass\.$/);
 assert.deepEqual(r.merge.update.repair.prs,['#12702','#12701']);
});

test('inline comments: only lines in the diff are posted on their line, the rest join the comment, and edits apply',async()=>{
 const patch='@@ -10,3 +10,4 @@\n a\n-b\n+c\n+d\n e';
 const inline=[{path:'src/a.ts',line:11,body:'suggestion (non-blocking): rename this.',suggestion:'const total = 1;'},
  {path:'src/a.ts',line:40,body:'question (non-blocking): why here?'},
  {path:'docs/b.md',line:12,startLine:10,body:'issue (blocking): wrong flag.'}];
 const outbox=mkdtempSync(pjoin(process.cwd(),'.tmp-outbox-'));
 const {r,fake}=await post({review:{inline},inline:[{index:0,body:'suggestion (non-blocking): rename it.'},{index:1},{index:2,include:false}],
  patches:async()=>[{filename:'src/a.ts',patch}],outbox});
 const sent=fake.payloads[0];
 assert.equal(sent.event,'COMMENT');assert.equal(sent.commit_id,HEAD);
 assert.deepEqual(sent.comments,[{path:'src/a.ts',line:11,side:'RIGHT',body:'suggestion (non-blocking): rename it.\n\n```suggestion\nconst total = 1;\n```'}]);
 assert.match(sent.body,/^Comment text\.\n\nsrc\/a\.ts:40: question \(non-blocking\): why here\?$/,'a line outside the diff joins the comment');
 assert.doesNotMatch(sent.body,/wrong flag/,'a dropped comment is not posted');
 assert.equal(r.posted.inline,1);assert.equal(r.posted.inlineInBody,1);
 assert.deepEqual(readdirSync(outbox),[],'the payload file is removed');
 rmSync(outbox,{recursive:true,force:true});
 assert.match(r.message,/with 1 inline comment\./);
});

test('a local path in an inline comment stops the post, and inline text counts as covering a finding',async()=>{
 await assert.rejects(post({review:{inline:[{path:'a.ts',line:1,body:'see /Users/x/notes.md'}]},localReference:t=>/\/Users\//.test(t)?'/Users/x/notes.md':null,patches:async()=>[]}),e=>e.status===400);
 const findings=[{id:'socket',title:'Socket ignored',severity:'blocking',state:'found',where:'src/config/mod.rs:88'}];
 await assert.rejects(post({event:'REQUEST_CHANGES',review:{findings}}),e=>e.status===409);
 const outbox=mkdtempSync(pjoin(process.cwd(),'.tmp-outbox-'));
 const ok=await post({event:'REQUEST_CHANGES',review:{findings,inline:[{path:'src/config/mod.rs',line:88,body:'issue (blocking): the socket is ignored.'}]},patches:async()=>[{filename:'src/config/mod.rs',patch:'@@ -88,1 +88,1 @@\n-x\n+y'}],outbox});
 assert.equal(ok.r.posted.inline,1);
 rmSync(outbox,{recursive:true,force:true});
});

test('review results keep well-formed inline comments only',()=>{
 const r=parse({inline:[{path:'src/a.ts',line:'12',body:'nit — x'},{path:'/etc/passwd',line:1,body:'x'},{path:'../a',line:1,body:'x'},{path:'b.ts',line:0,body:'x'},{path:'c.ts',line:5,startLine:9,body:'y'}]});
 assert.deepEqual(r.inline.map(c=>[c.path,c.line,c.startLine]),[['src/a.ts',12,undefined],['c.ts',5,undefined]]);
 assert.doesNotMatch(r.inline[0].body,/—/);
});

test('the approval rule counts one problem once: no circular review gate, no CI counted twice',()=>{
 const gates=[{name:'CI green',state:'failed',detail:'Trusted checker rejects PR build and direct managed startup (OpenClaw). No waiver applied.'},
  {name:'PR remains open, not draft, MERGEABLE, and in a permitted merge state',state:'failed',detail:'OPEN and non-draft, but GitHub reports BLOCKED and REVIEW_REQUIRED.'},
  {name:'Trusted checker',state:'failed',detail:'allPass=false for the OpenClaw image job, which also fails on the base.'},
  {name:'Product scope approved',state:'passed'}];
 const r=parse({...ruled,recommendation:'approve',policy:{source:'MERGE-GATE.md',gates}});
 const by=n=>r.policy.gates.find(g=>g.name.startsWith(n));
 assert.equal(by('PR remains').state,'passed');assert.match(by('PR remains').note,/approving review/);
 assert.equal(by('CI green').state,'passed');assert.match(by('CI green').note,/trusted checker/);
 assert.equal(by('Trusted checker').state,'failed');
 assert.match(r.held,/approval rule shows Trusted checker failed\.$/,'one real blocker remains');
 const conflict=parse({...ruled,policy:{gates:[{name:'Mergeable',state:'failed',detail:'CONFLICTING, and REVIEW_REQUIRED'}]}});
 assert.equal(conflict.policy.gates[0].state,'failed','a real conflict still fails');
 const alone=parse({...ruled,policy:{gates:[{name:'CI green',state:'failed',detail:'Required checks pass but trusted checker rejects a job.'}]}});
 assert.equal(alone.policy.gates[0].state,'failed','without its own trusted checker gate, CI keeps the failure');
});

test('readiness answers the Advisor and recommended E2E question for the reviewed head only',()=>{
  const head='a'.repeat(40),old='b'.repeat(40);
  const block=readiness=>'```warpspeed-reviews\n'+JSON.stringify({reviews:[{url:'https://github.com/o/r/pull/5',head,verdict:'ready-not-posted',recommendation:'comment',summary:'s',comment:'c',readiness}]})+'\n```';
  const r=parseReviews(block({advisor:{state:'addressed',head,items:[{title:'Validate the port',severity:'blocker',state:'addressed',evidence:'abc1234 src/a.ts:10'},{title:'Log the failure',severity:'warning',state:'open'}]},e2e:{state:'passed',items:[{name:'e2e / cloud-onboard',recommendedBy:'advisor',state:'passed',head,evidence:'https://github.com/o/r/actions/runs/1'},{name:'e2e / gpu',recommendedBy:'skill',state:'passed',head:old}]}}),'o/r').reviews[0].readiness;
  assert.equal(r.advisor.state,'open','an open item overrides a claimed addressed');
  assert.equal(r.advisor.items.length,2);
  assert.equal(r.e2e.items[1].state,'not-run','a pass on an older head does not count');
  assert.match(r.e2e.items[1].evidence,/not this head/);
  assert.equal(r.e2e.state,'not-run');
  const stale=parseReviews(block({advisor:{state:'addressed',head:old,items:[]},e2e:{state:'passed',items:[]}}),'o/r').reviews[0].readiness;
  assert.equal(stale.advisor.state,'stale');assert.equal(stale.e2e.state,'none-recommended');
  assert.equal(parseReviews(block(undefined),'o/r').reviews[0].readiness,undefined);
});

test('a defect reproduced on the base proves the fix and never holds an approval',()=>{
  const head='a'.repeat(40),base='b'.repeat(40);
  const r={head,recommendation:'approve',comment:'LGTM.',checks:[{name:'regression on base',state:'defect-reproduced',head:base},{name:'regression on head',state:'passed',head}]};
  assert.equal(contradictions(r,{event:'APPROVE'}).some(c=>c.id==='approve-defect'),false);
  r.checks[0].head=head;
  assert.equal(contradictions(r,{event:'APPROVE'}).some(c=>c.id==='approve-defect'),true,'the same defect on the reviewed head still holds');
});

test('a held approval never posts an approving first line, and a hold a fixed rule no longer makes is lifted',async()=>{
  const {heldComment,recheckHeld}=await import('../lib/review-results.js');
  assert.equal(heldComment('LGTM.\n\nWhy it is right.','Not approved: the approval rule shows CI green failed.'),'Not approved yet: the approval rule shows CI green failed.\n\nWhy it is right.');
  assert.equal(heldComment('Not yet: one blocking issue.','x'),'Not yet: one blocking issue.','a non-approving line stays');
  const head='a'.repeat(40);
  const saved={url:'https://github.com/o/r/pull/5',head,recommendation:'comment',held:'Not approved: Approving while regression shows a defect on the reviewed head.',comment:'LGTM.',areas:[],policy:{source:'rule',gates:[{name:'CI',state:'passed'}]},checks:[{name:'regression',state:'defect-reproduced',head:'b'.repeat(40)}]};
  const lifted=recheckHeld(saved);
  assert.equal(lifted.recommendation,'approve');assert.equal(lifted.held,undefined);assert.equal(lifted.comment,'LGTM.');
  const real=recheckHeld({...saved,checks:[{name:'regression',state:'defect-reproduced',head}]});
  assert.equal(real.recommendation,'comment');assert.match(real.comment,/^Not approved yet: regression shows a defect/);assert.equal(real.approvedComment,'LGTM.');
  assert.equal(recheckHeld({...saved,posted:{event:'COMMENT'}}).held,saved.held,'a posted review stays as GitHub has it');
});

test('saved Airflow reviews and legacy footers cannot be published', async () => {
 const airflow=fakeGh();
 await assert.rejects(post({run:{scope:['apache/airflow']},acknowledged:true},airflow),e=>e instanceof PostError&&e.status===403);
 assert.deepEqual(airflow.posted(),[]);
 const other=fakeGh();
 await assert.rejects(post({body:'A real finding.\n\n---\nDrafted-by: OpenAI Codex (no human review before posting)'},other),e=>e instanceof PostError&&e.status===400);
 assert.deepEqual(other.posted(),[]);
});
