import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {buildCourse,placeFoes,stepFoes,touchFoes,stomp,bossLeft,BOSS_MIN,BOSS_MAX,FOE_H} from '../public/cat-game.js';

const segs=[{l:100,r:220,y:111,kind:'agent'},{l:260,r:380,y:111,tone:'fail',kind:'ci'},{l:420,r:560,y:83,tone:'fail',kind:'advisor'},{l:600,r:700,y:83,tone:'fail',kind:'rabbit'},{l:740,r:900,y:111,tone:'pass',kind:'agent'}];
const course=s=>buildCourse(s,{width:1200,height:300,inset:0});
const kinds=f=>f.map(x=>x.kind);

test('foes come from the PR\'s real trouble: a bug per failed check, a rabbit per failed CodeRabbit bar, a spike per failed Advisor bar', ()=>{
 const foes=placeFoes(course(segs));
 assert.deepEqual(kinds(foes).filter(k=>k!=='dragon'),['bug','rabbit','spike']);
 assert.equal(foes.find(f=>f.kind==='bug').bar.kind,'ci');
 assert.equal(foes.at(-1).kind,'dragon','any trouble ends with a dragon at the last round');
});

test('spikes stop at a dozen however often the Advisor failed', ()=>{
 const many=Array.from({length:20},(_,i)=>({l:100+i*80,r:160+i*80,y:83,tone:'fail',kind:'advisor'}));
 assert.equal(placeFoes(course([{l:20,r:90,y:111},...many])).filter(f=>f.kind==='spike').length,12);
});

test('a PR with no trouble is an easy stage: no foes and no dragon', ()=>{
 assert.deepEqual(placeFoes(course(segs.map(s=>({...s,tone:'pass'})))),[]);
});

test('the dragon takes one stomp per finding of the last round with findings, between the bounds, and breathes them', ()=>{
 const c=course(segs);
 const d=n=>placeFoes(c,{boss:{name:'PR Advisor',titles:Array.from({length:n},(_,i)=>`finding ${i}`)}}).find(f=>f.kind==='dragon');
 assert.equal(d(1).hp,BOSS_MIN);assert.equal(d(4).hp,4);assert.equal(d(9).hp,BOSS_MAX);assert.equal(d(4).name,'PR Advisor');
 const foes=[d(3)],cat={x:foes[0].x-200,y:c.goal.y,vx:0,vy:0};
 for(let i=0;i<40;i++)stepFoes(foes,.1,cat);
 const fire=foes.filter(f=>f.kind==='fire');
 assert.ok(fire.length>=1,'it breathes fire at the cat');assert.equal(fire[0].title,'finding 0');assert.ok(fire[0].vx<0,'toward the cat');
});

test('landing on a bug squashes it; walking into one or onto spikes hurts', ()=>{
 const foes=placeFoes(course(segs)),bug=foes.find(f=>f.kind==='bug'),spike=foes.find(f=>f.kind==='spike');
 const falling={x:bug.x,y:bug.y-FOE_H.bug+6,vx:0,vy:200};
 assert.deepEqual(touchFoes(falling,[bug]),{foe:bug,hit:'stomp'});
 assert.equal(stomp(falling,bug),20);assert.equal(bug.alive,false);assert.ok(falling.vy<0,'the cat bounces off');
 const bug2={...foes.find(f=>f.kind==='bug'),alive:true};
 assert.equal(touchFoes({x:bug2.x,y:bug2.y,vx:120,vy:0},[bug2]).hit,'hurt');
 assert.equal(touchFoes({x:spike.x,y:spike.y-2,vx:0,vy:200},[spike]).hit,'hurt','spikes cannot be stomped');
});

test('the bowl does not count while the dragon lives, and a stomped dragon is safe for a moment', ()=>{
 const foes=placeFoes(course(segs),{boss:{name:'CI',titles:['a','b']}}),d=foes.find(f=>f.kind==='dragon');
 assert.ok(bossLeft(foes));
 const cat={x:d.x,y:d.y-FOE_H.dragon+4,vx:0,vy:300};
 assert.equal(touchFoes(cat,[d]).hit,'stomp');stomp(cat,d);
 assert.equal(touchFoes({...cat,vy:300},[d]),null,'just hit, it cannot be hit again at once');
 d.hurt=0;stomp(cat,d);assert.equal(d.alive,false);assert.equal(bossLeft(foes),false);
});

test('the game reads each bar\'s kind and asks Kokoro for the dragon from the last round\'s findings', ()=>{
 const cat=readFileSync(new URL('../public/timeline-cat.js',import.meta.url),'utf8'),app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
 assert.match(cat,/kind:\(e\.className\.match\(\/\\bk-\(\\w\+\)\/\)\|\|\[\]\)\[1\]\|\|''/);
 assert.match(cat,/foes:placeFoes\?placeFoes\(rc\.course,\{boss:boss\(tl\.dataset\.tlId\)\}\):\[\]/);
 assert.match(cat,/else if\(cleared\(g\.p,c\)\)\{if\(bossLeft\?\.\(g\.foes\|\|\[\]\)\)/,'the bowl waits for the dragon');
 assert.match(app,/boss:id=>\{const r=\[\.\.\.\(findingsCache\.get\(id\)\?\.data\?\.rounds\|\|\[\]\)\]\.reverse\(\)\.find\(r=>r\.findings\?\.length\)/);
});
