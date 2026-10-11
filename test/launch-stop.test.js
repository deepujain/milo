import test from 'node:test';
import assert from 'node:assert/strict';
import {claimGate,launchStop} from '../public/review-journey.js';

test('a launch stopped for the contributor\'s own claim says what to do, other stops keep their reason',()=>{
 for(const reason of ['Open and unassigned, with no claim from deepujain. The approved checklist requires a personally written documentation claim before coding.',
  'Open and unassigned, with no claim from deepujain. Approved checklist step 2 requires a personally written documentation claim before coding.'])assert.ok(claimGate(reason));
 const stop=launchStop('Open and unassigned, with no claim from deepujain. The approved checklist requires a personally written documentation claim before coding.',4674);
 assert.equal(stop.caption,'Waiting for your claim');assert.ok(stop.claim);
 assert.match(stop.text,/claim #4674 in your own words/);assert.doesNotMatch(stop.text,/deepujain|—/);
 const other=launchStop('Tests fail on main before any change.',1);
 assert.deepEqual(other,{caption:'Launch blocked',text:'Tests fail on main before any change.',claim:false});
 assert.equal(claimGate('Another contributor claimed it last week.'),false,'someone else\'s claim is a different stop');
});
