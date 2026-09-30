import test from 'node:test';
import assert from 'node:assert/strict';
import {prRunActivity} from '../public/run-progress.js';
const pr={id:'a',number:12,url:'https://github.com/org/repo/pull/12'};
test('batch activity excludes shared and other PR narration',()=>{
 const run={prIds:['a','b'],progress:[{text:'Starting all PRs\n\nPR #12: CI passed\n\nPR #123: blocked\n\nComparing #12 and #123'}]};
 assert.deepEqual(prRunActivity(run,pr).logs.map(x=>x.text),['PR #12: CI passed']);
 assert.equal(prRunActivity(run,{...pr,id:'c'}),null);
});
test('single PR run retains its unlabelled logs',()=>{
 assert.equal(prRunActivity({prIds:['a'],output:'Checking CI'},pr).logs[0].text,'Checking CI');
});
test('batch report keeps this PR column of a readiness matrix',()=>{
 const report='# Matrix\n\n| Category | [#12](https://github.com/org/repo/pull/12) | [#123](https://github.com/org/repo/pull/123) |\n| --- | --- | --- |\n| RFR Status | ❌ Not RFR: draft | ✅ Ready |\n\nComparing #12 and #123\n\n- #12 head `abc`';
 const run={prIds:['a','b'],status:'completed',report};
 assert.equal(prRunActivity(run,pr).report,'| Category | [#12](https://github.com/org/repo/pull/12) |\n| --- | --- |\n| RFR Status | ❌ Not RFR: draft |\n\n- #12 head `abc`');
 assert.equal(prRunActivity(run,{...pr,id:'b',number:123}).report,'| Category | [#123](https://github.com/org/repo/pull/123) |\n| --- | --- |\n| RFR Status | ✅ Ready |');
});
test('old batch run matches exact URL and never assigns unrelated logs',()=>{
 const run={command:pr.url+' https://github.com/org/repo/pull/123',output:'Fetching all status'};
 assert.equal(prRunActivity(run,pr).logs.length,0);
 assert.equal(prRunActivity(run,{...pr,id:'b',url:pr.url+'4'}),null);
});
