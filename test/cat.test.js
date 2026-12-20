// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

// Milo's cat is orbit's Whiskers (its engine is tested in orbit); these check what Milo gives it and
// where Milo's pages meet it: its scenes, jokes and game, the voice server, and the Projects page recording.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync,mkdtempSync,mkdirSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {EventEmitter} from 'node:events';
import {STATION_LINES,REVIEW_JOKES,catLine} from '../public/orbit/src/whiskers/index.js';
import {TOY_SVG} from '../public/orbit/src/whiskers/cat-physics.js';
import {catSpeech,cleanLine} from '../lib/cat-speech.js';
import {homeScene,factoryScene,missionScene,CAT_OPTIONS,JOKES} from '../public/cat-scenes.js';

test('it talks as the PR\'s author on the PR journey and as the reviewer on the PR Review Journey',()=>{
  assert.ok(REVIEW_JOKES.includes(catLine({work:'review',r:()=>0})),'a reviewer\'s joke');
  assert.ok(JOKES.includes(catLine({r:()=>0,jokes:JOKES})),'an author\'s joke');
  assert.equal(catLine({work:'review',station:'Code review',r:()=>.5}),'Reading every changed file and who calls it.');
  assert.equal(catLine({station:'CI',r:()=>.5}),'CI is running my checks.');
  assert.match(catLine({work:'review',status:{phase:'Reading the diff'},r:()=>.5}),/^Reading the diff\. (I am reviewing carefully|Nothing gets past these whiskers)\.$/);
  const rj=['Requested','Checkout','PR gates','Code review','Reproduce & verify','Agent Decision','Human in Loop','Outcome'];
  assert.deepEqual(Object.keys(STATION_LINES.review),rj,'a line for every review station');
  const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
  assert.match(app,/line:id=>\{if\(String\(id\)\.startsWith\('rj:'\)\)\{const u=rjEntry\(id\.slice\(3\)\)\?\.url,r=u&&state\.runs\.find\(r=>r\.status==='running'&&r\.kind==='review'/,'the reviewer says how the running review is going');
  for(const name of rj)assert.ok(app.includes(`'${name}'`),`${name} is a review station`);
  for(const name of Object.keys(STATION_LINES.author))assert.ok(app.includes(`'${name}'`),`${name} is a PR journey station`);
  for(const j of [...JOKES,...REVIEW_JOKES,...Object.values(STATION_LINES.author),...Object.values(STATION_LINES.review)])assert.doesNotMatch(j,/\u2014/,'no em dash');
});

test('a refresh keeps the ticket in the group box, and lines from each station still running merge into it', () => {
  const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
  assert.match(app,/lane\.par=par\?\{num:f\.num,rows:rows\?\.innerHTML\|\|'',busy:runs,x:px\}:null;/);
  assert.match(app,/const runs=par\?parShown\(\)\.filter\(busy\):\[\]/,'only stations still running get a line');
  assert.match(app,/if\(xs\.length===1\)\{path\.setAttribute\('d',`M\$\{xt\} \$\{top\}V\$\{tip\}`\);return;\}/,'one running: one straight line');
  assert.match(app,/xs\.map\(x=>`M\$\{xt\} \$\{ym\}C/,'two running: two branches from one stem');
  assert.match(app,/<svg class="jl-sky jl-forks"/);assert.match(readFileSync(new URL('../public/styles.css',import.meta.url),'utf8'),/\.jl-stage\.forked \.jl-pin\{opacity:0\}/);
  assert.match(app,/parNow=isLive&&entry&&!replayingNow&&jlRoots\.get\('guide'\)\?\.par\?\.num===entry\.frame\.num/);
  assert.match(app,/\$\{parNow\?`in-par \$\{jlRoots\.get\('guide'\)\.par\.busy\.length\?'forked':''\}`:''\}/);assert.match(app,/<span class="jl-parrows">\$\{jlRoots\.get\('guide'\)\?\.par\?\.rows\|\|''\}<\/span>/);
});

const pose=(css={},part={})=>{const cs=o=>({getPropertyValue:k=>o[k]??'',opacity:o.opacity??'0'});
  return poseUniforms({vis:1,root:{},parts:{cs:e=>e==='root'||!e.k?cs(css):cs(part[e.k]||{}),el:k=>({k}),blink:()=>1}}).v;};

test('its lines are read by the local neural voice, one worker kept loaded, each line cached', async () => {
  const dir=mkdtempSync(join(tmpdir(),'cat-voice-')),cache=join(dir,'cache');mkdirSync(join(dir,'venv/bin'),{recursive:true});
  for(const f of ['venv/bin/python','kokoro-v1.0.onnx','voices-v1.0.bin'])writeFileSync(join(dir,f),'');
  let spawned=0;const run=()=>{spawned++;const p=new EventEmitter();p.stdout=new EventEmitter();p.stdin={on(){},write(line){const q=JSON.parse(line);writeFileSync(q.out,`RIFF ${q.voice} ${q.text}`);setImmediate(()=>p.stdout.emit('data',`${JSON.stringify({id:q.id})}\n`));}};p.kill=()=>{};return p;};
  const v=catSpeech({dir,cache,run});
  assert.equal(String(await v.speak('  Hello\nthere ')),'RIFF af_bella Hello there');assert.equal(String(await v.speak('Hello there')),'RIFF af_bella Hello there');
  assert.equal(spawned,1);assert.equal(await v.speak(''),null);
  assert.equal(await catSpeech({dir:join(dir,'none'),cache,run}).speak('hi'),null,'without the Kokoro TTS model the page uses the browser voice');
  assert.equal(cleanLine('a'.repeat(400)).length,240);
  const server=readFileSync(new URL('../server.js',import.meta.url),'utf8'),voice=readFileSync(new URL('../public/orbit/src/whiskers/cat-voice.js',import.meta.url),'utf8');
  assert.match(server,/url\.pathname==='\/api\/cat\/say' && req\.method==='POST'/);assert.match(server,/'Content-Type':'audio\/wav'/);
  assert.match(voice,/\/\^audio\\\/\/\.test/,'only audio is played');assert.match(voice,/samantha/i);assert.doesNotMatch(voice,/u\.pitch=1\.6/);
});

test('no toy turns on its own: its rolling layer uses no class the page animates',()=>{
  const css=['public/styles.css','public/crayon.css','public/halloween.css','public/orbit/themes/crayon.css'].map(f=>readFileSync(new URL(`../${f}`,import.meta.url),'utf8')).join('\n');
  const animated=new Set([...css.matchAll(/(?:^|[}\s,])\.([\w-]+)\{[^}]*\banimation:/gm)].map(m=>m[1]));
  for(const [kind,svg] of Object.entries(TOY_SVG))for(const [,cls] of svg.matchAll(/class="([^"]+)"/g))for(const c of cls.split(/\s+/))
    assert.ok(!animated.has(c),`${kind} uses .${c}, which the page animates`);
});

test('the cat is orbit Whiskers, loaded directly, out in the Game style with Milo pages, jokes and game',()=>{
  const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8'),server=readFileSync(new URL('../server.js',import.meta.url),'utf8'),html=readFileSync(new URL('../public/index.html',import.meta.url),'utf8');
  assert.doesNotMatch(html,/importmap/);
  assert.match(html,/<link rel="stylesheet" href="\/orbit\/themes\/whiskers\.css"><link rel="stylesheet" href="\/orbit\/themes\/aura\.css"><link rel="stylesheet" href="\/orbit\/themes\/crayon\.css"><link rel="stylesheet" href="\/styles\.css">/,'orbit first, so Milo colours and its own cat tweaks win');
  assert.match(app,/Promise\.all\(\[import\('\.\/orbit\/src\/whiskers\/index\.js'\),import\('\.\/cat-game\.js'\)\.catch\(\(\)=>null\)\]\)\.then\(\(\[m,game\]\)=>m\.startWhiskers\(\{\.\.\.CAT_OPTIONS,game,reducedMotion,show:\(\)=>pageStyle\(\)==='game',music,/,'only the page style decides, its sounds are the page music, and a missing game still brings the cat out');
  assert.match(app,/import\('\.\/orbit\/src\/record\.js'\)\.then\(/);
  assert.match(server,/'\/cat-scenes\.js':'cat-scenes\.js'/);
  for(const gone of ['timeline-cat','cat-physics','cat-voice','cat-3d']){assert.ok(!existsSync(new URL(`../public/${gone}.js`,import.meta.url)),`${gone}.js comes from orbit`);assert.doesNotMatch(server,new RegExp(`'/${gone}\\.js'`));}
  assert.ok(!existsSync(new URL('../public/sounds/meow.m4a',import.meta.url)),'the meow is orbit\'s');
  assert.match(readFileSync(new URL('../public/cat-game.js',import.meta.url),'utf8'),/from '\.\/orbit\/src\/whiskers\/cat-physics\.js';/);
});

test('Milo sets its cat up as its own: its pages instead of the room, no pet name or hunger, its jokes and label, the game rules',()=>{
  assert.deepEqual(CAT_OPTIONS.scenes,[homeScene,factoryScene,missionScene]);
  assert.equal(CAT_OPTIONS.room,false);assert.equal(CAT_OPTIONS.pet,false);assert.equal(CAT_OPTIONS.aloud,true);assert.equal(CAT_OPTIONS.slide,true);assert.equal(CAT_OPTIONS.follow,true);
  assert.equal(CAT_OPTIONS.global,'miloCat');assert.equal(CAT_OPTIONS.storage,'milo.cat');assert.equal(CAT_OPTIONS.jokes,JOKES);
  assert.match(CAT_OPTIONS.label,/^A cat at work on the PR/);
  for(const j of JOKES)assert.doesNotMatch(j,/\u2014/);
  const cat=readFileSync(new URL('../public/orbit/src/whiskers/cat.js',import.meta.url),'utf8');
  assert.match(cat,/game=null,boss=\(\)=>null,scenes=\[\],room=true,pet=true,label='',jokes=JOKES,aloud=false,slide=false,follow=false\}=\{\}\)/,'the local Orbit code takes every option Milo passes');
});

// A page of boxes for the scenes, each element a rectangle on screen.
const rect=(l,t,w,h)=>({left:l,top:t,right:l+w,bottom:t+h,width:w,height:h});
const box=(r,extra={})=>({getBoundingClientRect:()=>r,...extra});
const ctx=(pages)=>({doc:{querySelector:q=>pages[q]||null},win:{innerHeight:900},chipY:()=>0,onScreen:v=>v.width>=220,CAT_W:44,CAT_H:40});

test('Whiskers enters Mission Control from the current Milo logo and lands above the panels',()=>{
  const shell='main.page-mission .mc-shell',logo='[data-brand] .brand-mark';
  assert.equal(missionScene(ctx({})),null);
  assert.equal(missionScene(ctx({[shell]:box(rect(0,0,0,0))})),null);
  for(const [left,width] of [[268,1120],[18,337]]){
    const pages={[shell]:box(rect(left,216,width,580))},context=ctx(pages),sc=missionScene(context);
    assert.equal(sc.view,pages[shell]);
    assert.deepEqual(sc.plats,[{key:'mission:rim',l:0,r:width,y:0}]);
    assert.equal(sc.left,context.CAT_W/2);
    assert.equal(sc.right,width-context.CAT_W/2);
    assert.equal(sc.portal(context.doc),undefined);
    for(const x of [26,12]){
      const mark=rect(x,16,30,30);
      pages[logo]=box(mark);
      assert.equal(sc.portal(context.doc),mark,'read the current header even after a redraw');
    }
  }
});

test('clicking the Milo logo can bring Whiskers home in Lanes or with an empty grid',()=>{
  for(const selector of ['.swim','.project-grid']){
    const grid=box(rect(100,300,620,360),{querySelectorAll:()=>[]});
    const host=box(rect(10,60,1200,800),{querySelector:q=>q===selector?grid:null});
    const mark=rect(26,16,30,30),context=ctx({'main.page-projects':host,'[data-brand] .brand-mark':box(mark)});
    const sc=homeScene(context);
    assert.equal(sc.portal(context.doc),mark);
    assert.deepEqual(sc.plats,[{key:'home:rim',l:90,r:710,y:240}]);
  }
});

test('on the Projects page every row of cards are its boxes, the toolbar and stat tiles its shelves, the ground under them, toys on the first row',()=>{
  const cards=[0,1,2,3].map(i=>box(rect(100+(i%2)*320,300+Math.floor(i/2)*200,300,160),{querySelector:()=>({dataset:{id:`p${i}`}})}));
  const grid=box(rect(100,300,620,360),{querySelectorAll:q=>q==='.project-card-wrap'?cards:[]});
  const host=box(rect(0,0,1200,1000),{querySelector:q=>q==='.project-grid'?grid:null,querySelectorAll:()=>[box(rect(100,200,120,32))]});
  const sc=homeScene(ctx({'main.page-projects':host}));
  assert.equal(sc.id,'home');assert.equal(sc.firstRow,true,'its toys lie on the first row');
  const picks=sc.plats.filter(p=>p.perch==='pick');assert.equal(picks.length,4);assert.ok(picks.every(p=>p.chip),'every card is a box it can shove');
  assert.deepEqual(picks.map(p=>p.key),['perch:home:p0','perch:home:p1','perch:home:p2','perch:home:p3'],'known by its project, so a redraw does not swap it for another');
  assert.ok(sc.plats.some(p=>p.key==='home:shelf:0'),'the toolbar is a shelf');
  const ground=sc.plats.find(p=>p.key==='home:ground');assert.equal(ground.y,666,'the ground is just under the last row');
  assert.equal(sc.floor,500+40,'it comes in on the lowest row in the window');
  assert.equal(homeScene(ctx({})),null,'no Projects page, no scene');
});

test('on the Tokenomics page the metric cards and panels are its ledges, and nothing there is shoved',()=>{
  const ledges=[box(rect(100,300,300,200)),box(rect(420,300,300,200)),box(rect(100,560,620,300))];
  const grid=box(rect(100,300,620,200));
  const host=box(rect(0,0,1200,1200),{querySelector:q=>q==='.fx-grid'?grid:null,querySelectorAll:q=>q.startsWith('.fx-grid>')?ledges:[]});
  const sc=factoryScene(ctx({'main.page-factory':host}));
  assert.equal(sc.id,'factory');assert.equal(sc.plats.length,3);assert.ok(sc.plats.every(p=>!p.chip&&!p.perch),'nothing on the Tokenomics page is shoved');
  assert.equal(factoryScene(ctx({})),null);
});

test('the timeline the cat climbs: the push lines and station links are drawn as ropes in Milo styles',()=>{
  const css=readFileSync(new URL('../public/styles.css',import.meta.url),'utf8');
  assert.match(css,/\.jl-rg-thru\{position:absolute;width:2\.5px;margin-left:-1\.25px;background:var\(--amethyst\);box-shadow:0 0 6px var\(--amethyst\)/);
  assert.match(css,/\.jl-tl-link::before\{[^}]*width:2\.5px;[^}]*background:var\(--amethyst\);box-shadow:0 0 6px var\(--amethyst\)\}/,'a push\'s links look like the stations\' line');
  assert.match(css,/:root\{--kc-font:var\(--font,Inter,system-ui,sans-serif\);--kc-ink:var\(--ink\);/,'the Whiskers colours are Milo\'s');
  assert.doesNotMatch(css,/\.tl-cat\{position:/,'the cat itself is styled by orbit');
});

test('the cat\'s controls on the timeline and journey: nap, its menu, the ticket ride and the lines it reads',()=>{
  const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8'),music=readFileSync(new URL('../public/music.js',import.meta.url),'utf8');
  assert.match(app,/catNap:\(\)=>\{window\.miloCat\?\.menuDo\?\.\('nap'\);journeyRerender\(\);\}/);
  assert.match(app,/catMenuDo:t=>\{window\.miloCat\?\.menuDo\?\.\(t\.dataset\.catDo\)/);
  assert.match(app,/read:id=>\{[^\n]*statusLine\(pr\)/,'the panel can still read the line the PR shows');
  assert.match(app,/\{phase:r\.phase,round:r\.goal\?\.round,max:r\.goal\?\.max\}/);
  assert.match(app,/home:id=>\{if\(String\(id\)\.startsWith\('rj:'\)\)return null;/,'no PR station to peek from on a review');
  assert.match(app,/read:id=>\{if\(String\(id\)\.startsWith\('rj:'\)\)\{const e=rjEntry\(id\.slice\(3\)\);/,'its line is the selected review');
  assert.match(app,/journeyApply\(true,\{from:s\}\);setTimeout\(\(\)=>window\.miloCat\?\.ride\?\.\(\),250\)/);
  assert.match(app,/<div data-card class="project-card-wrap/,'a project card is a card the cat knows');
  assert.match(music,/function ring\(name='bell',\{gain=1\}=\{\}\)\{/,'the bell ball rings on the page music');assert.match(music,/attach,debug,cue,ring,/);
});
