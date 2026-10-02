import test from 'node:test';
import assert from 'node:assert/strict';
import {frontMatter,routedNames} from '../lib/harness.js';

test('harness reads folded skill descriptions', () => {
  const f = frontMatter('---\nname: demo\ndescription: >-\n  First line\n  second line.\n---\n# Demo Recipe\n');
  assert.deepEqual(f, {name:'demo', description:'First line second line.', title:'Demo Recipe'});
});

test('harness marks only inherited skills the adapter routes to', () => {
  const routed = routedNames('Use `nemoclaw-contributor-plan-issue` first.', ['nemoclaw-contributor-plan-issue','nemoclaw-contributor-plan','other']);
  assert.deepEqual([...routed], ['nemoclaw-contributor-plan-issue']);
});
