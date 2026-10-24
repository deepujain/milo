// A fluffy cat that comes out on the Agent Timeline while the PR's Goal waits on GitHub, and leaves when an agent starts
// working again. The timeline's bars are its obstacle course: it walks the floor, hops from bar to bar, pounces on a bar
// that is still running, scratches the screen, grooms, stretches and naps. Click it to pet it, double-click it to make it
// scratch, or drag it and let go to drop it onto a bar. It lives on <body>, so the app's re-renders never reset it; its
// position is kept against the timeline box, so page scrolls carry it along.

const FUR='<circle cx="20" cy="23" r="4.4"/><circle cx="27.5" cy="20.6" r="4.8"/><circle cx="35" cy="21.4" r="4.4"/><ellipse cx="31" cy="31" rx="17" ry="11"/><circle cx="43.5" cy="30" r="6.4"/>';
const HEAD='<path d="M39.6 15.4 41 3.8l6.6 7.6zM49.4 11.4 56 3.8l1.4 11.6z"/><circle cx="48" cy="20" r="10.6"/><circle cx="40.6" cy="24" r="4.2"/><circle cx="55.4" cy="24" r="4.2"/>';
const LEG=(n,x)=>`<g class="ct-leg ct-l${n}"><rect x="${x}" y="33" width="6.4" height="13" rx="3.2"/><ellipse class="ct-sock" cx="${x+3.2}" cy="44.6" rx="3.4" ry="1.9"/></g>`;
export const CAT_SVG=`<svg class="tl-cat-svg" viewBox="0 0 64 48" aria-hidden="true" focusable="false"><g class="ct-flip">
<g class="ct-tail"><path class="ct-tail-edge" d="M16 31C8 30 4.6 21 8 11.6"/><path class="ct-tail-fur" d="M16 31C8 30 4.6 21 8 11.6"/><path class="ct-tail-tip" d="M8.6 14.6 8 11.6"/></g>
<g class="ct-far">${LEG(1,17)}${LEG(3,39)}</g>${LEG(2,23)}${LEG(4,45)}
<g class="ct-torso"><g class="ct-edge">${FUR}</g><g class="ct-fur">${FUR}</g><ellipse class="ct-belly" cx="33" cy="37" rx="11" ry="4"/><circle class="ct-belly" cx="44.6" cy="31.6" r="4.4"/>
<path class="ct-stripe" d="M24.4 20.6c1.2 2.6 1.2 5 0 7.4M30.4 19.2c1.2 2.6 1.2 5.2 0 7.8M36.2 20.4c1 2.2 1 4.6 0 6.8"/></g>
<g class="ct-head"><g class="ct-edge">${HEAD}</g><g class="ct-fur">${HEAD}</g><path class="ct-ear-in" d="M41.8 12.6 42.6 7l3.2 3.6zM51.4 10.6 54.6 7l.8 5.6z"/>
<ellipse class="ct-blush" cx="42.4" cy="24" rx="2.2" ry="1.3"/><ellipse class="ct-blush" cx="53.8" cy="24" rx="2.2" ry="1.3"/>
<g class="ct-eyes"><ellipse class="ct-eye" cx="44.4" cy="19.4" rx="1.8" ry="2.4"/><ellipse class="ct-eye" cx="52" cy="19.4" rx="1.8" ry="2.4"/><circle class="ct-shine" cx="45" cy="18.5" r=".6"/><circle class="ct-shine" cx="52.6" cy="18.5" r=".6"/></g>
<path class="ct-shut" d="M42.6 19.8q1.8-1.7 3.6 0M50.2 19.8q1.8-1.7 3.6 0"/><path class="ct-nose" d="M47 22.8h2.4l-1.2 1.4z"/><path class="ct-mouth" d="M48.2 24.2v.8M46.6 25.4q1.6 1 1.6-.4q0 1.4 1.6.4"/>
<path class="ct-whisk" d="M41 24.4l-6.4-1.2M41 26l-6.4 1M55.4 24.4l6.4-1.2M55.4 26l6.4 1"/></g></g></svg>`;
const CLAW_SVG='<svg viewBox="0 0 40 40" aria-hidden="true" focusable="false"><path d="M8 6 16 34M18 4l8 30M28 6l7 26"/></svg>';

export const CAT_W=56,CAT_H=42,GRAVITY=2400,WALK=72,RUN=200,REACH=360;
// The poses the cat picks between when it has nothing else to do, with their weights.
export const ACTIONS=[['walk',26],['hop',30],['sit',11],['groom',9],['scratch',8],['stretch',8],['sleep',8]];
export function pickAction(r,actions=ACTIONS){
 const total=actions.reduce((n,[,w])=>n+w,0);let at=r*total;
 for(const [name,w] of actions){if(at<w)return name;at-=w;}
 return actions.at(-1)[0];
}
// The launch that lands a ballistic hop on a point in t seconds; y grows downward.
// Long enough to clear the bar and come down onto it, not pass its top on the way up.
export const hopTime=(from,to,g=GRAVITY)=>Math.min(.95,Math.max(.42,Math.hypot(to.x-from.x,to.y-from.y)/560,Math.sqrt(2*Math.max(0,from.y-to.y)/g)*1.25));
export function jumpTo(from,to,t=.55,g=GRAVITY){return {vx:(to.x-from.x)/t,vy:(to.y-from.y-.5*g*t*t)/t};}
// The bars it can stand on, in the timeline box's coordinates: wide enough for a cat and inside the scrolled view.
export function platformsIn(bars,view,box){
 return bars.filter(b=>b.width>=28&&b.right>view.left+10&&b.left<view.right-10&&b.top>view.top&&b.top<view.bottom-8)
  .map(b=>({l:Math.max(b.left,view.left)-box.left,r:Math.min(b.right,view.right)-box.left,y:b.top-box.top,open:Boolean(b.open)}));
}
export const standingOn=(plats,x,y,tol=6)=>plats.find(p=>x>=p.l-3&&x<=p.r+3&&Math.abs(p.y-y)<=tol)||null;
// The first bar top a fall from y0 to y1 passes through at x.
export function landingOn(plats,x,y0,y1){return plats.filter(p=>x>=p.l&&x<=p.r&&p.y>=y0-1&&p.y<=y1).sort((a,b)=>a.y-b.y)[0]||null;}

export function startTimelineCat({doc=document,win=window,reducedMotion=()=>false,waiting=()=>false}={}){
 const el=doc.createElement('div');
 el.className='tl-cat';el.hidden=true;el.innerHTML=`${CAT_SVG}<span class="tl-cat-z" aria-hidden="true">z<b>z</b><i>z</i></span>`;
 el.setAttribute('role','img');el.setAttribute('aria-label','A cat playing on the timeline while the PR waits. Click to pet it, drag to carry it.');
 doc.body.append(el);
 const s={x:0,y:0,vx:0,vy:0,face:1,pose:'walk',until:0,air:false,to:null,leaving:false,carry:null,down:null,petted:0};
 let force=false,pointer=null,last=0,sc=null;
 const rand=(a,b)=>a+Math.random()*(b-a),now=()=>win.performance.now();
 const pose=(p,ms=0)=>{s.pose=p;s.until=ms?now()+ms:0;el.dataset.pose=p;};
 function scene(){
  const tl=doc.querySelector('.jl-tl[data-tl-id]'),view=tl?.querySelector('.jl-rg-scroll,.jl-tl-view');if(!view)return null;
  const box=tl.getBoundingClientRect(),v=view.getBoundingClientRect();if(v.width<220||v.bottom<40||v.top>win.innerHeight-20)return null;
  const bars=[...view.querySelectorAll('.jl-tl-seg')].map(b=>{const r=b.getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,width:r.width,open:b.classList.contains('open')};});
  return {id:tl.dataset.tlId,box,plats:platformsIn(bars,v,box),floor:v.bottom-box.top-4,left:v.left-box.left+CAT_W/2,right:v.right-box.left-CAT_W/2};
 }
 const surface=()=>standingOn(sc.plats,s.x,s.y)||(Math.abs(s.y-sc.floor)<6?{l:sc.left,r:sc.right,y:sc.floor,floor:true}:null);
 function hop(to,t){const v=jumpTo(s,to,t);Object.assign(s,{vx:v.vx,vy:v.vy,air:true});s.face=to.x>=s.x?1:-1;pose('jump');}
 function scratch(){pose('scratch',2200);
  for(let i=0;i<2;i++)win.setTimeout(()=>{if(s.pose!=='scratch'||!sc)return;const m=doc.createElement('i');m.className='tl-cat-claw';m.innerHTML=CLAW_SVG;
   m.style.left=`${sc.box.left+s.x+s.face*(CAT_W/2+2)-20+rand(-6,6)}px`;m.style.top=`${sc.box.top+s.y-CAT_H-18+rand(-6,6)}px`;doc.body.append(m);win.setTimeout(()=>m.remove(),2600);},300+i*800);}
 function next(){
  const here=surface()||{l:sc.left,r:sc.right,y:sc.floor,floor:true},a=pickAction(Math.random());
  if(a==='hop'){
   const open=sc.plats.filter(p=>p.open&&p!==here&&p.y>=s.y-REACH),pool=open.length&&Math.random()<.5?open:sc.plats.filter(p=>p!==here&&p.y>=s.y-REACH&&p.y<sc.floor-10);
   const p=pool[Math.floor(Math.random()*pool.length)];
   // A running bar is pounced on at its growing end; any other bar is landed on anywhere along it.
   if(p){const x=p.open?Math.max(p.l+8,p.r-12):rand(p.l+12,Math.max(p.l+12,p.r-12));s.pounce=p.open;return hop({x,y:p.y},hopTime(s,{x,y:p.y}));}
   if(!here.floor)return hop({x:Math.max(sc.left,Math.min(sc.right,s.x+s.face*rand(60,140))),y:sc.floor},.5);
  }
  if(a==='walk'||a==='hop'){s.to=Math.max(here.l+6,Math.min(here.r-6,rand(here.l,here.r)));s.face=s.to>=s.x?1:-1;s.run=Math.random()<.25;return pose(s.run?'run':'walk');}
  if(a==='scratch')return scratch();
  pose(a,{sit:rand(2500,5000),groom:rand(2800,4200),stretch:1700,sleep:rand(8000,14000)}[a]);
 }
 function enter(){Object.assign(s,{x:sc.left-CAT_W,y:sc.floor,air:false,leaving:false,face:1,to:sc.left+rand(40,160)});el.hidden=false;pose('run');}
 function step(dt){
  if(s.carry){Object.assign(s,{x:s.carry.x,y:s.carry.y+CAT_H*.55});return;}
  if(reducedMotion()){if(s.y!==sc.floor||s.pose!=='sleep'){Object.assign(s,{y:sc.floor,air:false,x:Math.max(sc.left,Math.min(sc.right,s.x||sc.left+60))});pose('sleep');}return;}
  if(s.air){const y0=s.y;s.vy+=GRAVITY*dt;s.x+=s.vx*dt;s.y+=s.vy*dt;
   if(s.x<sc.left||s.x>sc.right){s.x=Math.max(sc.left,Math.min(sc.right,s.x));s.vx*=-.3;}
   const p=s.vy>0&&landingOn(sc.plats,s.x,y0,s.y);
   if(p||s.y>=sc.floor){s.y=p?p.y:sc.floor;s.air=false;s.vx=0;s.vy=0;if(s.pounce){s.pounce=false;pose('swat',900);}else pose('land',220);}
   return;}
  const here=surface();if(!here){Object.assign(s,{air:true,vx:s.face*40,vy:0});pose('jump');return;}
  if(s.leaving){s.face=1;s.x+=RUN*dt;if(s.x>sc.right+CAT_W){el.hidden=true;s.leaving=false;}return;}
  if(s.pose==='walk'||s.pose==='run'){const v=(s.pose==='run'?RUN:WALK)*dt;
   if(Math.abs(s.to-s.x)<=v){s.x=s.to;pose('sit',rand(600,1600));return;}
   s.x+=s.face*v;if(!here.floor&&(s.x<here.l-2||s.x>here.r+2)){Object.assign(s,{air:true,vx:s.face*60,vy:-120});pose('jump');}return;}
  // A pointer close by gets a look and now and then a swat, unless the cat is asleep or being petted.
  if(pointer&&!['sleep','pet','scratch'].includes(s.pose)){const dx=pointer.x-s.x,dy=pointer.y-(s.y-CAT_H/2);
   if(Math.hypot(dx,dy)<110){s.face=dx>=0?1:-1;if(s.pose!=='swat'&&Math.random()<dt*1.5)pose('swat',700);}}
  if(s.until&&now()>s.until)next();else if(!s.until&&!['walk','run'].includes(s.pose))next();
 }
 function draw(){const L=sc.box.left+s.x-CAT_W/2,T=sc.box.top+s.y-CAT_H+1;el.style.transform=`translate(${L.toFixed(1)}px,${T.toFixed(1)}px)`;el.style.setProperty('--face',s.face);}
 function frame(t){
  const dt=Math.min(.05,last?(t-last)/1000:0);last=t;sc=scene();
  const want=Boolean(sc&&!doc.hidden&&(force||waiting(sc.id)));
  if(!sc){el.hidden=true;s.carry=null;}
  else if(want&&(el.hidden||s.leaving)){if(el.hidden)enter();else s.leaving=false;}
  else if(!want&&!el.hidden&&!s.leaving){if(s.air||reducedMotion())el.hidden=true;else{s.leaving=true;pose('run');}}
  if(sc&&!el.hidden){step(dt);draw();}
  if(el.hidden){last=0;win.setTimeout(()=>win.requestAnimationFrame(frame),700);}else win.requestAnimationFrame(frame);
 }
 doc.addEventListener('pointermove',e=>{if(!sc)return;pointer={x:e.clientX-sc.box.left,y:e.clientY-sc.box.top};
  if(s.down&&!s.carry&&Math.hypot(e.clientX-s.down.x,e.clientY-s.down.y)>5){s.carry=pointer;s.air=false;pose('dangle');}
  if(s.carry){s.vx=(pointer.x-s.carry.x)*30;s.carry=pointer;}});
 el.addEventListener('pointerdown',e=>{if(e.button!==0)return;e.preventDefault();e.stopPropagation();s.down={x:e.clientX,y:e.clientY};el.setPointerCapture?.(e.pointerId);});
 el.addEventListener('pointerup',e=>{const was=s.carry;s.down=null;s.carry=null;e.stopPropagation();
  if(was){Object.assign(s,{air:true,vy:0,vx:Math.max(-500,Math.min(500,s.vx||0))});pose('jump');return;}
  if(s.pose==='sleep'){pose('stretch',1400);return;}
  pose('pet',2200);s.petted++;
  for(let i=0;i<3;i++){const h=doc.createElement('i');h.className='tl-cat-heart';h.textContent='\u2665';h.style.left=`${sc.box.left+s.x+rand(-14,14)}px`;h.style.top=`${sc.box.top+s.y-CAT_H-4}px`;h.style.animationDelay=`${i*180}ms`;doc.body.append(h);win.setTimeout(()=>h.remove(),1900);}});
 el.addEventListener('dblclick',e=>{e.stopPropagation();if(!s.air&&!s.carry)scratch();});
 el.addEventListener('click',e=>e.stopPropagation());
 win.requestAnimationFrame(frame);
 win.pulsarCat={show:(on=true)=>{force=on;},pose:(p,ms=3000)=>{if(p==='scratch')scratch();else pose(p,ms);},state:()=>({...s,hidden:el.hidden})};
 return win.pulsarCat;
}
