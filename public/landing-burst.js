/* The landing celebration at main, in the page style: pieces spray out of the station, hang for a beat, then fly off the
   page. It plays in a fixed layer above everything so pieces can leave the journey card, and screen recordings see it. */

const PUMPKIN=`<svg viewBox="0 0 40 38" aria-hidden="true"><path d="M19 9c-.5-3.4.6-6.2 3.2-8.2l2.6 1.5c-1.9 1.7-2.6 3.9-2.3 6.7z" fill="#4d7c0f" stroke="#1c0a02" stroke-width="1.2"/><ellipse cx="11.5" cy="23" rx="9.5" ry="11.6" fill="#ea580c" stroke="#7c2d12" stroke-width="1.2"/><ellipse cx="28.5" cy="23" rx="9.5" ry="11.6" fill="#ea580c" stroke="#7c2d12" stroke-width="1.2"/><ellipse cx="20" cy="22.6" rx="8.4" ry="12.8" fill="#f97316" stroke="#7c2d12" stroke-width="1.2"/><path d="M10.5 19.5l4-3.5 1.5 4.5zM29.5 19.5l-4-3.5-1.5 4.5zM18.4 23.6l1.6-2.6 1.6 2.6zM10.5 26.5c2.5 3.6 6 5 9.5 5s7-1.4 9.5-5l-2.6.6-1.6 2.2-2-2.1-3.3 2.4-3.3-2.4-2 2.1-1.6-2.2z" fill="#fde047"/></svg>`;
const BAT=`<svg viewBox="0 0 40 20" aria-hidden="true"><path d="M20 6c1.2-2.2 2.4-2.4 2.8-4 .5 1.4.1 2.4.3 3.2 1.6-2.4 4.6-4 8.6-4.6-1.3 1.5-1.6 3-1.1 4.3 1.8-1.1 4-1.3 6.4-.5-2 .8-3.2 2.2-3.4 4.4-1.6-.6-3.2-.4-4.4.6.2-1.4-.4-2.4-1.6-2.8-1.3 1.6-3.3 2.4-5.6 2.6-.6.9-1.4 1.4-2 1.4s-1.4-.5-2-1.4c-2.3-.2-4.3-1-5.6-2.6-1.2.4-1.8 1.4-1.6 2.8-1.2-1-2.8-1.2-4.4-.6-.2-2.2-1.4-3.6-3.4-4.4 2.4-.8 4.6-.6 6.4.5.5-1.3.2-2.8-1.1-4.3 4 .6 7 2.2 8.6 4.6.2-.8-.2-1.8.3-3.2.4 1.6 1.6 1.8 2.8 4z" fill="#3b0764" stroke="#c084fc" stroke-width=".8"/><circle cx="18.6" cy="7.6" r=".7" fill="#fb923c"/><circle cx="21.4" cy="7.6" r=".7" fill="#fb923c"/></svg>`;
const FOOTBALL=`<svg viewBox="0 0 44 26" aria-hidden="true"><ellipse cx="22" cy="13" rx="20" ry="11" fill="#8b4513" stroke="#3b1d0a" stroke-width="1.6"/><path d="M6 8.5c1.2 3 1.2 6 0 9M38 8.5c-1.2 3-1.2 6 0 9" stroke="#f8fafc" stroke-width="1.6" fill="none"/><path d="M14 13h16" stroke="#f8fafc" stroke-width="1.6"/><path d="M16.5 10.5v5M19.5 10.5v5M22.5 10.5v5M25.5 10.5v5M28.5 10.5v5" stroke="#f8fafc" stroke-width="1.3"/></svg>`;
const STAR=c=>`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 1.5l3.1 6.6 7.2.9-5.3 5 1.4 7.1L12 17.6l-6.4 3.5L7 14l-5.3-5 7.2-.9z" fill="${c}" stroke="#f8fafc" stroke-width="1.4" stroke-linejoin="round"/></svg>`;
const PENNANT=c=>`<svg viewBox="0 0 40 22" aria-hidden="true"><path d="M2 2v18" stroke="#e2e8f0" stroke-width="2.4" stroke-linecap="round"/><path d="M3.2 3.2L38 11 3.2 18.8z" fill="${c}" stroke="#f8fafc" stroke-width="1.4" stroke-linejoin="round"/><path d="M9 8.5l13 2.5-13 2.5" stroke="#f8fafc" stroke-width="1.2" fill="none"/></svg>`;
const GEM=c=>`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 1.5L22 12 12 22.5 2 12z" fill="${c}"/><path d="M12 1.5L16 12 12 22.5 8 12z" fill="#ffffff" fill-opacity=".35"/><path d="M2 12h20" stroke="#ffffff" stroke-opacity=".5" stroke-width=".8"/></svg>`;

const VARSITY=['#b91c1c','#1d4ed8','#facc15','#15803d'];
const GEMS=['#34d399','#a78bfa','#fbbf24','#60a5fa','#f472b6'];

/* Each theme picks its pieces. Every piece gets a spray angle, how far it sprays, its size and spin, and a fly-away
   direction: up and out for most, with an arc for footballs. */
function pieces(style){
 if(style==='halloween')return [
  ...Array.from({length:14},()=>({html:PUMPKIN,size:36+Math.random()*18,spin:Math.random()*80-40,kind:'pumpkin'})),
  ...Array.from({length:5},()=>({html:BAT,size:38+Math.random()*14,spin:0,kind:'bat'}))];
 if(style==='varsity')return [
  ...Array.from({length:7},()=>({html:FOOTBALL,size:42+Math.random()*12,spin:540+Math.random()*360,kind:'football'})),
  ...Array.from({length:8},(_,i)=>({html:STAR(VARSITY[i%4]),size:22+Math.random()*12,spin:Math.random()*360-180,kind:'star'})),
  ...Array.from({length:5},(_,i)=>({html:PENNANT(VARSITY[(i+1)%4]),size:32+Math.random()*8,spin:Math.random()*40-20,kind:'pennant'}))];
 return Array.from({length:20},(_,i)=>({html:GEM(GEMS[i%GEMS.length]),size:16+Math.random()*14,spin:Math.random()*360-180,kind:'gem'}));
}

const HEART=c=>`<svg viewBox="0 0 24 22" aria-hidden="true"><path d="M12 21s-9-5.6-9-12.2C3 5.3 5.6 3 8.5 3c1.6 0 2.8.7 3.5 1.9C12.7 3.7 13.9 3 15.5 3 18.4 3 21 5.3 21 8.8 21 15.4 12 21 12 21z" fill="${c}" stroke="#ffffff" stroke-opacity=".55" stroke-width="1.2" stroke-linejoin="round"/><path d="M7.4 7.2c.6-1 1.6-1.5 2.6-1.4" stroke="#ffffff" stroke-opacity=".7" stroke-width="1.4" fill="none" stroke-linecap="round"/></svg>`;
const CANDY=c=>`<svg viewBox="0 0 40 20" aria-hidden="true"><path d="M11 10L2 3.5v13zM29 10l9-6.5v13z" fill="${c}" stroke="#1c0a02" stroke-width="1.1" stroke-linejoin="round"/><circle cx="20" cy="10" r="8.5" fill="${c}" stroke="#1c0a02" stroke-width="1.2"/><path d="M14 6.5c3 1.4 9 1.4 12 0M13.2 11c3.6 1.8 10 1.8 13.6 0M15 15c2.8 1 7.2 1 10 0" stroke="#fff7ed" stroke-width="1.5" fill="none" stroke-linecap="round" opacity=".85"/></svg>`;
const HEARTS=['#f43f5e','#ec4899','#fb7185','#f472b6','#e11d48'];
const CANDIES=['#f97316','#a855f7','#84cc16','#facc15','#ef4444'];

let layer=null;
export const bursting=()=>Boolean(layer?.isConnected&&layer.childElementCount);
function stage(doc){
 if(layer?.isConnected)return layer;
 layer=doc.createElement('div');layer.className='landing-burst';layer.setAttribute('aria-hidden','true');
 Object.assign(layer.style,{position:'fixed',inset:'0',pointerEvents:'none',zIndex:'70',overflow:'hidden'});
 doc.body.append(layer);return layer;
}

/* Halloween: the witch riding the orb rises off main, drops the pumpkins and bats, and flies away; the orb's own witch
   fades back once she is gone. Returns where the pieces should start and how long to wait for the drop. */
function witchFlight(rider,root,doc,win){
 const own=rider?.querySelector('.jl-witch');if(!own)return null;
 const r=own.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;
 const fly=doc.createElement('span');
 Object.assign(fly.style,{position:'absolute',left:`${x}px`,top:`${y}px`,width:'0',height:'0'});
 const witch=doc.createElement('div');witch.className='jl-witch';witch.innerHTML=own.innerHTML;
 Object.assign(witch.style,{width:'96px',height:'74px',left:'-48px',top:'-37px',transformOrigin:'48px 52px'});
 fly.append(witch);root.append(fly);
 rider.classList.add('witch-away');
 const dx=win.innerWidth-x+160,dy=-(y+160);
 fly.animate([
  {transform:'translate(0,0) rotate(0deg)'},
  {transform:'translate(-6px,-34px) rotate(-6deg)',offset:.18},
  {transform:'translate(4px,-46px) rotate(5deg)',offset:.32},
  {transform:'translate(-2px,-40px) rotate(-3deg)',offset:.42},
  {transform:`translate(${dx*.25}px,${-60+dy*.2}px) rotate(-12deg)`,offset:.6},
  {transform:`translate(${dx}px,${dy}px) rotate(-18deg) scale(.7)`}],
  {duration:3200,easing:'ease-in-out',fill:'both'}).onfinish=()=>{fly.remove();if(rider.isConnected)rider.classList.remove('witch-away');};
 return {x,y:y-40,delay:520};
}

/* A human approval: a thank-you note to the approvers rises off the gate while hearts (candies at Halloween) float up
   around it. It shares the landing layer, so screen recordings wait for it to finish. */
export function thanksBurst(anchor,style='normal',names=[],{doc=document}={}){
 if(!anchor?.isConnected||!names.length)return;
 const box=anchor.getBoundingClientRect(),x=box.left+box.width/2,y=box.top+box.height/2,root=stage(doc);
 const candy=style==='halloween',who=names.map(n=>`@${n}`),text=`Thank you, ${who.length>2?`${who.slice(0,2).join(', ')} and ${who.length-2} more`:who.join(' and ')}`;
 const note=doc.createElement('span');note.className='thanks-note';note.textContent=text;
 Object.assign(note.style,{position:'absolute',left:`${x}px`,top:`${y}px`});
 root.append(note);
 note.animate([
  {transform:'translate(-50%,-30%) scale(.6)',opacity:0},
  {transform:'translate(-50%,-150%) scale(1.04)',opacity:1,offset:.16},
  {transform:'translate(-50%,-160%) scale(1)',opacity:1,offset:.8},
  {transform:'translate(-50%,-220%) scale(.96)',opacity:0}],{duration:3600,easing:'ease-out',fill:'both'}).onfinish=()=>note.remove();
 Array.from({length:16},(_,i)=>{
  const el=doc.createElement('span'),size=candy?26+Math.random()*12:16+Math.random()*12,c=(candy?CANDIES:HEARTS)[i%5];
  el.innerHTML=candy?CANDY(c):HEART(c);el.firstElementChild.style.cssText='width:100%;height:100%;display:block;overflow:visible';
  Object.assign(el.style,{position:'absolute',left:`${x}px`,top:`${y}px`,width:`${size}px`,height:`${size*(candy?.5:.92)}px`,margin:`${-size/2}px 0 0 ${-size/2}px`,display:'block',willChange:'transform,opacity'});
  root.append(el);
  const dx=(Math.random()-.5)*260,rise=120+Math.random()*130,sway=(Math.random()-.5)*50,spin=candy?Math.random()*300-150:Math.random()*30-15;
  el.animate([
   {transform:'translate(0,0) scale(.3) rotate(0deg)',opacity:0},
   {transform:`translate(${dx*.45}px,${-rise*.4}px) scale(1) rotate(${spin*.3}deg)`,opacity:1,offset:.22},
   {transform:`translate(${dx*.8+sway}px,${-rise*.8}px) scale(1) rotate(${spin*.7}deg)`,opacity:1,offset:.7},
   {transform:`translate(${dx+sway*.5}px,${-rise}px) scale(.8) rotate(${spin}deg)`,opacity:0}],
   {duration:2600+Math.random()*900,delay:120+i*55,easing:'ease-out',fill:'both'}).onfinish=()=>el.remove();
 });
}

const BONBON=c=>`<svg viewBox="0 0 44 22" aria-hidden="true"><path d="M12 11L2 3v16zM32 11l10-8v16z" fill="${c}" stroke="#3b1d0a" stroke-width="1.1" stroke-linejoin="round"/><ellipse cx="22" cy="11" rx="11" ry="9" fill="#5b2c12" stroke="#2a1205" stroke-width="1.2"/><path d="M15.5 8.5c2.6-2.4 10.4-2.4 13 0" stroke="#a16207" stroke-width="1.6" fill="none" stroke-linecap="round"/><ellipse cx="18.5" cy="7.6" rx="2.4" ry="1.2" fill="#ffffff" fill-opacity=".35"/></svg>`;
const BAR=`<svg viewBox="0 0 30 24" aria-hidden="true"><rect x="1" y="1" width="28" height="22" rx="3" fill="#6b3416" stroke="#2a1205" stroke-width="1.3"/><path d="M10.3 1v22M19.7 1v22M1 12h28" stroke="#3b1a08" stroke-width="1.4"/><path d="M3.5 4h4.5M12.8 4h4.5M22.2 4h4.5M3.5 14.5h4.5M12.8 14.5h4.5M22.2 14.5h4.5" stroke="#a0522d" stroke-width="1.4" stroke-linecap="round"/></svg>`;
const WRAPS=['#e11d48','#f59e0b','#7c3aed','#0ea5e9','#16a34a'];
const chocolates=()=>[
 ...Array.from({length:12},(_,i)=>({html:BONBON(WRAPS[i%WRAPS.length]),size:34+Math.random()*12,spin:Math.random()*200-100,kind:'bonbon'})),
 ...Array.from({length:6},()=>({html:BAR,size:24+Math.random()*8,spin:Math.random()*120-60,kind:'bar'}))];

/* An approved review: pumpkins and the witch at Halloween, chocolates otherwise, spraying off the station. */
export function approvedBurst(anchor,style='normal',opts={}){
 return style==='halloween'?landingBurst(anchor,style,opts):landingBurst(anchor,style,{...opts,list:chocolates(),ring:'#a0522d'});
}

const HALF=(side,c)=>`<svg viewBox="0 0 24 22" aria-hidden="true"><path d="${side==='l'?'M12 4.9C11.3 3.7 10.1 3 8.5 3 5.6 3 3 5.3 3 8.8 3 15.4 12 21 12 21l-1.6-4.2 2-3-2.4-3.3 2.2-2.8z':'M12 4.9C12.7 3.7 13.9 3 15.5 3 18.4 3 21 5.3 21 8.8 21 15.4 12 21 12 21l-1.6-4.2 2-3-2.4-3.3 2.2-2.8z'}" fill="${c}" stroke="#ffffff" stroke-opacity=".6" stroke-width="1.1" stroke-linejoin="round"/></svg>`;
const GHOST=`<svg viewBox="0 0 30 34" aria-hidden="true"><path d="M3 32V14C3 7 8.4 2 15 2s12 5 12 12v18l-4-3-4 3-4-3-4 3-4-3z" fill="#f5f3ff" stroke="#6b21a8" stroke-width="1.3" stroke-linejoin="round"/><ellipse cx="10.5" cy="14" rx="2" ry="2.8" fill="#1c0a02"/><ellipse cx="19.5" cy="14" rx="2" ry="2.8" fill="#1c0a02"/><path d="M11 22.5c2.4-2 5.6-2 8 0" stroke="#1c0a02" stroke-width="1.5" fill="none" stroke-linecap="round"/></svg>`;
function piece(root,doc,html,x,y,w,h){
 const el=doc.createElement('span');el.innerHTML=html;el.firstElementChild.style.cssText='width:100%;height:100%;display:block;overflow:visible';
 Object.assign(el.style,{position:'absolute',left:`${x}px`,top:`${y}px`,width:`${w}px`,height:`${h}px`,margin:`${-h/2}px 0 0 ${-w/2}px`,display:'block',willChange:'transform,opacity'});
 root.append(el);return el;
}
/* A review that did not approve: a heart rises off the station, cracks in two and the halves fall, with small broken
   hearts drifting down. At Halloween, sad ghosts rise out of it and fade instead. */
export function rejectedBurst(anchor,style='normal',{doc=document}={}){
 if(!anchor?.isConnected)return;
 const box=anchor.getBoundingClientRect(),x=box.left+box.width/2,y=box.top+box.height/2,root=stage(doc);
 if(style==='halloween'){
  Array.from({length:7},(_,i)=>{const s=30+Math.random()*14,el=piece(root,doc,GHOST,x,y,s,s*1.13);el.style.filter='drop-shadow(0 0 6px rgba(192,132,252,.75))';
   const dx=(i-3)*38+(Math.random()-.5)*20,rise=110+Math.random()*90,w=8+Math.random()*10;
   el.animate([{transform:'translate(0,0) scale(.3)',opacity:0},{transform:`translate(${dx*.4}px,${-rise*.35}px) scale(1)`,opacity:.95,offset:.2},
    {transform:`translate(${dx*.7+w}px,${-rise*.65}px) rotate(6deg)`,opacity:.9,offset:.5},{transform:`translate(${dx*.85-w}px,${-rise*.85}px) rotate(-6deg)`,opacity:.7,offset:.75},
    {transform:`translate(${dx}px,${-rise}px) scale(.9)`,opacity:0}],{duration:3000+Math.random()*600,delay:i*90,easing:'ease-out',fill:'both'}).onfinish=()=>el.remove();});
  return;
 }
 const big=34,lift=-70;
 for(const side of ['l','r']){
  const el=piece(root,doc,HALF(side,'#e11d48'),x,y,big,big*.92),out=side==='l'?-1:1;
  el.animate([{transform:'translate(0,0) scale(.3)',opacity:0},{transform:`translate(0,${lift}px) scale(1.15)`,opacity:1,offset:.2},
   {transform:`translate(0,${lift}px) scale(1.1)`,opacity:1,offset:.38},{transform:`translate(${out*6}px,${lift+2}px) rotate(${out*8}deg) scale(1.1)`,opacity:1,offset:.46},
   {transform:`translate(${out*34}px,${lift+150}px) rotate(${out*55}deg) scale(1)`,opacity:0}],{duration:2600,easing:'ease-in',fill:'both'}).onfinish=()=>el.remove();
 }
 Array.from({length:8},(_,i)=>{const s=12+Math.random()*8,c=HEARTS[i%HEARTS.length],el=piece(root,doc,HALF(i%2?'l':'r',c),x,y,s,s*.92);
  const dx=(Math.random()-.5)*220,top=-40-Math.random()*60,spin=Math.random()*160-80;
  el.animate([{transform:'translate(0,0) scale(.3)',opacity:0},{transform:`translate(${dx*.5}px,${top}px) scale(1)`,opacity:.9,offset:.3},
   {transform:`translate(${dx}px,${top+140}px) rotate(${spin}deg) scale(.8)`,opacity:0}],{duration:2200+Math.random()*600,delay:900+i*60,easing:'ease-in',fill:'both'}).onfinish=()=>el.remove();});
}

export function landingBurst(anchor,style='normal',{doc=document,win=window,rider=null,list:given=null,ring:ringColor=null}={}){
 if(!anchor?.isConnected)return;
 const box=anchor.getBoundingClientRect();let x=box.left+box.width/2,y=box.top+box.height/2,lead=0;
 const root=stage(doc);
 if(style==='halloween'&&!given){const w=witchFlight(rider,root,doc,win);if(w)({x,y,delay:lead}=w);}
 const list=(given||pieces(style)).map(p=>[Math.random(),p]).sort((a,b)=>a[0]-b[0]).map(([,p])=>p),far=Math.hypot(win.innerWidth,win.innerHeight);
 if(style!=='halloween'||given){
  const ring=doc.createElement('i');
  Object.assign(ring.style,{position:'absolute',left:`${x}px`,top:`${y}px`,width:'14px',height:'14px',margin:'-7px 0 0 -7px',borderRadius:'50%',border:`3px solid ${ringColor||(style==='varsity'?'#facc15':'#34d399')}`});
  root.append(ring);ring.animate([{transform:'scale(.4)',opacity:1},{transform:'scale(9)',opacity:0}],{duration:900,easing:'cubic-bezier(.2,.7,.3,1)'}).onfinish=()=>ring.remove();
 }
 list.forEach((p,i)=>{
  const el=doc.createElement('span');el.innerHTML=p.html;
  Object.assign(el.style,{position:'absolute',left:`${x}px`,top:`${y}px`,width:`${p.size}px`,height:`${p.size}px`,margin:`${-p.size/2}px 0 0 ${-p.size/2}px`,display:'block',willChange:'transform,opacity'});
  if(style==='halloween'&&!given)el.style.filter=p.kind==='bat'?'drop-shadow(0 0 5px rgba(192,132,252,.8))':'drop-shadow(0 0 6px rgba(251,146,60,.85))';
  if(p.kind==='bat')el.firstElementChild.animate([{transform:'scaleY(1)'},{transform:'scaleY(.35)'},{transform:'scaleY(1)'}],{duration:220,iterations:Infinity});
  el.firstElementChild.style.cssText='width:100%;height:100%;display:block;overflow:visible';
  root.append(el);
  // Spray mostly upward from the station, then leave the page in roughly the same direction, drifting up.
  const a=(-90+(i/list.length-.5)*190+Math.random()*14-7)*Math.PI/180,r=110+Math.random()*110;
  const sx=Math.cos(a)*r,sy=Math.sin(a)*r,dir=Math.atan2(sy-60,sx);
  const fx=Math.cos(dir)*far,fy=Math.sin(dir)*far*.8-(p.kind==='football'?far*.25:0);
  const bob=p.kind==='bat'?-14:-6,hang=p.kind==='football'?0:1;
  const flap=p.kind==='bat'?[1,.55,1,.55,1]:null;
  const frames=[
   {transform:`translate(0,0) scale(.2) rotate(0deg)`,opacity:0,easing:'cubic-bezier(.12,.85,.3,1)'},
   {transform:`translate(${sx}px,${sy}px) scale(1) rotate(${p.spin*.4}deg)`,opacity:1,offset:.18,easing:'ease-in-out'},
   {transform:`translate(${sx}px,${sy+bob*hang}px) scale(${flap?flap[1]:1.06},1) rotate(${p.spin*.5}deg)`,opacity:1,offset:.36,easing:'ease-in-out'},
   {transform:`translate(${sx}px,${sy}px) scale(1) rotate(${p.spin*.55}deg)`,opacity:1,offset:.5,easing:'cubic-bezier(.55,0,.85,.5)'},
   {transform:`translate(${sx+fx*.35}px,${sy+fy*.35}px) scale(${flap?flap[3]:.9},${p.kind==='bat'?1:.9}) rotate(${p.spin*.8}deg)`,opacity:1,offset:.75,easing:'linear'},
   {transform:`translate(${sx+fx}px,${sy+fy}px) scale(.5) rotate(${p.spin}deg)`,opacity:0}];
  el.animate(frames,{duration:3400+Math.random()*700,delay:lead+i*22,easing:'linear',fill:'both'}).onfinish=()=>el.remove();
 });
}
