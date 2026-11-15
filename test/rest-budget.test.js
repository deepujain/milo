import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pollSignature} from '../lib/goal.js';

test('a Goal poll re-reads workflow runs only when a check, the head or the review decision moved', ()=>{
  const pr={headRefOid:'a',reviewDecision:'REVIEW_REQUIRED',mergeable:'MERGEABLE',statusCheckRollup:[{name:'unit',status:'IN_PROGRESS',conclusion:''},{context:'lint',state:'SUCCESS'}]};
  const same={...pr,statusCheckRollup:[...pr.statusCheckRollup].reverse()};
  assert.equal(pollSignature(pr),pollSignature(same),'order does not matter');
  assert.notEqual(pollSignature(pr),pollSignature({...pr,statusCheckRollup:[{name:'unit',status:'COMPLETED',conclusion:'SUCCESS'},pr.statusCheckRollup[1]]}));
  assert.notEqual(pollSignature(pr),pollSignature({...pr,headRefOid:'b'}));
});

test('the page leaves the REST hour to agents: chips read no push history and nothing refreshes on a timer', ()=>{
  const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
  assert.match(app,/const pageReads=\(\)=>\{const b=state\.rateLimit\?\.buckets\?\.find\(x=>x\.id==='core'\);return !b\|\|b\.remaining>=b\.limit\/2;\};/);
  assert.doesNotMatch(app,/function roundBox\(pr\)\{[^\n]*\n[^\n]*lapsFor\(pr\)/,'a status chip does not pull the push history');
  assert.doesNotMatch(app,/c\.at>300000/,'no five-minute re-read of the timeline or findings');
});

test('a before and after test or evidence run that needs full access runs on Codex while Cursor keeps Run Everything off', ()=>{
  const server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
  assert.match(server,/const hostRun=spec=>Boolean\(\(spec\.testing\|\|spec\.evidence\)&&spec\.fullAccess&&store\.state\.settings\.cursorWriteBlocked\);/);
  assert.match(server,/runAgent\(data\.agent\|\|\(hostRun\(spec\)\?'codex':undefined\)\)/);
});

test('a PR chip marks a saved test and its hover menu opens the result or the PR on GitHub', ()=>{
  const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
  assert.match(app,/\$\{pickTest\(e\.pr\)\}<\/button>\$\{pickMenu\(e\.pr\)\}<\/span>`;\}/);
  assert.match(app,/class="jl-test done" title="Test result saved:/);
  assert.match(app,/data-do="openTesting" data-id="\$\{esc\(pr\.id\)\}">\$\{icon\('camera'\)\}View test result<\/button>/);
  assert.match(app,/href="\$\{esc\(pr\.url\)\}" target="_blank" rel="noopener noreferrer">\$\{icon\('github'\)\}Open on GitHub<\/a>/);
});

test('a before and after test runs the product with the environment its CI E2E sets, notice acceptance included', ()=>{
  const src=readFileSync(new URL('../lib/commands.js',import.meta.url),'utf8');
  assert.match(src,/run it with the environment its own CI E2E jobs set: a non-interactive flag or a notice acceptance those jobs pass/);
});
