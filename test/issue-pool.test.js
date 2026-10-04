import { readFileSync } from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {issuePool,poolPrompt} from '../lib/issue-pool.js';
import {commandPrompt} from '../lib/commands.js';

test('triage skips issues assigned to others and screens the rest, keeping linked PRs as overlap hints',()=>{
  const repo={id:'gateway-api',owner:{login:'kubernetes-sigs'},name:'gateway-api'};
  const list=[
    {number:1,assignees:[{login:'mikemorris'}]},
    {number:2,assignees:[{login:'DeepuJain'}]},
    {number:3,assignees:[],closedByPullRequestsReferences:[{number:9,repository:repo},{number:7,repository:{owner:{login:'fork'},name:'gateway-api'}}]},
    {number:4,assignees:[]}];
  const pool=issuePool(list,'deepujain','kubernetes-sigs/gateway-api');
  assert.deepEqual(pool,{listed:4,assigned:1,checkedBefore:0,candidates:[{number:2,linked:[]},{number:3,linked:[9]},{number:4,linked:[]}]});
  const text=poolPrompt(pool);
  assert.match(text,/listed 4 open issues/);assert.match(text,/1 are assigned to other contributors: skip them/);
  assert.match(text,/#2, #3 \(linked PR #9\), #4/);assert.doesNotMatch(text,/#1\b/);
  const spec={issueTask:'discover',scope:[{repo:'kubernetes-sigs/gateway-api'}],prs:[],issueUrls:[]};
  assert.match(commandPrompt(spec,'/r',{pool}),/Rank and screen only these 3 candidates/);
  assert.match(commandPrompt(spec,'/r'),/Skip issues assigned to other contributors without screening them/);
});

test('every project triage applies the same gates; a maintainer may accept needs-triage fixes but not design work',()=>{
  const spec={issueTask:'discover',readOnly:true,scope:[{repo:'o/r'}],prs:[],issueUrls:[]};
  for(const pool of [null,{listed:1,assigned:0,candidates:[{number:1,linked:[]}]}]){
    const plain=commandPrompt(spec,'/r',{pool});
    assert.match(plain,/\/r\/library\/skills\/issue-triage\/SKILL\.md/);
    assert.match(plain,/readiness gates, ranking and evidence rules of the issue-triage skill/);assert.doesNotMatch(plain,/MAINTAINER TRIAGE/);
  }
  const skill=readFileSync('library/skills/issue-triage/SKILL.md','utf8').replace(/\s+/g,' ');
  assert.match(skill,/needs-triage, needs-decision, wontfix, frozen or an equivalent means not accepted/);
  assert.match(skill,/A test can prove the fix/);
  const lead=commandPrompt(spec,'/r',{author:'me',maintainer:'maintain'});
  assert.match(lead,/MAINTAINER TRIAGE: the user \(@me\) holds maintain permission on o\/r/);
  assert.match(lead,/Accept before starting:/);assert.match(lead,/design proposals still need the project's own agreement process/);
  assert.doesNotMatch(commandPrompt(spec,'/r',{maintainer:'maintain'}),/MAINTAINER TRIAGE/,'no identity, no maintainer direction');
});

test('triage more leaves out every issue earlier runs checked and says so',()=>{
  const list=[1,2,3,4].map(number=>({number,assignees:number===4?[{login:'x'}]:[]}));
  const pool=issuePool(list,'me','o/r',[1,3]);
  assert.deepEqual(pool,{listed:4,assigned:1,checkedBefore:2,candidates:[{number:2,linked:[]}]});
  assert.match(poolPrompt(pool),/2 more were checked in earlier triage runs and are left out/);
  assert.doesNotMatch(poolPrompt(issuePool(list,'me','o/r')),/earlier triage runs/);
});
