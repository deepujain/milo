import test from 'node:test';
import assert from 'node:assert/strict';
import {unanswered,humanReplies} from '../public/pr-status.js';

const pr=(extra={})=>({state:'OPEN',author:{login:'me'},comments:[],reviews:[],...extra});
const by=login=>({author:{login}});

test('a PR counts as unanswered only when no one but its author and bots replied',()=>{
  assert.equal(unanswered(pr()),true);
  assert.equal(unanswered(pr({comments:[by('me'),by('copy-pr-bot'),by('coderabbitai'),by('github-actions'),by('hadoop-yetus'),by('svcnvidia-nemo-ci'),by('renovate[bot]'),by('codeant-ai-for-open-source'),by('bito-code-review')]})),true,'bots and your own comments are not replies');
  assert.equal(unanswered(pr({comments:[by('Maintainer')]})),false,'a person commenting is a reply');
  assert.equal(unanswered(pr({reviews:[by('reviewer')]})),false,'a review is a reply');
  assert.equal(unanswered(pr({comments:[by('ME')]})),true,'the author is matched without case');
  assert.equal(unanswered(pr({reviewDecision:'APPROVED'})),false);
  assert.equal(unanswered(pr({state:'CLOSED'})),false);
  assert.equal(unanswered({state:'OPEN',author:{login:'me'}}),false,'unknown until comments and reviews are loaded');
  assert.deepEqual(humanReplies(pr({comments:[by('a'),by('dependabot')]})).map(x=>x.author.login),['a']);
});
