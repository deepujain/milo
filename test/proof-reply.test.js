import test from 'node:test';
import assert from 'node:assert/strict';
import {parseProofReply,proofNeedsAttempt} from '../lib/testing.js';

test('saved testing evidence gets one more publication attempt after a failure, and none after two',()=>{
 assert.equal(proofNeedsAttempt([]),true);
 assert.equal(proofNeedsAttempt([{status:'interrupted'}]),true);
 assert.equal(proofNeedsAttempt([{status:'completed'}]),false);
 assert.equal(proofNeedsAttempt([{status:'running'}]),false);
 assert.equal(proofNeedsAttempt([{status:'failed'}]),true);
 assert.equal(proofNeedsAttempt([{status:'failed'},{status:'interrupted'}]),true);
 assert.equal(proofNeedsAttempt([{status:'failed'},{status:'failed'}]),false);
});

test('a proof reply that repeats its object or adds notes still yields the evidence paragraph',()=>{
 const object='{\n "evidence": "Before: the second apply left no backup. After: the backup matches the earlier record {as saved}."\n}';
 assert.equal(parseProofReply(object),'Before: the second apply left no backup. After: the backup matches the earlier record {as saved}.');
 assert.equal(parseProofReply(`${object}\n${object}`),'Before: the second apply left no backup. After: the backup matches the earlier record {as saved}.');
 assert.equal(parseProofReply('```json\n{"evidence":"First."}\n```\nI kept it short.\n{"evidence":"Final."}'),'Final.');
 assert.equal(parseProofReply('{"evidence": ""}\n{"note":"nothing new"}'),'');
});

test('a proof reply without an evidence object is reported, not treated as already covered',()=>{
 assert.equal(parseProofReply('I could not find a result in the observations.'),null);
 assert.equal(parseProofReply('{"summary":"no evidence key"}'),null);
 assert.equal(parseProofReply(''),null);
});
