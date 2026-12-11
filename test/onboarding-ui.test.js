// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
const source=/const OB_STATIONS=[\s\S]*?\nfunction onboardingStations\(run\)\{[\s\S]*?\n\}/.exec(app)[0];
const onboardingStations=Function('icon','esc','stripStage',`${source};return onboardingStations;`)(name=>`[${name}]`,s=>String(s),s=>String(s).replace(/\[WARPSPEED_STAGE:[a-z-]+\]\s*/g,''));
const states=html=>[...html.matchAll(/class="jl-station ob-st ([a-z-]*)"/g)].map(m=>m[1]);

test('adding a project shows its stages as stations, the current one live with what the agent says', ()=>{
  const run={status:'running',progress:[{stage:'prepare',text:'Checkout ready'},{stage:'review',text:'[WARPSPEED_STAGE:review] Reading CONTRIBUTING.md and the CI workflows.'}]};
  const st=onboardingStations(run);
  assert.deepEqual(states(st.html),['done','active','','','']);
  assert.match(st.html,/Reading CONTRIBUTING\.md and the CI workflows\./);
  assert.doesNotMatch(st.html,/WARPSPEED_STAGE/);
  assert.equal(st.pct,30);
});

test('a finished add fills the bar and marks a skipped skills step as not needed; a failed one stops red where it failed', ()=>{
  const done=onboardingStations({status:'completed',progress:[{stage:'prepare'},{stage:'review'},{stage:'checks'},{stage:'result'}]});
  assert.equal(done.pct,100);
  assert.deepEqual(states(done.html),['done','done','done','done','done']);
  assert.match(done.html,/Write skills<\/strong><small>Not needed/);
  assert.match(done.html,/Checkout<\/strong><\/span>/,'a green station needs no "Done"');
  assert.doesNotMatch(done.html,/>Done</);
  const failed=onboardingStations({status:'failed',error:'GitHub access was denied.',progress:[{stage:'prepare'},{stage:'review'},{stage:'result',text:'GitHub access was denied.'},{stage:'result',text:'Cleanup: removed 1 folder'}]});
  assert.equal(failed.failed,true);
  assert.deepEqual(states(failed.html),['done','ahead-fail','','',''],'the failure and cleanup lines do not carry the stations to the end');
  assert.doesNotMatch(failed.html,/Not needed/,'stations a failed add never reached are not called skipped');
  assert.equal(failed.html.match(/GitHub access was denied\./g).length,1,'the reason shows once, under the stations');
  assert.match(failed.html,/<\/ol><p class="error-text ob-error">GitHub access was denied\.<\/p>/);
});

test('the dialog shows one thing: the add running or started here, else the form; earlier adds and the agent log stay on Activity', ()=>{
  const dialog=app.slice(app.indexOf('function onboardingDialog('),app.indexOf('/* ───────────────────────── Workspace'));
  assert.match(dialog,/const run=runs\.find\(r=>r\.status==='running'\)\|\|runs\.find\(r=>r\.id===ui\.onboardingRunId\);\n if\(run\)\{/);
  assert.equal(dialog.match(/<div class="onboarding-form">/g).length,1);
  assert.ok(dialog.indexOf('<div class="onboarding-form">')>dialog.indexOf('</section>`;\n }'),'the form renders only when no add is shown');
  assert.doesNotMatch(app,/onboarding-history|onboardingRun:/,'no picker of earlier adds');
  assert.match(dialog,/data-do="onboardingAnother"/);
  assert.match(dialog,/data-do="onboardingRetry" data-url=/,'a failed add can be tried again in place');
  assert.match(app,/'onboarding-form':form=>submitForm\(form,\(\)=>startOnboarding\(ui\.onboardingRepository\)\)/);
  assert.doesNotMatch(app,/onboardingLog|Show agent log'/,'no agent log toggle in the dialog');
  assert.match(app,/function followLogs\(root,was=new Map\(\)\)\{for\(const p of root\.querySelectorAll\('pre\[data-follow\]'\)\)\{const at=was\.get\(p\.dataset\.follow\);p\.scrollTop=at==null\?p\.scrollHeight:at;\}\}/);
  assert.match(app,/p\.scrollHeight-p\.scrollTop-p\.clientHeight<24\?null:p\.scrollTop/,'a log scrolled back keeps its place');
  assert.match(app,/Adding \$\{esc\(runScopeName\(r\)\)\}…<\/button>/,'the dashboard button says a project is being added');
});
