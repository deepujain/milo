import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {INTRO,PAGE_SCRIPTS,scriptFor,scriptWords} from '../public/page-scripts.js';
import {cleanLine} from '../lib/cat-speech.js';

const read=p=>readFileSync(new URL(`../${p}`,import.meta.url),'utf8');
const APP=read('public/app.js'),SERVER=read('server.js'),RECORD=read('public/page-record.js');

test('every script line is read whole by the voice and names a heading its page renders',()=>{
  for(const [page,script] of Object.entries(PAGE_SCRIPTS)){
    assert.ok(script.title&&script.steps.length,`${page} has a title and steps`);
    assert.match(APP,new RegExp(`case '${page}':`),`${page} is a page`);
    for(const s of script.steps){
      assert.equal(cleanLine(s.say),s.say,`"${s.say.slice(0,40)}…" fits the voice's 240 characters`);
      assert.doesNotMatch(s.say,/\u2014/,'no em dash');
      const shown=[`<h3>${s.heading}</h3>`,`title:'${s.heading}'`,`pageHeader('${s.heading}'`].some(x=>APP.includes(x));
      assert.ok(shown,`${page} renders the heading ${s.heading}`);
    }
  }
});

test('every page opens with the same two lines about Warp Speed, then one line introducing the page',()=>{
  assert.equal(INTRO.length,2);
  for(const s of INTRO){assert.equal(cleanLine(s.say),s.say);assert.ok(APP.includes(`class="${s.target.slice(1)}"`),`${s.target} is on every page`);}
  for(const page of Object.keys(PAGE_SCRIPTS)){
    const steps=scriptFor(page).steps;
    assert.deepEqual(steps.slice(0,2),INTRO,`${page} opens with the Warp Speed intro`);
    assert.ok(APP.includes(`pageHeader('${steps[2].heading}'`),`${page}'s third line is about the page, at its title`);
    assert.ok(PAGE_SCRIPTS[page].steps.every(s=>s.heading),'page steps name headings; only the intro uses a selector');
  }
});

test('the Performance narration takes about two minutes and leaves the costs as it found them',()=>{
  const f=scriptFor('factory'),words=scriptWords(f);
  assert.ok(words>=240&&words<=290,`${words} words read in about two minutes`);
  assert.equal(f.steps[2].heading,'Performance');assert.equal(f.steps.at(-1).heading,'Performance','it starts and ends at the top');
  const press=f.steps.filter(s=>s.press);
  assert.deepEqual(press.map(s=>s.heading),['Spend'],'only Show costs is pressed');
  assert.match(APP,/data-do="factoryCosts" aria-pressed="\$\{money\}"/,'the pressed control carries aria-pressed');
  assert.match(RECORD,/run\.pressed\.reverse\(\)\)document\.querySelector\(sel\)\?\.click\(\)/,'pressed controls are pressed back');
  assert.equal(scriptFor('nowhere'),null);
});

test('the page is called Performance, keeps its factory URL, and shows the settings as rows, not JSON',()=>{
  assert.match(APP,/\['factory','gauge','Performance'\]/);
  assert.match(APP,/pageHeader\('Performance',`How well Warp Speed carries PRs to ready for review/);
  assert.match(APP,/<h3>Settings<\/h3>/);
  assert.doesNotMatch(APP,/JSON\.stringify\(cfg\.config/,'no raw settings dump');
  for(const row of ['Round cap','Effort by round','Prices','Compute','Scorers','Self-improvement','Benchmark'])assert.ok(APP.includes(`['${row}',`),`a ${row} row`);
  assert.match(SERVER,/scorerNames:Object\.fromEntries\(Object\.entries\(SCORERS\)/,'scorers are named, not shown as ids');
});

test('the Record style shows the button, records the tab with the voice mixed in, and the server serves it',()=>{
  assert.match(APP,/createPageRecord\(\{getPage:\(\)=>ui\.page,active:\(\)=>pageStyle\(\)==='record'/);
  assert.match(APP,/styleMenu\.mounted\(\);pageRecord\.paint\(\);/,'every render repaints the button');
  assert.match(RECORD,/src\.connect\(run\.out\);src\.connect\(run\.ctx\.destination\)/,'the voice is in the file and heard aloud');
  assert.match(RECORD,/audio:run\.out\.stream/);
  assert.match(RECORD,/fetch\('\/api\/cat\/say'/,'lines are spoken by the local voice');
  assert.match(read('public/styles.css'),/\.is-page-recording \.page-record\{display:none\}/,'the button stays out of the video');
  for(const f of ['page-record.js','page-scripts.js'])assert.ok(SERVER.includes(`'/${f}':'${f}'`),`${f} is served`);
});
