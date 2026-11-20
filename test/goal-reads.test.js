import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {goalReadDue,evidenceMoving,pollSignature} from '../lib/goal.js';

const pr={headRefOid:'a'.repeat(40),statusCheckRollup:[{name:'ci',status:'COMPLETED',conclusion:'FAILURE'}],evidence:{head:'a'.repeat(40),workflows:[{status:'completed'}],linked:[],dispatched:[]}};
const t0=Date.parse('2026-01-01T00:00:00Z');

test('an unchanged, finished PR skips the Actions reads until the last read is old',()=>{
 const g={readSig:pollSignature(pr),readSigAt:t0,readAt:t0+11*60000};
 assert.equal(goalReadDue(pr,g,t0+15*60000),false);
 assert.equal(goalReadDue(pr,g,t0+22*60000),true,'reread after ten minutes');
});
test('a moved check, a new head, a recent change or a running gate reads every poll',()=>{
 const g={readSig:pollSignature(pr),readSigAt:t0,readAt:t0+11*60000},later=t0+15*60000;
 assert.equal(goalReadDue({...pr,statusCheckRollup:[{name:'ci',status:'IN_PROGRESS'}]},g,later),true);
 assert.equal(goalReadDue({...pr,evidence:{...pr.evidence,head:'b'.repeat(40)}},g,later),true);
 assert.equal(goalReadDue(pr,{...g,readSigAt:later-60000},later),true,'a review gate may yet start');
 assert.equal(goalReadDue({...pr,evidence:{...pr.evidence,linked:[{status:'in_progress'}]}},g,later),true);
 assert.equal(goalReadDue(pr,{},later),true,'nothing read yet');
});
test('a dispatched E2E with a running job is still moving',()=>{
 assert.equal(evidenceMoving({dispatched:[{list:[{state:'passed'},{state:'running'}]}]}),true);
 assert.equal(evidenceMoving({dispatched:[{list:[{state:'passed'}]}],linked:[{status:'completed'}]}),false);
});
test('the Goal loop gates its Actions reads and keeps the corrected rollup when it skips',()=>{
 const src=readFileSync(new URL('../server.js',import.meta.url),'utf8');
 assert.match(src,/if\(goalReadDue\(pr,read\)\)\{/);
 assert.match(src,/\}else if\(read\.rollup\)pr\.statusCheckRollup=read\.rollup;/);
 assert.match(src,/if\(!recent\)pr\.evidence=await fetchEvidence\(pr,gh\);/);
});
