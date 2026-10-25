/* Game mode: the Agent Timeline as a course. The cat runs and jumps under the same physics as on the timeline (cat-physics.js):
   the bars are one-way platforms it jumps up through and lands on, the bottom of the timeline is the ground, and a long
   stretch where nothing ran is a pit it falls out through. Cat food sits on and above the bars and along the ground; the
   bowl at the right end (the newest round) clears the stage. Everything is in the course's own coordinates: x from the
   left of the scrolled content, y from the top of the view; inset is the width of the sticky lane labels on the left. */
import {CAT_W,CAT_H,G,RUN,ACCEL,FRICTION,landingOn,standingOn} from './cat-physics.js';

export const LIVES=9,JUMP_V=Math.sqrt(2*G*CAT_H*2.6),JUMP_CUT=.4,AIR_CTRL=.55,COYOTE=.09,BUFFER=.12,MAX_FALL=1500;
export const PIT_GAP=220,PIT_W=80,EDGE_SAFE=180,RUNWAY=120,FOOD={kibble:10,gold:25},CLEAR_BONUS=50;

// The course from the timeline's bars, given as {l,r,y,tone} in course coordinates.
export function buildCourse(segs,{width,height,inset=0}){
 const bars=segs.filter(s=>s.r-s.l>=10&&s.y>0&&s.y<height-8).map(s=>({l:s.l,r:s.r,y:s.y,tone:s.tone||'',key:`${Math.round(s.l)}:${Math.round(s.y)}`})).sort((a,b)=>a.l-b.l||a.y-b.y);
 const floorY=height-6,spans=[];
 for(const b of bars){const last=spans.at(-1);if(last&&b.l<=last.r)last.r=Math.max(last.r,b.r);else spans.push({l:b.l,r:b.r});}
 // A pit opens in the middle of a long stretch where nothing ran, narrow enough for a running jump.
 const pits=[];for(let i=1;i<spans.length;i++){const a=spans[i-1].r,z=spans[i].l;if(z-a<PIT_GAP)continue;const mid=(a+z)/2;
  if(mid-PIT_W/2<inset+EDGE_SAFE||mid+PIT_W/2>width-EDGE_SAFE)continue;pits.push({l:mid-PIT_W/2,r:mid+PIT_W/2});}
 const floor=[];let at=0;for(const p of pits){floor.push({l:at,r:p.l});at=p.r;}floor.push({l:at,r:width});
 return {width,height,inset,floorY,bars,pits,floor,start:{x:inset+48,y:floorY},end:width-28};
}
export const surfacesOf=c=>[...c.floor.map(f=>({...f,y:c.floorY,floor:true,key:`floor:${Math.round(f.l)}`})),...c.bars];

// Cat food, the same for a course every time: kibble along each bar (twice as much on a failed one), a gold piece high
// over each long bar that takes a held jump, kibble along the ground and one over each pit.
export function placeFood(c){
 const out=new Map(),add=(kind,x,y)=>{const id=`${kind}:${Math.round(x)}:${Math.round(y)}`;if(!out.has(id))out.set(id,{id,kind,x,y});};
 for(const b of c.bars){const w=b.r-b.l,n=Math.max(1,Math.floor(w/56))*(b.tone==='fail'?2:1);
  for(let i=0;i<n;i++)add('kibble',b.l+(i+.5)*w/n,b.y-14);
  if(w>=60)add('gold',(b.l+b.r)/2,b.y-CAT_H*2.2);}
 for(let x=(c.inset||0)+120;x<c.end-80;x+=180)if(!c.pits.some(p=>x>p.l-20&&x<p.r+20))add('kibble',x,c.floorY-14);
 for(const p of c.pits)add('kibble',(p.l+p.r)/2,c.floorY-64);
 return [...out.values()].sort((a,b)=>a.x-b.x);
}

// One step of the player: run with the arrows, jump with Space (a tap hops, a hold goes higher), Down drops through a bar.
export function stepPlayer(p,input,dt,surf,{left=CAT_W/2,right=Infinity}={}){
 const dir=(input.right?1:0)-(input.left?1:0),acc=ACCEL*2.2*(p.ground?1:AIR_CTRL);
 if(dir)p.vx+=Math.sign(dir*RUN-p.vx)*Math.min(Math.abs(dir*RUN-p.vx),acc*dt);
 else if(p.ground){const dv=FRICTION*dt;p.vx=Math.abs(p.vx)<=dv?0:p.vx-Math.sign(p.vx)*dv;}
 p.buffer=input.pressed?BUFFER:Math.max(0,(p.buffer||0)-dt);
 p.coyote=p.ground?COYOTE:Math.max(0,(p.coyote||0)-dt);
 p.drop=Math.max(0,(p.drop||0)-dt);
 let jumped=false,landed=false;
 if(input.down&&p.ground&&!p.ground.floor){p.dropKey=p.ground.key;p.drop=.25;p.ground=null;p.coyote=0;}
 if(p.buffer>0&&p.coyote>0){p.vy=-JUMP_V;p.ground=null;p.coyote=0;p.buffer=0;p.cut=false;jumped=true;}
 if(!input.jump&&p.vy<0&&!p.cut){p.vy*=JUMP_CUT;p.cut=true;}
 const clamp=()=>{if(p.x<left){p.x=left;p.vx=Math.max(0,p.vx);}else if(p.x>right){p.x=right;p.vx=Math.min(0,p.vx);}};
 const open=p.drop>0?surf.filter(s=>s.key!==p.dropKey):surf;
 if(p.ground){p.x+=p.vx*dt;clamp();const on=standingOn(open,p.x,p.y,3);if(on){p.ground=on;p.y=on.y;}else p.ground=null;}
 else{const y0=p.y;p.vy=Math.min(MAX_FALL,p.vy+G*dt);p.x+=p.vx*dt;p.y+=p.vy*dt;clamp();
  if(p.vy>0){const hit=landingOn(open,p.x,y0,p.y);if(hit){p.y=hit.y;p.vy=0;p.ground=hit;landed=true;}}}
 return {jumped,landed};
}
export const player=c=>({x:c.start.x,y:c.start.y,vx:0,vy:0,ground:null,coyote:0,buffer:0,drop:0,cut:true});

// The food the cat's body touches this step, marked as got.
export function collect(p,food,got){
 const hit=[];for(const f of food){if(got.has(f.id))continue;
  if(Math.abs(f.x-p.x)<CAT_W/2&&f.y>p.y-CAT_H-8&&f.y<p.y+6){got.add(f.id);hit.push(f);}}
 return hit;
}
export const points=list=>list.reduce((n,f)=>n+(FOOD[f.kind]||0),0);
export const fellOut=(p,c)=>p.y>c.height+CAT_H;
export const cleared=(p,c)=>p.x>=c.end-6;
// Where a lost life starts again: the last thing it stood on, a run-up back from the edge it fell from, so the next try
// can take the jump at speed instead of standing at the lip.
export const safeSpot=(p,s)=>({x:Math.max(s.l+16,Math.min(s.r-RUNWAY,p.x)),y:s.y});
// The stage after this PR in the row of PRs under the timeline, or null after the last one.
export function nextStage(ids,current){const i=ids.indexOf(current);return i>=0&&i<ids.length-1?ids[i+1]:null;}
// Best scores, per PR and for a whole run, kept in the browser.
export function recordBest(best,{id,stage,total}){const out={total:Math.max(best?.total||0,total||0),pr:{...(best?.pr||{})}};
 if(id&&stage!=null)out.pr[id]=Math.max(out.pr[id]||0,stage);return out;}
// The camera keeps the cat a little left of the middle of what the lane labels (inset) leave in view.
export const camera=(x,viewW,width,inset=0)=>Math.max(0,Math.min(Math.max(0,width-viewW),x-inset-(viewW-inset)*.4));
