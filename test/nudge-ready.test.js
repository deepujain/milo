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

test('each row switches Nudge for its own PR, and each project has one switch above the table',()=>{
 const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
 assert.match(app,/data-do="monitorPr" data-id="\$\{esc\(e\.id\)\}"/,'the row switch names its PR');
 assert.doesNotMatch(/const row=e=>[\s\S]*?<\/tr>`;\};/.exec(app)[0],/monitorRepo/,'no project switch on a row');
 assert.match(app,/<div class="mon-projects">\$\{repos\.map\(repo=>`<button type="button" class="mon-switch/);
 assert.match(server,/data\.pr==='string'&&typeof data\.prOn==='boolean'\)\{const e=m\.prs\[data\.pr\];if\(e\)\{if\(data\.prOn\)delete e\.off;else e\.off=true;/);
 assert.match(server,/e\.paused=Boolean\(m\.offRepos\?\.\[pr\.repo\]\|\|e\.off\);/,'a PR switched off stays off across checks');
});

test('Nudge points live on one board on the Nudge page, and Activity opens it',()=>{
 const page=/function activityPage\(\)\{[\s\S]*?\n\}\n/.exec(app)[0];
 assert.match(page,/data-do="nav" data-page="nudge" title="Open Nudge and its points"/);
 assert.doesNotMatch(app,/nudgeFeed/,'no second scoreboard in Activity');
 assert.match(app,/\$\{nudgeBoard\(m,p\)\}\$\{drafts\}/,'the board heads the Nudge page');
 assert.doesNotMatch(app,/win\$\{m\.wins>1/,'points are the one reward: no separate win count');
});
