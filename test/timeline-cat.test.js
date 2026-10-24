import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {G,CAT_H,MAX_UP,STEP,launch,crouchFor,surfaces,canHop,route,hopPoints,platformsIn,shelves,standingOn,landingOn,walkStep,frictionStep,flyStep,carryStep,shakeMeter} from '../public/cat-physics.js';
import {pickWeighted,IDLE,REACTIONS,MOODS,TOUCH,BASE,VOICE,CAT_SVG,menuMarkup} from '../public/timeline-cat.js';
import {CALLS,along,catVoice} from '../public/cat-voice.js';

test('a hop is a real arc: it peaks a little above the higher end and comes down onto the target', () => {
  for(const [from,to] of [[{x:100,y:300},{x:200,y:200}],[{x:300,y:120},{x:180,y:300}],[{x:50,y:300},{x:60,y:290}]]){
    const L=launch(from,to),b={x:from.x,y:from.y,vx:L.vx,vy:L.vy};
    let hit=null,top=from.y;for(let t=0;t<3&&!hit;t+=STEP){hit=flyStep(b,STEP,[{l:to.x-20,r:to.x+20,y:to.y}],-1e4,1e4);top=Math.min(top,b.y);}
    assert.ok(hit,'it lands on the target surface');
    assert.ok(Math.abs(b.x-to.x)<6,`it lands where it aimed (${b.x.toFixed(1)} for ${to.x})`);
    assert.ok(Math.min(from.y,to.y)-top<=46,'the arc clears the higher end by a cat-sized margin, not a leap into the air');
  }
});

test('no hop is higher than three body heights, or faster than a cat runs', () => {
  assert.equal(launch({x:0,y:400},{x:40,y:400-MAX_UP-1}),null,'too high: it has to climb');
  assert.ok(launch({x:0,y:400},{x:40,y:400-MAX_UP+4}));
  assert.equal(launch({x:0,y:300},{x:900,y:300}),null,'too far for one hop');
  assert.equal(MAX_UP,CAT_H*3);
  assert.ok(G>1600&&G<1700,'gravity is 9.8 m/s² at the cat\'s scale');
  assert.ok(crouchFor({x:0,y:300},{x:100,y:200})>crouchFor({x:0,y:300},{x:20,y:300}),'it gauges a bigger hop for longer');
});

test('a bar out of reach is climbed to through lower ones, and an unreachable one is not tried', () => {
  const all=surfaces([{l:100,r:200,y:300},{l:220,r:320,y:190},{l:340,r:440,y:80},{l:900,r:1000,y:300}],400,0,1000);
  const [floor,low,mid,high]=all;
  assert.equal(canHop(floor,high),false);
  assert.deepEqual(route(all,floor,high),[low,mid,high],'shelf by shelf');
  assert.equal(route(all,floor,{l:500,r:600,y:-300,key:'sky'}),null);
  assert.deepEqual(hopPoints(floor,low,50),{from:110,to:124},'under a bar it hops straight up onto it');
  assert.deepEqual(hopPoints(low,mid,150),{from:192,to:238},'beside one it goes edge to near end');
});

test('walking speeds up, brakes in time and stops on the spot; friction stops a slide', () => {
  let x=0,v=0,steps=0,top=0;for(;steps<2000;steps++){const r=walkStep(x,v,200,120,STEP);x=r.x;v=r.v;top=Math.max(top,v);if(r.done)break;}
  assert.equal(x,200);assert.ok(top<=120.001,'never faster than its pace');assert.ok(steps<400);
  let s=300;for(let i=0;i<200&&s;i++)s=frictionStep(s,STEP);assert.equal(s,0);
});

test('a carried cat swings and settles under the pointer; letting go it falls onto the first bar below', () => {
  const b={x:0,y:0,vx:0,vy:0};for(let i=0;i<1200;i++)carryStep(b,STEP,{x:100,y:50});
  assert.ok(Math.abs(b.x+6-100)<3&&Math.abs(b.y-CAT_H+6-50)<12&&Math.hypot(b.vx,b.vy)<5,'it hangs just under the hand');
  const plats=[{l:0,r:300,y:200},{l:0,r:300,y:260}],f={x:100,y:100,vx:0,vy:0};let hit=null;for(let i=0;i<300&&!hit;i++)hit=flyStep(f,STEP,plats,-1e4,1e4);
  assert.equal(hit,plats[0]);
  const shake=shakeMeter();let n=0;for(let i=0;i<6;i++)n=shake(i%2?-900:900,i*120);
  assert.ok(n>=4,'a hard back-and-forth is a shake');assert.equal(shakeMeter()(200,0),0);
});

test('bars, and the edges between rows, are the surfaces it can stand on', () => {
  const view={left:100,right:600,top:50,bottom:300},box={left:80,top:40};
  const bars=platformsIn([{left:120,right:220,top:80,width:100},{left:300,right:310,top:90,width:10},{left:550,right:900,top:120,width:350,open:true}],view,box);
  assert.deepEqual(bars,[{l:40,r:140,y:40,open:false},{l:470,r:520,y:80,open:true}]);
  const rows=shelves([{left:100,right:350,top:150,width:250},{left:350,right:600,top:150,width:250},{left:100,right:600,top:220,width:500}],view,box,bars);
  assert.deepEqual(rows.map(r=>[r.l,r.r,r.y]),[[20,520,110],[20,520,180]],'cells side by side make one shelf');
  assert.equal(standingOn(rows,30,111),rows[0]);
  assert.equal(landingOn(rows,30,100,115),rows[0]);
  assert.equal(landingOn(rows,30,115,150),null,'only from above');
});

test('the cat has every reaction, mood and touch, each from a pose, and a menu with all of them', () => {
  assert.equal(REACTIONS.length,16);assert.equal(MOODS.length,6);assert.deepEqual(TOUCH.map(t=>t[1]),['Poke','Drag','Shake','Say a line']);
  for(const [id] of [...REACTIONS,...MOODS])assert.ok(BASE[id],`${id} has a pose`);
  const m=menuMarkup();
  assert.match(m,/Play every animation/);assert.match(m,/stay on until you tap again/);
  for(const [id,label] of [...REACTIONS,...MOODS,...TOUCH])assert.ok(m.includes(`"${id}">${label}<`),label);
  assert.equal(pickWeighted(0),IDLE[0][0]);assert.equal(pickWeighted(.99999),IDLE.at(-1)[0]);
  const css=readFileSync(new URL('../public/styles.css',import.meta.url),'utf8');
  for(const [id] of [...REACTIONS,...MOODS])assert.match(css,new RegExp(`data-(?:act|mood|pose)=${id}\\]`),`${id} is drawn`);
});

test('the cat is served, loaded lazily, and comes out only while the PR waits on GitHub', () => {
  const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8'),server=readFileSync(new URL('../server.js',import.meta.url),'utf8');
  assert.match(server,/'\/timeline-cat\.js':'timeline-cat\.js','\/cat-physics\.js':'cat-physics\.js'/);
  assert.match(app,/import\('\.\/timeline-cat\.js'\)\.then\(m=>m\.startTimelineCat\(\{reducedMotion,waiting:/);
  assert.match(app,/&&!state\.runs\.some\(r=>r\.status==='running'&&r\.prIds\?\.includes\(id\)&&r\.goal\?\.state!=='waiting'\)/,'an agent working on the PR sends it away');
});

test('the cat has a voice: each sound it makes is defined, a meow rises then falls, and it can be muted', () => {
  for(const [name,cues] of Object.entries(VOICE))for(const [,what] of cues)assert.ok(CALLS[what]||['purr','sneeze'].includes(what),`${name}: ${what}`);
  const m=CALLS.meow.f0;assert.ok(along(m,.35)>along(m,0)&&along(m,1)<along(m,.35));
  assert.equal(along([[0,100],[1,200]],.5),150);
  const kept={},store={getItem:k=>kept[k]??null,setItem:(k,v)=>{kept[k]=v;}},doc={addEventListener(){}};
  const v=catVoice({win:{},doc,store});assert.equal(v.on,true);v.setOn(false);assert.equal(kept['pulsar.cat.voice'],'off');
  assert.equal(catVoice({win:{},doc,store}).on,false);v.call('meow');v.purrOn();v.speak('hi');
  assert.match(menuMarkup(),/data-cat-sound/);
  assert.match(readFileSync(new URL('../server.js',import.meta.url),'utf8'),/'\/cat-voice\.js':'cat-voice\.js'/);
});

test('the cat turns through a front view instead of mirroring, and is drawn as one smooth body on real legs', () => {
  const js=readFileSync(new URL('../public/timeline-cat.js',import.meta.url),'utf8');
  assert.match(js,/s\.vis\+=Math\.max\(-dt\*TURN/);assert.match(js,/'--hk'/);assert.match(js,/'--fo'/);
  assert.match(CAT_SVG,/class="ct-front"/);assert.match(CAT_SVG,/clip-path="url\(#tl-cat-body\)"/);
  assert.equal((CAT_SVG.match(/class="ct-limb"/g)||[]).length,7);
});

test('it stands only on bars, explores bars, and scratches the glass facing you with its paws close together', () => {
  const js=readFileSync(new URL('../public/timeline-cat.js',import.meta.url),'utf8');
  assert.doesNotMatch(js,/shelves\(/);assert.match(js,/all\.filter\(p=>p!==s\.surf&&!p\.floor\)/);
  assert.match(js,/s\.comeback=true/);assert.match(js,/const FRONT=new Set\(\['scratch'\]\)/);
  const paws=[...CAT_SVG.matchAll(/class="ct-arm ct-a\d"><path[^>]*\/><ellipse class="ct-paw" cx="([\d.]+)"/g)].map(m=>Number(m[1]));
  assert.equal(paws.length,2);assert.ok(paws[1]-paws[0]<=10,'paws about shoulder width apart');
  assert.equal((CAT_SVG.match(/class="ct-bean"/g)||[]).length,2);
});

test('a Tricks button shows beside the cat when the pointer is near and opens its menu', () => {
  const js=readFileSync(new URL('../public/timeline-cat.js',import.meta.url),'utf8');
  assert.match(js,/className='tl-cat-tricks'/);assert.match(js,/tricks\.hidden=!\(near\|\|!menu\.hidden\)/);
  assert.match(js,/if\(menu\.hidden\)openMenu\(\);else closeMenu\(\);/);assert.match(js,/Point at me for tricks/);
});
