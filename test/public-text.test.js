import {test} from 'node:test';import assert from 'node:assert/strict';
import {publicOnly,localReference} from '../public/public-text.js';

test('comments keep only what is on GitHub',()=>{
 const text='Required `checks` fails in [CI](https://github.com/o/r/actions/runs/1). The ten-file repair remains uncommitted in `/Users/me/oss/worktrees/r-1`; its local logs do not establish passing CI.\n\n- Signatures: verified.\n- Saved at /home/me/x. Not on GitHub.\n\nPlease review.';
 assert.equal(publicOnly(text),'Required `checks` fails in [CI](https://github.com/o/r/actions/runs/1).\n\n- Signatures: verified.\n- Not on GitHub.\n\nPlease review.');
 assert.equal(localReference('See `/Users/me/repo/file.js`.'),'/Users/me/repo/file.js');
 assert.equal(localReference('The fix is not pushed yet.'),'not pushed');
 assert.equal(localReference('This patch handles git worktrees.',{work:false}),'');
 assert.equal(localReference('Ready for review on `abc1234` (fixes #1).'),'');
});
