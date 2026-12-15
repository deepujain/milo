// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {CAT_H,STEP} from '../public/orbit/src/whiskers/cat-physics.js';
import {LIVES,FOOD,HOP_X,HOP_Y,HANG,hangPoint,MIN_W,RUNWAY,ROPE_GAP,ROPE_END,GOLD_MIN_W,ropesBetween,ropePoint,buildCourse,surfacesOf,placeFood,stepPlayer,player,collect,points,fellOut,cleared,safeSpot,nextStage,recordBest,camera} from '../public/cat-game.js';

// The Rounds view of a PR as the timeline draws it: station lanes about 28 px apart, a quiet stretch between rounds.
const segs=[{l:133,r:194,y:111,tone:'agent'},{l:229,r:246,y:111,tone:'agent'},{l:704,r:716,y:111},{l:1317,r:1575,y:111},{l:1606,r:1683,y:55,tone:'fail'},{l:1606,r:1829,y:83,tone:'pass'},{l:1908,r:1938,y:55}];
const course=()=>buildCourse(segs,{width:2400,height:302,inset:93});
const run=(c,p,input,secs)=>{const surf=surfacesOf(c);for(let t=0;t<secs;t+=STEP){stepPlayer(p,input,STEP,surf,{left:c.inset+28,right:c.width-28});input.pressed=false;}return p;};

test('the timeline becomes a course of bars only: it starts on the first bar and the bowl is at the end of the last', () => {
  const c=course();
  assert.deepEqual([c.start.x,c.start.y,c.start.on.key],[149,111,'133:111'],'it starts standing on the first bar');
  assert.equal(c.goal.key,'1908:55');assert.ok(!('ledges' in c),'no made-up platforms');assert.equal(c.end,c.goal.r-10,'the bowl sits near the end of the last bar');
  assert.deepEqual(c.path.map(b=>b.key),['133:111','229:111','704:111','1317:111','1606:55','1606:83','1908:55'],'the route walks the bars left to right');
  assert.ok(!('floor' in c)&&!('pits' in c),'there is no ground to run along');
  const short=c.bars.find(b=>b.key==='704:111');assert.equal(short.r-short.l,MIN_W,'a 12 px bar still gives a jump room to land');
  assert.deepEqual(buildCourse(segs,{width:2400,height:302}).ledges,buildCourse(segs,{width:2400,height:302}).ledges,'the same timeline always builds the same course');
});

test('the bars are never added to: ropes hang from the top over the gaps a jump cannot make', () => {
  const c=course();assert.deepEqual(c.bars.map(b=>b.key).sort(),segs.map(b=>`${b.l}:${b.y}`).sort(),'the course has exactly the timeline\'s bars');
  assert.deepEqual(surfacesOf(c),c.bars,'nothing else can be stood on');
  assert.deepEqual(ropesBetween({l:0,r:100,y:111},{l:150,r:250,y:111}),[],'a short gap is jumped');
  assert.deepEqual(ropesBetween({l:0,r:100,y:111},{l:60,r:250,y:150}),[],'a lower bar it overlaps is walked off onto');
  assert.deepEqual(ropesBetween({l:0,r:300,y:150},{l:100,r:250,y:83}),[],'a bar a jump above is jumped up through');
  const a={l:0,r:100,y:111},b={l:700,r:800,y:111},far=ropesBetween(a,b,{height:302});
  assert.ok(far.length>=4&&far.every(r=>r.top===0),'a long gap gets ropes hanging from the top');
  assert.ok(far[0].x-a.r<=ROPE_END+.01&&b.l-far.at(-1).x<=ROPE_END+.01,'the first and last rope are a jump from the bars');
  for(let k=1;k<far.length;k++)assert.ok(far[k].x-far[k-1].x<=ROPE_GAP+.01,'no two ropes are more than ROPE_GAP apart');
  assert.ok(far.every(r=>Math.abs(r.top+r.len+HANG-(111+8))<.01),'a hanging cat\'s feet are just below the bars\' line');
  assert.ok(HANG>CAT_H,'it hangs its whole length under its raised paws, not perched on the rope');
  const r={x:300,top:0},grip=ropePoint(r,100,.5),feet=hangPoint(r,100,.5);
  assert.deepEqual(hangPoint(r,100,0),{x:300,y:100+HANG},'straight down, the feet are HANG under the grip');
  assert.ok(Math.abs(Math.atan2(feet.x-grip.x,feet.y-CAT_H/4-grip.y)-.5)<1e-9,'swinging, it leans with the rope, its body on the rope\'s line');
  assert.deepEqual(ropePoint({x:10,top:0},100,0),{x:10,y:100});
});

test('in the air it catches a rope, the arrows pump the swing, and Space lets go with the swing\'s speed', () => {
  const rope={x:300,top:0,len:120,key:'r'},bar={l:0,r:200,y:200,key:'a'},c={width:900,height:302,inset:0,bars:[bar],ropes:[rope],start:{x:150,y:200,on:bar}};
  const p=player(c);Object.assign(p,{x:290,y:120+HANG+4,vx:180,vy:40,ground:null});
  stepPlayer(p,{},STEP,c.bars,{ropes:[rope]});assert.equal(p.rope?.key,'r','its paws reach the rope and it holds on');
  let top=0;for(let t=0;t<3;t+=STEP){stepPlayer(p,{right:p.w>0,left:p.w<0},STEP,c.bars,{ropes:[rope]});top=Math.max(top,Math.abs(p.th));}
  assert.ok(top>.6,`pumping swings it high (${top.toFixed(2)} rad)`);
  while(!(p.w>0&&p.th>.3))stepPlayer(p,{right:true},STEP,c.bars,{ropes:[rope]});
  const r=stepPlayer(p,{pressed:true},STEP,c.bars,{ropes:[rope]});assert.ok(r.let&&!p.rope&&p.vx>150&&p.vy<0,'letting go on the upswing flies it on and up');
  stepPlayer(p,{},STEP,c.bars,{ropes:[rope]});assert.equal(p.rope,null,'and it does not catch the same rope straight away');
});

test('cat food is sparse and the same every time: about one bar in three, and gold over the very long bars', () => {
  const c=course(),food=placeFood(c);
  assert.deepEqual(food,placeFood(course()),'the same course always has the same food');
  const kibble=food.filter(f=>f.kind==='kibble'),gold=food.filter(f=>f.kind==='gold');
  const long=c.bars.filter(b=>b.r-b.l>=40);
  assert.equal(kibble.length,Math.ceil(long.length/3),`one piece for every three bars long enough to land on (${kibble.length} for ${long.length})`);
  assert.ok(kibble.every(f=>long.some(b=>f.y===b.y-14&&f.x>b.l&&f.x<b.r)),'each on a bar long enough to land on');
  assert.equal(gold.length,2,'gold only over the very long bars');assert.ok(gold.every(f=>c.bars.some(b=>b.r-b.l>=GOLD_MIN_W&&Math.abs(f.y-(b.y-CAT_H*2.2))<.01)));
  assert.ok(!food.some(f=>c.ropes.some(r=>f.x===r.x)),'none at the ropes');
  assert.equal(points([{kind:'kibble'},{kind:'gold'},{kind:'kibble'}]),2*FOOD.kibble+FOOD.gold);
});

test('the cat runs with the arrows, a tap of Space hops and a hold jumps higher, and it lands on bars only coming down', () => {
  const ground={l:0,r:2400,y:296,key:'g'},flat={width:2400,height:302,inset:0,bars:[ground],ledges:[],start:{x:141,y:296,on:ground}};
  const peak=hold=>{const p=player(flat),surf=surfacesOf(flat);let top=p.y,input={pressed:true,jump:true};
    for(let t=0;t<1.2;t+=STEP){if(t>hold)input.jump=false;stepPlayer(p,input,STEP,surf);input.pressed=false;top=Math.min(top,p.y);}return {rise:296-top,p};};
  const tap=peak(.02),held=peak(1);
  assert.ok(tap.rise>8&&tap.rise<40,`a tap is a hop (${tap.rise.toFixed(0)} px)`);assert.ok(held.rise>CAT_H*2.4,`a hold jumps over two body heights (${held.rise.toFixed(0)} px)`);
  assert.equal(held.p.ground?.key,'g','and it comes back down');
  const p=run(flat,player(flat),{right:true},1);assert.ok(p.x>300&&p.vx>200,'holding right it runs');
  const bar={l:100,r:400,y:240,key:'b'},one={...flat,bars:[ground,bar]},q=player(one);q.x=200;
  run(one,q,{pressed:true,jump:true},.9);assert.equal(q.ground?.key,'b');assert.equal(q.y,240);
  run(one,q,{down:true},.6);assert.equal(q.ground?.key,'g','Down drops it through the bar');
  run(one,q,{down:true},.6);assert.equal(q.ground?.key,'g','with nothing below, Down does not drop it out of the course');
});

test('falling off the bars costs a life, and it starts again on what it last stood on with a run-up', () => {
  const c=course(),p=player(c);run(c,p,{right:true},1.5);
  assert.ok(fellOut(p,c),'running off the end of a bar with nothing below, it falls out of the course');
  assert.deepEqual(safeSpot({x:500},{l:300,r:507}),{x:387,y:undefined},'a run-up back from the edge it fell from');
  assert.deepEqual(safeSpot({x:320},{l:300,r:360}),{x:316,y:undefined},'a short bar keeps it on the bar');
  assert.equal(LIVES,9);
});

test('every gap on the route can be crossed: a simple player finishes the course without falling', () => {
  const c=course(),surf=surfacesOf(c),opts={left:c.inset+28,right:c.width-28,ropes:c.ropes};
  const aim=(B,ropes,k)=>k<ropes.length?{x:ropes[k].x,y:ropes[k].top+ropes[k].len+HANG}:{x:(B.l+Math.min(B.r,B.l+60))/2,y:B.y};
  const steer=(q,T)=>{const e=T.x-(q.x+q.vx*.15);return {jump:q.vy<0&&q.y>T.y-20,...(Math.abs(e)>4?{[e>0?'right':'left']:true}:{})};};
  // Lets go only when letting go now carries it to the next rope or onto the bar.
  const makes=(p0,ropes,k,B)=>{const q={...p0};let first=true;for(let t=0;t<1.6;t+=STEP){stepPlayer(q,first?{pressed:true}:steer(q,aim(B,ropes,k)),STEP,surf,{...opts,ropes});first=false;
    if(q.rope&&q.rope.key===ropes[k]?.key)return true;if(q.ground)return q.ground.key===B.key&&k>=ropes.length;if(fellOut(q,c))return false;}return false;};
  for(let n=1;n<c.path.length;n++){const A=c.path[n-1],B=c.path[n],ropes=ropesBetween(A,B,{height:c.height}),apart=B.l>A.r,lower=B.y>A.y+4,p=player(c);
    Object.assign(p,{x:apart?Math.max(A.l+4,A.r-RUNWAY):A.l+4,y:A.y,ground:A});let k=0,jumped=false,ok=false,hold=0;
    for(let t=0;t<12&&!ok;t+=STEP){const T=aim(B,ropes,k);let inp;
      if(p.rope){hold+=STEP;inp=hold>.15&&makes(p,ropes,k,B)?{pressed:true}:{[p.w>=0?'right':'left']:true};}
      else if(p.ground?.key===A.key){if(lower&&!apart&&!ropes.length)inp=Math.abs(p.x-T.x)<10?{down:true}:{[T.x>p.x?'right':'left']:true};
        else if(apart||ropes.length?p.x>=A.r-6:Math.abs(p.x-T.x)<8){inp={pressed:!jumped,jump:true};jumped=true;}else inp={[T.x>p.x?'right':'left']:true};}
      else inp=steer(p,T);
      const was=p.rope;stepPlayer(p,inp,STEP,surf,{...opts,ropes});if(p.rope&&p.rope!==was){assert.equal(p.rope.key,ropes[k].key);k++;hold=0;}
      assert.ok(!fellOut(p,c),`crossing ${n} from ${A.key} to ${B.key} does not fall`);ok=p.ground?.key===B.key;}
    assert.ok(ok,`crossing ${n} reaches ${B.key}`);}
});

test('it eats the food its body touches, once, and the bowl at the newest round clears the stage', () => {
  const food=[{id:'a',kind:'kibble',x:200,y:280},{id:'b',kind:'gold',x:200,y:200},{id:'c',kind:'kibble',x:400,y:280}],got=new Set();
  assert.deepEqual(collect({x:210,y:296},food,got).map(f=>f.id),['a']);assert.deepEqual(collect({x:210,y:296},food,got),[],'each piece only once');
  assert.deepEqual(collect({x:205,y:240},food,got).map(f=>f.id),['b'],'gold takes a jump to reach');
  const c=course();assert.ok(!cleared({x:c.end-40,ground:c.goal},c));assert.ok(cleared({x:c.end,ground:c.goal},c));
  assert.ok(!cleared({x:c.end,ground:null},c),'the bowl is on the last bar, so it has to be standing there');
});

test('stages run PR by PR, best scores are kept, and the camera follows inside the course', () => {
  assert.equal(nextStage(['a','b','c'],'a'),'b');assert.equal(nextStage(['a','b','c'],'c'),null);assert.equal(nextStage(['a'],'x'),null);
  const best=recordBest(null,{id:'a',stage:120,total:120});assert.deepEqual(best,{total:120,pr:{a:120}});
  assert.deepEqual(recordBest(best,{id:'a',stage:80,total:300}),{total:300,pr:{a:120}},'a lower stage score keeps the best');
  assert.equal(camera(100,1288,3064,93),0);assert.equal(camera(3000,1288,3064,93),1776);
  assert.equal(camera(1500,1288,3064,93),1500-93-(1288-93)*.4,'the cat sits a little left of the middle of the view the labels leave');
});

test('the Game switch sits next to Clock and Rounds, plays the Rounds view, and is served with the cat', () => {
  const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8'),cat=readFileSync(new URL('../public/orbit/src/whiskers/cat.js',import.meta.url),'utf8');
  const server=readFileSync(new URL('../server.js',import.meta.url),'utf8'),css=readFileSync(new URL('../public/styles.css',import.meta.url),'utf8');
  assert.match(app,/\$\{pageStyle\(\)==='game'\?`<span class="jl-cat-pick"><button type="button" class="jl-tl-game jl-tl-icon" data-do="tlGame" aria-pressed="\$\{gameOn\(\)\}"/,'the Game button only shows in the Game style');assert.match(app,/fit=\(tlByRound\|\|gameOn\(\)\)&&!pr\.issue&&!play/);
  assert.match(app,/const gameOn=\(\)=>tlGame&&pageStyle\(\)==='game';/);assert.match(app,/show:\(\)=>pageStyle\(\)==='game',/,'the cat is out in the Game style whatever the PR is doing');
  assert.match(app,/localStorage\.setItem\('warpspeed\.cat\.game'/);assert.match(app,/\$\{fit&&gameOn\(\)\?' data-game="1"':''\}/);
  assert.match(server,/'\/cat-game\.js':'cat-game\.js'/);
  assert.match(cat,/fellOut:outOfCourse/,'the cat\'s own fall-out does not shadow the game\'s');
  assert.match(app,/aria-label="\$\{gameOn\(\)\?'Stop game':'Play game'\}"[^>]*>\$\{icon\('gamepad'\)\}<\/button>/,'a gamepad, lit while playing, and a label that says what it will do');
  assert.match(app,/data-do="catNap" aria-pressed="\$\{Boolean\(window\.warpspeedCat\?\.napping\?\.\(\)\)\}"/,'nap is its own button beside the game');
  assert.match(app,/tlGame:\(\)=>\{if\(!gameOn\(\)&&!window\.warpspeedCat\?\.playable\)\{toast\(/,'a server without the game says so instead of doing nothing');
  assert.match(cat,/win\[global\]=\{reset,playable:Boolean\(GAME\),/,'the game is playable once the host gives it one');
  assert.match(cat,/function newGame\(tl\)\{g=\{lives:LIVES,score:0,coins:0,power:'small'\};doc\.activeElement\?\.blur\?\.\(\);if\(tl&&startStage\(tl\)\)stageCard\(\);\}/,'the game starts on the PR in view, behind a ready card');
  assert.match(cat,/function stageCard\(\)\{showCard\('ready'/);
  assert.match(app,/import\('\.\/cat-game\.js'\)\.catch\(\(\)=>null\)/,'a server that cannot serve the game still shows the cat');
  assert.match(cat,/if\(!k\)return;e\.preventDefault\(\);/,'Space and the arrows never scroll the page while playing');
  assert.match(cat,/e\.key==='Escape'\)\{doc\.querySelector\('\[data-do="tlGame"\]\[aria-pressed="true"\]'\)\?\.click\(\)/);
  assert.match(css,/@media \(pointer:coarse\) and \(hover:none\)\{\.jl-tl-game\{display:none\}\}/,'without a keyboard there is no Game switch');
});

test('a big cat grows from its feet where it stands: the scale is on its drawing, not on the element its transform places', async ()=>{
 const css=await (await import('node:fs/promises')).readFile(new URL('../public/styles.css',import.meta.url),'utf8');
 assert.match(css,/\.tl-cat\.big :is\(\.tl-cat-svg,\.tl-cat-3d\)\{scale:1\.3;transform-origin:50% 100%\}/);
 assert.doesNotMatch(css,/\.tl-cat\.big\{[^}]*scale/);
});
