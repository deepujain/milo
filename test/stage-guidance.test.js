import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {stageGuidance} from '../lib/stage-guidance.js';

const setup=()=>{
 const texts=new Map([
  ['/p/SKILL.md','entry policy'],['/p/library/references/commands.md','command policy'],
  ['/p/library/skills/pr-review/SKILL.md','review policy'],
  ['/p/library/references/execution-guardrails.md','repair policy'],
  ['/p/library/references/contribution-quality.md','checks policy'],
  ['/p/library/projects/demo/SKILL.md','adapter policy'],['/repo/AGENTS.md','upstream policy'],
 ]);
 return {texts,options:{root:'/p',scope:[{adapter:'library/projects/demo/SKILL.md'}],dirs:['/repo'],read:async p=>{if(!texts.has(p))throw Object.assign(new Error('missing'),{code:'ENOENT'});return texts.get(p);}}};
};

test('a saved versioned manifest supplies only new stage guidance and changed policy',async()=>{
 const {texts,options}=setup();
 const first=await stageGuidance(options);
 assert.equal(first.manifest.version,1);
 assert.match(first.prompt,/review policy/);assert.doesNotMatch(first.prompt,/repair policy|checks policy/);
 // Simulate persistence across a server restart.
 const previous=JSON.parse(JSON.stringify(first.manifest));
 const same=await stageGuidance({...options,previous});
 assert.match(same.prompt,/No policy changed/);assert.doesNotMatch(same.prompt,/entry policy|adapter policy/);
 texts.set('/repo/AGENTS.md','changed upstream policy');
 const repair=await stageGuidance({...options,previous,stage:'repair'});
 assert.match(repair.prompt,/changed upstream policy/);assert.match(repair.prompt,/repair policy/);
 assert.doesNotMatch(repair.prompt,/entry policy|adapter policy|review policy|checks policy/);
 const checks=await stageGuidance({...options,previous:repair.manifest,stage:'checks'});
 assert.match(checks.prompt,/checks policy/);assert.doesNotMatch(checks.prompt,/repair policy/);
});

test('manifest versions invalidate old content; removed policy and read failures are explicit',async()=>{
 const {texts,options}=setup();
 const {manifest}=await stageGuidance(options);
 assert.match((await stageGuidance({...options,previous:{...manifest,version:0}})).prompt,/entry policy/);
 texts.delete('/repo/AGENTS.md');
 assert.match((await stageGuidance({...options,previous:manifest})).prompt,/Policy unavailable or removed: \/repo\/AGENTS.md/);
 await assert.rejects(stageGuidance({...options,read:async()=>{throw Object.assign(new Error('denied'),{code:'EACCES'});}}),/denied/);
});

test('server attaches refreshes to every actual turn, preserving both agent transports and saved state',()=>{
 const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
 const turn=server.slice(server.indexOf('   const turn=async(c,label)=>{'),server.indexOf('   const kept=waited?'));
 assert.match(turn,/await stageGuidance/);
 assert.match(turn,/c\.args\[c\.args\.length-1\]\+='\\n'\+guidance.prompt;else c.input\+='\\n'\+guidance.prompt/);
 assert.match(turn,/if\(code===0\)\{run.stageManifest=guidance.manifest;store.save\(\);\}/);
});
