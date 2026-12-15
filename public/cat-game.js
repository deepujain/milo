// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

/* Game mode: the Agent Timeline as a course. The cat runs and jumps under the same physics as on the timeline (cat-physics.js):
   the bars are one-way platforms it jumps up through and lands on, and there is no ground: falling out of the bottom of
   the timeline costs a life. It starts on the first bar and the bowl sits at the end of the last one. The bars are the
   checks that ran, so nothing is added between them: where the next bar is too far or too high to jump to, ropes hang
   from the top of the timeline to catch, swing on and let go of. Cat food sits on and above the bars and at the ropes.
   Everything is in the course's own coordinates: x from the left of the scrolled content, y from the top of the view;
   inset is the width of the sticky lane labels on the left. */
import {CAT_W,CAT_H,G,RUN,ACCEL,FRICTION,landingOn,standingOn} from './orbit/src/whiskers/cat-physics.js';

export const LIVES=9,JUMP_V=Math.sqrt(2*G*CAT_H*2.6),JUMP_CUT=.4,AIR_CTRL=.55,COYOTE=.09,BUFFER=.12,MAX_FALL=1500;
// The farthest and highest a plain jump is asked to go, well inside a held running jump (about 167 and 109 px).
// A short bar still gives a jump MIN_W px to land on, centred on the bar.
export const HOP_X=96,HOP_Y=78,MIN_W=32,RUNWAY=120,FOOD={kibble:10,gold:25,heart:0},CLEAR_BONUS=50;
// Ropes: the first and last within ROPE_END of the bars, the rest at most ROPE_GAP apart, each hanging so the cat's feet
// are FEET below the line between the bars; the feet hang HANG below the grip, the cat's whole length under its raised paws,
// and as the rope swings the cat leans with it, its body carrying on the rope's line below the paws; the arrows pump the swing; letting go
// adds a hop; a rope just let go of cannot be caught again for REGRAB s.
export const ROPE_GAP=140,ROPE_END=70,ROPE_MIN=40,FEET=8,GRAB=20,HANG=CAT_H*1.22,PUMP=520,SWING_DAMP=.12,SWING_MAX=1.25,LET_GO=.7,REGRAB=.35;

// The ropes that take the cat from bar a to bar b, none when a plain jump or a walk off the end gets there.
export function ropesBetween(a,b,{height=Infinity}={}){
 const apart=b.l>a.r,rise=a.y-b.y;
 if(!apart&&rise<=HOP_Y)return [];
 if(apart&&b.l-a.r<=HOP_X&&rise<=HOP_Y)return [];
 const rope=(x,feet)=>{const len=Math.max(ROPE_MIN,Math.min(height-30,feet-HANG));return {x,top:0,len,key:`rope:${Math.round(x)}:${Math.round(len)}`};};
 if(!apart)return [rope(Math.min(b.r-8,Math.max(b.l+20,a.l+20)),Math.max(b.y+HOP_Y*.6,a.y-HOP_Y*.8))];
 const D=b.l-a.r,x0=a.r+Math.min(D/2,ROPE_END),x1=b.l-Math.min(D/2,ROPE_END),n=x1-x0>ROPE_GAP*.5?1+Math.ceil((x1-x0)/ROPE_GAP):1;
 return Array.from({length:n},(_,i)=>{const x=n===1?(a.r+b.l)/2:x0+(x1-x0)*i/(n-1),f=(x-a.r)/D;return rope(x,a.y+(b.y-a.y)*f+FEET);});
}

// The course from the timeline's bars, given as {l,r,y,tone} in course coordinates.
export function buildCourse(segs,{width,height,inset=0}){
 const bars=segs.filter(s=>s.r-s.l>=10&&s.y>0&&s.y<height-8).map(s=>{const pad=Math.max(0,(MIN_W-(s.r-s.l))/2);return {l:s.l-pad,r:s.r+pad,y:s.y,tone:s.tone||'',kind:s.kind||'',key:`${Math.round(s.l)}:${Math.round(s.y)}`};}).sort((a,b)=>a.l-b.l||a.y-b.y);
 const ropes=[],path=bars.length?[bars[0]]:[];
 // The route: from each bar, on to the bar that starts soonest among those reaching further right.
 for(let cur=bars[0];cur;){const next=bars.filter(b=>b.r>cur.r+8).sort((a,b)=>a.l-b.l||a.y-b.y)[0];if(!next)break;ropes.push(...ropesBetween(cur,next,{height}));path.push(next);cur=next;}
 const first=path[0],goal=path.at(-1);
 return {width,height,inset,bars,ropes,path,goal,
  start:first&&{x:first.l+Math.min(16,(first.r-first.l)/2),y:first.y,on:first},end:goal?Math.min(goal.r-10,width-CAT_W/2-8):width-28};
}
export const surfacesOf=c=>c.bars;

// Cat food, the same for a course every time and kept sparse however many rounds the PR had: about one bar in
// FOOD_EVERY that is long enough to land on gets a piece, spread along the course, FOOD_MAX at most, and gold high over
// the GOLD_MAX longest bars, which takes a held jump to reach.
export const FOOD_MIN_W=40,GOLD_MIN_W=160,FOOD_EVERY=3,FOOD_MAX=8,GOLD_MAX=2;
export function placeFood(c){
 const out=new Map(),add=(kind,x,y)=>{const id=`${kind}:${Math.round(x)}:${Math.round(y)}`;if(!out.has(id))out.set(id,{id,kind,x,y});};
 const ok=c.bars.filter(b=>b.r-b.l>=FOOD_MIN_W),n=Math.min(FOOD_MAX,Math.ceil(ok.length/FOOD_EVERY));
 for(let i=0;i<n;i++){const b=ok[Math.floor((i+.5)*ok.length/n)];add('kibble',(b.l+b.r)/2,b.y-14);}
 for(const b of ok.filter(b=>b.r-b.l>=GOLD_MIN_W).sort((a,b)=>b.r-b.l-(a.r-a.l)||a.l-b.l).slice(0,GOLD_MAX))add('gold',(b.l+b.r)/2,b.y-CAT_H*2.2);
 return [...out.values()].sort((a,b)=>a.x-b.x);
}
// What else lies on the course: on a long course, a heart halfway along that gives back a lost life.
export const HEART_PATH=6;
export function placePickups(c){
 const out=[];
 if(c.path.length>=HEART_PATH){const b=c.path[Math.floor(c.path.length/2)];out.push({id:`heart:${Math.round(b.l)}`,kind:'heart',x:b.l+(b.r-b.l)*.25,y:b.y-CAT_H*1.6});}
 return out;
}

// Checkpoint flags along the route, a third and two thirds of the way, and on the bar before the Merge Kraken: losing every
// life starts the cat again at the last flag it reached, with all its lives back, not at the start of the course.
export function placeFlags(c,foes=[]){
 const n=c.path.length,at=[];if(n>=4)at.push(c.path[Math.floor(n/3)],c.path[Math.floor(2*n/3)]);
 if(foes.some(f=>f.kind==='king')&&n>2)at.push(c.path.at(-2));
 return [...new Set(at)].filter(b=>b&&b!==c.path[0]&&b!==c.goal).map(b=>({id:`flag:${b.key}`,bar:b,x:b.l+12,y:b.y}));
}
// The flag the cat has just reached: standing on its bar at or past the pole.
export const flagReached=(p,flags,seen)=>flags.find(f=>!seen.has(f.id)&&p.ground?.key===f.bar.key&&p.x>=f.x-6)||null;
// Where the rope's grip is and how fast it moves, for a cat holding it at length L and angle th.
export const ropePoint=(r,L,th)=>({x:r.x+L*Math.sin(th),y:r.top+L*Math.cos(th)});
// Where the feet of a cat hanging there are: it leans about a point a quarter of its height above its feet.
export const hangPoint=(r,L,th)=>{const at=ropePoint(r,L,th),k=HANG-CAT_H/4;return {x:at.x+k*Math.sin(th),y:at.y+k*Math.cos(th)+CAT_H/4};};

// One step of the player: run with the arrows, jump with Space (a tap hops, a hold goes higher), Down drops through a bar.
// In the air it catches any rope its paws reach; on a rope the arrows pump the swing and Space lets go.
export function stepPlayer(p,input,dt,surf,{left=CAT_W/2,right=Infinity,ropes=[]}={}){
 const dir=(input.right?1:0)-(input.left?1:0),acc=ACCEL*2.2*(p.ground?1:AIR_CTRL);if(dir)p.face=dir;
 p.regrab=Math.max(0,(p.regrab||0)-dt);
 if(p.rope){const r=p.rope,L=p.ropeLen;
  if(input.pressed){const w=p.w*L;p.vx=w*Math.cos(p.th)+dir*40;p.vy=-w*Math.sin(p.th)-JUMP_V*LET_GO;
   p.lastRope=r.key;p.regrab=REGRAB;p.rope=null;p.cut=false;p.buffer=0;return {jumped:true,landed:false,let:true};}
  p.w+=(-(G/L)*Math.sin(p.th)+dir*PUMP/L*Math.cos(p.th))*dt;p.w*=1-SWING_DAMP*dt;p.th+=p.w*dt;
  if(Math.abs(p.th)>SWING_MAX){p.th=Math.sign(p.th)*SWING_MAX;p.w=0;}
  const at=hangPoint(r,L,p.th);p.x=at.x;p.y=at.y;p.vx=p.w*L*Math.cos(p.th);p.vy=-p.w*L*Math.sin(p.th);
  return {jumped:false,landed:false,swinging:true};}
 if(dir)p.vx+=Math.sign(dir*RUN-p.vx)*Math.min(Math.abs(dir*RUN-p.vx),acc*dt);
 else if(p.ground){const dv=FRICTION*dt;p.vx=Math.abs(p.vx)<=dv?0:p.vx-Math.sign(p.vx)*dv;}
 p.buffer=input.pressed?BUFFER:Math.max(0,(p.buffer||0)-dt);
 p.coyote=p.ground?COYOTE:Math.max(0,(p.coyote||0)-dt);
 p.drop=Math.max(0,(p.drop||0)-dt);
 let jumped=false,landed=false;
 // Down only drops through to something below, so it is never a way to fall out of the course.
 if(input.down&&p.ground&&surf.some(o=>o!==p.ground&&o.y>p.y+4&&p.x>=o.l&&p.x<=o.r)){p.dropKey=p.ground.key;p.drop=.25;p.ground=null;p.coyote=0;}
 if(p.buffer>0&&p.coyote>0){p.vy=-JUMP_V;p.ground=null;p.coyote=0;p.buffer=0;p.cut=false;jumped=true;}
 if(!input.jump&&p.vy<0&&!p.cut){p.vy*=JUMP_CUT;p.cut=true;}
 const clamp=()=>{if(p.x<left){p.x=left;p.vx=Math.max(0,p.vx);}else if(p.x>right){p.x=right;p.vx=Math.min(0,p.vx);}};
 const open=p.drop>0?surf.filter(s=>s.key!==p.dropKey):surf;
 if(p.ground){p.x+=p.vx*dt;clamp();const on=standingOn(open,p.x,p.y,3);if(on){p.ground=on;p.y=on.y;}else p.ground=null;}
 else{const y0=p.y;p.vy=Math.min(MAX_FALL,p.vy+G*dt);p.x+=p.vx*dt;p.y+=p.vy*dt;clamp();
  if(p.vy>0){const hit=landingOn(open,p.x,y0,p.y);if(hit){p.y=hit.y;p.vy=0;p.ground=hit;landed=true;}}
  if(!p.ground){const paw=p.y-HANG;
   for(const r of ropes){if(p.regrab>0&&r.key===p.lastRope)continue;const tip=r.top+r.len;
    if(paw<r.top+r.len*.4||paw>tip+GRAB)continue;const L=Math.min(r.len,Math.max(r.len*.4,paw-r.top)),th=Math.asin(Math.max(-.9,Math.min(.9,(p.x-r.x)/L)));
    if(Math.abs(ropePoint(r,L,th).x-p.x)>GRAB||Math.abs(p.x-r.x)>GRAB+L*.4)continue;
    Object.assign(p,{rope:r,ropeLen:L,th,w:(p.vx*Math.cos(th)-p.vy*Math.sin(th))/L,ground:null,buffer:0});return {jumped,landed,caught:true};}}}
 return {jumped,landed};
}
export const player=c=>({x:c.start.x,y:c.start.y,vx:0,vy:0,ground:c.start.on||null,face:1,coyote:0,buffer:0,drop:0,cut:true,rope:null});

// The food the cat's body touches this step, marked as got.
export function collect(p,food,got){
 const hit=[];for(const f of food){if(got.has(f.id))continue;
  if(Math.abs(f.x-p.x)<CAT_W/2&&f.y>p.y-CAT_H-8&&f.y<p.y+6){got.add(f.id);hit.push(f);}}
 return hit;
}
export const points=list=>list.reduce((n,f)=>n+(FOOD[f.kind]||0),0);
export const fellOut=(p,c)=>p.y>c.height+CAT_H;
export const cleared=(p,c)=>Boolean(c.goal)&&p.ground?.key===c.goal.key&&p.x>=c.end-6;
// Where a lost life starts again: the last bar it stood on, a run-up back from the edge it fell from, so the
// next try can take the jump at speed instead of standing at the lip.
export const safeSpot=(p,s)=>({x:Math.max(s.l+16,Math.min(s.r-RUNWAY,p.x)),y:s.y});
// The stage after this PR in the row of PRs under the timeline, or null after the last one.
export function nextStage(ids,current){const i=ids.indexOf(current);return i>=0&&i<ids.length-1?ids[i+1]:null;}
// Best scores, per PR and for a whole run, kept in the browser.
export function recordBest(best,{id,stage,total}){const out={total:Math.max(best?.total||0,total||0),pr:{...(best?.pr||{})}};
 if(id&&stage!=null)out.pr[id]=Math.max(out.pr[id]||0,stage);return out;}
// The camera keeps the cat a little left of the middle of what the lane labels (inset) leave in view.
export const camera=(x,viewW,width,inset=0)=>Math.max(0,Math.min(Math.max(0,width-viewW),x-inset-(viewW-inset)*.4));

/* The project's own words, for naming what the cat meets: the nouns its findings keep coming back to (CA, sandbox,
   MCP...), most frequent first, with words that only describe a finding left out. */
const STOP=new Set('the a an and or to of for in on at by with without from into onto that this these those its it is are be was were can cannot does do not no new still only after before when then than uses use used has have had must should would could through via path paths procedure procedures replacement guidance guide link links page pages section sections step steps documented documentation document missing users user tells applies changed change changes existing omits omit removes remove targets target route routes required requires require add adds added ensure enable enabled real recorded selections duplicates incorrectly depends directs retains superseded nonexistent checked target usable provide provides newly supplied same other more less any all each every finding findings issue issues error errors file files line lines code test tests check checks run runs fix fixes make makes copy copies command commands replay inconsistent retains'.split(' '));
export function pickWords(titles=[],n=8){
 const count=new Map();
 for(const t of titles){const clean=String(t||'').replace(/<[^>]*>|https?:\/\/\S+/g,' ');
  clean.split(/[^A-Za-z0-9-]+/).forEach((w,at)=>{if(!w||/^\d+$/.test(w))return;const acr=/^[A-Z]{2,5}$/.test(w),name=at>0&&/^[A-Z][a-z]/.test(w),k=acr||name?w:w.toLowerCase().replace(/-+$/,'');
   if(STOP.has(k.toLowerCase())||!acr&&k.length<4||k.length>12||k.includes('-'))return;count.set(k,(count.get(k)||0)+1);});}
 return [...count].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0])).slice(0,n).map(([w])=>w);
}
// What the creatures on the waits are called: how agents get things wrong, of the project's own words.
export const AGENT_WOES=['stale','flaky','leaked','drifted','looping','orphan','phantom','racy'],AGENT_NOUNS=['prompt','context','token','tool call','agent','commit'];
export function goonName(words,i){const w=words.length?words:AGENT_NOUNS,noun=w[(i*3)%w.length],adj=AGENT_WOES[i%AGENT_WOES.length];
 return `${adj} ${noun}`.length<=16?`${adj} ${noun}`:noun;}
/* Foes, from the PR's real trouble, so a PR that struggled is a harder stage, and a different foe on each failure so a
   PR with many rounds does not repeat itself. The failed checks' bars take turns: a glitch walks one, a drone swoops over the
   next, a dillo scuttles fast along the one after. A rabbit hops on each CodeRabbit bar that failed. Land on any of them
   to squash it or shoot it; touch it any other way and it costs a life. The failed PR Advisor bars take turns too,
   a dozen at most: spikes, then a flame jet that burns in bursts; neither can be squashed. Every stage ends
   with the Merge Kraken, a crowned purple kraken, hovering over the bowl at its last repair round and breathing fire; it
   takes BOSS_PER shots per finding of that round, between BOSS_MIN and BOSS_MAX (a stomp counts two); at half its life it gets angry,
   moves faster and breathes a fan of three; the bowl only counts once it is beaten. */
export const FOE_W={glitch:28,drone:32,dillo:32,rabbit:24,spike:12,jet:14,king:54,fire:18,roll:22,drop:20},FOE_H={glitch:24,drone:22,dillo:22,rabbit:30,spike:10,jet:30,king:48,fire:14,roll:18,drop:20};
export const FAIL_FOES=['glitch','drone','dillo'],ADVISOR_FOES=['spike','jet'],SPEED={glitch:40,drone:55,dillo:95};
export const GLITCH_SPEED=SPEED.glitch,RABBIT_HOP=46,RABBIT_EVERY=1.4,FIRE_EVERY=2.4,FIRE_SPEED=170,FAR_EVERY=3.2,FAR_SPEED=230,NEAR=520,STOMP=30,BOSS_PER=3,BOSS_MIN=6,BOSS_MAX=18,ANGRY_EVERY=1.3,MAX_BUGS=8,MAX_SPIKES=12;
export const DRONE_SWOOP=22,JET_EVERY=2.2,JET_ON=.8,SQUASH=['glitch','drone','dillo','rabbit','king','roll'],AIM_VY=140;
// Where the Merge Kraken's mouth is: low on its face, turned toward the way it faces (where the cat draws the kraken's mouth).
export const mouth=f=>({x:f.x+(f.dir||-1)*14,y:f.y-21});
export const HOVER=56,SLAM_EVERY=5.5,SLAM_REST=1.6;
/* The long stretches a PR spent waiting are not empty running: every long bar that passed gets something every few
   hundred px and a shorter one gets one in its middle, from the work the bar stands for. On CI and repair bars little creatures waddle back and forth, named after
   the project's own trouble the way an agent gets it wrong (stale CA, flaky sandbox...): stomp them or shoot them. On
   E2E bars a computer mouse scurries about for the cat to catch. Review comments drop on the PR Advisor and CodeRabbit
   bars and container images on the Images bars: each shows where it will land, then falls (step aside). Nothing flies
   in on its own; what flies comes from the Merge Kraken's mouth. */
export const HAZARD={ci:['roll','goon'],agent:['roll','goon'],e2e:['roll','\u{1F5B1}\uFE0F'],images:['drop','\u{1F4E6}'],advisor:['drop','\u{1F4AC}'],rabbit:['drop','\u{1F4AC}']};
export const HAZ_MIN=240,HAZ_SHORT=90,HAZ_GAP=250,HAZ_EDGE=110,MAX_HAZ=60,ROLL_SPAN=70,ROLL_SPEED=75,DROP_EVERY=2.8,DROP_WARN=.8,DROP_FALL=.35,DROP_REST=.4,DROP_H=110;
export function placeHazards(c,{words=[]}={}){
 const out=[],start=c.path[0];let n=0;
 for(const b of c.bars){const [kind,look]=HAZARD[b.kind]||HAZARD.ci,w=b.r-b.l;if(b.tone==='fail'||b===c.goal||w<HAZ_SHORT||b===start&&w<HAZ_MIN)continue;
  for(let x=w<HAZ_MIN?(b.l+b.r)/2:b.l+(b===start?HAZ_EDGE+80:HAZ_EDGE),i=0;i===0||x<=b.r-HAZ_EDGE;i++){
   const goon=look==='goon';
   out.push({id:`${kind}:${b.key}:${i}`,kind,...goon?{goon:true,name:goonName(words,n++)}:{icon:look},bar:b,x0:x,x,y:b.y,dir:i%2?-1:1,t:(i*.83+b.l*.001)%3,on:kind==='roll',alive:true});
   x+=HAZ_GAP+(i*37+Math.round(b.l))%3*40;}}
 // Past MAX_HAZ, an even pick along the whole course, so the far end is not left empty.
 return out.length<=MAX_HAZ?out:Array.from({length:MAX_HAZ},(_,k)=>out[Math.floor((k+.5)*out.length/MAX_HAZ)]);
}
export function placeFoes(c,{boss=null}={}){
 const out=[],fails=c.bars.filter(b=>b.tone==='fail'&&b.r-b.l>=48&&b!==c.path[0]);
 fails.filter(b=>b.kind!=='advisor'&&b.kind!=='rabbit').slice(0,MAX_BUGS).forEach((b,i)=>{const kind=FAIL_FOES[i%FAIL_FOES.length];
  out.push({id:`${kind}:${b.key}`,kind,bar:b,x:(b.l+b.r)/2,y:kind==='drone'?b.y-DRONE_SWOOP:b.y,dir:i%2?-1:1,t:i*.7,alive:true});});
 for(const b of fails.filter(b=>b.kind==='rabbit'))out.push({id:`rabbit:${b.key}`,kind:'rabbit',bar:b,x:(b.l+b.r)/2,y:b.y,dir:-1,t:0,alive:true});
 fails.filter(b=>b.kind==='advisor').slice(0,MAX_SPIKES).forEach((b,i)=>{const kind=ADVISOR_FOES[i%ADVISOR_FOES.length];
  out.push({id:`${kind}:${b.key}`,kind,bar:b,x:b.l+(b.r-b.l)*.7,y:b.y,t:i*.9,on:kind==='spike',alive:true});});
 out.push(...placeHazards(c,{words:pickWords(boss?.all||boss?.titles||[])}));
 if(c.goal){const fail=c.bars.some(b=>b.tone==='fail'),titles=boss?.titles?.length?boss.titles:[fail?'Failing check':'Final review'],hp=Math.max(BOSS_MIN,Math.min(BOSS_MAX,titles.length*BOSS_PER));
  const home=Math.max(c.goal.l+FOE_W.king/2,c.end-70);
  out.push({id:'king',kind:'king',bar:c.goal,home,x:home,y:c.goal.y-HOVER,hp,max:hp,name:boss?.name||(fail?'the last failure':'Final review'),titles,fired:0,cool:FIRE_EVERY*.6,hurt:0,alive:true});}
 return out;
}
// The foes for a course read again as the live timeline grows: placed on the new bars, with the king over the new bowl,
// keeping what the cat already beat, the king's lives and the fire in the air.
export function keepFoes(next,prev=[]){
 const old=new Map(prev.map(f=>[f.id,f]));
 return [...next.map(f=>{const o=old.get(f.id);return o?Object.assign(f,{alive:o.alive,hp:o.hp??f.hp,hurt:o.hurt||0,fired:o.fired||0,cool:o.cool??f.cool}):f;}),...prev.filter(f=>f.kind==='fire'&&f.alive)];
}
const box=f=>({l:f.x-FOE_W[f.kind]/2,r:f.x+FOE_W[f.kind]/2,t:f.y-FOE_H[f.kind],b:f.y});
const pace=(f,v,dt)=>{f.x+=f.dir*v*dt;if(f.x>f.bar.r-10){f.x=f.bar.r-10;f.dir=-1;}else if(f.x<f.bar.l+10){f.x=f.bar.l+10;f.dir=1;}};
// One step of every foe; the Merge Kraken's new fireballs are added to the list. It turns to face the cat and breathes
// them from its mouth, aimed at the cat, once the cat is NEAR or within a view's width (view) of it.
// A sliding shell knocks out what it runs into on its bar; those are added to knocked.
export function stepFoes(foes,dt,p,{view=0,knocked=[]}={}){
 for(const f of [...foes]){if(!f.alive)continue;
  if(f.shell){f.safe=Math.max(0,(f.safe||0)-dt);if(!f.vx)continue;f.x+=f.vx*dt;
   if(f.x<f.bar.l-4||f.x>f.bar.r+4){f.alive=false;continue;}
   for(const o of foes)if(o!==f&&o.alive&&o.bar===f.bar&&SQUASH.includes(o.kind)&&o.kind!=='king'&&Math.abs(o.x-f.x)<(FOE_W[o.kind]+FOE_W.dillo)/2){o.alive=false;knocked.push(o);}}
  else if(f.kind==='glitch'||f.kind==='dillo')pace(f,SPEED[f.kind],dt);
  else if(f.kind==='roll'){f.x+=f.dir*ROLL_SPEED*dt;const lo=Math.max(f.bar.l+10,f.x0-ROLL_SPAN),hi=Math.min(f.bar.r-10,f.x0+ROLL_SPAN);if(f.x>hi){f.x=hi;f.dir=-1;}else if(f.x<lo){f.x=lo;f.dir=1;}}
  else if(f.kind==='drop'){f.t=(f.t+dt)%DROP_EVERY;const top=Math.max(18,f.bar.y-DROP_H),fall=f.t-DROP_WARN;f.warn=fall<0;f.on=fall>=0&&fall<DROP_FALL+DROP_REST;
   f.y=f.warn?top:Math.min(f.bar.y,top+(f.bar.y-top)*Math.min(1,fall/DROP_FALL)**2);}
  else if(f.kind==='drone'){pace(f,SPEED.drone,dt);f.t+=dt;f.y=f.bar.y-DRONE_SWOOP+Math.sin(f.t*2.4)*DRONE_SWOOP*.9;}
  else if(f.kind==='jet'){f.t=(f.t+dt)%JET_EVERY;f.on=f.t<JET_ON;}
  else if(f.kind==='rabbit'){f.t=(f.t+dt)%RABBIT_EVERY;const k=f.t/RABBIT_EVERY,hop=k<.45?Math.sin(k/.45*Math.PI):0;
   if(k<.45)f.x=Math.max(f.bar.l+10,Math.min(f.bar.r-10,f.x+f.dir*60*dt));else if(k>.95&&(f.x<=f.bar.l+10||f.x>=f.bar.r-10||Math.random()<.3))f.dir=-f.dir;
   f.y=f.bar.y-hop*RABBIT_HOP;}
  else if(f.kind==='king'){f.hurt=Math.max(0,f.hurt-dt);f.breath=Math.max(0,(f.breath||0)-dt);f.angry=f.hp<=f.max/2;const k=f.angry?1.6:1;
   // With the cat close, every SLAM_EVERY s it sinks onto its bar, worn out, for SLAM_REST s: the time to stomp it.
   const T=f.angry?SLAM_EVERY*.75:SLAM_EVERY;if(p&&Math.abs(p.x-f.x)<NEAR)f.cycle=(f.cycle||0)+dt;f.low=(f.cycle||0)%T>T-SLAM_REST;
   if(!f.low){f.phase=(f.phase||0)+dt;f.x=f.home+Math.sin(f.phase*.9*k)*(f.angry?70:45);}
   const want=f.low?f.bar.y:f.bar.y-HOVER+Math.sin((f.phase||0)*1.7*k)*(f.angry?26:14);f.y+=(want-f.y)*Math.min(1,dt*(f.low?14:6));
   if(p&&!f.low)f.dir=p.x<f.x?-1:1;
   if(!f.low)f.cool-=dt;if(f.cool<=0&&p){const dx=Math.abs(p.x-f.x),near=dx<NEAR;
    if(near||dx<view){const at=mouth(f),speed=near?FIRE_SPEED:FAR_SPEED,t=Math.max(.2,Math.abs(p.x-at.x)/speed),aim=Math.max(-AIM_VY,Math.min(AIM_VY,(p.y-CAT_H*.5-at.y)/t));
     f.cool=near?f.angry?ANGRY_EVERY:FIRE_EVERY:FAR_EVERY;f.fired++;f.breath=.45;
     // Angry and close, it breathes a fan of three.
     for(const vy of near&&f.angry?[-70,0,70]:[0])foes.push({id:`fire:${f.fired}:${vy}`,kind:'fire',x:at.x,y:at.y+FOE_H.fire/2,dir:f.dir,vx:f.dir*speed,vy:aim+vy,life:t+1,alive:true});}}}
  else if(f.kind==='fire'){f.x+=f.vx*dt;f.y+=(f.vy||0)*dt;f.life-=dt;if(f.life<=0)f.alive=false;}
 }
 for(let i=foes.length-1;i>=0;i--)if(!foes[i].alive&&foes[i].kind==='fire')foes.splice(i,1);
 return foes;
}
// What the cat's body touching a foe does: 'stomp' when it comes down on top of one that can be stomped, 'kick' when
// it walks into a shell lying still, else 'hurt'. A flame jet between bursts, and a shell just kicked, are safe.
export function touchFoes(p,foes){
 const cat={l:p.x-CAT_W/2+4,r:p.x+CAT_W/2-4,t:p.y-CAT_H+4,b:p.y};
 for(const f of foes){if(!f.alive||f.kind==='king'&&f.hurt>0||f.on===false||f.safe>0)continue;const o=box(f);
  if(cat.r<o.l||cat.l>o.r||cat.b<o.t||cat.t>o.b)continue;
  const top=p.vy>0&&cat.b-o.t<=STOMP&&SQUASH.includes(f.kind);
  return {foe:f,hit:top?'stomp':f.shell&&!f.vx?'kick':'hurt'};}
 return null;
}
// One hit on a foe, from a stomp or a shot: the king loses dmg of its life and flinches for stun s, anything else is
// beaten. The points it is worth.
export function hitFoe(f,{dmg=1,stun=.12}={}){
 if(f.kind==='king'){f.hp=Math.max(0,f.hp-dmg);f.hurt=stun;if(f.hp<=0)f.alive=false;return f.alive?5:200;}
 f.alive=false;return f.kind==='fire'?5:20;
}
// A stomp: the foe takes a hit, two off the king, and the cat bounces off. A dillo rolls up into a ball instead; a
// ball lying still is kicked away from the cat, and a rolling one stops.
export const SHELL_SPEED=330;
export function kick(p,f){f.vx=(f.x>=p.x?1:-1)*SHELL_SPEED;f.safe=.25;return 10;}
export function stomp(p,f){p.vy=-JUMP_V*.75;p.ground=null;p.cut=false;
 if(f.kind==='dillo'){if(!f.shell){f.shell=true;f.vx=0;f.safe=.2;return 20;}if(f.vx){f.vx=0;f.safe=.2;return 10;}return kick(p,f);}
 return hitFoe(f,f.kind==='king'?{dmg:2,stun:1}:{});}
export const bossLeft=foes=>foes.some(f=>f.kind==='king'&&f.alive);

// Shots: the cat fires a green check the way it faces, straight and fast, as often as SHOT_COOL allows; it beats
// anything that can be squashed, takes one off the king's life and puts out a fireball.
export const SHOT_SPEED=460,SHOT_LIFE=.9,SHOT_R=8,SHOT_COOL=.25,SHOT_SEEK=260,SHOT_TURN=220;
export function shoot(p,n=0){const dir=p.face||1;return {id:`shot:${n}`,kind:'shot',x:p.x+dir*CAT_W*.4,y:p.y-CAT_H*.55,vx:dir*SHOT_SPEED+p.vx*.25,life:SHOT_LIFE,alive:true};}
// One step of the shots in flight; the foes they hit this step, with the points each was worth.
export function stepShots(shots,dt,foes){
 const hits=[];
 const can=f=>f.alive&&f.on!==false&&(SQUASH.includes(f.kind)||f.kind==='fire')&&!(f.kind==='king'&&f.hurt>0);
 for(const y of shots){if(!y.alive)continue;y.x+=y.vx*dt;y.life-=dt;if(y.life<=0){y.alive=false;continue;}
  let aim=null,best=SHOT_SEEK;for(const f of foes){if(!can(f))continue;const dx=(f.x-y.x)*Math.sign(y.vx);if(dx>0&&dx<best){best=dx;aim=f;}}
  if(aim){const o=box(aim),want=(o.t+o.b)/2-y.y;y.y+=Math.sign(want)*Math.min(Math.abs(want),SHOT_TURN*dt);}
  for(const f of foes){if(!can(f))continue;const o=box(f);
   if(y.x<o.l-SHOT_R||y.x>o.r+SHOT_R||y.y<o.t-SHOT_R||y.y>o.b+SHOT_R)continue;y.alive=false;hits.push({foe:f,points:hitFoe(f)});break;}}
 for(let i=shots.length-1;i>=0;i--)if(!shots[i].alive)shots.splice(i,1);
 return hits;
}

/* The rest of the platformer rules, with this game's own cast. Treat boxes float over the longer bars on the route, a
   jump's height up: bump one from below and it gives a coin, or on every BOX_POWER'th box and the last box before the
   Merge Kraken a laser pointer: the cat grows big and can shoot, a hit takes the laser and leaves it big, and a second
   hit shrinks it instead of costing a life. A laser pointer also waits at each checkpoint flag. On a long course one box holds a golden
   fish: STAR s of being untouchable, knocking out whatever it runs into. Boxes are solid on top. Every COINS_LIFE
   coins give a life back; stomps in a row before touching down score more each time, the last ones a life; and
   each stage runs on a clock. */
export const BOX_TOP=40,BOX=20,BOX_UP=CAT_H+28,BOX_MIN_W=110,BOX_EVERY=2,BOX_POWER=2,FISH_PATH=8,STAR=8,COINS_LIFE=25,CHAIN=[20,40,80,100,160,200,400,800];
export function placeBoxes(c){
 const out=[],path=c.path.filter(b=>b!==c.goal),near=c.path.at(-2),ok=b=>{const x=(b.l+b.r)/2,top=b.y-BOX_UP-BOX;
  return b.r-b.l>=BOX_MIN_W&&top>=BOX_TOP&&!c.bars.some(o=>o!==b&&o.l<x+BOX/2+CAT_W&&o.r>x-BOX/2-CAT_W&&o.y<b.y&&o.y>top-CAT_H*1.5);};
 const pick=path.filter(ok).filter((b,i)=>i%BOX_EVERY===0||b===near);
 const fish=path.length>=FISH_PATH?pick[Math.floor(pick.length/2)]:null;
 pick.forEach((b,i)=>{const x=(b.l+b.r)/2,bottom=b.y-BOX_UP,id=`box:${b.key}`;
  out.push({id,x,y:bottom,top:bottom-BOX,bar:b,kind:b===fish?'fish':b===near||i%BOX_POWER===BOX_POWER-1?'power':'coin',used:false,surf:{l:x-BOX/2,r:x+BOX/2,y:bottom-BOX,key:id,box:true}});});
 return out;
}
// A laser pointer at each checkpoint flag, so a cat that lost it can get it back, and one that always waits at the start
// of the Merge Kraken's bar, so the fight can always be won.
export const arenaPower=c=>[...placeFlags(c).map(f=>({id:`pow:${f.id}`,kind:'laser',x:f.x+28,y:f.y,alive:true})),
 ...(c.goal&&c.path.length>1?[{id:'pow:arena',kind:'laser',x:c.goal.l+24,y:c.goal.y,alive:true}]:[])];
// The boxes for a course read again as the live timeline grows, keeping the ones already bumped.
export const keepBoxes=(next,prev=[])=>{const used=new Set(prev.filter(b=>b.used).map(b=>b.id));for(const b of next)b.used=used.has(b.id);return next;};
// The box the cat's head bumps this step (y0: where its feet were before the step): rising into its underside from
// below. The jump stops there.
export function bumpBox(p,boxes,y0){
 if(p.vy>=0)return null;const head=p.y-CAT_H,was=y0-CAT_H;
 const b=boxes.find(b=>head<=b.y&&was>=b.y-2&&Math.abs(p.x-b.x)<BOX/2+CAT_W*.22);if(!b)return null;
 p.y=b.y+CAT_H;p.vy=0;p.cut=true;return b;
}
// What a bumped box gives: a coin, a laser pointer or the fish. The box is used up.
export function openBox(b){if(b.used)return null;b.used=true;
 if(b.kind==='coin')return {kind:'coin'};
 return {id:`pow:${b.id}`,kind:b.kind==='fish'?'fish':'laser',x:b.x,y:b.top,alive:true};}
// A power-up the cat touches; what it then is. A fish leaves its size as it is.
export const grabPower=(p,items)=>items.find(i=>i.alive&&Math.abs(i.x-p.x)<CAT_W/2&&i.y>p.y-CAT_H-10&&i.y<p.y+8)||null;
export const powerAfter=(power,item)=>item==='catnip'?(power==='small'?'big':power):item==='laser'?'laser':power;
// A hit: a laser cat loses the laser and stays big, a big one shrinks, and both keep their life; a small one loses it.
export const hurtPower=power=>power==='laser'?'big':power==='big'?'small':null;
// The points for the n-th stomp in a row, and whether it is worth a life instead.
export const chainPoints=n=>n<CHAIN.length?{points:CHAIN[n],life:false}:{points:0,life:true};
// The stage's clock: longer courses get longer, between STAGE_MIN and STAGE_MAX s.
export const STAGE_MIN=100,STAGE_MAX=400;
export const stageTime=c=>Math.max(STAGE_MIN,Math.min(STAGE_MAX,Math.round(c.width/RUN*4)));
