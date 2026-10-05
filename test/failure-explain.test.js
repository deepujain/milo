import test from 'node:test';
import assert from 'node:assert/strict';
import {explainFailure,failureVerdict,mainState} from '../lib/failure-explain.js';

test('base branch states come from the same check on its head',()=>{
  assert.equal(mainState([]),'not-run');
  assert.equal(mainState(['success','failure']),'failing');
  assert.equal(mainState(['in_progress']),'pending');
  assert.equal(mainState(['success','skipped']),'passing');
});

test('a repair saved on this commit but barred from pushing is not worth redoing, and a stacked PR waits on its parent',async ()=>{
  const agent={head:'h',outcome:'local',next:'comment',owner:'maintainer',reason:'Policy blocks publication.',runId:'r',at:'2026-10-04T00:00:00Z'};
  assert.equal(failureVerdict({checks:[{name:'tests',main:'passing'}],agent,head:'h'}).worth,'no');
  const {nextAction,agentStateKey}=await import('../public/pr-status.js');
  const pr={state:'OPEN',isDraft:true,headRefOid:'h',maintainer:'maintain',mergeable:'CONFLICTING',statusCheckRollup:[]};
  const keyed=p=>({...p,agentNext:{...agent,key:agentStateKey(p)}});
  assert.notEqual(nextAction(keyed(pr)).action,'repair','a maintainer is not offered a Loop that stops at the same point');
  const stacked=nextAction(keyed({...pr,parent:{number:12562,author:'rsliter',base:'main'}}));
  assert.equal(stacked.label,'Waiting on parent #12562');assert.equal(stacked.owner,'Upstream');assert.equal(stacked.action,null);
});
test('failures that also fail on the base branch are not worth another Repair',()=>{
  const v=failureVerdict({checks:[{name:'audit',main:'failing'},{name:'checks',main:'failing'}],agent:null,head:'h'});
  assert.equal(v.worth,'no');assert.match(v.text,/outside this PR/);
});

test('a Repair verdict on this exact head counts, one on an earlier head does not',()=>{
  const checks=[{name:'image build',main:'not-run'}],agent={next:'wait-upstream',head:'h',reason:'Inherited audit advisories.'};
  assert.equal(failureVerdict({checks,agent,head:'h'}).worth,'no');
  assert.match(failureVerdict({checks,agent,head:'h'}).text,/judged the remaining failures to be outside the PR/);
  assert.equal(failureVerdict({checks,agent,head:'newer'}).worth,'maybe');
});

test('a check that passes on the base branch points at the PR',()=>{
  const v=failureVerdict({checks:[{name:'unit',main:'passing'},{name:'audit',main:'failing'}],agent:null,head:'h'});
  assert.equal(v.worth,'yes');assert.match(v.text,/unit passes on the base branch/);assert.match(v.text,/audit also fails/);
  assert.equal(failureVerdict({checks:[{name:'unit',main:'passing'}],agent:{next:'wait-upstream',head:'h',reason:'x'},head:'h'}).worth,'maybe');
});

test('a failed review gate is explained as findings, not a base-branch comparison',()=>{
  const checks=[{name:'Advisor after CI',main:'gate'}];
  const v=failureVerdict({checks,agent:null,head:'h'});
  assert.equal(v.title,'A review gate failed');assert.doesNotMatch(v.text,/base branch/);
  assert.equal(failureVerdict({checks,agent:{next:'comment',head:'h'},head:'h'}).worth,'no');
});

test('explainFailure compares each failing check with the base branch head',async()=>{
  const calls=[];
  const gh=async args=>{calls.push(args.join(' '));
    if(args[1].endsWith('/commits/main'))return 'base123 2026-09-30T00:00:00Z\n';
    if(args.includes('check_name=unit'))return '["success"]';
    if(args.includes('check_name=audit'))return '["failure"]';
    if(args[1].endsWith('/status'))return '[{"name":"ci/legacy","state":"failure"}]';
    return '[]';};
  const pr={repo:'o/r',baseRefName:'main',headRefOid:'head1',statusCheckRollup:[
    {name:'unit',conclusion:'FAILURE',workflowName:'CI',detailsUrl:'https://x/1'},{name:'audit',conclusion:'FAILURE'},
    {context:'ci/legacy',state:'FAILURE'},{name:'lint',conclusion:'SUCCESS'}]};
  const x=await explainFailure(pr,gh);
  assert.deepEqual(x.checks.map(c=>[c.name,c.main]),[['unit','passing'],['audit','failing'],['ci/legacy','failing']]);
  assert.equal(x.base.sha,'base123');assert.equal(x.verdict.worth,'yes');
  assert.ok(calls.every(c=>!c.includes('head1')),'only the base branch is queried');
});

test('a stale GitHub pull ref is not worth a Repair',()=>{
 const v=failureVerdict({checks:[{name:'cli-tests',main:'passing'}],agent:null,head:'b'.repeat(40),pullRef:'a'.repeat(40)});
 assert.equal(v.worth,'no');assert.match(v.title,/older commit/);
});
