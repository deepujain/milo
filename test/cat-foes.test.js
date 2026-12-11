// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {CAT_W,CAT_H,standingOn} from 'orbit/whiskers/physics';
import {buildCourse,cleared,placeFoes,stepFoes,touchFoes,stomp,bossLeft,placePickups,placeFood,shoot,stepShots,pickWords,goonName,placeFlags,flagReached,keepFoes,placeHazards,mouth,arenaPower,placeBoxes,keepBoxes,bumpBox,openBox,grabPower,powerAfter,hurtPower,chainPoints,kick,stageTime,CHAIN,STAGE_MIN,STAGE_MAX,SHELL_SPEED,HAZARD,MAX_HAZ,BOSS_MIN,BOSS_MAX,FOE_H,FOOD_MAX,GOLD_MAX} from '../public/cat-game.js';

const segs=[{l:100,r:220,y:111,kind:'agent'},{l:260,r:380,y:111,tone:'fail',kind:'ci'},{l:420,r:560,y:83,tone:'fail',kind:'advisor'},{l:600,r:700,y:83,tone:'fail',kind:'rabbit'},{l:740,r:900,y:111,tone:'pass',kind:'agent'}];
const course=s=>buildCourse(s,{width:1200,height:300,inset:0});
const kinds=f=>f.map(x=>x.kind);

test('foes come from the PR\'s real trouble: a glitch per failed check, a rabbit per failed CodeRabbit bar, a spike per failed Advisor bar', ()=>{
 const foes=placeFoes(course(segs));
 assert.deepEqual(kinds(foes).filter(k=>k!=='king'),['glitch','rabbit','spike']);
 assert.equal(foes.find(f=>f.kind==='glitch').bar.kind,'ci');
 assert.equal(foes.at(-1).kind,'king','any trouble ends with a king at the last round');
});

test('Advisor traps stop at a dozen however often the Advisor failed, spikes and flame jets in turn', ()=>{
 const many=Array.from({length:20},(_,i)=>({l:100+i*80,r:160+i*80,y:83,tone:'fail',kind:'advisor'}));
 const traps=placeFoes(course([{l:20,r:90,y:111},...many])).filter(f=>f.kind==='spike'||f.kind==='jet');
 assert.equal(traps.length,12);assert.deepEqual(kinds(traps.slice(0,4)),['spike','jet','spike','jet']);
});

test('a PR with many rounds meets a different foe on each failed check, not the same glitch again and again', ()=>{
 const rounds=Array.from({length:6},(_,i)=>({l:100+i*160,r:220+i*160,y:111,tone:'fail',kind:'ci'}));
 const foes=placeFoes(course([{l:20,r:90,y:111},...rounds])).filter(f=>f.kind!=='king');
 assert.deepEqual(kinds(foes),['glitch','drone','dillo','glitch','drone','dillo']);
 const drone=foes.find(f=>f.kind==='drone'),ys=new Set();for(let i=0;i<20;i++){stepFoes([drone],.1,null);ys.add(Math.round(drone.y));}
 assert.ok(ys.size>5&&Math.max(...ys)<=drone.bar.y,'a drone swoops up and down over its bar');
 const jet=placeFoes(course([{l:20,r:90,y:111},{l:100,r:220,y:111,tone:'fail',kind:'advisor'},{l:260,r:380,y:111,tone:'fail',kind:'advisor'}])).find(f=>f.kind==='jet');
 const cat={x:jet.x,y:jet.y,vx:0,vy:0},seen=new Set();for(let i=0;i<30;i++){stepFoes([jet],.1,null);seen.add(touchFoes(cat,[jet])?.hit||'safe');}
 assert.deepEqual([...seen].sort(),['hurt','safe'],'a flame jet only burns in bursts, so it can be crossed between them');
});

test('fish stay few on a long PR: about one bar in three, a capped number, and gold only over the longest bars', ()=>{
 const bars=Array.from({length:60},(_,i)=>({l:100+i*120,r:(i%7?180:300)+i*120,y:111}));
 const food=placeFood(course(bars)),kib=food.filter(f=>f.kind==='kibble'),gold=food.filter(f=>f.kind==='gold');
 assert.equal(kib.length,FOOD_MAX);assert.equal(gold.length,GOLD_MAX);
 assert.ok(kib.at(-1).x-kib[0].x>bars.at(-1).l*.7,'spread along the whole course');
 assert.deepEqual(placeFood(course(bars)),food,'the same course always has the same food');
});

test('a long course has one extra life halfway and a short one has none', ()=>{
 assert.deepEqual(placePickups(course(segs)),[],'a short course has no heart');
 const long=course(Array.from({length:8},(_,i)=>({l:100+i*120,r:200+i*120,y:111})));assert.deepEqual(placePickups(long).map(f=>f.kind),['heart']);
});

test('the cat shoots fixes the way it faces: they chip the king, put out fire and knock out a goon', ()=>{
 const c=course(segs),foes=placeFoes(c,{boss:{name:'CI',titles:['a','b']}}),d=foes.find(f=>f.kind==='king');
 const cat={x:d.x-150,y:d.y+18,vx:0,vy:0,face:1},shot=shoot(cat,1);assert.ok(shot.vx>0,'shot forward');
 const shots=[shot];let hits=[];for(let i=0;i<40&&!hits.length;i++)hits=stepShots(shots,.02,[d]);
 assert.equal(hits[0]?.foe,d);assert.equal(d.hp,d.max-1);assert.equal(shots.length,0,'the shot is used up');
 assert.ok(shoot({...cat,face:-1},2).vx<0,'facing left it shoots left');
 const fire={id:'fire:1',kind:'fire',x:cat.x+60,y:cat.y-30,vx:0,life:4,alive:true};hits=[];const s2=[shoot(cat,3)];for(let i=0;i<40&&!hits.length;i++)hits=stepShots(s2,.02,[fire]);
 assert.equal(fire.alive,false,'a fireball can be put out');
 const goon={id:'goon:1',kind:'roll',goon:true,name:'stale CA',x:cat.x+90,y:cat.y,dir:-1,on:true,alive:true};hits=[];const s3=[shoot(cat,4)];for(let i=0;i<40&&!hits.length;i++)hits=stepShots(s3,.02,[goon]);
 assert.equal(goon.alive,false,'a goon is knocked out');
 const lone=[shoot(cat,5)];for(let i=0;i<100;i++)stepShots(lone,.02,[]);assert.equal(lone.length,0,'a miss fades out');
});

test('goons are named from the PR\'s own findings, in agent terms', ()=>{
 const titles=['Sandbox recovery skips the CA bundle','MCP bridge drops the CA','Hermes rebuild leaks <code>credentials</code> https://x.y/z','sandbox recovery retries forever'];
 const w=pickWords(titles);
 assert.deepEqual(w.slice(0,3),['CA','recovery','sandbox'],w.join());assert.ok(pickWords(titles,20).includes('MCP'));assert.ok(!w.some(x=>/code|https|the/.test(x)),'no markup, links or filler');
 assert.ok(pickWords(['Fix the Hermes bridge']).includes('Hermes'),'a name keeps its capital');
 assert.equal(goonName(['CA'],0),'stale CA');assert.ok(goonName(['credentials'],7).length<=16);assert.ok(goonName([],0).length>0,'agent words when the PR has none');
});

test('a last bar running to the course\'s right edge still has a bowl the cat can reach', ()=>{
 const c=buildCourse([{l:20,r:300,y:111},{l:340,r:1200,y:111}],{width:1200,height:300,inset:0});
 assert.ok(c.end<=1200-CAT_W/2-6,'inside where the cat can run');
 const p={x:c.end,y:111,ground:c.goal};assert.ok(cleared(p,c));
});

test('a PR with no trouble is an easy stage: one goon a bar and a small king for the final review', ()=>{
 const foes=placeFoes(course(segs.map(s=>({...s,tone:'pass'})))),d=foes.find(f=>f.kind==='king');
 assert.ok(foes.every(f=>f.kind==='king'||f.goon||f.kind==='drop'),'no failure foes');assert.equal(foes.filter(f=>f.bar===foes[1]?.bar).length,1,'a short bar gets one in its middle');
 assert.equal(d.hp,BOSS_MIN);assert.equal(d.name,'Final review');
});

test('the king takes three hits per finding of the last round with findings, between the bounds, and breathes them', ()=>{
 const c=course(segs);
 const d=n=>placeFoes(c,{boss:{name:'PR Advisor',titles:Array.from({length:n},(_,i)=>`finding ${i}`)}}).find(f=>f.kind==='king');
 assert.equal(d(1).hp,BOSS_MIN);assert.equal(d(4).hp,12);assert.equal(d(9).hp,BOSS_MAX);assert.equal(d(4).name,'PR Advisor');
 const foes=[d(3)],cat={x:foes[0].x-200,y:c.goal.y,vx:0,vy:0};
 let fire=[];for(let i=0;i<40&&!fire.length;i++){stepFoes(foes,.1,cat);fire=foes.filter(f=>f.kind==='fire');}
 assert.ok(fire.length>=1,'it breathes fire at the cat');assert.ok(fire[0].vx<0,'toward the cat');assert.equal(foes[0].dir,-1,'facing the cat');
});

test('landing on a glitch squashes it; walking into one or onto spikes hurts', ()=>{
 const foes=placeFoes(course(segs)),glitch=foes.find(f=>f.kind==='glitch'),spike=foes.find(f=>f.kind==='spike');
 const falling={x:glitch.x,y:glitch.y-FOE_H.glitch+6,vx:0,vy:200};
 assert.deepEqual(touchFoes(falling,[glitch]),{foe:glitch,hit:'stomp'});
 assert.equal(stomp(falling,glitch),20);assert.equal(glitch.alive,false);assert.ok(falling.vy<0,'the cat bounces off');
 const bug2={...foes.find(f=>f.kind==='glitch'),alive:true};
 assert.equal(touchFoes({x:bug2.x,y:bug2.y,vx:120,vy:0},[bug2]).hit,'hurt');
 assert.equal(touchFoes({x:spike.x,y:spike.y-2,vx:0,vy:200},[spike]).hit,'hurt','spikes cannot be stomped');
});

test('the bowl does not count while the king lives, and a stomped king is safe for a moment', ()=>{
 const foes=placeFoes(course(segs),{boss:{name:'CI',titles:['a','b']}}),d=foes.find(f=>f.kind==='king');
 assert.ok(bossLeft(foes));
 const cat={x:d.x,y:d.y-FOE_H.king+4,vx:0,vy:300};
 assert.equal(touchFoes(cat,[d]).hit,'stomp');stomp(cat,d);
 assert.equal(touchFoes({...cat,vy:300},[d]),null,'just hit, it cannot be hit again at once');
 assert.equal(d.hp,d.max-2,'a stomp counts double');for(let i=0;i<9&&d.alive;i++){d.hurt=0;stomp(cat,d);}assert.equal(d.alive,false);assert.equal(bossLeft(foes),false);
});

test('the game reads each bar\'s kind and asks Warp Speed for the king from the last round\'s findings', ()=>{
 const cat=readFileSync(new URL('../node_modules/orbit/src/whiskers/cat.js',import.meta.url),'utf8'),app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
 assert.match(cat,/kind:\(e\.className\.match\(\/\\bk-\(\\w\+\)\/\)\|\|\[\]\)\[1\]\|\|''/);
 assert.match(cat,/const foes=placeFoes\?placeFoes\(rc\.course,\{boss:boss\(tl\.dataset\.tlId\)\}\):\[\];/);
 assert.match(cat,/food:foodOf\(rc\.course,foes\)/);assert.match(cat,/x:'fire',X:'fire'/);assert.match(cat,/g\.balls\.push\(shoot\(g\.p,\+\+g\.thrown\)\)/);
 assert.match(cat,/if\(heart\)g\.lives=Math\.min\(LIVES,g\.lives\+1\)/);
 assert.match(cat,/else if\(cleared\(g\.p,c\)\)\{if\(bossLeft\?\.\(g\.foes\|\|\[\]\)\)/,'the bowl waits for the king');
 assert.match(app,/boss:id=>\{const rounds=findingsCache\.get\(id\)\?\.data\?\.rounds\|\|\[\],r=\[\.\.\.rounds\]\.reverse\(\)\.find\(r=>r\.findings\?\.length\)/);assert.match(app,/all:rounds\.flatMap\(/,'goons are named from every round');
});

test('checkpoint flags a third and two thirds along and before the king; out of lives it goes on from the last one', ()=>{
 const bars=Array.from({length:9},(_,i)=>({l:100+i*120,r:200+i*120,y:111,tone:i===4?'fail':'pass',kind:'ci'})),c=course(bars),foes=placeFoes(c,{boss:{name:'CI',titles:['a','b']}});
 const flags=placeFlags(c,foes);assert.deepEqual(flags.map(f=>f.bar.key),[c.path[3].key,c.path[6].key,c.path[7].key]);
 assert.deepEqual(placeFlags(course(bars.slice(0,3)),[]),[],'a short course has none');
 const seen=new Set(),on={ground:c.path[3],x:flags[0].x+2};assert.equal(flagReached(on,flags,seen),flags[0]);seen.add(flags[0].id);assert.equal(flagReached(on,flags,seen),null,'each flag counts once');
 assert.equal(flagReached({ground:c.path[3],x:flags[0].x-30},flags,new Set()),null,'not before the pole');
 const cat=readFileSync(new URL('../node_modules/orbit/src/whiskers/cat.js',import.meta.url),'utf8');
 assert.match(cat,/else if\(k==='over'\)continueGame\(\);/);assert.match(cat,/function continueGame\(\)\{const at=g\.check\|\|\{\.\.\.g\.course\.start,score:g\.base\};\n  Object\.assign\(g,\{lives:LIVES,/);
});

test('as the live timeline grows the king moves with the bowl, keeping its lives, and beaten foes stay beaten', ()=>{
 const boss={name:'CI',titles:['a','b','c']},before=placeFoes(course(segs),{boss}),d=before.find(f=>f.kind==='king'),glitch=before.find(f=>f.kind==='glitch');
 d.hp=1;glitch.alive=false;before.push({id:'fire:1',kind:'fire',x:0,y:0,vx:1,life:2,alive:true});
 const grown=course([...segs,{l:950,r:1150,y:111,tone:'pass',kind:'agent'}]),after=keepFoes(placeFoes(grown,{boss}),before),d2=after.find(f=>f.kind==='king');
 assert.equal(d2.bar.key,grown.goal.key,'over the new bowl');assert.ok(d2.home>d.home);assert.equal(d2.hp,1);
 assert.equal(after.find(f=>f.kind==='glitch').alive,false);assert.ok(after.some(f=>f.id==='fire:1'));
 assert.match(readFileSync(new URL('../node_modules/orbit/src/whiskers/cat.js',import.meta.url),'utf8'),/g\.foes=keepFoes\(placeFoes\(r\.course,\{boss:boss\(g\.id\)\}\),g\.foes\)/);
});

test('long waits are not empty running: long passed bars get obstacles themed by what they were, spread over the course', ()=>{
 const kinds=['ci','images','agent','advisor','rabbit','e2e'];
 const c=course(kinds.map((k,i)=>({l:100+i*700,r:700+i*700,y:111,tone:'pass',kind:k}))),hz=placeHazards(c);
 for(const k of kinds.filter(k=>c.bars.find(b=>b.kind===k)!==c.goal))assert.ok(hz.some(f=>f.bar.kind===k&&f.kind===HAZARD[k][0]&&(HAZARD[k][1]==='goon'?f.goon&&f.name:f.icon===HAZARD[k][1])),k);
 assert.ok(!hz.some(f=>f.bar===c.goal),'the king\'s bar is left to the king');assert.ok(hz.every(f=>f.x0>=f.bar.l+100&&f.x0<=f.bar.r-100),'never at a bar\'s ends');
 assert.deepEqual(placeHazards(course(segs)),[],'short bars stay clear');
 const huge=course(Array.from({length:80},(_,i)=>({l:100+i*700,r:700+i*700,y:111,tone:'pass',kind:'ci'}))),many=placeHazards(huge);
 assert.equal(many.length,MAX_HAZ);assert.ok(many.at(-1).x>huge.bars.at(-1).l*.9,'capped, but still reaching the far end');
 assert.ok(!hz.some(f=>f.kind==='fly'),'nothing flies in on its own');
 assert.ok(hz.filter(f=>f.bar.kind==='ci').every(f=>f.goon&&!f.icon),'CI bars send goons, not boxes');assert.ok(placeHazards(c,{words:['MCP']}).some(f=>/MCP$/.test(f.name)),'named after the PR');
 const drop=hz.find(f=>f.kind==='drop'),seenD=new Set();
 for(let i=0;i<60;i++){stepFoes([drop],.1,null);seenD.add(drop.warn?'warn':drop.on?'on':'off');}
 assert.deepEqual([...seenD].sort(),['off','on','warn'],'a dropper warns, falls, then goes');
 assert.equal(touchFoes({x:drop.x,y:drop.bar.y,vx:0,vy:0},[{...drop,warn:true,on:false}]),null,'its warning does not hurt');
});

test('every fireball leaves the Merge Kraken\'s mouth, aimed at the cat; nothing appears out of thin air', ()=>{
 const c=course(segs),king=()=>placeFoes(c,{boss:{name:'CI',titles:['a','b','c','d']}}).find(f=>f.kind==='king');
 for(const [gap,angry] of [[200,false],[200,true],[800,false]]){const d=king();if(angry)d.hp=1;const cat={x:d.x-gap,y:c.goal.y,vx:0,vy:0},foes=[d];
  for(let i=0;i<60&&foes.length===1;i++)stepFoes(foes,.05,cat,{view:900});
  const fire=foes.filter(f=>f.kind==='fire'),at=mouth(d);assert.ok(fire.length>=1,`it breathes at ${gap}px`);assert.equal(fire.length,angry?3:1);
  assert.equal(new Set(fire.map(f=>f.id)).size,fire.length,'each fireball its own');
  for(const f of fire){assert.equal(f.x,at.x,'from its mouth');assert.equal(f.y-FOE_H.fire/2,at.y);assert.ok(f.vx<0&&f.x<d.x,'out of the side facing the cat');}
  const t=(at.x-cat.x)/Math.abs(fire[0].vx),mid=fire[Math.floor(fire.length/2)];assert.ok(Math.abs(at.y+mid.vy*t-(cat.y-CAT_H*.5))<2,'aimed at the cat');}
 const far=[king()];for(let i=0;i<60;i++)stepFoes(far,.1,{x:far[0].x-2000,y:111,vx:0,vy:0},{view:900});
 assert.equal(far.length,1,'past a view\'s width it holds its fire');
 const cat=readFileSync(new URL('../node_modules/orbit/src/whiskers/cat.js',import.meta.url),'utf8');
 assert.doesNotMatch(cat,/fireWord|tl-foe roll goon[^\n]*<small>/,'no words over goons or fireballs');
 assert.doesNotMatch(cat,/foe\.title/,'a fireball that hits the cat never shows its finding text, which can be raw markup or a link');
});

test('treat boxes: bumped from below they give a coin or the power-up for the cat\'s size, once, and are solid on top', ()=>{
 const bars=Array.from({length:9},(_,i)=>({l:100+i*260,r:320+i*260,y:200,tone:'pass',kind:'ci'})),c=buildCourse(bars,{width:2700,height:320,inset:0}),boxes=placeBoxes(c);
 assert.ok(boxes.length>=3,'boxes over the longer route bars');assert.ok(!boxes.some(b=>b.bar===c.goal),'none over the bowl');
 assert.equal(boxes.find(b=>b.bar===c.path.at(-2))?.kind,'power','the last box before the Merge Kraken gives a power-up');
 assert.equal(boxes.filter(b=>b.kind==='fish').length,1,'a long course hides one golden fish');
 const b=boxes.find(x=>x.kind==='coin'),p={x:b.x,y:b.y+CAT_H+4,vx:0,vy:-400};const y0=p.y;p.y-=10;
 assert.equal(bumpBox(p,boxes,y0),b,'the head bumps its underside');assert.equal(p.vy,0,'the jump stops');
 assert.deepEqual(openBox(b,'small'),{kind:'coin'});assert.equal(openBox(b,'small'),null,'a used box gives nothing');
 assert.equal(bumpBox({x:b.x,y:b.y+CAT_H-12,vx:0,vy:300},boxes,b.y+CAT_H-20),null,'falling past it is no bump');
 const pw=boxes.find(x=>x.kind==='power');assert.equal(openBox({...pw,used:false},'small').kind,'laser','a power box gives the laser pointer even to a small cat');assert.equal(openBox({...pw,used:false},'big').kind,'laser');
 assert.equal(standingOn(boxes.map(x=>x.surf),b.x,b.top,3)?.box,true,'it can be stood on');
 const again=keepBoxes(placeBoxes(c),boxes);assert.equal(again.find(x=>x.id===b.id).used,true,'a re-read course keeps used boxes used');
});

test('power-ups: a laser lets the cat shoot, a hit takes the laser and then the size before it costs a life', ()=>{
 assert.equal(powerAfter('small','catnip'),'big');assert.equal(powerAfter('big','laser'),'laser');assert.equal(powerAfter('laser','catnip'),'laser');assert.equal(powerAfter('big','fish'),'big');
 assert.equal(hurtPower('laser'),'big','a hit only takes the laser');
 const bars=Array.from({length:9},(_,i)=>({l:100+i*260,r:320+i*260,y:200,tone:'pass',kind:'ci'})),c=buildCourse(bars,{width:2700,height:320,inset:0}),flags=placeFlags(c),lasers=arenaPower(c).filter(x=>x.id.startsWith('pow:flag:'));
 assert.equal(lasers.length,flags.length,'a laser pointer waits at every checkpoint flag');assert.ok(lasers.every((l,i)=>l.kind==='laser'&&l.y===flags[i].y&&l.x>flags[i].x&&l.x<flags[i].bar.r),'on the flag bar, just past the pole');assert.equal(hurtPower('big'),'small');assert.equal(hurtPower('small'),null);
 const p={x:100,y:200},items=[{id:'pow:1',kind:'catnip',x:110,y:190,alive:true}];assert.equal(grabPower(p,items),items[0]);assert.equal(grabPower({x:300,y:200},items),null);
 const cat=readFileSync(new URL('../node_modules/orbit/src/whiskers/cat.js',import.meta.url),'utf8');
 assert.match(cat,/keys\.fire&&shoot&&g\.power==='laser'/,'shooting takes the laser pointer');
});

test('a stomped dillo is a shell: kicked it slides, bowls over what is on its bar, and falls off the end', ()=>{
 const bar={l:0,r:600,y:200,key:'b'},dillo={id:'dillo:b',kind:'dillo',bar,x:100,y:200,dir:1,t:0,alive:true},glitch={id:'glitch:b',kind:'glitch',bar,x:400,y:200,dir:-1,t:0,alive:true};
 const p={x:100,y:200-FOE_H.dillo+2,vx:0,vy:300};assert.equal(touchFoes(p,[dillo]).hit,'stomp');stomp(p,dillo);
 assert.ok(dillo.alive&&dillo.shell&&!dillo.vx,'it curls up and lies still');
 dillo.safe=0;const walk={x:dillo.x-CAT_W/2+8,y:200,vx:60,vy:0};assert.equal(touchFoes(walk,[dillo]).hit,'kick');kick(walk,dillo);assert.ok(dillo.vx>0,'kicked away from the cat');
 const knocked=[];for(let i=0;i<120&&dillo.alive;i++)stepFoes([dillo,glitch],.02,null,{knocked});
 assert.deepEqual(knocked,[glitch],'it bowls over the glitch');assert.equal(dillo.alive,false,'and slides off the bar');
 const slid={...dillo,alive:true,x:300,vx:SHELL_SPEED,safe:0};assert.equal(touchFoes({x:300-CAT_W/2+8,y:200,vx:0,vy:0},[slid]).hit,'hurt','a sliding shell hurts from the side');
});

test('stomps in a row score more each time and end in a life; coins and the clock follow the platformer rules', ()=>{
 const pts=Array.from({length:CHAIN.length},(_,i)=>chainPoints(i).points);assert.deepEqual(pts,[...pts].sort((a,b)=>a-b),'rising');assert.equal(chainPoints(CHAIN.length).life,true);
 assert.equal(stageTime({width:10}),STAGE_MIN);assert.equal(stageTime({width:1e7}),STAGE_MAX);
 const cat=readFileSync(new URL('../node_modules/orbit/src/whiskers/cat.js',import.meta.url),'utf8');
 assert.match(cat,/if\(g\.p\.ground\|\|g\.p\.rope\)g\.chain=0/,'touching down ends the run of stomps');
 assert.match(cat,/Math\.floor\(g\.coins\/COINS_LIFE\)>Math\.floor\(was\/COINS_LIFE\)/,'every COINS_LIFE coins a life');
 assert.match(cat,/if\(g\.timeLeft<=0\)\{caption\('Time up!',1400\);loseLife\(\);\}/,'out of time costs a life');
 assert.doesNotMatch(cat,/<small>\$\{esc\(f\.name\)\}<\/small>/,'no name over the Merge Kraken either');
});

test('the Merge Kraken can always be beaten: a laser waits on its bar, and up close it sinks onto the bar to be stomped', ()=>{
 const c=course(segs),laser=arenaPower(c).find(x=>x.id==='pow:arena');assert.equal(laser.kind,'laser');assert.equal(laser.y,c.goal.y,'on its bar');assert.ok(laser.x<c.end-40,'at the start of the bar, before the bowl');
 const d=placeFoes(c,{boss:{name:'CI',titles:['a','b']}}).find(f=>f.kind==='king'),cat={x:d.x-120,y:c.goal.y,vx:0,vy:0},foes=[d];
 let low=0,lowest=-Infinity,firedLow=false;for(let i=0;i<400;i++){const n=foes.length;stepFoes(foes,.02,cat);if(d.low){low++;lowest=Math.max(lowest,d.y);if(foes.length>n)firedLow=true;}}
 assert.ok(low>0,'it sinks');assert.ok(lowest>c.goal.y-3,'right onto its bar');assert.equal(firedLow,false,'and holds its fire meanwhile');
 d.low=true;d.y=c.goal.y;const top={x:d.x,y:d.y-FOE_H.king+6,vx:0,vy:300};assert.equal(touchFoes(top,[d])?.hit,'stomp','a jump lands on it');
 const far=placeFoes(c,{boss:{name:'CI',titles:['a']}}).find(f=>f.kind==='king');for(let i=0;i<400;i++)stepFoes([far],.02,{...cat,x:far.x-2000});assert.equal(far.low,false,'far away it never sinks');
 const cat2=readFileSync(new URL('../node_modules/orbit/src/whiskers/cat.js',import.meta.url),'utf8');
 assert.match(cat2,/pows:arenaPower\?arenaPower\(rc\.course\):\[\]/,'every stage starts with that laser');
 assert.doesNotMatch(cat2,/\\u\{1F41B\}|\\u\{1F987\}|\\u\{1F980\}|\\u\{1F407\}/,'no worm, bat, crab or rabbit emoji: the cast is drawn');
});
