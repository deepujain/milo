import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {restoreOf} from 'playskin/record';
import {INTRO,PAGE_SCRIPTS,scriptFor,scriptWords} from '../public/page-scripts.js';
import {cleanLine} from '../lib/cat-speech.js';

const read=p=>readFileSync(new URL(`../${p}`,import.meta.url),'utf8');
const APP=read('public/app.js'),SERVER=read('server.js');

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
  assert.equal(restoreOf(press[0]),'[data-do="factoryCosts"][aria-pressed="true"]','Record presses Hide costs back');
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

test('Record is a button beside T that films the page in any style, through playskin Record with the local voice',()=>{
  assert.match(APP,/import\('playskin\/record'\)\.then\(\(\{startRecord\}\)=>\{pageRecord=startRecord\(\{script:\(\)=>PAGE_SCRIPTS\[ui\.page\]\|\|null,intro:INTRO,button:false,/);
  assert.doesNotMatch(APP,/pageStyle\(\)==='record'/,'no style turns it on');
  assert.match(APP,/\$\{recordButton\(\)\}\s*<button type="button" class="icon-button style-toggle"/,'the button sits beside T');
  assert.match(APP,/data-do="pageRecord" data-record-hide data-shot-hide \$\{filming\.available\?'':'hidden'\}/,'it shows on pages with a narration and stays out of the video');
  assert.match(APP,/pageRecord:\(\)=>pageRecord\?\.start\(\),/);
  assert.match(APP,/\}\)\.catch\(\(\)=>\{\}\);/,'a checkout without npm install still opens');
  assert.match(APP,/fetch\('\/api\/cat\/say'/,'lines are spoken by the local voice');
  assert.match(APP,/styleMenu\.mounted\(\);pageRecord\?\.refresh\(\);/,'every render refreshes the button');
  const pkg=JSON.parse(read('package.json'));
  assert.match(pkg.dependencies.playskin,/^github:deepujain\/orbit#[0-9a-f]{40}$/,'pinned to a commit of the orbit repository');
  assert.match(read('package-lock.json'),/"resolved": "git\+https:\/\/github\.com\/deepujain\/orbit\.git#/,'fetched over HTTPS, so no SSH key is needed');
  assert.ok(SERVER.includes(String.raw`const skin=/^\/playskin\/((?:src|themes)(?:\/[\w-]+)+\.(?:js|css|m4a))$/`),'only its scripts, styles and sounds are served, and no path can climb out');
  assert.match(read('public/index.html'),/<link rel="stylesheet" href="\/playskin\/themes\/record\.css">/);
  assert.match(read('public/styles.css'),/--playskin-record-accent:var\(--accent\)/,'in Warp Speed colours');
  assert.ok(SERVER.includes("'/page-scripts.js':'page-scripts.js'"));
});

test('Performance charts build in on every view: when shown, again after leaving the screen, and when a recording starts',()=>{
  const mount=APP.slice(APP.indexOf('function factoryMount(){'),APP.indexOf('function tween(){'));
  assert.match(mount,/intersectionRatio>=\.15&&x\.target\.classList\.contains\('fx-wait'\)\)show\(x\.target\)/,'a waiting part plays once it is partly on screen');
  assert.match(mount,/!x\.isIntersecting&&!x\.target\.classList\.contains\('fx-wait'\)\)hide\(x\.target\)/,'a part off the screen waits to play again');
  assert.match(mount,/if\(!all\.length\)\{fxPlay\.key='';return;\}/,'leaving the page starts it fresh next time');
  assert.match(mount,/attributeFilter:\['data-playskin-recording'\]/,'a recording replays what is on screen');
  assert.doesNotMatch(mount,/unobserve/,'no part stops watching after its first play');
  assert.match(APP,/const k=still\|\|!box\.dataset\.at\?1:/,'a part waiting off screen keeps its real numbers, never zeros');
});
