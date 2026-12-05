import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
const source=/const OB_STATIONS=[\s\S]*?\nfunction onboardingStations\(run\)\{[\s\S]*?\n\}/.exec(app)[0];
const onboardingStations=Function('icon','esc','stripStage',`${source};return onboardingStations;`)(name=>`[${name}]`,s=>String(s),s=>String(s).replace(/\[STARFIGHTER_STAGE:[a-z-]+\]\s*/g,''));
const states=html=>[...html.matchAll(/class="jl-station ob-st ([a-z-]*)"/g)].map(m=>m[1]);

test('adding a project shows its stages as stations, the current one live with what the agent says', ()=>{
  const run={status:'running',progress:[{stage:'prepare',text:'Checkout ready'},{stage:'review',text:'[STARFIGHTER_STAGE:review] Reading CONTRIBUTING.md and the CI workflows.'}]};
  const st=onboardingStations(run);
  assert.deepEqual(states(st.html),['done','active','','','']);
  assert.match(st.html,/Reading CONTRIBUTING\.md and the CI workflows\./);
  assert.doesNotMatch(st.html,/STARFIGHTER_STAGE/);
  assert.equal(st.pct,30);
});

test('a finished add fills the bar and marks a skipped skills step as not needed; a failed one stops red where it failed', ()=>{
  const done=onboardingStations({status:'completed',progress:[{stage:'prepare'},{stage:'review'},{stage:'checks'},{stage:'result'}]});
  assert.equal(done.pct,100);
  assert.deepEqual(states(done.html),['done','done','done','done','done']);
  assert.match(done.html,/Write skills<\/strong><small>Not needed/);
  assert.match(done.html,/Checkout<\/strong><\/span>/,'a green station needs no "Done"');
  assert.doesNotMatch(done.html,/>Done</);
  const failed=onboardingStations({status:'failed',error:'GitHub access was denied.',progress:[{stage:'prepare'},{stage:'review'}]});
  assert.equal(failed.failed,true);
  assert.deepEqual(states(failed.html),['done','ahead-fail','','','']);
  assert.match(failed.html,/GitHub access was denied\./);
});

test('while a project is being added the form steps aside, the log hides until asked for and follows its end', ()=>{
  assert.match(app,/const busy=run\?\.status==='running',st=run\?onboardingStations\(run\):null;/);
  assert.match(app,/\$\{busy\?'':`<div class="onboarding-form">/,'no second URL box while one runs');
  assert.match(app,/\$\{ui\.onboardingLog\?`<pre class="log" data-follow=/,'the agent log shows only on request');
  assert.match(app,/function followLogs\(root,was=new Map\(\)\)\{for\(const p of root\.querySelectorAll\('pre\[data-follow\]'\)\)\{const at=was\.get\(p\.dataset\.follow\);p\.scrollTop=at==null\?p\.scrollHeight:at;\}\}/);
  assert.match(app,/p\.scrollHeight-p\.scrollTop-p\.clientHeight<24\?null:p\.scrollTop/,'a log scrolled back keeps its place');
  assert.match(app,/Adding \$\{esc\(runScopeName\(r\)\)\}…<\/button>/,'the dashboard button says a project is being added');
});
