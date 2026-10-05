import {test} from 'node:test';import assert from 'node:assert/strict';
import {reviewLevel,reviewLevelText} from '../lib/review-level.js';
import {commandPrompt} from '../lib/commands.js';

const nc='NVIDIA/NemoClaw',pr=(files,additions=10,deletions=2)=>({files:files.map(path=>({path})),additions,deletions});

test('Auto picks Principal for risky NemoClaw paths and size, Senior otherwise', () => {
  assert.deepEqual(reviewLevel(nc,pr(['src/cli/onboard.ts','test/onboard.test.ts'])),{level:'senior',reason:'no risky paths'});
  assert.equal(reviewLevel(nc,pr(['nemoclaw-blueprint/policies/openclaw-sandbox.yaml'])).reason,'touches sandbox, policy or credential code');
  assert.equal(reviewLevel(nc,pr(['src/lib/credentials.ts'])).level,'principal');
  assert.equal(reviewLevel(nc,pr(['package-lock.json'])).reason,'changes dependencies, images or installer pins');
  assert.equal(reviewLevel(nc,pr(['scripts/install.sh'])).level,'principal');
  assert.equal(reviewLevel(nc,pr(['.github/workflows/pr.yaml'])).reason,'changes CI or workflows');
  assert.match(reviewLevel(nc,pr(['src/a.ts'],500,200)).reason,/is large \(1 files, 700 lines\)/);
  assert.equal(reviewLevel(nc,pr(['src/authoring-notes.md','src/ui/spinner.ts','docs/tokenizer-guide.md'])).level,'senior');
  assert.equal(reviewLevel(nc,pr(['src/lib/auth.ts'])).level,'principal');
  assert.equal(reviewLevel(nc,pr(['scripts/checks/extract-installer-pins.mts'])).level,'principal');
  assert.deepEqual(reviewLevel(nc,null),{level:'senior',reason:'default; the PR\'s files could not be read'});
});

test('a project choice overrides Auto, and other projects default to Senior', () => {
  assert.deepEqual(reviewLevel(nc,pr(['package.json']),'senior'),{level:'senior',reason:'set for this project'});
  assert.equal(reviewLevel(nc,pr(['README.md']),'principal').level,'principal');
  assert.deepEqual(reviewLevel('apache/airflow',pr(['.github/workflows/ci.yml'])),{level:'senior',reason:'default'});
});

test('the review prompt names each PR\'s level and only the depth rules in use', () => {
  const levels={'https://github.com/NVIDIA/NemoClaw/pull/7':{level:'principal',reason:'changes CI or workflows'}};
  const text=reviewLevelText(levels);
  assert.match(text,/#7 Principal Engineer \(changes CI or workflows\)/);
  assert.match(text,/same approval rule/);
  assert.doesNotMatch(text,/Sr\. Software Engineer: read/);
  assert.equal(reviewLevelText(null),'');
  const spec={reviewTask:'review',scope:[{repo:nc}],prs:[{url:'https://github.com/NVIDIA/NemoClaw/pull/7'}]};
  assert.match(commandPrompt(spec,'/p',{reviewLevels:levels}),/Review level per PR: #7 Principal Engineer/);
});
