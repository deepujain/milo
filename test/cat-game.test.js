import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {CAT_H,STEP} from '../public/cat-physics.js';
import {LIVES,PIT_W,FOOD,buildCourse,surfacesOf,placeFood,stepPlayer,player,collect,points,fellOut,cleared,safeSpot,nextStage,recordBest,camera} from '../public/cat-game.js';

// The Rounds view of a PR as the timeline draws it: station lanes about 28 px apart, a quiet stretch between rounds.
const segs=[{l:133,r:194,y:111,tone:'agent'},{l:229,r:246,y:111,tone:'agent'},{l:704,r:716,y:111},{l:1317,r:1575,y:111},{l:1606,r:1683,y:55,tone:'fail'},{l:1606,r:1829,y:83,tone:'pass'},{l:1908,r:1938,y:55}];
const course=()=>buildCourse(segs,{width:2400,height:302,inset:93});
const run=(c,p,input,secs)=>{const surf=surfacesOf(c);for(let t=0;t<secs;t+=STEP){stepPlayer(p,input,STEP,surf,{left:c.inset+28,right:c.width-28});input.pressed=false;}return p;};

test('the timeline becomes a course: bars to land on, ground along the bottom, and a pit where nothing ran for a long stretch', () => {
  const c=course();
  assert.equal(c.floorY,296);assert.equal(c.start.x,141,'it starts clear of the sticky lane labels');assert.equal(c.end,2372);
  assert.deepEqual(c.pits.map(p=>Math.round(p.r-p.l)),[PIT_W,PIT_W],'the two long quiet stretches each open one pit');
  assert.ok(c.pits.every(p=>p.l>246&&p.r<1317),'pits sit inside the gaps between bars');
  assert.equal(c.floor.length,3,'the ground is broken only at the pits');
  assert.deepEqual(buildCourse([{l:300,r:400,y:111},{l:520,r:560,y:111}],{width:900,height:302}).pits,[],'a short gap is not a pit');
  assert.deepEqual(buildCourse(segs,{width:2400,height:302}).bars.map(b=>b.key),buildCourse(segs,{width:2400,height:302}).bars.map(b=>b.key));
});

test('cat food is placed the same way every time: more on failed bars, gold high over long ones, a piece over each pit', () => {
  const c=course(),food=placeFood(c);
  assert.deepEqual(food,placeFood(course()),'the same course always has the same food');
  const on=(b)=>food.filter(f=>f.kind==='kibble'&&f.y===b.y-14&&f.x>b.l&&f.x<b.r).length;
  assert.equal(on(segs[4]),2,'a failed 77 px bar carries twice the kibble of a passing one');assert.equal(on({l:1683,r:1829,y:83}),2);
  const gold=food.filter(f=>f.kind==='gold');assert.ok(gold.length>=3&&gold.every(f=>c.bars.some(b=>Math.abs(f.y-(b.y-CAT_H*2.2))<.01)));
  for(const p of c.pits)assert.ok(food.some(f=>f.x===(p.l+p.r)/2&&f.y===c.floorY-64),'a piece over the pit rewards the jump');
  assert.ok(!food.some(f=>f.y===c.floorY-14&&c.pits.some(p=>f.x>p.l-20&&f.x<p.r+20)),'no ground food sits in a pit');
  assert.equal(points([{kind:'kibble'},{kind:'gold'},{kind:'kibble'}]),2*FOOD.kibble+FOOD.gold);
});

test('the cat runs with the arrows, a tap of Space hops and a hold jumps higher, and it lands on bars only coming down', () => {
  const c=course(),flat={...c,pits:[],floor:[{l:0,r:2400}],bars:[]};
  const peak=hold=>{const p=player(flat),surf=surfacesOf(flat);let top=p.y,input={pressed:true,jump:true};
    for(let t=0;t<1.2;t+=STEP){if(t>hold)input.jump=false;stepPlayer(p,input,STEP,surf);input.pressed=false;top=Math.min(top,p.y);}return {rise:flat.floorY-top,p};};
  const tap=peak(.02),held=peak(1);
  assert.ok(tap.rise>8&&tap.rise<40,`a tap is a hop (${tap.rise.toFixed(0)} px)`);assert.ok(held.rise>CAT_H*2.4,`a hold jumps over two body heights (${held.rise.toFixed(0)} px)`);
  assert.ok(held.p.ground?.floor,'and it comes back down to the ground');
  const p=run(flat,player(flat),{right:true},1);assert.ok(p.x>300&&p.vx>200,'holding right it runs');
  // Jumping up under a bar it passes through it, and lands on top on the way down.
  const bar={l:100,r:400,y:240,key:'b'},one={...flat,bars:[bar]},q=player(one);q.x=200;
  run(one,q,{pressed:true,jump:true},.9);assert.equal(q.ground?.key,'b');assert.equal(q.y,240);
  run(one,q,{down:true},.6);assert.ok(q.ground?.floor,'Down drops it through the bar to the ground');
});

test('a pit costs a life unless it jumps it, and a running jump clears one', () => {
  const c=course(),pit=c.pits[0];
  const walk=player(c);walk.x=pit.l-60;run(c,walk,{right:true},1.4);assert.ok(fellOut(walk,c),'running straight in, it falls out of the course');
  const jump=player(c),surf=surfacesOf(c);jump.x=pit.l-120;let input={right:true};
  for(let t=0;t<2;t+=STEP){if(!input.done&&jump.x>pit.l-30){input={right:true,jump:true,pressed:true,done:true};}stepPlayer(jump,input,STEP,surf,{left:0,right:c.width});input.pressed=false;}
  assert.ok(!fellOut(jump,c)&&jump.x>pit.r&&jump.ground?.floor,'a held jump from the edge carries it over');
  assert.deepEqual(safeSpot({x:500},{l:300,r:507}),{x:387,y:undefined},'a lost life starts again a run-up back from the edge it fell from');
  assert.deepEqual(safeSpot({x:320},{l:300,r:360}),{x:316,y:undefined},'a short ledge keeps it on the ledge');
  assert.equal(LIVES,9);
});

test('it eats the food its body touches, once, and the bowl at the newest round clears the stage', () => {
  const food=[{id:'a',kind:'kibble',x:200,y:280},{id:'b',kind:'gold',x:200,y:200},{id:'c',kind:'kibble',x:400,y:280}],got=new Set();
  assert.deepEqual(collect({x:210,y:296},food,got).map(f=>f.id),['a']);assert.deepEqual(collect({x:210,y:296},food,got),[],'each piece only once');
  assert.deepEqual(collect({x:205,y:240},food,got).map(f=>f.id),['b'],'gold takes a jump to reach');
  const c=course();assert.ok(!cleared({x:c.end-40},c));assert.ok(cleared({x:c.end},c));
});

test('stages run PR by PR, best scores are kept, and the camera follows inside the course', () => {
  assert.equal(nextStage(['a','b','c'],'a'),'b');assert.equal(nextStage(['a','b','c'],'c'),null);assert.equal(nextStage(['a'],'x'),null);
  const best=recordBest(null,{id:'a',stage:120,total:120});assert.deepEqual(best,{total:120,pr:{a:120}});
  assert.deepEqual(recordBest(best,{id:'a',stage:80,total:300}),{total:300,pr:{a:120}},'a lower stage score keeps the best');
  assert.equal(camera(100,1288,3064,93),0);assert.equal(camera(3000,1288,3064,93),1776);
  assert.equal(camera(1500,1288,3064,93),1500-93-(1288-93)*.4,'the cat sits a little left of the middle of the view the labels leave');
});

test('the Game switch sits next to Clock and Rounds, plays the Rounds view, and is served with the cat', () => {
  const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8'),cat=readFileSync(new URL('../public/timeline-cat.js',import.meta.url),'utf8');
  const server=readFileSync(new URL('../server.js',import.meta.url),'utf8'),css=readFileSync(new URL('../public/styles.css',import.meta.url),'utf8');
  assert.match(app,/\$\{pageStyle\(\)==='game'\?`<button type="button" class="jl-tl-game" data-do="tlGame" aria-pressed="\$\{gameOn\(\)\}"/,'the Game button only shows in the Game style');assert.match(app,/fit=\(tlByRound\|\|gameOn\(\)\)&&!pr\.issue&&!play/);
  assert.match(app,/const gameOn=\(\)=>tlGame&&pageStyle\(\)==='game';/);assert.match(app,/waiting:\(\)=>pageStyle\(\)==='game',/,'the cat is out in the Game style whatever the PR is doing');
  assert.match(app,/localStorage\.setItem\('kokoro\.cat\.game'/);assert.match(app,/\$\{fit&&gameOn\(\)\?' data-game="1"':''\}/);
  assert.match(server,/'\/cat-game\.js':'cat-game\.js'/);
  assert.match(cat,/fellOut:outOfCourse/,'the cat\'s own fall-out does not shadow the game\'s');
  assert.match(app,/\$\{gameOn\(\)\?`\$\{icon\('stop'\)\}Stop game`:`\$\{icon\('play'\)\}Play game`\}/,'the button says what it will do');
  assert.match(app,/tlGame:\(\)=>\{if\(!gameOn\(\)&&!window\.kokoroCat\?\.playable\)\{toast\(/,'a server without the game says so instead of doing nothing');
  assert.match(cat,/win\.kokoroCat=\{playable:Boolean\(GAME\),/);
  assert.match(cat,/function newGame\(tl\)\{g=\{lives:LIVES,score:0\};doc\.activeElement\?\.blur\?\.\(\);\n  if\(tl&&startStage\(tl\)\)showCard\('ready'/,'the game starts on the PR in view, behind a ready card');
  assert.match(cat,/const GAME=await import\('\.\/cat-game\.js'\)\.catch\(\(\)=>null\);/,'a server that cannot serve the game still shows the cat');
  assert.match(cat,/if\(!k\)return;e\.preventDefault\(\);/,'Space and the arrows never scroll the page while playing');
  assert.match(cat,/e\.key==='Escape'\)\{doc\.querySelector\('\[data-do="tlGame"\]\[aria-pressed="true"\]'\)\?\.click\(\)/);
  assert.match(css,/@media \(pointer:coarse\) and \(hover:none\)\{\.jl-tl-game\{display:none\}\}/,'without a keyboard there is no Game switch');
});

test('after falling in, the cat respawns with room to run and clears the pit with a running jump',()=>{
  const c=buildCourse([{l:100,r:300,y:60},{l:900,r:1100,y:60}],{width:1400,height:200});
  const pit=c.pits[0],surf=surfacesOf(c);assert.ok(pit,'a long gap opens a pit');
  const spot=safeSpot({x:pit.l-2},surf.find(x=>x.floor)),p=player(c);Object.assign(p,{x:spot.x,y:spot.y});
  assert.ok(pit.l-spot.x>=100,'the respawn is a run-up back from the lip');
  let jumped=false,made=false;
  for(let i=0;i<900&&!made;i++){const go=!jumped&&p.x>=pit.l-12;if(go)jumped=true;
    stepPlayer(p,{right:true,jump:true,pressed:go},1/120,surf,{left:12,right:1400});
    assert.ok(!fellOut(p,c),'it does not fall in');made=p.ground&&p.x>pit.r+20;}
  assert.ok(made,'it lands on the far side');
});
