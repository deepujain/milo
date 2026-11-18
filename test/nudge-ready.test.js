import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
const src=/const prReady=pr=>[^\n]*/.exec(app)[0]+'\n'+/function nudgeReady\(pr\)\{[\s\S]*?\n\}\n/.exec(app)[0];
const nudgeReady=new Function(`${src};return nudgeReady;`)();
const pr=(over={})=>({state:'OPEN',isDraft:false,headRefOid:'h',statusCheckRollup:[{status:'COMPLETED',conclusion:'SUCCESS'}],...over});

test('Nudge files a PR under ready for review only when its gates passed',()=>{
 assert.equal(nudgeReady(pr()),true,'green rollup, no readiness read yet');
 assert.equal(nudgeReady(pr({statusCheckRollup:[{context:'Workflow approval',state:'PENDING'},{status:'COMPLETED',conclusion:'SUCCESS'}]})),false,'a pending status context has not finished');
 assert.equal(nudgeReady(pr({statusCheckRollup:[{context:'ci',state:'EXPECTED'}]})),false);
 assert.equal(nudgeReady(pr({statusCheckRollup:[{context:'ci',state:'SUCCESS'}]})),true);
 assert.equal(nudgeReady(pr({readiness:{head:'h',state:'blocked'}})),false,'a readiness read of this head that is blocked decides, whatever the rollup says');
 assert.equal(nudgeReady(pr({readiness:{head:'h',state:'handoff'},statusCheckRollup:[]})),true);
 assert.equal(nudgeReady(pr({readiness:{head:'old',state:'blocked'}})),true,'a read of an older head does not decide');
 assert.equal(nudgeReady(pr({isDraft:true})),false);
});

test('the Rounds view moves to a round added since it was scrolled back',()=>{
 assert.match(app,/data-rg="\$\{esc\(pr\.id\)\}" data-cols="\$\{rows\.length\}"/);
 assert.match(app,/fresh=!s\|\|s\.cols!==v\.dataset\.cols;if\(fresh\)rgScroll\.delete\(v\.dataset\.rg\);v\.scrollLeft=fresh\?v\.scrollWidth:s\.left;/);
});

test('Nudge is always on for every open PR: no switch for it, its projects or its PRs',()=>{
 const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
 assert.doesNotMatch(app,/monitorPr\b|monitorRepo|monitorSet|mon-projects|Turn off/);
 assert.doesNotMatch(server,/data\.prOn|data\.repoOn|typeof data\.on==='boolean'/);
 assert.match(server,/if\(shuttingDown\|\|monitorBusy\)return;[\s\S]{0,120}m\.on=true;delete m\.offRepos;/);
 assert.match(server,/delete e\.paused;delete e\.off;/);
});

test('the points board is charts, not lists: points over time, the funnel and points by project',()=>{
 const board=/function nudgeBoard\(m,p\)\{[\s\S]*?\n\}\n/.exec(app)[0];
 assert.match(board,/const timeline=cols\(slots\.map/);
 assert.match(board,/const steps=\[\[all\.length,'Agents'\],\[moved\.length,'Moved'\],\[rfr\.length,'Ready for review'\],\[landed\.length,'Landed'\]\]/);
 assert.match(board,/ranked\.length>1\?`<div class="nb-card nb-wide"><h5>By project<\/h5>\$\{projects\}/);
 assert.doesNotMatch(board,/<ol|<li|nudge-list|nb-ranks/,'no list on the board');
});

test('Nudge points live on one board on the Nudge page, and Activity opens it',()=>{
 const page=/function activityPage\(\)\{[\s\S]*?\n\}\n/.exec(app)[0];
 assert.match(page,/data-do="nav" data-page="nudge" title="Open Nudge and its points"/);
 assert.doesNotMatch(app,/nudgeFeed/,'no second scoreboard in Activity');
 assert.match(app,/\$\{nudgeBoard\(m,p\)\}\$\{drafts\}/,'the board heads the Nudge page');
 assert.doesNotMatch(app,/win\$\{m\.wins>1/,'points are the one reward: no separate win count');
});

test('a project journey shows only the stations it has: ok-to-test is CI, and CI e2e jobs make no E2E station',()=>{
 assert.match(app,/r\.kind==='checks'\|\|r\.id==='ok-to-test'\?JS\.ci:/);
 assert.match(app,/if\(!p\.e2e&&!has\(r=>r\.id==='dispatch'\)\)out\.add\(JS\.e2e\);/);
});

test('the home page shows what landed, opened and reached ready for review overnight',()=>{
 assert.match(app,/ <\/section>\n \$\{overnight\(\)\}\n <div class="toolbar">/);
 const f=/function overnight\(\)\{[\s\S]*?\n\}\n/.exec(app)[0];
 assert.match(f,/'Landed',mine\.filter\(p=>p\.state==='MERGED'&&after\(p\.mergedAt\)\)/);
 assert.match(f,/'PR opened',mine\.filter\(p=>after\(p\.createdAt\)\)/);
 assert.match(f,/r\.goal\?\.end\?\.kind==='rfr'&&after\(r\.finishedAt\)/);
});

test('the dashboard Lanes view shows each lane\'s room, what it is doing, and lanes that found no ready issue', ()=>{
  const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8'),server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
  assert.match(app,/\['name','A–Z'\],\['lanes','Lanes'\]/);
  assert.match(app,/if\(\/found no\/\.test\(w\)\)return \['empty','No ready issues','ruby','','triage'\]/);
  const fn=app.slice(app.indexOf('function laneState('),app.indexOf('function swimLanes('));
  const order=['Triaging','Opening a PR','Repairing','Testing','Idle'].map(w=>fn.indexOf(w));
  assert.ok(order.every(i=>i>0));
  assert.deepEqual([...order].sort((a,b)=>a-b),order);
  assert.match(app,/ui\.tab=t\.dataset\.tab\|\|'prs'/);
  assert.match(app,/found no ready issue<\/span>/);
  assert.match(server,/url\.pathname==='\/api\/lanes' && req\.method==='GET'/);
});

test('a repository that refuses the author\'s draft exit gets its new PRs opened ready for review', ()=>{
  const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
  const re=new RegExp(server.match(/const DRAFT_DENIED = \/(.+)\/i;/)[1],'i');
  assert.ok(re.test('GraphQL: deepujain does not have permission to mark the pull request PR_kwDOA-j9z88AAAABPZ2gPg ready for review. (markPullRequestReadyForReview)'));
  assert.ok(!re.test('Command failed: gh pr ready 1 -R a/b\nconnection reset'));
  assert.match(server,/\.\.\.\(draftDenied\(repo\)\?\[\]:\['--draft'\]\)/);
});

test('every run records whether you or Warp Speed started it', ()=>{
  const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
  assert.match(server,/run\.origin=data\.origin==='page'\?'page':'auto';/);
  assert.match(server,/startCommand\(\{\.\.\.await body\(req\),origin:fromPage\(req\)\?'page':'auto'\}\)/,'only the browser is you; an agent calling the API is Warp Speed');
  assert.equal((server.match(/startCommand\(\{origin:batch\.origin,/g)||[]).length,3,'batch runs follow who started the batch');
  assert.match(server,/note\.by=fromPage\(req\)\?'page':'agent';/);
  assert.match(server,/if\(fromPage\(req\)\)for\(const id of \[data\.check,data\.release\]/,'Check now and Hand back are a person nudging');
  assert.match(server,/fromPage\(req\)&&\/\^\\\/api\\\/prs\\\/\(\[\\w-\]\+\)\\\/\(ready\|request-review\|rerun-gate\|comment\|testing\|mode\|watch\)/);
});

test('CI a maintainer has to approve reads as waiting at CI, in amber, not as a failure', ()=>{
  const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8'),status=readFileSync(new URL('../public/pr-status.js',import.meta.url),'utf8');
  assert.match(status,/label:'CI awaits approval'.*action:null,approval:true\}/);
  assert.match(app,/if\(ready\.approval&&!checks\.failed\)return \{\.\.\.base,station:JS\.ci,status:'awaits approval',tone:'topaz',approval:true,/);
  assert.match(app,/if\(checks\.approvalRequired\)\{const n=nextAction\(pr\);return \{\.\.\.base,station:JS\.ci,status:'awaits approval',tone:'topaz',approval:true,/);
  assert.match(app,/if\(f\.approval&&f\.station===JS\.ci\)return `\$\{name\(JS\.ci\)\} awaits approval`;/);
  assert.match(app,/gate\.startsWith\('checks:'\)\?'ci':'push'/,'a check that never reported sits at CI');
  assert.match(status,/if\(held\.length&&ran\.length\)return \{owner:'You',/,'checks that ran and failed are yours even while the rest await approval');
});

test('a Goal waiting on a failure outside the PR reads as waiting on what the Goal polls, in amber', ()=>{
  const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
  assert.match(app,/on=outside&&\(\/#\(\\d\+\)\/\.exec\(w\)\?\.\[0\]\|\|\/Waiting for E2E on \(\\S\+\) to pass\/\.exec\(w\)\?\.\[1\]\|\|'main'\);/);
  assert.doesNotMatch(app,/exec\(run\.agentStatus\?\.blocked/,'the agent\'s aging note does not name the wait');
  assert.match(app,/status:`waiting on \$\{on\}`,tone:'topaz',upstream:true,/);
  assert.match(app,/if\(f\.upstream\|\|!\(f\.station>=JS\.ci&&f\.station<=JS\.e2e\)\)return f\.status;/,'its station result does not turn it red');
});

test('the Overnight section picks its range: overnight by default, 1 week or 1 month, remembered', ()=>{
  const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
  assert.match(app,/const OVERNIGHT_RANGES=\[\['night','Overnight'\],\['week','1 week'\],\['month','1 month'\]\];/);
  assert.match(app,/localStorage\.getItem\('warpspeed-overnight-range'\)\|\|'night'/);
  assert.match(app,/const from=range==='week'\?Date\.now\(\)-7\*864e5:range==='month'\?Date\.now\(\)-30\*864e5:d\.getTime\(\);/);
  assert.match(app,/themedPick\(\{id:'overnight-range',change:'overnightRange',/);
});

test('Nudge closes a PR without a closing comment', ()=>{
  const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
  assert.match(server,/await gh\(\['pr','close',String\(pr\.number\),'-R',pr\.repo\]\);/);
  assert.doesNotMatch(server,/Closing this PR:/);
});

test('the dashboard shows AGI for PRs: PRs opened since counting began that reached ready for review or landed with no step from a person', ()=>{
  const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
  assert.match(app,/heroGem\('emerald','gauge',a\.total\?`\$\{a\.pct\}%`:'–','AGI for PRs'/);
  assert.match(app,/\$\{SHOW_AGI\?\(a=>heroGem\('emerald','gauge'/);
  assert.match(app,/const SHOW_AGI=false;/,'hidden for now, still measured');
  assert.match(app,/const yours=r=>r\.origin==='page'\|\|\(r\.notes\|\|\[\]\)\.some\(n=>n\.by==='page'\);/);
  assert.match(app,/const AGI_SINCE=new Date\(2026,10,17\)\.getTime\(\)/,'counting starts on Nov 17');
  assert.match(app,/recent\(p\.createdAt\)\);/,'every PR opened since then is in the total');
  assert.match(app,/const reached=p=>p\.mergedAt&&recent\(p\.mergedAt\)\|\|rfr\.has\(p\.id\)\|\|prReady\(p\);/,'only PRs that reached ready for review or landed count as done');
  assert.match(app,/const touched=pr=>pr\.humanTouches\?\.length\|\|pr\.chatTouches\?\.length\|\|on\(pr\)\.some\(yours\);/,'one step of yours, from the page or in chat, takes the whole PR out');
  assert.match(app,/const auto=prs\.filter\(pr=>reached\(pr\)&&!touched\(pr\)\)\.length/);
  const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
  assert.match(server,/setInterval\(\(\)=>void readChatTouches\(\),600000\)/,'chat steps are read every ten minutes');
});
