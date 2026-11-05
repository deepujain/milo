import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {restoreOf} from 'orbit/record';
import {INTRO,PAGE_SCRIPTS,scriptFor,scriptWords,overviewScript,navTo} from '../public/page-scripts.js';
import {RECORD_CHOICES,recordMenuMarkup} from '../public/record-menu.js';
import {cleanLine} from '../lib/cat-speech.js';

const read=p=>readFileSync(new URL(`../${p}`,import.meta.url),'utf8');
const APP=read('public/app.js'),SERVER=read('server.js');
const PAGES=JSON.parse(APP.match(/const PAGES=(\[[^\]]*\]);/)[1].replace(/'/g,'"'));
// A heading the app renders, or a selector whose classes the app's markup carries.
const rendered=s=>s.heading?[`<h3>${s.heading}</h3>`,`title:'${s.heading}'`,`pageHeader('${s.heading}'`,`label:'${s.heading}'`].some(x=>APP.includes(x))
 :(s.target.match(/\.[\w-]+/g)||[]).every(c=>APP.includes(c.slice(1)));

test('every page has a script, and every line is read whole by the voice and names a part its page renders',()=>{
  assert.deepEqual(Object.keys(PAGE_SCRIPTS).sort(),[...PAGES,'journey'].sort(),'Record narrates every page, and the Workspace\'s PR Journey tab');
  for(const [page,script] of Object.entries(PAGE_SCRIPTS)){
    assert.ok(script.title&&script.steps.length,`${page} has a title and steps`);
    for(const s of script.steps){
      assert.equal(cleanLine(s.say),s.say,`"${s.say.slice(0,40)}…" fits the voice's 240 characters`);
      assert.doesNotMatch(s.say,/\u2014/,'no em dash');
      assert.ok(rendered(s),`${page} renders ${s.heading||s.target}`);
    }
    const words=scriptWords(scriptFor(page));
    assert.ok(words>=80&&words<=290,`${page}: ${words} words, under about two minutes`);
  }
});

test('every page opens with the same two lines about Warp Speed, then one line introducing the page',()=>{
  assert.equal(INTRO.length,2);
  for(const s of INTRO){assert.equal(cleanLine(s.say),s.say);assert.ok(APP.includes(`class="${s.target.slice(1)}"`),`${s.target} is on every page`);}
  for(const page of Object.keys(PAGE_SCRIPTS)){
    const steps=scriptFor(page).steps;
    assert.deepEqual(steps.slice(0,2),INTRO,`${page} opens with the Warp Speed intro`);
    const top=steps[2];
    assert.ok(top.heading?APP.includes(`pageHeader('${top.heading}'`):['.hero','.ws-header','#journey-live .jl-picker'].includes(top.target),`${page}'s third line is about the page, at its top`);
    assert.equal(steps.at(-1).heading||steps.at(-1).target,top.heading||top.target,`${page} ends where it started`);
  }
});

test('the Performance narration takes about two minutes and leaves the costs as it found them',()=>{
  const f=scriptFor('factory'),words=scriptWords(f);
  assert.ok(words>=240&&words<=290,`${words} words read in about two minutes`);
  assert.equal(f.steps[2].heading,'Performance');assert.equal(f.steps.at(-1).heading,'Performance','it starts and ends at the top');
  const press=f.steps.filter(s=>s.press);
  assert.deepEqual(press.map(s=>s.heading),['Spend'],'only Show costs is pressed');
  for(const [page,script] of Object.entries(PAGE_SCRIPTS))if(!['factory','journey'].includes(page))assert.ok(script.steps.every(s=>!s.press),`${page} presses nothing`);
  assert.match(APP,/data-do="factoryCosts" aria-pressed="\$\{money\}"/,'the pressed control carries aria-pressed');
  assert.equal(restoreOf(press[0]),'[data-do="factoryCosts"][aria-pressed="true"]','Record presses Hide costs back');
  assert.equal(scriptFor('nowhere'),null);
});

test('PR Journey films one landed PR with the fewest rounds, and plays its stations, timeline and failures as it speaks',()=>{
  const j=scriptFor('journey'),press=j.steps.filter(s=>s.press);
  assert.deepEqual(press.map(s=>s.press),['#journey-live .jl-station[data-station="0"]','#journey-live [data-do="tlPlay"]','#journey-live [data-do="frPlay"]'],'the orb from Issue, then the timeline, then the failures');
  assert.ok(press.every(s=>restoreOf(s)===null),'a replay is never pressed again to undo it');
  for(const [part,say] of [['.jl-stage',/stations/i],['.jl-tl',/Agent Timeline/],['.fr',/Failures by repair round/]])assert.ok(j.steps.some(s=>s.target.endsWith(part)&&say.test(s.say)),`it speaks about ${part}`);
  const stage=j.steps.filter(s=>s.target.endsWith('.jl-stage'));
  assert.equal(stage.length,4,'the stations get a line for each part of the path');
  assert.deepEqual(stage.map(s=>s.waitWhile||null),[null,null,null,'#journey-live .jl-stage.replaying'],'the last one holds until the orb reaches where the PR stands');
  assert.match(APP,/r\.querySelector\('\.jl-stage'\)\.classList\.remove\('replaying','diff-on'\)/,'the replay ends by dropping replaying');
  assert.match(APP,/data-do="jlStationGo" data-station="\$\{i\}"/,'Issue is station 0 and replays from there');
  assert.match(APP,/data-do="tlPlay" data-id="\$\{esc\(pr\.id\)\}" hidden aria-hidden="true" tabindex="-1">/,'the replay is only for Record, so it never shows beside Clock and Rounds');assert.match(APP,/ tlPlay:t=>jlTimelinePlay\(t\.dataset\.id\),/);
  assert.match(APP,/data-do="frPlay" data-id="\$\{esc\(pr\.id\)\}"/);
  const body=APP.slice(APP.indexOf('async function journeyRecordPick(){'),APP.indexOf('import(\'orbit/record\')'));
  assert.match(body,/sort\(\(a,b\)=>done\(b\)-done\(a\)\|\|rounds\(a\)-rounds\(b\)/,'landed first, then the fewest repair rounds');
  assert.match(body,/best\.find\(fails\)\|\|best\[0\]/,'one with failures to show, when there is one');
  assert.match(body,/document\.querySelector\('#journey-live \.jl-tl\[data-tl-id\]'\)/,'it waits for the timeline before filming');
});

test('the page is called Performance, keeps its factory URL, and shows the settings as rows, not JSON',()=>{
  assert.match(APP,/\['factory','gauge','Performance'\]/);
  assert.match(APP,/pageHeader\('Performance',`How well Warp Speed carries PRs to ready for review/);
  assert.match(APP,/<h3>Settings<\/h3>/);
  assert.doesNotMatch(APP,/JSON\.stringify\(cfg\.config/,'no raw settings dump');
  for(const row of ['Round cap','Effort by round','Prices','Compute','Scorers','Self-improvement','Benchmark'])assert.ok(APP.includes(`['${row}',`),`a ${row} row`);
  assert.match(SERVER,/scorerNames:Object\.fromEntries\(Object\.entries\(SCORERS\)/,'scorers are named, not shown as ids');
});

test('the overview walks every page once, then goes back to the page it started on',()=>{
  const o=overviewScript('prs'),press=o.steps.filter(s=>s.press);
  assert.equal(o.title,'Warp Speed overview');
  assert.deepEqual(press.map(s=>s.press),PAGES.map(navTo),'every page, in the order of the menu');
  for(const id of PAGES)assert.ok(APP.includes(`data-do="nav" data-page="${id}"`)||APP.includes(`data-do="nav" data-page="\${id}"`),`${id} has a nav button`);
  assert.equal(restoreOf(press[0]),navTo('prs'),'the first press is undone by going back');
  assert.ok(press.slice(1).every(s=>restoreOf(s)===null),'the others are left as they are');
  for(const s of o.steps){assert.equal(cleanLine(s.say),s.say);assert.ok(rendered(s),`the overview finds ${s.heading||s.target}`);}
  const words=scriptWords({steps:[...INTRO,...o.steps]});
  assert.ok(words>=200&&words<=330,`${words} words, about two and a half minutes`);
});

test('Record is a button beside T that asks what to film: this page or the whole product, in any style',()=>{
  assert.match(APP,/import\('orbit\/record'\)\.then\(\(\{startRecord\}\)=>\{pageRecord=startRecord\(\{script:recordScript,intro:INTRO,button:false,/);
  assert.match(APP,/const recordScript=\(\)=>recordWhat==='overview'\?overviewScript\(ui\.page\):PAGE_SCRIPTS\[journeyTab\(\)\?'journey':ui\.page\]\|\|null;/);
  assert.match(APP,/onPick:async what=>\{if\(what==='page'&&journeyTab\(\)\)await journeyRecordPick\(\);recordWhat=what;pageRecord\?\.start\(\);recordWhat='page';\}/,'the overview is chosen for one start only');
  assert.doesNotMatch(APP,/pageStyle\(\)==='record'/,'no style turns it on');
  assert.doesNotMatch(APP,/recordHome|home-record|homeFit/,'the Projects page has no Record of its own');
  assert.match(APP,/\$\{recordButton\(\)\}\s*<button type="button" class="icon-button style-toggle"/,'the button sits beside T');
  assert.match(APP,/id="page-record" data-do="pageRecord" data-record-hide data-shot-hide aria-haspopup="menu" aria-controls="record-menu"/,'it opens a menu and stays out of the video');
  assert.match(APP,/pageRecord:\(\)=>filming\.busy\|\|filming\.recording\?pageRecord\?\.stop\(\):recordMenu\.toggle\(\),/,'while filming it stops');
  assert.deepEqual(RECORD_CHOICES.map(([id])=>id),['page','overview']);
  assert.equal((recordMenuMarkup().match(/role="menuitem"/g)||[]).length,2);
  assert.ok(SERVER.includes("'/record-menu.js':'record-menu.js'"));
  assert.match(read('public/styles.css'),/\.top-actions>\.live-pill\{flex:0 1 auto;min-width:0\}/,'the header fits the window: the running pill gives way first');
  assert.match(APP,/\}\)\.catch\(\(\)=>\{\}\);/,'a checkout without npm install still opens');
  assert.match(APP,/fetch\('\/api\/cat\/say'/,'lines are spoken by the local voice');
  assert.match(APP,/styleMenu\.mounted\(\);recordMenu\.mounted\(\);pageRecord\?\.refresh\(\);/,'every render refreshes the button');
  const pkg=JSON.parse(read('package.json'));
  assert.match(pkg.dependencies.orbit,/^github:deepujain\/orbit#[0-9a-f]{40}$/,'pinned to a commit of the orbit repository');
  assert.match(read('package-lock.json'),/"resolved": "git\+https:\/\/github\.com\/deepujain\/orbit\.git#/,'fetched over HTTPS, so no SSH key is needed');
  assert.ok(SERVER.includes(String.raw`const skin=/^\/orbit\/((?:src|themes)(?:\/[\w-]+)+\.(?:js|css|m4a))$/`),'only its scripts, styles and sounds are served, and no path can climb out');
  assert.match(read('public/index.html'),/<link rel="stylesheet" href="\/orbit\/themes\/record\.css">/);
  assert.match(read('public/styles.css'),/--orbit-record-accent:var\(--accent\)/,'in Warp Speed colours');
  assert.ok(SERVER.includes("'/page-scripts.js':'page-scripts.js'"));
});

test('Performance charts build in on every view: when shown, again after leaving the screen, and when a recording starts',()=>{
  const mount=APP.slice(APP.indexOf('function factoryMount(){'),APP.indexOf('function tween(){'));
  assert.match(mount,/intersectionRatio>=\.15&&x\.target\.classList\.contains\('fx-wait'\)\)show\(x\.target\)/,'a waiting part plays once it is partly on screen');
  assert.match(mount,/!x\.isIntersecting&&!x\.target\.classList\.contains\('fx-wait'\)\)hide\(x\.target\)/,'a part off the screen waits to play again');
  assert.match(mount,/if\(!all\.length\)\{fxPlay\.key='';return;\}/,'leaving the page starts it fresh next time');
  assert.match(mount,/attributeFilter:\['data-orbit-recording'\]/,'a recording replays what is on screen');
  assert.doesNotMatch(mount,/unobserve/,'no part stops watching after its first play');
  assert.match(APP,/const k=still\|\|!box\.dataset\.at\?1:/,'a part waiting off screen keeps its real numbers, never zeros');
});
