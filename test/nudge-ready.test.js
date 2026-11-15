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
