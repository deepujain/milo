import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {localInMotion,orderLive,idleSince,idleSpan,hostedRunning,nameList,requestedReviewers,failingChecks,runOutcome,pushedOnHead,parsePrOutcomes,parsePrNext,toolingBlocked,runNext,runBlock,LIVE_QUIET} from '../public/live-journey.js';
import {savedWorktrees} from '../lib/checkouts.js';

const now=Date.parse('2026-09-29T22:00:00Z'),ago=ms=>new Date(now-ms).toISOString(),h=3600e3;
const pr=(id,updated)=>({id,number:id,updatedAt:ago(updated)});

test('a worktree is in motion for 2 h after activity; older unpushed work is saved, not moving', ()=>{
  assert.equal(localInMotion(null,now),false);
  assert.equal(localInMotion({lastActivityAt:ago(LIVE_QUIET-1)},now),true);
  assert.equal(localInMotion({lastActivityAt:ago(LIVE_QUIET+1)},now),false);
  assert.equal(localInMotion({lastActivityAt:ago(5*h),ahead:3},now),false);
  assert.equal(localInMotion({lastActivityAt:ago(5*h),dirty:2},now),false);
});

test('a finished run is blocked when every PR came back blocked or tooling and nothing was pushed', ()=>{
  const sso={outcome:'tooling',next:'retry-repair',reason:'GitHub rejected the head refresh with an NVIDIA SAML SSO authorization error.'};
  const run={status:'completed',action:'repair',prNext:{12490:sso,12491:sso},prResults:[{prId:'a',status:'refreshed',pushed:0}]};
  assert.deepEqual(runBlock(run),{access:true,reason:sso.reason});
  assert.equal(runBlock({...run,prNext:{12490:{outcome:'blocked',reason:'Waiting on a design decision.'}}}).access,false);
  assert.equal(runBlock({...run,prNext:{12490:sso,12491:{outcome:'local'}}}),null);
  assert.equal(runBlock({...run,prResults:[{prId:'a',status:'refreshed',pushed:1}]}),null);
  assert.equal(runBlock({...run,status:'failed'}),null);
});

test('running, then in-motion, then idle PRs, each group in a stable PR-number order', ()=>{
  const entries=[
    {pr:pr(12490,7*h),motion:false},
    {pr:pr(3,30*h),motion:true,running:false,at:ago(40*60e3)},
    {pr:pr(1,1*h),motion:false},
    {pr:pr(12491,40*60e3),motion:true,running:false,at:ago(10*60e3)},
    {pr:pr(4,50*h),motion:true,running:true,at:ago(3*h)},
  ];
  assert.deepEqual(orderLive(entries).map(e=>e.pr.id),[4,3,12491,1,12490]);
  const later=entries.map(e=>e.pr.id===3?{...e,at:ago(1e3)}:e.pr.id===12491?{...e,at:ago(9*h)}:e);
  assert.deepEqual(orderLive(later).map(e=>e.pr.id),[4,3,12491,1,12490],'new activity does not swap places');
  assert.equal(entries[0].pr.id,12490,'the input is not reordered in place');
});

test('idle time is the later of the GitHub update and the last local change', ()=>{
  assert.equal(idleSince(pr(1,7*h),null),ago(7*h));
  assert.equal(idleSince(pr(1,7*h),{lastActivityAt:ago(3*h)}),ago(3*h));
  // GitHub still running something on the head is activity.
  const head={headRefOid:'h',statusCheckRollup:[{name:'unit',status:'COMPLETED',conclusion:'SUCCESS'}]};
  assert.equal(hostedRunning(head),false);
  assert.equal(hostedRunning({...head,evidence:{head:'h',linked:[],dispatched:[{status:'in_progress'}]}}),true,'dispatched E2E running');
  assert.equal(hostedRunning({...head,evidence:{head:'old',dispatched:[{status:'in_progress'}]}}),false,'a run read for an earlier head');
  assert.equal(hostedRunning({...head,statusCheckRollup:[{context:'CodeRabbit',state:'PENDING'}]}),true);
  assert.equal(idleSince({},null),null);
  assert.equal(idleSpan(ago(7*h+20*60e3),now),'7h');
  assert.equal(idleSpan(ago(45*60e3),now),'45m');
  assert.equal(idleSpan(ago(10e3),now),'1m');
  assert.equal(idleSpan(ago(3*24*h),now),'3d');
  assert.equal(idleSpan(null,now),'');
});

test('waiting-on names come from GitHub: requested reviewers and failing checks', ()=>{
  assert.equal(nameList(['A']),'A');
  assert.equal(nameList(['A','B']),'A and B');
  assert.equal(nameList(['A','B','C']),'A and 2 more');
  assert.deepEqual(requestedReviewers({reviewRequests:[{__typename:'Team',name:'NAT-developers',slug:'NVIDIA/nat-developers'},{__typename:'User',login:'octo'}]}),['NAT-developers','octo']);
  assert.deepEqual(requestedReviewers({}),[]);
  const pr={url:'https://github.com/o/r/pull/7',statusCheckRollup:[
    {__typename:'StatusContext',context:'Label Checker',state:'FAILURE',targetUrl:'https://ci.example/label'},
    {__typename:'StatusContext',context:'Branch Checker',state:'SUCCESS'},
    {__typename:'CheckRun',name:'build',status:'COMPLETED',conclusion:'TIMED_OUT',detailsUrl:''}]};
  assert.deepEqual(failingChecks(pr),[{name:'Label Checker',url:'https://ci.example/label'},{name:'build',url:'https://github.com/o/r/pull/7/checks'}]);
});

test('the last run outcome per PR comes only from the run record and GitHub', ()=>{
  const start='2026-09-30T22:18:29Z',pr={id:'p1',number:2246,updatedAt:'2026-09-21T23:30:54Z'};
  const run=(extra={})=>({action:'repair',status:'completed',startedAt:start,permissions:{publish:true},prResults:[{prId:'p1',status:'refreshed'}],...extra});
  assert.equal(runOutcome(run(),pr),'nothing pushed','no GitHub update since before the run, read after it');
  assert.equal(runOutcome(run({prOutcomes:{2246:'nothing-to-fix'}}),pr),'nothing to fix');
  assert.equal(runOutcome(run({prOutcomes:{2246:'local'}}),pr),'fixed locally, not pushed');
  assert.equal(runOutcome(run(),{...pr,updatedAt:'2026-09-30T22:20:00Z'}),'','updated during the run: unknown without heads');
  assert.equal(runOutcome(run({prOutcomes:{2246:'nothing-to-fix'},prResults:[{prId:'p1',status:'refreshed',headBefore:'a',headAfter:'b'}]}),pr),'','a moved head overrides the agent');
  assert.equal(runOutcome(run({prResults:[{prId:'p1',status:'refreshed',headBefore:'a',headAfter:'b',pushed:2}]}),pr),'pushed 2 commits');
  assert.equal(runOutcome(run({permissions:{publish:false},prResults:[{prId:'p1',status:'refreshed',headBefore:'a',headAfter:'b',pushed:2}]}),pr),'','no push permission, not attributed');
  assert.equal(runOutcome(run({prResults:[{prId:'p1',status:'refreshed',headBefore:'a',headAfter:'a'}]}),{...pr,updatedAt:'2026-09-30T22:20:00Z'}),'nothing pushed');
  assert.equal(runOutcome(run({status:'failed'}),pr),'failed');
  assert.equal(runOutcome(run({prResults:[]}),pr),'','no post-run refresh for this PR');
  assert.equal(runOutcome(run({action:'status'}),pr),'','read-only runs have no per-PR outcome');
  assert.equal(runOutcome(run({status:'running'}),pr),'');
  assert.deepEqual(parsePrOutcomes('x\n```pulsar-prs\n[{"number":2246,"outcome":"nothing-to-fix"},{"number":9,"outcome":"local"},{"number":2266,"outcome":"shipped"}]\n```',[2246,2266]),{2246:'nothing-to-fix'});
  assert.equal(parsePrOutcomes('no block',[1]),null);
});

test('a run leaves each PR a next step; sandbox blocks in older reports become a Repair retry',()=>{
  const block='```pulsar-prs\n[{"number":7,"outcome":"upstream","next":"wait-upstream","owner":"upstream","reason":"Audit fails on main \u2014 fix in #9."},{"number":8,"next":"comment","owner":"maintainer","reason":"r","comment":"Could a maintainer add labels?"},{"number":5,"next":"launch"}]\n```';
  const next=parsePrNext(block,[7,8,5]);
  assert.deepEqual(next[7],{outcome:'upstream',next:'wait-upstream',owner:'upstream',reason:'Audit fails on main , fix in #9.'});
  assert.equal(next[8].comment,'Could a maintainer add labels?');assert.equal(next[5],undefined,'unknown steps are dropped');
  const dup=parsePrNext('```pulsar-prs\n[{"number":631,"outcome":"upstream","next":"close","owner":"you","by":"637","reason":"Main has the fix from #637.","comment":"Closing as a duplicate of #637."}]\n```',[631])[631];
  assert.equal(dup.by,637);assert.equal(dup.comment,'Closing as a duplicate of #637.');
  const report='Found a defect in #12491.\n\nNo changes were pushed: filesystem policy blocked the remaining #12491 repair.\n\n- Heads remain a (#12491) and b (#12490).';
  assert.equal(toolingBlocked(report,12491),true);assert.equal(toolingBlocked(report,12490),false,'only the PR named beside the block');
  const run={action:'repair',output:report,prIds:['a','b']};
  assert.equal(runNext(run,{number:12491}).next,'retry-repair');assert.equal(runNext(run,{number:12490}),null);
  const matrix='| Category | Checks | [#12491](u) | [#12490](u) |\n| --- | --- | --- | --- |\n| **Next Action Item** | Owner | ⏳ User: provide writable Git metadata and an isolated worktree | ⏳ Dependency owner: resolve inherited audit failure |';
  assert.equal(runNext({action:'repair',output:matrix,prIds:['a','b']},{number:12491}).next,'retry-repair');
  assert.deepEqual(runNext({action:'repair',output:matrix,prIds:['a','b']},{number:12490}),{outcome:'upstream',next:'wait-upstream',owner:'upstream',reason:'Dependency owner: resolve inherited audit failure'});
  const solo='The E2E fixture cannot create its directory in this read-only saved worktree.\n\n| Category | Checks | Result |\n| --- | --- | --- |\n| **Next Action Item** | one action | ⏳ Repository maintainer: rerun failed job 1; then complete human review |';
  assert.equal(runNext({action:'repair',output:solo,prIds:['a']},{number:857}).next,'wait-maintainer','the report row wins over incidental sandbox wording');
  assert.equal(runNext({...run,action:'status'},{number:12491}),null,'read-only runs are never retried as repairs');
  assert.equal(runOutcome({action:'repair',status:'completed',startedAt:'2026-09-30T00:00:00Z',permissions:{publish:true},output:report,prIds:['a','b'],prResults:[{prId:'a',status:'refreshed',headBefore:'h',headAfter:'h'}]},{id:'a',number:12491}),'blocked by Pulsar, nothing pushed');
  assert.deepEqual(savedWorktrees('worktree /r\nHEAD 1\nbranch refs/heads/main\n\nworktree /r-1\nHEAD 2\nbranch refs/heads/fix/1\n\nworktree /r-2\nHEAD 3\ndetached\n',new Set(['fix/1'])),['/r-1']);
});

test('the Live tab lists every open PR and the server polls them in one batched query', async()=>{
  const app=await readFile(new URL('../public/app.js',import.meta.url),'utf8');
  const server=await readFile(new URL('../server.js',import.meta.url),'utf8');
  assert.match(app,/liveEntries\(project,\{all:true\}\)/,'the compact Live journey includes idle open PRs');
  assert.match(app,/Idle for \$\{span\}\. /,'idle captions say how long the PR has been idle');
  assert.match(app,/<strong>PR Journey<\/strong><\/header>/,'the PR chips already say how many are open and moving');
  assert.match(app,/tabs\.push\(\['live','activity','PR Journey',shown\.length\|\|''\]\)/,'the PR Journey tab counts the PRs on the journey, like Pull requests');
  assert.match(app,/\$\{live\} in motion`/,'its title says how many are in motion, not agents');
  assert.match(app,/Waiting for \$\{reviewers\.length\?`review from \$\{nameList\(reviewers\)\}`:'maintainer review'\}/);
  assert.match(app,/failed on the pushed head\./);
  assert.match(app,/\['search','Issue','origin'\],\['wrench','Repair','local \+ checks'\],\['commit','Commit','local \+ hooks'\],\['up','Push','pre-push hooks'\],\['github','CI','hosted'\],\['layers','Images','build \+ activation'\],\['eye','PR Advisor','after CI'\],\['pr','Ready','leaves draft'\],\['scan','CodeRabbit','after ready'\],\['rocket','E2E','selected per PR'\],\['user','Approval','people and merge rules'\]/,'the journey starts locally, runs CI and Images on each push, then the Advisor, leaves draft, then CodeRabbit and the E2E selected for the PR, approval last, and problems loop back to Repair');
  assert.doesNotMatch(app,/JL_DROP|jlRowY|islandBase|jl-inner forked/,'the track stays one straight line');
  assert.match(app,/PARALLEL=\[JS\.ci,JS\.images\]/,'a push starts CI and Images together; CodeRabbit waits for ready for review');
  assert.match(app,/PARALLEL\.includes\(i\)&&\(f\.islands\?\.\[i\]\|\|\[\]\)\.some\(c=>c\.state==='run'\);/,'each of them still running glows, not only the one the orb is on');
  assert.match(app,/g\.setAttribute\('width',i<node&&busy\(i\)\?\(jlFrac\(i\+\.5\)-jlFrac\(i-\.5\)\)\*1000:0\)/,'the lit line does not run through one still running behind the orb');
  assert.match(app,/class="jl-wave jl-wave-run"/,'that stretch of line shows it running instead');
  assert.match(app,/const busy=i=>i===JS\.change\?Boolean\(f\.localWork\)/,'unpushed local repair glows at Repair while remote checks run');
  assert.doesNotMatch(app,/<span>Replay<\/span>/,'the Live card has no Replay button');
  assert.match(app,/if\(liveFailing\(entry\)&&!f\.round\)return \{kind:'explain'/,'during a local repair round the bar offers no Explain');
  assert.match(app,/failing=liveFailing\(entry\)&&!f\.round,explain=/,'nor does the Live card');
  assert.doesNotMatch(app,/`Why \$\{[af]\.round\.slice\(0,7\)\} failed`/,'no "Why <commit> failed" button');
  assert.match(app,/const EXPLAIN_STATIONS=\[JS\.ci,JS\.images,JS\.rabbit,JS\.review,JS\.e2e\]/,'Explain walks the journey stations from CI to E2E');
  assert.match(app,/subs\[i\]\|\|'did not run'/,'a station with nothing on this head says it did not run');
  assert.match(app,/l\.members\?\.includes\(checkKey\(c\)\)/,'each failing check is listed under the lane that holds it');
  assert.match(app,/members:\[checkKey\(x\.c\)\]/,'job lanes record their check');
  assert.match(app,/if\(frame\.status==='E2E running'&&runs\.length\)frame\.ticketStatus=tests\.length>1\?`\$\{tests\.filter\(l=>l\.state==='pass'\)\.length\}\/\$\{tests\.length\} E2E tests passed`:`\$\{runs\.filter\(w=>w\.status==='completed'&&w\.conclusion==='success'\)\.length\}\/\$\{runs\.length\} E2E passed`/,'the ticket counts passed E2E runs, or the tests of a lone run as its lanes do, while the chip says how many run');
  assert.match(app,/jl-status'\)\.textContent=f\.ticketStatus\|\|f\.status;/,'the ticket shows its own status');
  assert.match(app,/const busy=cats\.every\(c=>String\(c\.id\)\.startsWith\('dispatch-'\)\)\?'running':'checking';/,'dispatched E2E read as running, not checking');
  assert.match(app,/replace\(\/\\b\\d\+ failed\\b\/,m=>`<em class="jl-failn">\$\{m\}<\/em>`\)/,'a lane\'s failed count is red');
  assert.match(app,/c\.state==="run"\?`\$\{c\.passed\}\/\$\{c\.ran\}\$\{u\} · \$\{c\.failed\?`\$\{c\.failed\} failed`/,'a running lane keeps its failures once the animation settles');
  assert.match(app,/if\(m\.state==='stale'\)return \{\.\.\.plainLane\(`dispatch-\$\{m\.id\}`,m\.name,'rocket','skip','not dispatched'/,'E2E from an earlier head is grey and not dispatched, not orange with its old jobs');
  assert.match(app,/if\(cats\.length&&cats\.every\(c=>c\.stale\)\)return '';/,'a station whose lanes all ran on an earlier head has no tone');
  assert.match(app,/data-do="jlRefresh"/,'the Live card refreshes instead');
  assert.match(app,/readiness\?stations=\$\{jlActiveStations\(e\)\.join\(','\)\}/,'a refresh names only the stations still running');
  assert.match(server,/evidence:moved\|\|only\.evidence\?await fetchEvidence\(fresh,gh\):pr\.evidence/,'finished CI stations keep their saved evidence unless the head moved');
  assert.match(server,/part\.moved\|\|only\.facts\?await loadFacts\(\)/,'finished review stations keep their facts unless the head moved');
  assert.match(app,/if\(e\.frame\.localWork\)\{const at=l\.dirty>0\?JS\.change:JS\.commit,keep=o=>Object\.fromEntries\(Object\.entries\(o\|\|\{\}\)\.filter\(\(\[k\]\)=>Number\(k\)<at\)\)/,'fresh local work on a watched PR starts a new round: the stations after Repair drop the old head’s verdicts');
  assert.match(server,/run\.prTrouble=Object\.fromEntries\(started\.map\(p=>\[p\.id,journeyTrouble\(p\)\]\)\)/,'a write run remembers where each PR problem was');
  assert.match(server,/return orderLive\(entries\)\.map\(e=>e\.pr\)/,'the batched status query covers all open PRs, in-motion first');
  assert.match(server,/'\/live-journey\.js':'live-journey\.js'/,'the shared module is served to the browser');
  for(const [,m] of app.matchAll(/^import [^\n]* from '\.\/([\w.-]+\.js)';/gm))assert.ok(server.includes(`'/${m}':'${m}'`),`${m} is imported by the page, so the server must serve it`);
});

test('the pushed tag shows only while the run push is still the PR head on GitHub',()=>{
  const pr={id:'p',headRefOid:'h2'};
  const run=(o={})=>({status:'completed',action:'repair',permissions:{publish:true},prResults:[{prId:'p',status:'refreshed',headBefore:'h1',headAfter:'h2',pushed:2}],...o});
  assert.equal(pushedOnHead(run(),pr),2);
  assert.equal(pushedOnHead(run(),{...pr,headRefOid:'h3'}),0,'a later push replaced it');
  assert.equal(pushedOnHead(run({permissions:{publish:false}}),pr),0,'local-only runs never push');
  assert.equal(pushedOnHead(run({action:'status'}),pr),0);
  assert.equal(pushedOnHead(run({status:'failed'}),pr),0);
  assert.equal(pushedOnHead(null,pr),0);
});

test('a journey rebuilt mid-animation restores its open lanes instead of replaying them',async()=>{
 const [app,css]=await Promise.all(['../public/app.js','../public/styles.css'].map(p=>readFile(new URL(p,import.meta.url),'utf8')));
 assert.match(app,/classList\.add\("island-restore"\)/,'a rebuilt island is marked for restoring');
 assert.match(css,/\.jl-track\.island-restore,\.jl-track\.island-restore \*\{transition:none!important\}/,'the mark turns off the entrance transitions');
});
