/* The brand's starfighter. On hover (and once when the page opens) a ship launches out of the logo, flies one of
   several routes over the header, hovers beside the logo and docks in it. Each flight brings out the next ship of the
   fleet on a different route than the last. Ships are vector art in a fixed layer, so they stay sharp at any zoom; the
   ion trails draw on a canvas at the screen's pixel density. The fleet is Starfighter's own: no film's ships. */

const FLAME=(id,c)=>`<radialGradient id="${id}" cx=".85" cy=".5" r=".75"><stop offset="0" stop-color="#fff"/><stop offset=".22" stop-color="${c[0]}"/><stop offset=".5" stop-color="${c[1]}"/><stop offset=".78" stop-color="${c[2]}" stop-opacity=".5"/><stop offset="1" stop-color="${c[2]}" stop-opacity="0"/></radialGradient>`;
const BODY=(id,a,b,c)=>`<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c}"/><stop offset=".32" stop-color="${b}"/><stop offset=".46" stop-color="${a}"/><stop offset=".64" stop-color="${b}"/><stop offset="1" stop-color="${c}"/></linearGradient>`;
const GLASS=(id,c)=>`<radialGradient id="${id}" cx=".65" cy=".3" r=".85"><stop offset="0" stop-color="#fff"/><stop offset=".25" stop-color="${c[0]}"/><stop offset=".62" stop-color="${c[1]}"/><stop offset="1" stop-color="${c[2]}"/></radialGradient>`;
const svg=(defs,body)=>`<svg viewBox="0 0 120 70" aria-hidden="true" focusable="false"><defs>${defs}</defs>${body}</svg>`;

/* Each ship: its art (nose right in a 120 by 70 box), its width on screen, its nozzles in box units, and its trail. */
const FLEET=[
 {name:'lancer',w:78,engines:[[9,28.5],[9,41.5]],trail:['56,189,248','#38bdf8','37,99,235'],art:svg(
  BODY('la-b','#fff','#dbe3ee','#3b4a5e')+'<linearGradient id="la-w" x1="0" y1="1" x2=".4" y2="0"><stop offset="0" stop-color="#e2e8f0"/><stop offset="1" stop-color="#64748b"/></linearGradient><linearGradient id="la-w2" x1="0" y1="0" x2=".4" y2="1"><stop offset="0" stop-color="#cbd5e1"/><stop offset="1" stop-color="#475569"/></linearGradient>'+BODY('la-n','#e2e8f0','#94a3b8','#1e293b')+GLASS('la-g',['#67e8f9','#0e7490','#042f2e'])+FLAME('la-f',['#e0f2fe','#38bdf8','#1e40af']),
  `<g class="sf-burns"><ellipse class="sf-burn" cx="2" cy="28.5" rx="10" ry="4.6" fill="url(#la-f)"/><ellipse class="sf-burn b2" cx="2" cy="41.5" rx="10" ry="4.6" fill="url(#la-f)"/></g>
  <g stroke="#0b1220" stroke-width=".55" stroke-linejoin="round"><path d="M21 27 L7 15 L11.5 14 L27 25.5 Z M21 43 L7 55 L11.5 56 L27 44.5 Z" fill="#64748b"/><path d="M72 31 L56 23 L31 5.5 L21.5 5.5 L27.5 18 L22 29 Z" fill="url(#la-w)"/><path d="M72 39 L56 47 L31 64.5 L21.5 64.5 L27.5 52 L22 41 Z" fill="url(#la-w2)"/><rect x="21" y="3" width="22" height="4.6" rx="2.3" fill="#94a3b8"/><rect x="21" y="62.4" width="22" height="4.6" rx="2.3" fill="#64748b"/><path d="M82 30.5 L75.5 22.5 L79.5 22.5 L88 30 Z M82 39.5 L75.5 47.5 L79.5 47.5 L88 40 Z" fill="#94a3b8"/><rect x="9" y="23.8" width="42" height="9.4" rx="4.7" fill="url(#la-n)"/><rect x="9" y="36.8" width="42" height="9.4" rx="4.7" fill="url(#la-n)"/><path d="M14 28.5 L64 26 C86 26 104 30 118 35 C104 40 86 44 64 44 L14 41.5 Z" fill="url(#la-b)"/><path d="M66 27.1 L75 27.7 L75 29.7 L66 30 Z M66 42.9 L75 42.3 L75 40.3 L66 40 Z" fill="#0f172a"/><path d="M78 31 C86 29 96 30 101.5 35 C96 40 86 41 78 39 Z" fill="url(#la-g)"/></g>
  <ellipse cx="9.4" cy="28.5" rx="2.2" ry="3.9" fill="#0f172a"/><ellipse cx="9.4" cy="41.5" rx="2.2" ry="3.9" fill="#0f172a"/><ellipse class="sf-core" cx="9" cy="28.5" rx="1.3" ry="2.7" fill="#bae6fd"/><ellipse class="sf-core" cx="9" cy="41.5" rx="1.3" ry="2.7" fill="#bae6fd"/>
  <path d="M33.5 8.5 L38 8.5 L52 18.4 L47.5 18.4 Z M33.5 61.5 L38 61.5 L52 51.6 L47.5 51.6 Z" fill="#f59e0b"/><circle cx="41" cy="20.5" r="3.1" fill="#1d4ed8" stroke="#fff" stroke-width=".9"/><circle cx="41" cy="49.5" r="3.1" fill="#1d4ed8" stroke="#fff" stroke-width=".9"/>
  <path d="M36 13.5 L44 22 M30 21 L48 25 M36 56.5 L44 48 M30 49 L48 45 M40 26.6 V43.4 M54 26.1 V43.9" fill="none" stroke="#0f172a" stroke-opacity=".3" stroke-width=".45"/><path d="M28 33.2 H100" stroke="#fff" stroke-opacity=".55" stroke-width="1.1" stroke-linecap="round"/><path d="M58 37.6 H74" stroke="#1d4ed8" stroke-width="1.6" stroke-linecap="round"/>
  <path d="M86.5 30.3 C87 33.5 87 36.5 86.5 39.7" fill="none" stroke="#0b1220" stroke-width=".7"/><path d="M81 31.6 C87 30.2 93 30.6 97 32.7" fill="none" stroke="#fff" stroke-opacity=".9" stroke-width=".8" stroke-linecap="round"/><path d="M110 33.7 L118 35 L110 36.3 Z" fill="#1e293b"/>
  <circle class="sf-nav" cx="42.6" cy="5.3" r="1.1" fill="#f87171"/><circle class="sf-nav g" cx="42.6" cy="64.7" r="1.1" fill="#4ade80"/><circle class="sf-strobe" cx="16" cy="35" r="1" fill="#fff"/>`)},
 {name:'crescent',w:76,engines:[[37,27],[36,35],[37,43]],trail:['192,132,252','#c084fc','109,40,217'],art:svg(
  '<linearGradient id="cr-w" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#1e1b4b"/><stop offset=".6" stop-color="#4c1d95"/><stop offset="1" stop-color="#6d28d9"/></linearGradient>'+BODY('cr-b','#f5f3ff','#c4b5fd','#3b0764')+GLASS('cr-g',['#e9d5ff','#7e22ce','#1e0538'])+FLAME('cr-f',['#f3e8ff','#c084fc','#6d28d9']),
  `<g class="sf-burns"><ellipse class="sf-burn" cx="30" cy="27" rx="8" ry="3.2" fill="url(#cr-f)"/><ellipse class="sf-burn b2" cx="29" cy="35" rx="9" ry="3.6" fill="url(#cr-f)"/><ellipse class="sf-burn" cx="30" cy="43" rx="8" ry="3.2" fill="url(#cr-f)"/></g>
  <g stroke="#0b0618" stroke-width=".6" stroke-linejoin="round"><path d="M90 35 C82 22 62 6 24 2 C38 14 44 24 40 30 L40 40 C44 46 38 56 24 68 C62 64 82 48 90 35 Z" fill="url(#cr-w)"/><rect x="37" y="25" width="12" height="4" rx="2" fill="#312e81"/><rect x="36" y="32.8" width="13" height="4.4" rx="2.2" fill="#312e81"/><rect x="37" y="41" width="12" height="4" rx="2" fill="#312e81"/><ellipse cx="68" cy="35" rx="27" ry="7.4" fill="url(#cr-b)"/><ellipse cx="80" cy="35" rx="9" ry="4.2" fill="url(#cr-g)"/></g>
  <path d="M86 32 C78 20 60 8 32 4.5 M86 38 C78 50 60 62 32 65.5" fill="none" stroke="#c084fc" stroke-width="1.1" stroke-opacity=".9"/><path d="M52 18 C60 22 66 27 70 30 M52 52 C60 48 66 43 70 40" fill="none" stroke="#a78bfa" stroke-opacity=".45" stroke-width=".6"/>
  <path d="M46 33.4 H90" stroke="#fff" stroke-opacity=".55" stroke-width=".9" stroke-linecap="round"/><path d="M75 33 C79 32 83 32.3 86 33.4" fill="none" stroke="#fff" stroke-opacity=".9" stroke-width=".7" stroke-linecap="round"/>
  <circle class="sf-core" cx="37.2" cy="27" r="1.2" fill="#f5d0fe"/><circle class="sf-core" cx="36.2" cy="35" r="1.4" fill="#f5d0fe"/><circle class="sf-core" cx="37.2" cy="43" r="1.2" fill="#f5d0fe"/>
  <circle class="sf-nav" cx="26" cy="3" r="1.2" fill="#f87171"/><circle class="sf-nav g" cx="26" cy="67" r="1.2" fill="#4ade80"/><circle class="sf-strobe" cx="95" cy="35" r=".9" fill="#fff"/>`)},
 {name:'bulwark',w:84,engines:[[8,19],[12,35],[8,51]],trail:['251,191,36','#fbbf24','194,65,12'],art:svg(
  BODY('bu-b','#f1f5f9','#a8b3c2','#2d3748')+BODY('bu-p','#e2e8f0','#7b8796','#1a202c')+GLASS('bu-g',['#fde68a','#b45309','#2a1203'])+FLAME('bu-f',['#fef3c7','#fbbf24','#c2410c']),
  `<g class="sf-burns"><ellipse class="sf-burn" cx="0" cy="19" rx="10" ry="4.6" fill="url(#bu-f)"/><ellipse class="sf-burn b2" cx="4" cy="35" rx="9" ry="4" fill="url(#bu-f)"/><ellipse class="sf-burn" cx="0" cy="51" rx="10" ry="4.6" fill="url(#bu-f)"/></g>
  <g stroke="#0b0f17" stroke-width=".6" stroke-linejoin="round"><path d="M40 24 L32 18 L50 18 L58 24 Z M40 46 L32 52 L50 52 L58 46 Z" fill="#4a5568"/><rect x="8" y="13.5" width="44" height="11" rx="5.5" fill="url(#bu-p)"/><rect x="8" y="45.5" width="44" height="11" rx="5.5" fill="url(#bu-p)"/><path d="M100 31.6 H116 V33.4 H100 Z M100 36.6 H116 V38.4 H100 Z" fill="#374151"/><path d="M18 24 L80 22 L100 30 L104 35 L100 40 L80 48 L18 46 L12 35 Z" fill="url(#bu-b)"/><path d="M86 28 L98 31.6 L98 38.4 L86 42 Z" fill="url(#bu-g)"/></g>
  <path d="M30 26 L36 26 L32 44 L26 44 Z M42 25.6 L48 25.6 L44 44.4 L38 44.4 Z" fill="#f59e0b" fill-opacity=".9"/><path d="M14 18 H50 M14 51 H50" stroke="#f59e0b" stroke-width="1.1"/><path d="M58 23 V47 M70 22.6 V47.4 M18 35 H82" stroke="#0b0f17" stroke-opacity=".3" stroke-width=".5"/>
  <path d="M22 32.6 H92" stroke="#fff" stroke-opacity=".5" stroke-width="1" stroke-linecap="round"/><path d="M88 29.6 L96 32" stroke="#fff" stroke-opacity=".85" stroke-width=".8" stroke-linecap="round"/>
  <ellipse cx="8.6" cy="19" rx="2.4" ry="4.4" fill="#0b0f17"/><ellipse cx="8.6" cy="51" rx="2.4" ry="4.4" fill="#0b0f17"/><ellipse class="sf-core" cx="8.2" cy="19" rx="1.4" ry="3" fill="#fde68a"/><ellipse class="sf-core" cx="8.2" cy="51" rx="1.4" ry="3" fill="#fde68a"/><ellipse class="sf-core" cx="12.6" cy="35" rx="1.3" ry="2.6" fill="#fde68a"/>
  <circle class="sf-nav" cx="50" cy="14" r="1.1" fill="#f87171"/><circle class="sf-nav g" cx="50" cy="56" r="1.1" fill="#4ade80"/><circle class="sf-strobe" cx="60" cy="35" r="1" fill="#fff"/>`)}];

// Speeds in px per second, slow enough to follow the ship.
const S={launch:200,cruise:330,turn:250,approach:190,dock:150,dash:430};
const lin=t=>t,easeIn=t=>t**1.7,easeOut=t=>1-(1-t)**1.8,easeInOut=t=>t<.5?4*t*t*t:1-(-2*t+2)**3/2;
const bez=(p,t)=>{const [a,b,c,d]=p,u=1-t;return {x:u*u*u*a.x+3*u*u*t*b.x+3*u*t*t*c.x+t*t*t*d.x,y:u*u*u*a.y+3*u*u*t*b.y+3*u*t*t*c.y+t*t*t*d.y};};
const turn=(from,to)=>{let d=(to-from)%(2*Math.PI);if(d>Math.PI)d-=2*Math.PI;if(d<-Math.PI)d+=2*Math.PI;return d;};
const unit=(x,y)=>{const n=Math.hypot(x,y)||1;return {x:x/n,y:y/n};};
const length=f=>{let n=0,q=f(0);for(let i=1;i<=40;i++){const r=f(i/40);n+=Math.hypot(r.x-q.x,r.y-q.y);q=r;}return n;};
// A leg along any curve f(t), t from 0 to 1, timed by its length so every leg keeps the same pace.
const curve=(f,speed,extra={})=>({f,d:Math.max(300,length(f)/speed*1000),ease:lin,...extra});
const line=(a,b,speed,extra)=>curve(t=>({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t}),speed,extra);
const link=(a,b,ta,tb,speed,extra)=>{const k=Math.hypot(b.x-a.x,b.y-a.y)*.4;return curve(t=>bez([a,{x:a.x+ta.x*k,y:a.y+ta.y*k},{x:b.x-tb.x*k,y:b.y-tb.y*k},b],t),speed,extra);};
const weave=(a,b,amp,waves,speed=S.cruise,extra)=>curve(t=>({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t+amp*Math.sin(waves*2*Math.PI*t)}),speed,extra);
// A banked U-turn round the right of an ellipse, from a lower point to an upper one.
const uturn=(b,c,rx=64)=>{const cy=(b.y+c.y)/2,ry=Math.abs(b.y-c.y)/2;return curve(t=>{const a=Math.PI/2-Math.PI*t;return {x:b.x+rx*Math.cos(a),y:cy+ry*Math.sin(a)};},S.turn);};
const R={x:1,y:0},LEFT={x:-1,y:0};

/* The routes. Each starts in the logo and ends hovering beside it before the dock. */
function routes(L,bar,brand){
 const vw=innerWidth,yT=Math.max(26,bar.top+15),yB=bar.bottom+16,xR=Math.max(L.x+320,bar.right-110),E={x:L.x+80,y:L.y-1};
 const launch=(pt,dir)=>link(L,pt,{x:.35,y:.94},dir,S.launch,{ease:easeIn,grow:true});
 const approach=(from,dir)=>link(from,E,dir,LEFT,S.approach,{ease:easeOut});
 const home=[{hover:E,d:1500,face:Math.PI},curve(t=>bez([E,{x:E.x-28,y:E.y-16},{x:L.x+22,y:L.y-14},L],t),S.dock,{ease:easeIn,shrink:true})];
 const D={x:L.x+210,y:yT};
 return {
  lap(){const A={x:L.x+90,y:yB},B={x:xR,y:yB},C={x:xR,y:yT};
   return [launch(A,R),weave(A,B,12,1.5),uturn(B,C),weave(C,D,8,1),approach(D,LEFT),...home];},
  figure8(){const c={x:brand.left+brand.width/2+30,y:bar.bottom},a=brand.width/2+90,b=36,f=t=>{const th=4*Math.PI*t;return {x:c.x+a*Math.sin(th),y:c.y+b*Math.sin(2*th)};},dir=unit(a,2*b),Fb={x:Math.min(xR,c.x+a+160),y:yB},F={x:Fb.x,y:yT};
   return [launch(c,dir),curve(f,S.turn),link(c,Fb,dir,R,S.cruise),uturn(Fb,F,44),link(F,D,LEFT,LEFT,S.cruise),approach(D,LEFT),...home];},
  wrap(){const A={x:L.x+90,y:yB},M={x:L.x+(xR-L.x)/2,y:yB},r=36,X={x:vw+90,y:yB},Y={x:-90,y:yT+6};
   const loop=curve(t=>{const a=-Math.PI/2+2*Math.PI*t;return {x:M.x+r*Math.cos(a),y:yB+r*.85+r*.85*Math.sin(a)};},S.turn);
   return [launch(A,R),line(A,M,S.cruise),loop,line(M,X,S.dash),{...link(Y,E,R,R,S.approach,{ease:easeOut}),jump:true},...home];},
  zigzag(){const A={x:L.x+90,y:bar.bottom},B={x:xR,y:bar.bottom},C={x:xR,y:yT};
   return [launch(A,R),weave(A,B,24,4),uturn(B,C,52),{...line(C,D,S.dash),roll:true},approach(D,LEFT),...home];},
  spiral(){const c={x:L.x+120,y:bar.bottom+8},f=t=>{const r=14+82*t,a=Math.PI+4*Math.PI*t;return {x:c.x+r*1.3*Math.cos(a),y:c.y+r*.55*Math.sin(a)};},end=f(1),q=f(.999),dir=unit(end.x-q.x,end.y-q.y),s0=f(0),s1=f(.01),F={x:xR,y:yB},C={x:xR,y:yT};
   return [launch(s0,unit(s1.x-s0.x,s1.y-s0.y)),curve(f,S.turn),link(end,F,dir,R,S.cruise),uturn(F,C),link(C,D,LEFT,LEFT,S.cruise),approach(D,LEFT),...home];}};
}
const ROUTES=['lap','figure8','wrap','zigzag','spiral'];

const lightPage=doc=>{const c=(getComputedStyle(doc.body).backgroundColor.match(/\d+(\.\d+)?/g)||[0,0,0]).map(Number);return .2126*c[0]+.7152*c[1]+.0722*c[2]>150;};
// The next ship in the fleet and a route other than the last one, remembered across page loads.
function nextFlight(){let last={};try{last=JSON.parse(localStorage.getItem('sf-flight')||'{}');}catch{}
 const ship=((last.ship??-1)+1)%FLEET.length,choices=ROUTES.filter(r=>r!==last.route),route=choices[Math.floor(Math.random()*choices.length)];
 try{localStorage.setItem('sf-flight',JSON.stringify({ship,route}));}catch{}return {ship:FLEET[ship],route};}

export function startStarfighter({anchor,reducedMotion,enabled=()=>true,doc=document}){
 let flying=null;
 function fly(){
  if(flying||reducedMotion()||!enabled())return false;
  const brand=anchor(),mark=brand?.querySelector('.brand-mark'),bar=brand?.closest('header')||brand;if(!brand||!mark)return false;
  const logo=mark.getBoundingClientRect(),box=bar.getBoundingClientRect(),words=brand.getBoundingClientRect();if(!box.width)return false;
  const L={x:logo.left+logo.width/2,y:logo.top+logo.height/2},{ship:craft,route}=nextFlight();
  const legs=routes(L,box,words)[route](),total=legs.reduce((n,l)=>n+l.d,0),light=lightPage(doc);
  const W=craft.w,H=W*70/120,k=W/120,engines=craft.engines.map(([x,y])=>({x:(x-60)*k,y:(y-35)*k})),[rgb,glow,deep]=craft.trail;
  const layer=doc.createElement('div');layer.className='sf-layer';layer.setAttribute('aria-hidden','true');
  const canvas=doc.createElement('canvas'),ship=doc.createElement('div');ship.className=`sf-ship sf-${craft.name}`;ship.innerHTML=craft.art;
  Object.assign(ship.style,{width:W+'px',height:H+'px',transformOrigin:`${W/2}px ${H/2}px`});
  layer.append(canvas,ship);doc.body.append(layer);
  const dpr=Math.min(3,window.devicePixelRatio||1),vw=innerWidth,vh=innerHeight;
  canvas.width=vw*dpr;canvas.height=vh*dpr;Object.assign(canvas.style,{width:vw+'px',height:vh+'px'});
  const ctx=canvas.getContext('2d');ctx.setTransform(dpr,0,0,dpr,0,0);
  const trails=engines.map(()=>[]),rings=[];
  const pulse=cls=>{const m=anchor()?.querySelector('.brand-mark');if(!m)return;m.classList.remove(cls);void m.getBoundingClientRect();m.classList.add(cls);setTimeout(()=>m.classList.remove(cls),900);};
  const at=ms=>{let t=Math.max(0,ms);for(const [i,l] of legs.entries()){if(t<=l.d){const f=t/l.d;
    if(l.hover)return {i,f,leg:l,x:l.hover.x+Math.sin(f*Math.PI)*3,y:l.hover.y+Math.sin(f*Math.PI*3)*2.4,s:1,idle:true};
    return {i,f,leg:l,...l.f(l.ease(f)),s:l.grow?.12+.88*easeOut(Math.min(1,f*1.4)):l.shrink?(f<.55?1:1-.9*easeIn((f-.55)/.45)):1,o:l.shrink&&f>.88?1-(f-.88)/.12:1};}
   t-=l.d;}
   return {i:legs.length,f:1,leg:{},...L,s:.1,o:0};};
  const start=performance.now();
  let heading=Math.PI/2.4,lastH=heading,bank=0,docked=false,legNow=-1,h0=0;
  rings.push({...L,t:start,d:700,r:28});pulse('sf-launch');
  return flying=new Promise(done=>{
   const frame=now=>{
    const ms=now-start,p=at(ms),entering=p.i!==legNow;
    if(entering){legNow=p.i;h0=heading;if(p.leg.jump){trails.forEach(t=>t.length=0);const q=p.leg.f(.01);heading=Math.atan2(q.y-p.y,q.x-p.x);lastH=heading;}}
    if(p.idle)heading=h0+turn(h0,p.leg.face??h0)*easeInOut(Math.min(1,p.f/.55));
    else{const q=at(ms+16);if(q.i===p.i&&Math.hypot(q.x-p.x,q.y-p.y)>.05)heading+=turn(heading,Math.atan2(q.y-p.y,q.x-p.x))*.4;}
    const h=heading+(p.idle?Math.sin(p.f*Math.PI*4)*.035:0),rate=turn(lastH,heading);lastH=heading;bank+=(Math.min(.38,Math.abs(rate)*8)-bank)*.16;
    const roll=p.leg.roll?Math.cos(easeInOut(p.f)*2*Math.PI):1,s=p.s??1,o=p.o??1,sy=s*(1-bank)*roll,cos=Math.cos(h),sin=Math.sin(h);
    ship.style.opacity=o;ship.style.transform=`translate(${(p.x-W/2).toFixed(2)}px,${(p.y-H/2).toFixed(2)}px) rotate(${h.toFixed(4)}rad) scale(${s.toFixed(3)},${sy.toFixed(3)})`;
    ship.classList.toggle('idle',Boolean(p.idle));
    engines.forEach((e,i)=>{const bx=e.x*s,by=e.y*sy;trails[i].push({x:p.x+bx*cos-by*sin,y:p.y+bx*sin+by*cos,t:now,s,o});});
    ctx.clearRect(0,0,vw,vh);ctx.globalCompositeOperation=light?'source-over':'lighter';ctx.lineCap='round';
    const life=700;
    for(const tr of trails){while(tr.length&&now-tr[0].t>life)tr.shift();
     for(let i=1;i<tr.length;i++){const a=tr[i-1],b=tr[i],f=1-(now-b.t)/life;if(f<=0)continue;
      ctx.shadowBlur=12;ctx.shadowColor=glow;
      ctx.strokeStyle=light?`rgba(${deep},${(f*.5*b.o).toFixed(3)})`:`rgba(${rgb},${(f*.7*b.o).toFixed(3)})`;ctx.lineWidth=(.6+f*3.6)*b.s;
      ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();
      ctx.shadowBlur=0;ctx.strokeStyle=`rgba(255,255,255,${(f*f*.85*b.o).toFixed(3)})`;ctx.lineWidth=(.3+f*1.3)*b.s;
      ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();}}
    for(const r of rings){const f=(now-r.t)/r.d;if(f<0||f>1)continue;
     ctx.shadowBlur=14;ctx.shadowColor=glow;ctx.strokeStyle=`rgba(${rgb},${(1-f)*.9})`;ctx.lineWidth=2.2*(1-f)+.4;
     ctx.beginPath();ctx.arc(r.x,r.y,4+r.r*easeOut(f),0,Math.PI*2);ctx.stroke();ctx.shadowBlur=0;}
    if(!docked&&ms>=total-90){docked=true;pulse('sf-dock');rings.push({...L,t:now,d:600,r:22});}
    if(ms<total+700)requestAnimationFrame(frame);else{layer.remove();flying=null;done(true);}
   };
   requestAnimationFrame(frame);
  });
 }
 const onOver=e=>{const b=e.target.closest?.('[data-brand]');if(b&&!b.contains(e.relatedTarget))fly();};
 doc.addEventListener('pointerover',onOver);
 const first=setTimeout(fly,1400);
 return {fly,flying:()=>Boolean(flying),fleet:FLEET.map(s=>s.name),routes:ROUTES,stop(){clearTimeout(first);doc.removeEventListener('pointerover',onOver);}};
}
