/* Game mode: the Agent Timeline as a course. The cat runs and jumps under the same physics as on the timeline (cat-physics.js):
   the bars are one-way platforms it jumps up through and lands on, and there is no ground: falling out of the bottom of
   the timeline costs a life. It starts on the first bar and the bowl sits at the end of the last one; where the next bar
   is too far or too high to jump to, small ledges bridge the gap so every stage can be finished. Cat food sits on and
   above the bars. Everything is in the course's own coordinates: x from the left of the scrolled content, y from the top
   of the view; inset is the width of the sticky lane labels on the left. */
import {CAT_W,CAT_H,G,RUN,ACCEL,FRICTION,landingOn,standingOn} from './cat-physics.js';

export const LIVES=9,JUMP_V=Math.sqrt(2*G*CAT_H*2.6),JUMP_CUT=.4,AIR_CTRL=.55,COYOTE=.09,BUFFER=.12,MAX_FALL=1500;
// The farthest and highest a ledge-to-ledge jump is asked to go, well inside a held running jump (about 167 and 109 px).
// A short bar still gives a jump MIN_W px to land on, centred on the bar.
export const HOP_X=96,HOP_Y=78,LEDGE_W=44,MIN_W=32,RUNWAY=120,FOOD={kibble:10,gold:25},CLEAR_BONUS=50;

// The ledges that take the cat from bar a to bar b, none when a plain jump or a walk off the end gets there.
export function bridge(a,b){
 const apart=b.l>a.r,rise=a.y-b.y;
 if(!apart&&rise<=HOP_Y)return [];
 const sx=apart?a.r-8:Math.min(a.r-12,Math.max(a.l+12,b.l+18)),tx=apart?b.l+8:sx;
 const n=Math.max(Math.ceil((tx-sx)/HOP_X),Math.ceil(Math.max(0,rise)/HOP_Y),1);
 const out=[];for(let i=1;i<n;i++){const x=sx+(tx-sx)*i/n,y=a.y+(b.y-a.y)*i/n;
  out.push({l:x-LEDGE_W/2,r:x+LEDGE_W/2,y,tone:'ledge',ledge:true,key:`ledge:${Math.round(x)}:${Math.round(y)}`});}
 return out;
}

// The course from the timeline's bars, given as {l,r,y,tone} in course coordinates.
export function buildCourse(segs,{width,height,inset=0}){
 const bars=segs.filter(s=>s.r-s.l>=10&&s.y>0&&s.y<height-8).map(s=>{const pad=Math.max(0,(MIN_W-(s.r-s.l))/2);return {l:s.l-pad,r:s.r+pad,y:s.y,tone:s.tone||'',key:`${Math.round(s.l)}:${Math.round(s.y)}`};}).sort((a,b)=>a.l-b.l||a.y-b.y);
 const ledges=[],path=bars.length?[bars[0]]:[];
 // The route: from each bar, on to the bar that starts soonest among those reaching further right.
 for(let cur=bars[0];cur;){const next=bars.filter(b=>b.r>cur.r+8).sort((a,b)=>a.l-b.l||a.y-b.y)[0];if(!next)break;ledges.push(...bridge(cur,next));path.push(next);cur=next;}
 const first=path[0],goal=path.at(-1);
 return {width,height,inset,bars,ledges,path,goal,
  start:first&&{x:first.l+Math.min(16,(first.r-first.l)/2),y:first.y,on:first},end:goal?goal.r-10:width-28};
}
export const surfacesOf=c=>[...c.bars,...c.ledges];

// Cat food, the same for a course every time: kibble along each bar (twice as much on a failed one), a gold piece high
// over each long bar that takes a held jump, and a piece on each ledge.
export function placeFood(c){
 const out=new Map(),add=(kind,x,y)=>{const id=`${kind}:${Math.round(x)}:${Math.round(y)}`;if(!out.has(id))out.set(id,{id,kind,x,y});};
 for(const b of c.bars){const w=b.r-b.l,n=Math.max(1,Math.floor(w/56))*(b.tone==='fail'?2:1);
  for(let i=0;i<n;i++)add('kibble',b.l+(i+.5)*w/n,b.y-14);
  if(w>=60)add('gold',(b.l+b.r)/2,b.y-CAT_H*2.2);}
 for(const l of c.ledges)add('kibble',(l.l+l.r)/2,l.y-14);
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
 // Down only drops through to something below, so it is never a way to fall out of the course.
 if(input.down&&p.ground&&surf.some(o=>o!==p.ground&&o.y>p.y+4&&p.x>=o.l&&p.x<=o.r)){p.dropKey=p.ground.key;p.drop=.25;p.ground=null;p.coyote=0;}
 if(p.buffer>0&&p.coyote>0){p.vy=-JUMP_V;p.ground=null;p.coyote=0;p.buffer=0;p.cut=false;jumped=true;}
 if(!input.jump&&p.vy<0&&!p.cut){p.vy*=JUMP_CUT;p.cut=true;}
 const clamp=()=>{if(p.x<left){p.x=left;p.vx=Math.max(0,p.vx);}else if(p.x>right){p.x=right;p.vx=Math.min(0,p.vx);}};
 const open=p.drop>0?surf.filter(s=>s.key!==p.dropKey):surf;
 if(p.ground){p.x+=p.vx*dt;clamp();const on=standingOn(open,p.x,p.y,3);if(on){p.ground=on;p.y=on.y;}else p.ground=null;}
 else{const y0=p.y;p.vy=Math.min(MAX_FALL,p.vy+G*dt);p.x+=p.vx*dt;p.y+=p.vy*dt;clamp();
  if(p.vy>0){const hit=landingOn(open,p.x,y0,p.y);if(hit){p.y=hit.y;p.vy=0;p.ground=hit;landed=true;}}}
 return {jumped,landed};
}
export const player=c=>({x:c.start.x,y:c.start.y,vx:0,vy:0,ground:c.start.on||null,coyote:0,buffer:0,drop:0,cut:true});

// The food the cat's body touches this step, marked as got.
export function collect(p,food,got){
 const hit=[];for(const f of food){if(got.has(f.id))continue;
  if(Math.abs(f.x-p.x)<CAT_W/2&&f.y>p.y-CAT_H-8&&f.y<p.y+6){got.add(f.id);hit.push(f);}}
 return hit;
}
export const points=list=>list.reduce((n,f)=>n+(FOOD[f.kind]||0),0);
export const fellOut=(p,c)=>p.y>c.height+CAT_H;
export const cleared=(p,c)=>Boolean(c.goal)&&p.ground?.key===c.goal.key&&p.x>=c.end-6;
// Where a lost life starts again: the last bar or ledge it stood on, a run-up back from the edge it fell from, so the
// next try can take the jump at speed instead of standing at the lip.
export const safeSpot=(p,s)=>({x:Math.max(s.l+16,Math.min(s.r-RUNWAY,p.x)),y:s.y});
// The stage after this PR in the row of PRs under the timeline, or null after the last one.
export function nextStage(ids,current){const i=ids.indexOf(current);return i>=0&&i<ids.length-1?ids[i+1]:null;}
// Best scores, per PR and for a whole run, kept in the browser.
export function recordBest(best,{id,stage,total}){const out={total:Math.max(best?.total||0,total||0),pr:{...(best?.pr||{})}};
 if(id&&stage!=null)out.pr[id]=Math.max(out.pr[id]||0,stage);return out;}
// The camera keeps the cat a little left of the middle of what the lane labels (inset) leave in view.
export const camera=(x,viewW,width,inset=0)=>Math.max(0,Math.min(Math.max(0,width-viewW),x-inset-(viewW-inset)*.4));
