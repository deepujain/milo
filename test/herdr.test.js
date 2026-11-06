import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtempSync,readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {herdrEnabled,herdrTitle,herdrName,followArgv,doneMarker,herdrOpen} from '../lib/herdr.js';

test('Herdr stays off under the test runner and when turned off, and on otherwise', async ()=>{
  assert.equal(herdrEnabled({}),true);
  assert.equal(herdrEnabled({WARPSPEED_HERDR:'off'}),false);
  assert.equal(herdrEnabled({NODE_TEST_CONTEXT:'child-v8'}),false);
  assert.equal(await herdrOpen({run:{id:'x'},pr:null,dataDir:tmpdir(),folder:tmpdir()}),null,'no tab opens from a test');
});

test('a run tab is named after its PR and work, and its terminal name fits Herdr', ()=>{
  const run={id:'68c85967-a418-4ffc',intent:'repair'};
  assert.equal(herdrTitle(run,{repo:'NVIDIA/NemoClaw',number:14253}),'NemoClaw #14253 · repair');
  assert.equal(herdrTitle({id:'abcdef123456',command:'status'},null),'status · abcdef12');
  assert.match(herdrName(run,{number:14253}),/^[a-z0-9_-]{1,32}$/);
});

test('the tab follows the run log and ends at a shell once the run is done', async ()=>{
  const dir=mkdtempSync(join(tmpdir(),'herdr-')),run={id:'r1'};mkdirSync(join(dir,'logs'));
  const [node,script,log,done]=followArgv(dir,run);assert.equal(done,doneMarker(dir,run.id));
  writeFileSync(log,'[t] prompt\nhello\n\n');
  const child=spawn(node,[script,log,done]);let out='';child.stdout.on('data',d=>out+=d);
  await new Promise(r=>setTimeout(r,700));writeFileSync(log,readFileSync(log,'utf8')+'[t] message\nworld\n\n');writeFileSync(done,'completed\n');
  const code=await new Promise(r=>child.on('exit',r));
  assert.equal(code,0);assert.match(out,/hello[\s\S]*world[\s\S]*Run completed\. This tab is now a shell/);
});

test('every agent run opens its Herdr tab after the first prompt and marks it done when it ends', ()=>{
  const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
  assert.match(server,/appendRunLog\(dataDir,run\.id,'prompt',prompt\);\n   \{const one=[^\n]*\n    void herdrOpen\(/);
  assert.match(server,/void archive\(run\);void herdrDone\(dataDir,run\);/);
});
