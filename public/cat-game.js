/* Game mode: the Agent Timeline as a course. The cat runs and jumps under the same physics as on the timeline (cat-physics.js):
   the bars are one-way platforms it jumps up through and lands on, and there is no ground: falling out of the bottom of
   the timeline costs a life. It starts on the first bar and the bowl sits at the end of the last one. The bars are the
   checks that ran, so nothing is added between them: where the next bar is too far or too high to jump to, ropes hang
   from the top of the timeline to catch, swing on and let go of. Cat food sits on and above the bars and at the ropes.
   Everything is in the course's own coordinates: x from the left of the scrolled content, y from the top of the view;
   inset is the width of the sticky lane labels on the left. */
import {CAT_W,CAT_H,G,RUN,ACCEL,FRICTION,landingOn,standingOn} from './cat-physics.js';

export const LIVES=9,JUMP_V=Math.sqrt(2*G*CAT_H*2.6),JUMP_CUT=.4,AIR_CTRL=.55,COYOTE=.09,BUFFER=.12,MAX_FALL=1500;
// The farthest and highest a plain jump is asked to go, well inside a held running jump (about 167 and 109 px).
// A short bar still gives a jump MIN_W px to land on, centred on the bar.
export const HOP_X=96,HOP_Y=78,MIN_W=32,RUNWAY=120,FOOD={kibble:10,gold:25},CLEAR_BONUS=50;
// Ropes: the first and last within ROPE_END of the bars, the rest at most ROPE_GAP apart, each hanging so the cat's feet
// are FEET below the line between the bars; the paws hang HANG below the grip; the arrows pump the swing; letting go
// adds a hop; a rope just let go of cannot be caught again for REGRAB s.
export const ROPE_GAP=140,ROPE_END=70,ROPE_MIN=40,FEET=8,GRAB=20,HANG=CAT_H*.75,PUMP=520,SWING_DAMP=.12,SWING_MAX=1.25,LET_GO=.7,REGRAB=.35;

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
 const bars=segs.filter(s=>s.r-s.l>=10&&s.y>0&&s.y<height-8).map(s=>{const pad=Math.max(0,(MIN_W-(s.r-s.l))/2);return {l:s.l-pad,r:s.r+pad,y:s.y,tone:s.tone||'',key:`${Math.round(s.l)}:${Math.round(s.y)}`};}).sort((a,b)=>a.l-b.l||a.y-b.y);
 const ropes=[],path=bars.length?[bars[0]]:[];
 // The route: from each bar, on to the bar that starts soonest among those reaching further right.
 for(let cur=bars[0];cur;){const next=bars.filter(b=>b.r>cur.r+8).sort((a,b)=>a.l-b.l||a.y-b.y)[0];if(!next)break;ropes.push(...ropesBetween(cur,next,{height}));path.push(next);cur=next;}
 const first=path[0],goal=path.at(-1);
 return {width,height,inset,bars,ropes,path,goal,
  start:first&&{x:first.l+Math.min(16,(first.r-first.l)/2),y:first.y,on:first},end:goal?goal.r-10:width-28};
}
export const surfacesOf=c=>c.bars;

// Cat food, the same for a course every time and kept sparse: one piece on each bar long enough to land on, a second on
// a long failed one, and a gold piece high over each very long bar that takes a held jump to reach.
export const FOOD_MIN_W=40,GOLD_MIN_W=160;
export function placeFood(c){
 const out=new Map(),add=(kind,x,y)=>{const id=`${kind}:${Math.round(x)}:${Math.round(y)}`;if(!out.has(id))out.set(id,{id,kind,x,y});};
 for(const b of c.bars){const w=b.r-b.l;if(w<FOOD_MIN_W)continue;
  if(b.tone==='fail'&&w>=120){add('kibble',b.l+w/3,b.y-14);add('kibble',b.l+2*w/3,b.y-14);}else add('kibble',(b.l+b.r)/2,b.y-14);
  if(w>=GOLD_MIN_W)add('gold',(b.l+b.r)/2,b.y-CAT_H*2.2);}
 return [...out.values()].sort((a,b)=>a.x-b.x);
}

// Where the rope's grip is and how fast it moves, for a cat holding it at length L and angle th.
export const ropePoint=(r,L,th)=>({x:r.x+L*Math.sin(th),y:r.top+L*Math.cos(th)});

// One step of the player: run with the arrows, jump with Space (a tap hops, a hold goes higher), Down drops through a bar.
// In the air it catches any rope its paws reach; on a rope the arrows pump the swing and Space lets go.
export function stepPlayer(p,input,dt,surf,{left=CAT_W/2,right=Infinity,ropes=[]}={}){
 const dir=(input.right?1:0)-(input.left?1:0),acc=ACCEL*2.2*(p.ground?1:AIR_CTRL);
 p.regrab=Math.max(0,(p.regrab||0)-dt);
 if(p.rope){const r=p.rope,L=p.ropeLen;
  if(input.pressed){const w=p.w*L;p.vx=w*Math.cos(p.th)+dir*40;p.vy=-w*Math.sin(p.th)-JUMP_V*LET_GO;
   p.lastRope=r.key;p.regrab=REGRAB;p.rope=null;p.cut=false;p.buffer=0;return {jumped:true,landed:false,let:true};}
  p.w+=(-(G/L)*Math.sin(p.th)+dir*PUMP/L*Math.cos(p.th))*dt;p.w*=1-SWING_DAMP*dt;p.th+=p.w*dt;
  if(Math.abs(p.th)>SWING_MAX){p.th=Math.sign(p.th)*SWING_MAX;p.w=0;}
  const at=ropePoint(r,L,p.th);p.x=at.x;p.y=at.y+HANG;p.vx=p.w*L*Math.cos(p.th);p.vy=-p.w*L*Math.sin(p.th);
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
export const player=c=>({x:c.start.x,y:c.start.y,vx:0,vy:0,ground:c.start.on||null,coyote:0,buffer:0,drop:0,cut:true,rope:null});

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
