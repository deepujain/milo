import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {readiness,tagE2E,hostedStation} from '../public/readiness.js';
import {imageBuilds} from '../lib/projects.js';

const check=(name,conclusion='SUCCESS',status='COMPLETED')=>({workflowName:'CI',name,status,conclusion,startedAt:'2026-10-27T05:00:00Z',completedAt:'2026-10-27T05:01:00Z'});
const facts=required=>({required,signaturesRequired:false,coderabbitConfig:false,readyWorkflows:[],commits:{total:1,unverified:0},threads:{unresolved:0,bots:0,humans:0,rabbit:0,rabbitItems:[]},rabbit:null,pullRef:'h'});
const pr=checks=>({state:'OPEN',isDraft:false,headRefOid:'h',mergeable:'MERGEABLE',reviewDecision:'',reviewRequests:[],statusCheckRollup:checks,evidence:{head:'h',dispatched:[]}});

test('a project whose adapter builds no images has no Images station: its Docker jobs are tests',async()=>{
 assert.equal(imageBuilds('## PR readiness categories\n\nWarp Speed image builds: none\n'),false);
 assert.equal(imageBuilds('No such line.'),undefined,'every other project keeps its Images station as before');
 const smoke=check('docker-smoke');
 assert.equal(hostedStation(smoke),'images');
 const [tagged]=tagE2E([smoke],{images:false});
 assert.equal(hostedStation(tagged),'ci');
 const rows=readiness(pr(tagE2E([check('lint'),smoke],{images:false})),facts(['lint'])).rows.map(r=>r.id);
 assert.ok(!rows.includes('checks:images')&&rows.includes('checks:ci'),rows.join(','));
 assert.deepEqual(tagE2E([smoke],{}),[smoke],'a project without the line keeps its checks untouched');
 const app=await readFile(new URL('../public/app.js',import.meta.url),'utf8');
 assert.match(app,/if\(p\.images===false\|\|!has\(r=>IMAGE_ROWS\.includes\(r\.id\)\)\)out\.add\(JS\.images\);/);
 const adapter=await readFile(new URL('../library/projects/skillspector/SKILL.md',import.meta.url),'utf8');
 assert.match(adapter,/^Warp Speed image builds: none$/m);
});

test('where branch rules require no check, a PR is not ready for review while its CI still runs',()=>{
 const running=pr([check('lint'),check('test-unit','','IN_PROGRESS')]);
 const held=readiness(running,facts([])).summary;
 assert.equal(held.state,'review-running');assert.match(held.detail,/^Waiting on Tests\./);
 assert.equal(readiness(pr([check('lint'),check('test-unit')]),facts([])).summary.state,'handoff','once CI finishes, the handoff is ready');
 // Approval bots that fail until someone approves stay advisory there, as before.
 assert.equal(readiness(pr([check('lint'),check('codeowners-approval','FAILURE')]),facts([])).summary.state,'handoff');
 // Repositories with required checks keep their rules: a non-required job still running does not hold the handoff.
 assert.equal(readiness(pr([check('lint'),check('docs-preview','','IN_PROGRESS')]),facts(['lint'])).summary.state,'handoff');
});
