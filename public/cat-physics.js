// The timeline cat's physics: one body under gravity on one-way platforms (the timeline's bars) above a floor. 1 m is
// 168 px and gravity is 9.8 m/s² in those units, so the cat is a big kitten about 30 cm tall. A real cat
// clears four to five times its height from a crouch, but it picks easy hops; the planner keeps every hop under three
// body heights up and reaches higher bars by climbing through lower ones, the way a cat climbs shelves.

export const CAT_W=70,CAT_H=52.5,PX_PER_M=168,G=9.8*PX_PER_M;
export const MAX_UP=CAT_H*3,MAX_GAP=170,MAX_VX=460,MAX_THROW=1500;
export const WALK=62,TROT=120,RUN=230,ACCEL=700,BRAKE=1300,FRICTION=1900,AIR_DRAG=.08;
export const STEP=1/120;

// The launch for a hop from one point to another: an arc whose top clears the higher end by a little more for a longer
// hop, as a cat's does. Null when it is too high or too far to be a hop a cat would take.
export function launch(from,to,{g=G,maxUp=MAX_UP,maxVx=MAX_VX}={}){
 const rise=from.y-to.y,dx=to.x-from.x;
 if(rise>maxUp)return null;
 const apex=Math.max(rise,0)+8+Math.min(36,Math.abs(dx)*.14),vy=-Math.sqrt(2*g*apex),t=-vy/g+Math.sqrt(2*(apex-rise)/g),vx=dx/t;
 return Math.abs(vx)>maxVx?null:{vx,vy,t,apex};
}
// How long the crouch before a hop lasts: longer for a higher or longer one, as the cat gauges it.
export const crouchFor=(from,to)=>Math.round(140+Math.max(0,from.y-to.y)*2.2+Math.abs(to.x-from.x)*.6);

// What the cat can stand on: the floor and every bar, as {l,r,y}. Surfaces are matched between frames by position.
// A surface that can move under the cat (a station it shoves) brings its own key.
export function surfaces(plats,floor,left,right){return [{l:left,r:right,y:floor,floor:true,key:'floor'},...plats.map(p=>({...p,key:p.key??`${Math.round(p.l)}:${Math.round(p.y)}`}))];}
export const gapBetween=(a,b)=>Math.max(0,b.l-a.r,a.l-b.r);
// One hop from a to b: close enough sideways, not too high, and not a step along the same level.
// Up to the stations above the timeline it takes a bigger leap, four body heights, as a cat does for a high shelf.
export const BIG_UP=CAT_H*4,PICK_UP=CAT_H*5.4;
export const upFrom=(a,b)=>a?.perch==='pick'?PICK_UP:b?.perch?BIG_UP:MAX_UP;
// Not down onto a bar that lies under its own with no end to step off past: it would only land back where it stood.
// Off a perch (the timeline's key, a station) it drops down between the pills, and the PR chips below the timeline
// are the other exception: it drops through the timeline to them (see the hop's through), and
// leaps back up from them into the timeline, a little higher than it does to the stations.
export const covered=(a,b)=>!a.floor&&b.y>a.y+6&&b.r-a.r<24&&a.l-b.l<24&&b.l<a.r&&b.r>a.l;
export function canHop(a,b){if(a===b)return false;const rise=a.y-b.y,gap=gapBetween(a,b);return rise<=upFrom(a,b)-6&&gap<=MAX_GAP&&!(Math.abs(rise)<6&&gap<8)&&((b.perch==='pick'&&a.perch!=='pick')||(a.perch&&a.perch!=='pick')||!covered(a,b));}
// The fewest hops from one surface to another, as the list of surfaces after the start; null when it cannot get there.
export function route(all,from,to){
 if(from===to)return [];
 const prev=new Map([[from,null]]),queue=[from];
 while(queue.length){const a=queue.shift();for(const b of all){if(prev.has(b)||!canHop(a,b))continue;prev.set(b,a);if(b===to){const path=[];for(let n=b;n!==from;n=prev.get(n))path.unshift(n);return path;}queue.push(b);}}
 return null;
}
// Where it takes off on a and lands on b. Over or under b it hops straight up or down; beside it, it goes from the near
// edge to just inside b's near end.
export function hopPoints(a,b,x){
 const lo=Math.max(a.l,b.l)+10,hi=Math.min(a.r,b.r)-10,inB=v=>Math.max(b.l+12,Math.min(b.r-12,v));
 // Down onto a lower surface it overlaps, it steps off whichever end of its own has the lower one beyond it, nearer first;
 // jumping in the middle would only land it back where it stood.
 if(lo<=hi&&b.y>a.y+6){const R=b.r-a.r>=24,L=a.l-b.l>=24;if(R||L){const right=R&&(!L||a.r-x<=x-a.l);return right?{from:a.r-8,to:inB(a.r+22)}:{from:a.l+8,to:inB(a.l-22)};}}
 if(lo<=hi){const from=Math.max(lo,Math.min(hi,x));return {from,to:inB(from+(b.l+b.r>2*from?14:-14))};}
 return b.l>=a.r?{from:a.r-8,to:inB(b.l+18)}:{from:a.l+8,to:inB(b.r-18)};
}
/* The ends of a walkway [l,r] at height y it can go over, clear of the view's edges (where a bar runs on out of sight).
   Hanging from an end, its paws are on the bar and its feet HANG below it; letting go it drops with a push outward, so
   hang lists the ends with a lower bar that drop reaches, as {side,x,to,vx}. slip lists the ends with no bar straight
   below, where a slip drops it out of the timeline. */
export const HANG=CAT_H-8,HANG_VX=240;
export function edgeSpots(w,y,all,{left=-Infinity,right=Infinity,g=G}={}){
 const hang=[],slip=[];
 for(const side of [-1,1]){const x=side<0?w.l-10:w.r+10;if(x<left||x>right)continue;
  const below=(half)=>all.filter(p=>!p.floor&&p.y>y+4&&p.l<x+half&&p.r>x-half).sort((a,b)=>a.y-b.y)[0];
  if(!below(CAT_W/2))slip.push({side,x});
  // A bar close under the end shortens the dangle: its feet stay just above that bar.
  const col=below(CAT_W/3),depth=Math.min(HANG,col?col.y-y-2:HANG);if(depth<14)continue;
  const drops=all.filter(p=>!p.floor&&p.y>=y+depth+2&&p.y-y<CAT_H*6).map(p=>{const to=Math.max(p.l+12,Math.min(p.r-12,x)),t=Math.max(.04,Math.sqrt(2*(p.y-y-depth)/g));return {p,vx:(to-x)/t};})
   .filter(d=>Math.abs(d.vx)<=HANG_VX&&(Math.abs(d.vx)<1||Math.sign(d.vx)===side)).sort((a,b)=>a.p.y-b.p.y);
  if(drops[0])hang.push({side,x,depth,to:drops[0].p,vx:drops[0].vx});}
 return {hang,slip};
}
export const standingOn=(all,x,y,tol=5)=>all.find(p=>x>=p.l-2&&x<=p.r+2&&Math.abs(p.y-y)<=tol)||null;
// The first surface whose top a fall from y0 to y1 passes through at x.
export function landingOn(all,x,y0,y1){return all.filter(p=>x>=p.l&&x<=p.r&&p.y>=y0-.5&&p.y<=y1).sort((a,b)=>a.y-b.y)[0]||null;}
// The bars it can stand on, in the timeline box's coordinates: wide enough for a cat and inside the scrolled view.
export function platformsIn(bars,view,box){
 return bars.filter(b=>b.width>=28&&b.right>view.left+10&&b.left<view.right-10&&b.top>view.top&&b.top<view.bottom-8)
  .map(b=>({l:Math.max(b.left,view.left)-box.left,r:Math.min(b.right,view.right)-box.left,y:b.top-box.top,open:Boolean(b.open),...(b.info&&{info:b.info}),...(b.el&&{el:b.el,key:b.key})}));
}

// The edges between the timeline's rows are shelves: rows side by side at one height make one shelf, and a shelf a bar
// already sits on is left to the bar.
export function shelves(rows,view,box,bars=[]){
 const out=[];
 for(const p of platformsIn(rows,view,box).sort((a,b)=>a.y-b.y||a.l-b.l)){const last=out.at(-1);
  if(last&&Math.abs(last.y-p.y)<=1.5&&p.l<=last.r+2)last.r=Math.max(last.r,p.r);else out.push({...p,open:false,shelf:true});}
 return out.filter(sh=>!bars.some(b=>Math.abs(b.y-sh.y)<=3&&b.l<=sh.l+4&&b.r>=sh.r-4));
}
// Walking: speed up toward the pace, and brake in time to stop on the spot rather than overshoot it.
export function walkStep(x,v,target,pace,dt){
 const d=target-x,dir=Math.sign(d)||1,want=dir*Math.min(pace,Math.sqrt(2*BRAKE*Math.abs(d)));
 const a=Math.sign(want-v)*(Math.sign(want)===Math.sign(v)&&Math.abs(want)<Math.abs(v)?BRAKE:ACCEL);
 let nv=v+a*dt;if((a>0&&nv>want)||(a<0&&nv<want))nv=want;
 const nx=x+nv*dt;return Math.abs(target-nx)<.6&&Math.abs(nv)<12?{x:target,v:0,done:true}:{x:nx,v:nv,done:false};
}
export function frictionStep(v,dt){const dv=FRICTION*dt;return Math.abs(v)<=dv?0:v-Math.sign(v)*dv;}

// Flight: gravity and a little air drag; walls bounce it back softly; a one-way platform or the floor catches it
// only when it comes down through the top.
export function flyStep(b,dt,all,left,right){
 const y0=b.y;b.vy+=G*dt;b.vx*=1-AIR_DRAG*dt;b.x+=b.vx*dt;b.y+=b.vy*dt;
 if(b.x<left){b.x=left;b.vx=Math.abs(b.vx)*.35;}else if(b.x>right){b.x=right;b.vx=-Math.abs(b.vx)*.35;}
 if(b.vy<=0)return null;
 const hit=landingOn(all,b.x,y0,b.y);if(hit){b.y=hit.y;}
 return hit;
}
// Carried by the scruff: a damped spring from the pointer to a point just behind the head, under gravity, so it swings
// and settles like a held cat.
export function carryStep(b,dt,p,{k=170,c=13}={}){
 const sx=b.x+6,sy=b.y-CAT_H+6;
 b.vx+=(k*(p.x-sx)-c*b.vx)*dt;b.vy+=(k*(p.y-sy)-c*b.vy+G*.35)*dt;
 b.x+=b.vx*dt;b.y+=b.vy*dt;
}
/* A loose chip: knocked along it slides and comes slowly back home on a soft spring, while up and down it is stiff and
   bouncy, sagging a little under the cat. bump keeps two chips in a row from passing through each other: they trade
   speeds, losing some of the knock, so a shoved chip pushes its neighbours on down the row. */
export const CHIP={kx:12,cx:3.8,ky:300,cy:11,sub:1/240,most:520,reach:80,lift:8,sag:1.5,shove:500,gap:1,give:.55};
export function chipSpring(c,dt,sag=0){
  for(let left=dt;left>1e-6;left-=CHIP.sub){const h=Math.min(CHIP.sub,left);c.vx+=(-CHIP.kx*c.x-CHIP.cx*c.vx)*h;c.x+=c.vx*h;c.vy+=(-CHIP.ky*(c.y-sag)-CHIP.cy*c.vy)*h;c.y+=c.vy*h;}
  c.x=Math.max(-CHIP.reach,Math.min(CHIP.reach,c.x));c.y=Math.max(-CHIP.lift,Math.min(CHIP.lift,c.y));return c;}
export const chipAtRest=(c,sag=0)=>Math.abs(c.x)<.2&&Math.abs(c.vx)<2&&Math.abs(c.y-sag)<.2&&Math.abs(c.vy)<2;
export function bump(a,b){const over=a.r+a.c.x+CHIP.gap-(b.l+b.c.x);if(over<=0)return false;a.c.x-=over/2;b.c.x+=over/2;
  if(a.c.vx>b.c.vx){const m=(a.c.vx+b.c.vx)/2,d=(a.c.vx-b.c.vx)/2*CHIP.give;a.c.vx=m-d;b.c.vx=m+d;}return true;}
export const capSpeed=(b,max=MAX_THROW)=>{const s=Math.hypot(b.vx,b.vy);if(s>max){b.vx*=max/s;b.vy*=max/s;}return b;};
// A shake is the pointer reversing hard several times within a second.
export function shakeMeter({speed=600,within=1000}={}){
 let dir=0,flips=[];
 return (vx,t)=>{const d=Math.sign(vx);if(Math.abs(vx)>speed&&d!==dir){if(dir)flips.push(t);dir=d;}flips=flips.filter(f=>t-f<within);return flips.length;};
}
