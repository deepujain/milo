import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pickAction,jumpTo,hopTime,platformsIn,standingOn,landingOn,ACTIONS,GRAVITY} from '../public/timeline-cat.js';

test('the cat picks each action by its weight', () => {
  assert.equal(pickAction(0),ACTIONS[0][0]);
  assert.equal(pickAction(.9999),ACTIONS.at(-1)[0]);
  const counts={};for(let i=0;i<1000;i++){const a=pickAction(i/1000);counts[a]=(counts[a]||0)+1;}
  const total=ACTIONS.reduce((n,[,w])=>n+w,0);
  for(const [name,w] of ACTIONS)assert.ok(Math.abs(counts[name]-1000*w/total)<=2,name);
});

test('a hop comes down onto the bar it aims for, even one far above the floor', () => {
  for(const [from,to] of [[{x:100,y:400},{x:420,y:90}],[{x:300,y:120},{x:180,y:300}],[{x:50,y:300},{x:60,y:290}]]){
    const t=hopTime(from,to),{vx,vy}=jumpTo(from,to,t);
    assert.ok(Math.abs(from.x+vx*t-to.x)<1e-6&&Math.abs(from.y+vy*t+.5*GRAVITY*t*t-to.y)<1e-6,'it reaches the point');
    assert.ok(vy+GRAVITY*t>0,'and is falling when it gets there, so it lands rather than flying past');
  }
});

test('the cat stands only on bars wide enough and inside the scrolled view', () => {
  const view={left:100,right:600,top:50,bottom:300},box={left:80,top:40};
  const bars=[{left:120,right:220,top:80,width:100},{left:300,right:310,top:90,width:10},{left:-500,right:-400,top:80,width:100},{left:550,right:900,top:120,width:350,open:true},{left:200,right:300,top:296,width:100}];
  const plats=platformsIn(bars,view,box);
  assert.deepEqual(plats,[{l:40,r:140,y:40,open:false},{l:470,r:520,y:80,open:true}],'too narrow, scrolled out and on the floor edge are left out; a bar past the edge is clipped to it');
  assert.equal(standingOn(plats,60,42),plats[0]);
  assert.equal(standingOn(plats,300,42),null);
  assert.equal(landingOn(plats,500,60,90),plats[1],'a fall through a bar top lands on it');
  assert.equal(landingOn(plats,500,90,120),null,'one already below it does not');
});

test('the cat is served, loaded lazily, and comes out only while the PR waits on GitHub', () => {
  const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8'),server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
  assert.match(server,/'\/timeline-cat\.js':'timeline-cat\.js'/);
  assert.match(app,/import\('\.\/timeline-cat\.js'\)\.then\(m=>m\.startTimelineCat\(\{reducedMotion,waiting:/);
  assert.match(app,/&&!state\.runs\.some\(r=>r\.status==='running'&&r\.prIds\?\.includes\(id\)&&r\.goal\?\.state!=='waiting'\)/,'an agent working on the PR sends it away');
});
