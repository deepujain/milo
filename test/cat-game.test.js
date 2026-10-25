import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {CAT_H,STEP} from '../public/cat-physics.js';
import {LIVES,FOOD,HOP_X,HOP_Y,LEDGE_W,MIN_W,RUNWAY,bridge,buildCourse,surfacesOf,placeFood,stepPlayer,player,collect,points,fellOut,cleared,safeSpot,nextStage,recordBest,camera} from '../public/cat-game.js';

// The Rounds view of a PR as the timeline draws it: station lanes about 28 px apart, a quiet stretch between rounds.
const segs=[{l:133,r:194,y:111,tone:'agent'},{l:229,r:246,y:111,tone:'agent'},{l:704,r:716,y:111},{l:1317,r:1575,y:111},{l:1606,r:1683,y:55,tone:'fail'},{l:1606,r:1829,y:83,tone:'pass'},{l:1908,r:1938,y:55}];
const course=()=>buildCourse(segs,{width:2400,height:302,inset:93});
const run=(c,p,input,secs)=>{const surf=surfacesOf(c);for(let t=0;t<secs;t+=STEP){stepPlayer(p,input,STEP,surf,{left:c.inset+28,right:c.width-28});input.pressed=false;}return p;};

test('the timeline becomes a course of bars only: it starts on the first bar and the bowl is at the end of the last', () => {
  const c=course();
  assert.deepEqual([c.start.x,c.start.y,c.start.on.key],[149,111,'133:111'],'it starts standing on the first bar');
  assert.equal(c.goal.key,'1908:55');assert.equal(c.end,c.goal.r-10,'the bowl sits near the end of the last bar');
  assert.deepEqual(c.path.map(b=>b.key),['133:111','229:111','704:111','1317:111','1606:55','1606:83','1908:55'],'the route walks the bars left to right');
  assert.ok(!('floor' in c)&&!('pits' in c),'there is no ground to run along');
  const short=c.bars.find(b=>b.key==='704:111');assert.equal(short.r-short.l,MIN_W,'a 12 px bar still gives a jump room to land');
  assert.deepEqual(buildCourse(segs,{width:2400,height:302}).ledges,buildCourse(segs,{width:2400,height:302}).ledges,'the same timeline always builds the same course');
});

test('ledges bridge only the gaps a jump cannot make, spaced so each hop can', () => {
  assert.deepEqual(bridge({l:0,r:100,y:111},{l:150,r:250,y:111}),[],'a short gap is jumped');
  assert.deepEqual(bridge({l:0,r:100,y:111},{l:60,r:250,y:150}),[],'a lower bar it overlaps is walked off onto');
  assert.deepEqual(bridge({l:0,r:300,y:150},{l:100,r:250,y:83}),[],'a bar a jump above is jumped up through');
  const far=bridge({l:0,r:100,y:111},{l:700,r:800,y:111});
  assert.ok(far.length>=5&&far.every(l=>l.ledge&&l.r-l.l===LEDGE_W));
  const xs=[92,...far.map(l=>(l.l+l.r)/2),708];for(let k=1;k<xs.length;k++)assert.ok(xs[k]-xs[k-1]<=HOP_X+.01,'no hop is wider than HOP_X');
  const tall=bridge({l:0,r:300,y:280},{l:100,r:250,y:40});
  assert.ok(tall.length>=3,'a bar far above gets a stair of ledges');
  const ys=[280,...tall.map(l=>l.y),40];for(let k=1;k<ys.length;k++)assert.ok(ys[k-1]-ys[k]<=HOP_Y+.01,'no step is higher than HOP_Y');
});

test('cat food is placed the same way every time: more on failed bars, gold high over long ones, a piece on each ledge', () => {
  const c=course(),food=placeFood(c);
  assert.deepEqual(food,placeFood(course()),'the same course always has the same food');
  const on=(b)=>food.filter(f=>f.kind==='kibble'&&f.y===b.y-14&&f.x>b.l&&f.x<b.r).length;
  assert.equal(on(segs[4]),2,'a failed 77 px bar carries twice the kibble of a passing one');assert.equal(on({l:1683,r:1829,y:83}),2);
  const gold=food.filter(f=>f.kind==='gold');assert.ok(gold.length>=3&&gold.every(f=>c.bars.some(b=>Math.abs(f.y-(b.y-CAT_H*2.2))<.01)));
  for(const l of c.ledges)assert.ok(food.some(f=>f.x===(l.l+l.r)/2&&f.y===l.y-14),'each ledge carries a piece');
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
  assert.deepEqual(safeSpot({x:320},{l:300,r:360}),{x:316,y:undefined},'a short ledge keeps it on the ledge');
  assert.equal(LIVES,9);
});

test('every hop on the route can be made: a simple player finishes the course without falling', () => {
  const c=course(),surf=surfacesOf(c),route=[c.path[0]];for(let k=1;k<c.path.length;k++)route.push(...bridge(c.path[k-1],c.path[k]),c.path[k]);
  for(let k=1;k<route.length;k++){const A=route[k-1],B=route[k],p=player(c),apart=B.l>A.r,lower=B.y>A.y+4;
    const tx=apart?(B.l+Math.min(B.r,B.l+60))/2:Math.max(B.l+14,Math.min(B.r-14,(Math.max(A.l,B.l)+Math.min(A.r,B.r))/2)),take=apart?A.r-6:Math.max(A.l+4,Math.min(A.r-4,tx));
    Object.assign(p,{x:apart?Math.max(A.l+4,A.r-RUNWAY):A.l+4,y:A.y,ground:A});let jumped=false,ok=false;
    for(let t=0;t<5&&!ok;t+=STEP){const inp={};
      if(p.ground?.key===A.key){if(lower&&!apart){if(Math.abs(p.x-tx)<10)inp.down=true;else inp[tx>p.x?'right':'left']=true;}
        else if(apart?p.x>=take:Math.abs(p.x-take)<8){inp.pressed=!jumped;inp.jump=true;jumped=true;}else inp[take>p.x?'right':'left']=true;}
      else{inp.jump=p.vy<0&&(p.y>B.y-30||Math.abs(tx-p.x)>70);const e=tx-(p.x+p.vx*.12);if(Math.abs(e)>4)inp[e>0?'right':'left']=true;}
      stepPlayer(p,inp,STEP,surf,{left:c.inset+28,right:c.width-28});
      assert.ok(!fellOut(p,c),`hop ${k} from ${A.key} to ${B.key} does not fall`);ok=p.ground?.key===B.key;}
    assert.ok(ok,`hop ${k} from ${A.key} reaches ${B.key}`);}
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
