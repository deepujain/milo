// A fluffy cat that comes out on the Agent Timeline while the PR's Goal waits on GitHub, and leaves when an agent starts
// working again. The timeline's bars are its climbing frame: it walks, crouches and hops between them under real physics
// (cat-physics.js), climbs through lower bars to reach a high one, pounces on a bar that is still running, grooms,
// scratches the screen and naps. Tap it to cycle through its tricks, click a bar to send it there, grab it by the scruff to carry it (it swings,
// and a hard shake leaves it dizzy), and right-click or press and hold it for every reaction, mood and line it has.
// It lives on <body>, so re-renders never reset it; its position is kept against the timeline box, so page scrolls
// carry it along.
import {CAT_W,CAT_H,G,STEP,WALK,TROT,RUN,launch,crouchFor,surfaces,route,canHop,hopPoints,standingOn,platformsIn,walkStep,frictionStep,flyStep,carryStep,capSpeed,shakeMeter} from './cat-physics.js'
import {catVoice} from './cat-voice.js'
import {cat3d} from './cat-3d.js';

export const REACTIONS=[['hello','Hello',1900],['highfive','High five',1900],['headscratch','Head scratch',2100],['stretch','Stretch',1800],['tickle','Tickle',2300],['facepalm','Facepalm',2100],['shrug','Shrug',1700],['thumbsup','Thumbs up',1800],
 ['dance','Dance',3000],['bellydrum','Belly drum',2300],['slowclap','Slow clap',2800],['peekaboo','Peekaboo',2300],['selfhug','Self hug',2100],['flex','Flex',2000],['laugh','Laugh',2100],['sneeze','Sneeze',1800]];
export const MOODS=[['nap','Nap'],['thinking','Thinking'],['hype','Hype'],['sulk','Sulk'],['focus','Focus'],['sad','Sad']];
export const TOUCH=[['poke','Poke'],['drag','Drag'],['shake','Shake'],['say','Say a line']];
// The pose each act is done from; the stylesheet moves the paws, head, ears and tail on top of it.
export const BASE={hello:'sit',highfive:'upright',headscratch:'sit',stretch:'stretch',tickle:'back',facepalm:'sit',shrug:'upright',thumbsup:'upright',dance:'upright',bellydrum:'upright',slowclap:'upright',peekaboo:'sit',
 selfhug:'upright',flex:'upright',laugh:'sit',sneeze:'sit',nap:'sleep',thinking:'sit',hype:'upright',sulk:'sit',focus:'crouch',sad:'sit',poke:'stand',dizzy:'stand',groom:'sit',scratch:'stand',swat:'stand',look:'sit',say:'sit',beg:'sit'};
// What an act shows besides the pose, at its moment: a speech bubble, a glyph that floats up from the head, a burst at
// the paw, or a nudge to the body.
const FX={hello:[[250,'say','Hi!']],highfive:[[650,'paw','\u2726']],headscratch:[[300,'head','~'],[1100,'head','~']],tickle:[[200,'say','hehe'],[1200,'say','hehehe!']],facepalm:[[500,'say','\u2026']],
 shrug:[[300,'say','meh']],thumbsup:[[500,'paw','\u2726'],[700,'say','nice']],dance:[[0,'head','\u266A'],[600,'head','\u266B'],[1200,'head','\u266A'],[1800,'head','\u266B'],[2400,'head','\u266A']],
 bellydrum:[[300,'paw','dum'],[900,'paw','dum'],[1500,'paw','dum!']],slowclap:[[700,'paw','clap'],[1400,'paw','clap'],[2100,'paw','clap']],peekaboo:[[1350,'say','boo!']],selfhug:[[400,'head','\u2665'],[900,'head','\u2665'],[1400,'head','\u2665']],
 flex:[[500,'paw','\u2727'],[900,'paw','\u2727'],[1300,'say','strong']],laugh:[[150,'say','ha ha'],[1100,'say','ha ha ha']],sneeze:[[1150,'say','achoo!'],[1150,'push',0]],poke:[[0,'head','!']],
 dizzy:[[0,'stars',0]],drag:[[0,'say','Grab me and drag me']],groom:[],swat:[],look:[],beg:[[200,'say','prrrt?']]};
// What it says out loud during each act or mood, and when. A purr lasts until the act or mood ends.
export const VOICE={hello:[[200,'meow']],highfive:[[600,'chirp']],headscratch:[[300,'mrrp']],stretch:[[250,'yawn']],tickle:[[150,'trill'],[1150,'trill']],facepalm:[[450,'grumble']],
 shrug:[[250,'mew']],thumbsup:[[500,'chirp']],dance:[[0,'trill'],[1200,'trill']],peekaboo:[[1350,'meow']],selfhug:[[300,'purr']],flex:[[450,'mrrp']],laugh:[[100,'trill'],[1050,'trill']],
 sneeze:[[1100,'sneeze']],poke:[[0,'mew']],dizzy:[[150,'protest']],beg:[[150,'trill']],swat:[[100,'chirp']],groom:[[500,'purr']],nap:[[700,'purr']],sad:[[300,'sad']],sulk:[[350,'grumble']],hype:[[0,'chirp']],say:[]};
const LINES=['Meow.','Is it green yet?','The checks will come.','I would push it. If I had thumbs.','Waiting is my cardio.','Prrrt?','CI takes its time. I take naps.','Ready for review soon. Probably.','I sat on the CI bar. It did not help.'];
// What it does with nothing to do, and how often.
export const IDLE=[['wander',20],['explore',26],['pounce',10],['sit',8],['groom',7],['headscratch',5],['stretch',5],['scratch',5],['nap',5],['look',5],['react',4]];
export function pickWeighted(r,list=IDLE){const total=list.reduce((n,[,w])=>n+w,0);let at=r*total;for(const [name,w] of list){if(at<w)return name;at-=w;}return list.at(-1)[0];}

const BODY='M13 30C12.6 24 17.6 20.8 24 21C30 21.2 35.4 20.4 40.6 21.8C46.4 23.4 49 28.4 47.4 32.8C46 36.4 41.8 37.6 35.6 37.6L23 37.6C16.8 37.6 13.4 35.4 13 30Z';
const HEAD='<circle cx="48" cy="20" r="10.6"/><circle cx="40.6" cy="24" r="4.2"/><circle cx="55.4" cy="24" r="4.2"/>';
const twice=s=>`<g class="ct-edge">${s}</g><g class="ct-fur">${s}</g>`;
// Hind legs taper from the haunch to the hock; front legs are straight and slim. Each ends in a round paw.
const LEG=n=>{const x={1:17,2:23,3:39,4:45}[n],hind=n<3;
 const d=hind?`M${x-1.6} 33C${x-2.8} 37.6 ${x-2} 41.6 ${x-1} 44.6L${x+3.6} 44.6C${x+3.4} 40.6 ${x+4.2} 37 ${x+4.8} 33Z`:`M${x} 32.4L${x+5.4} 32.4L${x+4.8} 44.6L${x+.6} 44.6Z`;
 return `<g class="ct-part ct-leg ct-l${n}"><path class="ct-limb" d="${d}"/><ellipse class="ct-paw" cx="${x+(hind?1.3:2.7)}" cy="44.8" rx="3.5" ry="1.9"/></g>`;};
export const CAT_SVG=`<svg class="tl-cat-svg" viewBox="0 0 64 48" aria-hidden="true" focusable="false"><defs><clipPath id="tl-cat-body"><path d="${BODY}"/></clipPath></defs><g class="ct-part ct-flip">
<g class="ct-part ct-tail"><path class="ct-tail-edge" d="M16 31C8 30 4.6 21 8 11.6"/><path class="ct-tail-fur" d="M16 31C8 30 4.6 21 8 11.6"/><path class="ct-tail-band" d="M9.4 26.4l2.6-1.6M7.2 21l2.8-.6M6.8 16.4l2.8.2"/><path class="ct-tail-tip" d="M8.6 14.6 8 11.6"/></g>
<g class="ct-far">${LEG(1)}</g>${LEG(2)}
<g class="ct-part ct-torso"><g class="ct-far">${LEG(3)}</g><path class="ct-body" d="${BODY}"/><g clip-path="url(#tl-cat-body)"><ellipse class="ct-belly" cx="32" cy="37.6" rx="13" ry="4"/><ellipse class="ct-belly" cx="46" cy="31" rx="4.6" ry="6.4"/>
<path class="ct-stripe" d="M19.4 20q1.6 4.4-.4 8.6M25.4 19.6q1.6 4.8-.2 9M31.4 19.6q1.4 4.6-.2 8.4M37.2 20.2q1.2 3.8-.4 7.2"/><path class="ct-crease" d="M15.6 33.4q2.6-6 9.4-5.4"/></g>${LEG(4)}
<g class="ct-part ct-head"><g class="ct-arms"><g class="ct-arm ct-a1"><path class="ct-limb" d="M37.8 31L38.4 9.6h4L42.2 31Z"/><ellipse class="ct-paw" cx="40.4" cy="9" rx="3.1" ry="2.7"/><g class="ct-bean"><circle cx="38.9" cy="7.7" r=".72"/><circle cx="40.4" cy="7.2" r=".72"/><circle cx="41.9" cy="7.7" r=".72"/><ellipse cx="40.4" cy="9.8" rx="1.5" ry="1.05"/></g></g><g class="ct-arm ct-a2"><path class="ct-limb" d="M53.8 31L53.6 9.6h4L58.2 31Z"/><ellipse class="ct-paw" cx="55.6" cy="9" rx="3.1" ry="2.7"/><g class="ct-bean"><circle cx="54.1" cy="7.7" r=".72"/><circle cx="55.6" cy="7.2" r=".72"/><circle cx="57.1" cy="7.7" r=".72"/><ellipse cx="55.6" cy="9.8" rx="1.5" ry="1.05"/></g></g></g><g class="ct-front"><path class="ct-limb" d="M42.6 36h4.2l-.2 8.6h-3.8zM49.2 36h4.2l-.2 8.6h-3.8z"/><ellipse class="ct-chest" cx="48" cy="34.4" rx="8.6" ry="7.6"/><ellipse class="ct-belly" cx="48" cy="35.6" rx="4.6" ry="5.4"/><ellipse class="ct-paw" cx="44.6" cy="44.8" rx="3" ry="1.8"/><ellipse class="ct-paw" cx="51.4" cy="44.8" rx="3" ry="1.8"/></g><g class="ct-part ct-ear1">${twice('<path d="M39.6 15.4 41 3.8l6.6 7.6z"/>')}<path class="ct-ear-in" d="M41.8 12.6 42.6 7l3.2 3.6z"/></g>
<g class="ct-part ct-ear2">${twice('<path d="M49.4 11.4 56 3.8l1.4 11.6z"/>')}<path class="ct-ear-in" d="M51.4 10.6 54.6 7l.8 5.6z"/></g>${twice(HEAD)}<path class="ct-brow" d="M46.4 10.2l.4 3M48.2 9.8v3.2M50 10.2l-.4 3"/>
<ellipse class="ct-blush" cx="42.4" cy="24" rx="2.2" ry="1.3"/><ellipse class="ct-blush" cx="53.8" cy="24" rx="2.2" ry="1.3"/>
<g class="ct-eyes"><ellipse class="ct-pupil" cx="44.4" cy="19.4" rx="1.8" ry="2.4"/><ellipse class="ct-pupil" cx="52" cy="19.4" rx="1.8" ry="2.4"/><circle class="ct-shine" cx="45" cy="18.5" r=".6"/><circle class="ct-shine" cx="52.6" cy="18.5" r=".6"/></g>
<path class="ct-shut" d="M42.6 19.8q1.8-1.7 3.6 0M50.2 19.8q1.8-1.7 3.6 0"/><g class="ct-dizzy"><circle cx="44.4" cy="19.4" r="2.2"/><circle cx="44.4" cy="19.4" r=".9"/><circle cx="52" cy="19.4" r="2.2"/><circle cx="52" cy="19.4" r=".9"/></g>
<path class="ct-tear" d="M43.6 22.6c.9 1.3 1.4 2.2 1.4 2.9a1.4 1.4 0 0 1-2.8 0c0-.7.5-1.6 1.4-2.9z"/>
<path class="ct-nose" d="M47 22.8h2.4l-1.2 1.4z"/><path class="ct-mouth" d="M48.2 24.2v.8M46.6 25.4q1.6 1 1.6-.4q0 1.4 1.6.4"/><ellipse class="ct-open" cx="48.2" cy="26.4" rx="1.9" ry="1.5"/>
<path class="ct-whisk" d="M41 24.4l-6.4-1.2M41 26l-6.4 1M55.4 24.4l6.4-1.2M55.4 26l6.4 1"/></g></g></g></svg>`;
// Four claw lines a little uneven in spacing, length and curve, each a bright scratch with a faint shadow beside it.
function scratchSvg(){let d='';for(let i=0;i<4;i++){const x=1.6+i*3.4+(Math.random()-.5)*.8,l=10+Math.random()*4,bend=(Math.random()-.5)*1.6;d+=`M${x.toFixed(2)} ${(Math.random()*1.2).toFixed(2)}q${bend.toFixed(2)} ${(l/2).toFixed(2)} ${(bend*.4).toFixed(2)} ${l.toFixed(2)}`;}
 return `<svg viewBox="0 0 14 16" preserveAspectRatio="none" aria-hidden="true" focusable="false"><path class="sh" d="${d}"/><path class="hi" d="${d}"/></svg>`;}
const CLAW_SVG='<svg viewBox="0 0 12 16" aria-hidden="true" focusable="false"><path d="M2 1.4l.5 12.6M4.8 .6l.3 14.6M7.6 .8 7.5 15M10.2 1.8l-.4 11.4"/></svg>';
// Acts done facing the viewer.
const FRONT=new Set(['scratch']);
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'})[c]);
// The menu is a ring of paw prints around the cat, so the cat stays in sight in the middle while it plays. The inner
// ring picks a set; that set's tricks fan out on the outer ring, each a toe bean with its picture.
export const ICONS={hello:'\u{1F44B}',highfive:'\u{1F64C}',headscratch:'\u{1F914}',stretch:'\u{1F9D8}',tickle:'\u{1F92D}',facepalm:'\u{1F926}',shrug:'\u{1F937}',thumbsup:'\u{1F44D}',dance:'\u{1F483}',
 bellydrum:'\u{1F941}',slowclap:'\u{1F44F}',peekaboo:'\u{1F648}',selfhug:'\u{1F917}',flex:'\u{1F4AA}',laugh:'\u{1F639}',sneeze:'\u{1F927}',nap:'\u{1F634}',thinking:'\u{1F4AD}',hype:'\u{1F929}',
 sulk:'\u{1F63E}',focus:'\u{1F3AF}',sad:'\u{1F63F}',poke:'\u{1F449}',drag:'\u270B',shake:'\u{1F300}',say:'\u{1F4AC}'};
export const SETS=[['act','Reactions','\u{1F43E}',REACTIONS],['mood','Moods','\u{1F63A}',MOODS],['touch','Touch and talk','\u270B',TOUCH]];
const bean=(attr,id,label,i,n,r)=>`<button type="button" class="tcr-b" ${attr}="${id}" style="--i:${i};--n:${n};--r:${r}px" aria-label="${esc(label)}" data-label="${esc(label)}"><span aria-hidden="true">${ICONS[id]||''}</span></button>`;
export function menuMarkup(){
 const hub=[...SETS.map(([k,label,icon])=>`<button type="button" class="tcr-b tcr-set" data-cat-set="${k}" aria-label="${esc(label)}" data-label="${esc(label)}"><span aria-hidden="true">${icon}</span></button>`),
  `<button type="button" class="tcr-b tcr-set" data-cat-all aria-label="Play every animation" data-label="Play every animation"><span aria-hidden="true">\u{1F9F6}</span></button>`,
  `<button type="button" class="tcr-b tcr-set" data-cat-sound aria-pressed="true" aria-label="Sound" data-label="Sound on"><span aria-hidden="true">\u{1F50A}</span></button>`,
  `<button type="button" class="tcr-b tcr-set" data-cat-close aria-label="Close" data-label="Close"><span aria-hidden="true">\u2715</span></button>`].map((h,i,a)=>h.replace('style="','').replace('class="tcr-b tcr-set"',`class="tcr-b tcr-set" style="--i:${i};--n:${a.length};--r:62px"`));
 const orbit=([k,,,items])=>`<div class="tcr-orbit" data-orbit="${k}">${items.map(([id,label],i)=>bean(`data-cat-${k}`,id,label,i,items.length,items.length>8?118:104)).join('')}</div>`;
 return `<div class="tcr-hub">${hub.join('')}</div>${SETS.map(orbit).join('')}<div class="tcr-cap" aria-live="polite">Reactions</div>`;
}

export function startTimelineCat({doc=document,win=window,reducedMotion=()=>false,waiting=()=>false,line=()=>null,home=()=>null}={}){
 const el=doc.createElement('div');
 el.className='tl-cat';el.hidden=true;el.innerHTML=`${CAT_SVG}<span class="tl-cat-z" aria-hidden="true">z<b>z</b><i>z</i></span>`;
 el.setAttribute('role','img');el.setAttribute('aria-label','A cat playing on the timeline while the PR waits. Tap to poke it, drag to carry it, right-click for its tricks.');
 const bubble=doc.createElement('div');bubble.className='tl-cat-say';bubble.hidden=true;bubble.setAttribute('aria-live','polite');
 const menu=doc.createElement('div');menu.className='tl-cat-ring';menu.hidden=true;menu.dataset.set='act';menu.setAttribute('role','dialog');menu.setAttribute('aria-label','Cat tricks');menu.innerHTML=menuMarkup();
 const fog=doc.createElement('i');fog.className='tl-cat-fog';fog.hidden=true;
 // A visible way in to its tricks: a small button that shows beside it while the pointer is near.
 const tricks=doc.createElement('button');tricks.type='button';tricks.className='tl-cat-tricks';tricks.hidden=true;tricks.textContent='Tricks';tricks.setAttribute('aria-label','Show the cat\u2019s reactions, moods and touch tricks');
 tricks.addEventListener('click',e=>{e.stopPropagation();if(menu.hidden)openMenu();else closeMenu();});
 doc.body.append(el,bubble,menu,tricks,fog);
 const voice=catVoice({win,doc});
 let r3d=null;try{r3d=cat3d(el,{win,doc});}catch(e){win.console?.warn?.(e);}
 const b={x:0,y:0,vx:0,vy:0};
 const s={mode:'idle',face:1,vis:1,tilt:0,surf:null,walk:null,hop:null,route:null,goal:null,prepUntil:0,landUntil:0,act:null,mood:null,leaving:false,carry:null,down:null,shakes:0,after:null,nextThink:0};
 let cycle=0,hinted=false,force=false,pointer=null,last=0,acc=0,sc=null,all=[],timers=[],bubbleUntil=0,playing=null,taps=[];
 const now=()=>win.performance.now(),rand=(a,c)=>a+Math.random()*(c-a),later=(ms,f)=>{const t=win.setTimeout(f,ms);timers.push(t);return t;};
 const set=(k,v)=>{if(v)el.dataset[k]=v;else delete el.dataset[k];};
 const pose=p=>set('pose',p);
 function scene(){
  const tl=doc.querySelector('.jl-tl[data-tl-id]'),view=tl?.querySelector('.jl-rg-scroll,.jl-tl-view');if(!view)return null;
  const box=tl.getBoundingClientRect(),v=view.getBoundingClientRect();if(v.width<220||v.bottom<40||v.top>win.innerHeight-20)return null;
  const bars=[...view.querySelectorAll('.jl-tl-seg')].map(e=>{const r=e.getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,width:r.width,open:e.classList.contains('open')};});
  const plats=platformsIn(bars,v,box);
  return {id:tl.dataset.tlId,box,plats,floor:v.bottom-box.top-4,left:v.left-box.left+CAT_W/2,right:v.right-box.left-CAT_W/2};
 }
 // Effects, placed against the cat's head or paw on the page.
 const headAt=()=>({x:sc.box.left+b.x+s.face*14,y:sc.box.top+b.y-CAT_H+(['upright','back'].includes(el.dataset.pose)?-10:4)});
 const pawAt=()=>({x:sc.box.left+b.x+s.face*(CAT_W/2-2),y:sc.box.top+b.y-CAT_H*.75});
 function glyph(kind,text,at){if(!sc)return;const g=doc.createElement('i');g.className=`tl-cat-fx fx-${kind}`;g.textContent=text;const p=at||headAt();g.style.left=`${p.x+rand(-6,6)}px`;g.style.top=`${p.y}px`;doc.body.append(g);win.setTimeout(()=>g.remove(),2200);}
 function say(text,ms=2200,think=false){bubble.textContent=text;bubble.classList.toggle('think',think);bubble.hidden=false;bubbleUntil=think?Infinity:now()+ms;}
 const hush=()=>{bubble.hidden=true;bubbleUntil=0;};
 // Each pull drags one paw down the glass; its four claws leave fine scratches that catch the light, then fade.
 function claws(){let n=0;const pull=()=>{if(s.act?.name!=='scratch'||!sc)return;const k=n%2;n++;let x,y;
   const p=r3d?.paws();if(p){const o=el.getBoundingClientRect();x=o.left+p.paws[k].x;y=o.top+p.paws[k].y;}
   else{const r=el.querySelector(`.ct-a${1+k} .ct-paw`)?.getBoundingClientRect();if(!r?.width){later(275,pull);return;}x=r.left+r.width/2;y=r.top+r.height/2;}
   const m=doc.createElement('i');m.className='tl-cat-claw';m.innerHTML=scratchSvg();m.style.left=`${(x-5.5).toFixed(1)}px`;m.style.top=`${(y+1).toFixed(1)}px`;doc.body.append(m);
   voice.scritch?.();win.setTimeout(()=>m.remove(),7200);later(275,pull);};later(430,pull);}
 function stars(){if(!sc)return;const g=doc.createElement('i');g.className='tl-cat-stars';g.innerHTML='<b>\u2605</b><b>\u2605</b><b>\u2605</b>';doc.body.append(g);
  const follow=()=>{if(!g.isConnected||!sc)return;const p=headAt();g.style.left=`${p.x-16}px`;g.style.top=`${p.y-6}px`;win.requestAnimationFrame(follow);};follow();win.setTimeout(()=>g.remove(),2600);}
 function fx(name){for(const [ms,kind,text] of FX[name]||[])later(ms,()=>{if(s.act?.name!==name&&s.mood!==name)return;
  if(kind==='say')say(text,1300);else if(kind==='head')glyph('head',text);else if(kind==='paw')glyph('paw',text,pawAt());else if(kind==='stars')stars();else if(kind==='push'&&s.mode==='idle')b.vx=-s.face*110;});}
 function sound(name){for(const [ms,what] of VOICE[name]||[])later(ms,()=>{if(s.act?.name!==name&&s.mood!==name)return;
  if(what==='purr')voice.purrOn();else if(what==='sneeze')voice.sneeze();else voice.call(what);});}
 function clearTimers(){for(const t of timers)win.clearTimeout(t);timers=[];}
 // An act holds the cat still for its length; a mood holds until it is tapped off.
 function act(name,ms){if(['air','carry','peek'].includes(s.mode))return false;
  clearTimers();voice.purrOff();s.route=null;s.goal=null;s.walk=null;s.mode='idle';s.front=FRONT.has(name);s.act={name,until:now()+ms};set('act',name);pose(BASE[name]||'stand');fx(name);sound(name);if(name==='scratch')claws();return true;}
 function endAct(){if(s.act)voice.purrOff();s.front=false;s.act=null;set('act',null);if(!s.mood)pose('stand');}
 function mood(name){
  const off=s.mood===name||!name;clearTimers();hush();voice.purrOff();s.mood=off?null:name;set('mood',s.mood);s.act=null;set('act',null);s.route=null;s.walk=null;s.hop=null;if(s.mode==='walk'||s.mode==='prep')s.mode='idle';
  pose(s.mood?BASE[s.mood]:'stand');paintMenu();
  if(s.mood==='thinking')say('\u00B7 \u00B7 \u00B7',0,true);
  if(s.mood==='sulk'){s.face=pointer&&pointer.x>b.x?-1:1;later(400,()=>s.mood==='sulk'&&say('hmph',1400));}
  if(s.mood==='hype')hype();if(s.mood==='sad')tears();if(s.mood)sound(s.mood);
 }
 function hype(){if(s.mood!=='hype')return;if(s.mode==='idle'&&s.surf){b.vy=-Math.sqrt(2*G*rand(10,22));s.mode='air';}if(Math.random()<.6)glyph('head','\u2726');if(Math.random()<.35)voice.call('chirp');later(rand(520,760),hype);}
 function tears(){if(s.mood!=='sad')return;el.classList.remove('crying');void el.offsetWidth;el.classList.add('crying');if(Math.random()<.3)voice.call('sad');later(1800,tears);}
 function poke(){
  if(s.mood){mood(null);return;}
  if(el.dataset.pose==='sleep'){endAct();act('stretch',1500);return;}
  if(s.mode==='idle'||s.mode==='walk'){endAct();s.route=null;s.walk=null;act('poke',650);later(10,()=>{if(s.surf){b.vy=-Math.sqrt(2*G*14);b.vx=-s.face*40;s.mode='air';pose('jump');}});}
 }
 // Walking somewhere on the surface it is on, at a pace that suits the distance.
 // Bars that touch at one height are one walkway.
 function span(f){let l=f.l,r=f.r,grew=true;while(grew){grew=false;for(const p of all)if(!p.floor&&Math.abs(p.y-f.y)<2&&p.l<=r+8&&p.r>=l-8&&(p.l<l||p.r>r)){l=Math.min(l,p.l);r=Math.max(r,p.r);grew=true;}}return {l,r};}
 function walkTo(x,pace){const w=s.surf.floor?s.surf:span(s.surf),t=Math.max(w.l+6,Math.min(w.r-6,x));if(Math.abs(t-b.x)<3)return false;s.walk={x:t,pace:pace||(Math.abs(t-b.x)>220?RUN:Math.abs(t-b.x)>90?TROT:WALK)};s.mode='walk';endAct();pose(s.walk.pace>=RUN?'run':'walk');return true;}
 const match=k=>all.find(p=>p.key===k);
 // The next hop of a route: walk to the takeoff, crouch, then leap with the launch the arc needs.
 function nextHop(){
  const next=s.route?.[0]&&(match(s.route[0].key)||all.find(p=>Math.abs(p.y-s.route[0].y)<4&&p.r>s.route[0].l&&p.l<s.route[0].r));
  if(!next){s.route=null;return false;}
  const hp=hopPoints(s.surf,next,b.x);
  if(Math.abs(hp.from-b.x)>3&&walkTo(hp.from,TROT)){s.walk.then='hop';return true;}
  const to={x:s.goal?.pounce&&s.route.length===1?Math.max(next.l+10,next.r-14):hp.to,y:next.y};
  s.hop={to,key:next.key};s.mode='prep';s.prepUntil=now()+crouchFor(b,to)+(s.goal?.pounce&&s.route.length===1?900:0);s.face=to.x>=b.x?1:-1;pose('crouch');set('act',s.goal?.pounce&&s.route.length===1?'stalk':null);
  return true;
 }
 function goTo(target,goal={}){const r=route(all,s.surf,target);if(!r?.length)return false;s.route=r;s.goal=goal;return nextHop();}
 function quest(){
  const q=s.quest,t=match(q.key)||all.find(p=>!p.floor&&Math.abs(p.y-q.y)<4&&q.x>=p.l-4&&q.x<=p.r+4);if(!t){s.quest=null;return false;}
  if(s.surf&&!s.surf.floor&&Math.abs(s.surf.y-t.y)<2){const w=span(s.surf);if(q.x>=w.l-2&&q.x<=w.r+2&&(s.surf.key!==t.key||Math.abs(b.x-q.x)>10)&&!q.walked){q.walked=true;if(walkTo(q.x))return true;}}
  if(s.surf===t||s.surf?.key===t.key){if(Math.abs(b.x-q.x)>10&&!q.walked){q.walked=true;return walkTo(q.x);}s.quest=null;voice.call('trill');return act('hello',1900);}
  if(q.detours>0){q.detours--;const r=Math.random(),away=((t.l+t.r)/2>b.x?-1:1)*rand(40,90);
   if(r<.35&&walkTo(b.x+away))return true;
   if(r<.7){glyph('head','?');return act('look',rand(700,1100));}
   const nb=all.filter(p=>p!==s.surf&&!p.floor&&p.key!==t.key&&canHop(s.surf,p));if(nb.length&&goTo(nb[Math.floor(Math.random()*nb.length)]))return true;}
  if(goTo(t))return true;
  // Out of reach: it gets as close as it can underneath and looks up at it.
  s.quest=null;glyph('head','?');voice.call('mew');return walkTo((t.l+t.r)/2)||act('look',1400);
 }
 function think(){
  if(s.quest)return quest();
  if(s.surf?.floor){const bars=all.filter(p=>!p.floor).sort((p,q)=>Math.abs((p.l+p.r)/2-b.x)-Math.abs((q.l+q.r)/2-b.x));
   for(const t of bars)if(goTo(t))return true;
   if(bars.length&&gemRect()){s.leaving=true;s.comeback=true;return true;}}
  const a=pickWeighted(Math.random());
  if(a==='wander')return walkTo(rand(s.surf.l,s.surf.r))||act('look',1600);
  if(a==='explore'||a==='pounce'){const open=all.filter(p=>p.open&&p!==s.surf),pool=a==='pounce'&&open.length?open:all.filter(p=>p!==s.surf&&!p.floor);
   const t=pool[Math.floor(Math.random()*pool.length)];if(t&&goTo(t,{pounce:a==='pounce'&&t.open}))return true;
   return walkTo(rand(s.surf.l,s.surf.r));}
  if(a==='sit'){if(Math.random()<.2)later(400,()=>s.act?.name==='look'&&voice.call(Math.random()<.5?'mew':'meow'));return act('look',rand(2200,4200));}
  if(a==='nap')return act('nap',rand(7000,12000));
  if(a==='react'){const [name,,ms]=REACTIONS[Math.floor(Math.random()*REACTIONS.length)];return act(name,ms);}
  return act(a,{groom:rand(2600,4000),headscratch:2100,stretch:1800,scratch:2200,look:2000}[a]);
 }
 function land(hit,vy){
  s.surf=hit;s.mode='land';b.vx*=.4;b.vy=0;const hard=vy>1050;s.landUntil=now()+(hard?320:150);pose(hard?'land-hard':'land');set('act',null);
  if(hard)voice.call('mrrp');if(hard)glyph('dust','\u2219\u2219\u2219',{x:sc.box.left+b.x,y:sc.box.top+b.y-6});
  if(!hinted){hinted=true;try{if(!win.sessionStorage?.getItem('pulsar.cat.hint')){win.sessionStorage?.setItem('pulsar.cat.hint','1');later(500,()=>s.mode==='idle'&&say('Psst. Point at me for tricks.',3200));}}catch{}}
  if(s.hop){if(s.route?.[0]&&hit.key===s.hop.key)s.route.shift();else s.route=null;s.hop=null;}
 }
 function arrived(){const then=s.walk?.then;s.walk=null;s.mode='idle';pose('stand');if(then==='hop'&&s.route)nextHop();}
 // Turning around takes a moment: the body narrows to a front view with its head kept round, then widens facing the other way.
 function tick(dt){
  const aim=s.front?0:s.face;s.vis+=Math.max(-dt*TURN,Math.min(dt*TURN,aim-s.vis));
  const t=now(),edgeL=s.leaving?-Infinity:sc.left,edgeR=s.leaving?Infinity:sc.right;
  if(s.mode==='peek'){peekStep();return;}
  if(s.mode==='carry'){carryStep(b,dt,s.carry);b.y=Math.min(b.y,sc.floor);s.tilt=Math.max(-28,Math.min(28,b.vx*.035));return;}
  if(s.mode==='air'){const vy=b.vy,hit=flyStep(b,dt,all,edgeL,edgeR);s.tilt=Math.max(-22,Math.min(22,Math.atan2(b.vy,Math.abs(b.vx)+60)*20));
   if(!hit&&b.y>sc.floor+1){b.y=sc.floor;land(all[0],vy);s.tilt=0;return;}
   if(Math.abs(b.vx)>20)s.face=b.vx>0?1:-1;if(hit){land(hit,vy);s.tilt=0;if(s.after){const f=s.after;s.after=null;later(s.landUntil-t+20,f);}}return;}
  s.tilt=0;const on=standingOn(all,b.x,b.y);
  if(!on){s.mode='air';s.surf=null;pose('jump');if(s.act&&s.act.name!=='poke')endAct();return;}
  s.surf=on;b.y=on.y;
  if(s.leaving&&s.mode!=='prep'){s.face=1;const r=walkStep(b.x,b.vx,b.x+400,RUN,dt);b.x=r.x;b.vx=r.v;pose('run');if(b.x>sc.right+CAT_W*1.5){const back=s.comeback;el.hidden=true;hide();if(back&&want())enter();}return;}
  if(s.mode==='walk'){const r=walkStep(b.x,b.vx,s.walk.x,s.walk.pace,dt);b.x=r.x;b.vx=r.v;if(Math.abs(r.v)>8)s.face=r.v>0?1:-1;if(r.done)arrived();return;}
  b.vx=frictionStep(b.vx,dt);b.x+=b.vx*dt;
  if(s.mode==='prep'){if(t<s.prepUntil)return;const L=launch(b,s.hop.to);set('act',null);
   if(!L){s.route=null;s.hop=null;s.mode='idle';act('look',1400);return;}
   b.vx=L.vx;b.vy=L.vy;s.mode='air';s.surf=null;pose('jump');if(s.goal?.pounce&&s.route?.length===1)s.after=()=>act('swat',800);return;}
  if(s.mode==='land'){if(t<s.landUntil)return;s.mode='idle';pose(s.mood?BASE[s.mood]:'stand');if(s.route?.length){nextHop();return;}if(s.route&&!s.route.length){s.route=null;if(!s.after&&Math.random()<.5)act('look',1500);}return;}
  if(s.act){if(t<s.act.until)return;endAct();}
  if(s.mood){if(s.mood==='focus'&&pointer)s.face=pointer.x>=b.x?1:-1;return;}
  if(reducedMotion()){if(el.dataset.pose!=='sleep'){set('act','nap');pose('sleep');}return;}
  // A pointer close by gets a look and now and then a swat.
  if(s.quest){if(t>=s.nextThink){s.nextThink=t+rand(150,350);think();}return;}
  if(pointer&&Math.hypot(pointer.x-b.x,pointer.y-(b.y-CAT_H/2))<110){s.face=pointer.x>=b.x?1:-1;if(Math.random()<dt*.8)act('swat',700);return;}
  if(t>=s.nextThink){s.nextThink=t+rand(200,900);think();}
 }
 function draw(){
  el.style.transform=`translate(${(sc.box.left+b.x-CAT_W/2).toFixed(1)}px,${(sc.box.top+b.y-CAT_H+1).toFixed(1)}px)`;
  const k=Math.max(.3,Math.abs(s.vis));el.style.setProperty('--face',(s.vis<0?-k:k).toFixed(3));el.style.setProperty('--hk',(1/k).toFixed(3));el.style.setProperty('--fs',s.vis<0?-1:1);el.style.setProperty('--fo',Math.max(0,Math.min(1,(.8-Math.abs(s.vis))/.4)).toFixed(2));if(s.mode==='peek')clipToGem();el.style.setProperty('--tilt',`${s.tilt.toFixed(1)}deg`);
  const near=pointer&&!['peek','carry'].includes(s.mode)&&Math.hypot(pointer.x-b.x,pointer.y-(b.y-CAT_H/2))<130;
  tricks.hidden=!near||!menu.hidden;if(!tricks.hidden)tricks.style.transform=`translate(${(sc.box.left+b.x+CAT_W/2-6).toFixed(1)}px,${(sc.box.top+b.y-CAT_H-20).toFixed(1)}px)`;
  const grounded=Boolean(s.surf)&&!['air','carry','peek'].includes(s.mode)&&el.dataset.pose!=='jump';
  if(r3d)try{r3d.render({vis:s.vis,tilt:s.tilt,fs:s.vis<0?-1:1,sleep:el.dataset.pose==='sleep',grounded});}catch(e){win.console?.warn?.(e);r3d.canvas.remove();el.classList.remove('is-3d');r3d=null;}
  placeMenu();
  const at=s.act?.name==='scratch'&&r3d?.paws();fog.hidden=!at;if(at){const o=el.getBoundingClientRect();fog.style.transform=`translate(${(o.left+at.nose.x-9).toFixed(1)}px,${(o.top+at.nose.y-7).toFixed(1)}px)`;}
  if(!bubble.hidden){if(now()>bubbleUntil)hush();else{const p=headAt();bubble.style.transform=`translate(${(p.x-bubble.offsetWidth/2).toFixed(1)}px,${(p.y-bubble.offsetHeight-12).toFixed(1)}px)`;}}
 }
 function hide(){tricks.hidden=true;fog.hidden=true;el.style.clipPath='';s.peek=null;closeMenu();hush();clearTimers();stopAll();voice.purrOff();s.mood=null;set('mood',null);s.act=null;set('act',null);s.leaving=false;s.comeback=false;s.front=false;s.quest=null;s.route=null;s.walk=null;s.mode='idle';}
 // It comes alive in the window of the station the PR waits at: its head rises inside the diamond, it looks one way and
// the other, crouches, and jumps out and down onto the timeline. With no such window on screen it walks in from the left.
 const gemRect=()=>{const at=sc&&home(sc.id),g=at!=null&&doc.querySelector(`.jl-station[data-station="${at}"]:not([hidden]) .jl-gem`);const r=g?.getBoundingClientRect();return r&&r.width>12&&r.bottom>0&&r.top<win.innerHeight?r:null;};
 const TURN=2/.32;
 const PEEK={rise:600,look:1500,turn:2300,crouch:2900,jump:3300};
 function peekAt(r,lift){b.x=r.left+r.width/2-sc.box.left-s.face*14;b.y=r.top+r.height/2-sc.box.top-CAT_H*16.6/42+CAT_H-1+lift;}
 function peekStep(){
  const r=gemRect(),t=now()-s.peek.t0;if(!r){el.style.clipPath='';s.mode='air';s.peek=null;pose('jump');return;}
  if(t<PEEK.rise){peekAt(r,(1-Math.sin(t/PEEK.rise*Math.PI/2))*16);return;}
  if(t<PEEK.look){if(el.dataset.act!=='look')set('act','look');peekAt(r,0);return;}
  if(t<PEEK.turn){if(s.peek.turned!==1){s.peek.turned=1;s.face=-s.face;set('act',null);win.requestAnimationFrame(()=>set('act','look'));}peekAt(r,0);return;}
  if(t<PEEK.crouch){if(s.peek.turned!==2){s.peek.turned=2;s.face=-s.face;}set('act',null);pose('crouch');peekAt(r,2);return;}
  if(t<PEEK.jump){peekAt(r,3);return;}
  // Out it goes: toward the timeline, onto the first thing under it.
  const below=all.filter(p=>p.y>b.y+20&&!p.floor),aim=below.sort((p,q)=>Math.abs((p.l+p.r)/2-b.x)-Math.abs((q.l+q.r)/2-b.x))[0]||all[0];
  const to={x:Math.max(aim.l+14,Math.min(aim.r-14,b.x+s.face*rand(30,110))),y:aim.y},L=launch(b,to,{maxVx:700});
  el.style.clipPath='';s.peek=null;s.face=to.x>=b.x?1:-1;b.vx=L?L.vx:s.face*120;b.vy=L?L.vy:-260;s.mode='air';s.surf=null;pose('jump');
 }
 function clipToGem(){const r=gemRect();if(!r)return;const L=sc.box.left+b.x-CAT_W/2,T=sc.box.top+b.y-CAT_H+1,cx=r.left+r.width/2-L,cy=r.top+r.height/2-T,hw=r.width/2-3,hh=r.height/2-3;
  el.style.clipPath=`polygon(${cx}px ${cy-hh}px,${cx+hw}px ${cy}px,${cx}px ${cy+hh}px,${cx-hw}px ${cy}px)`;}
 function enter(){
  const r=!reducedMotion()&&gemRect();
  if(r){Object.assign(b,{vx:0,vy:0});Object.assign(s,{mode:'peek',peek:{t0:now()},face:1,vis:1,leaving:false,surf:null,walk:null});peekAt(r,16);el.hidden=false;pose('stand');clipToGem();return;}
  Object.assign(b,{x:sc.left-CAT_W,y:sc.floor,vx:0,vy:0});Object.assign(s,{surf:all[0],mode:'walk',face:1,vis:1,leaving:false,walk:{x:sc.left+rand(40,180),pace:TROT}});el.hidden=false;pose('walk');
  if(reducedMotion()){b.x=sc.left+60;s.mode='idle';s.walk=null;set('act','nap');pose('sleep');}}
 const want=()=>Boolean(sc&&!doc.hidden&&(force||waiting(sc.id)));
 function frame(ts){
  const dt=Math.min(.05,last?(ts-last)/1000:0);last=ts;sc=scene();
  if(sc){all=surfaces(sc.plats,sc.floor,sc.left-CAT_W*2,sc.right+CAT_W*2);}
  if(!sc){if(!el.hidden){el.hidden=true;hide();}}
  else if(want()&&el.hidden)enter();
  else if(want()&&s.leaving&&!s.comeback)s.leaving=false;
  else if(!want()&&!el.hidden&&!s.leaving){if(reducedMotion()){el.hidden=true;hide();}else{hide();s.leaving=true;}}
  // A step that throws resets the cat to standing rather than stopping the loop that animates it.
  if(sc&&!el.hidden){try{acc+=dt;while(acc>=STEP){tick(STEP);acc-=STEP;}if(!el.hidden)draw();}catch(e){acc=0;Object.assign(s,{mode:'air',walk:null,hop:null,route:null,carry:null});win.console?.error?.(e);}}
  if(el.hidden){last=0;acc=0;win.setTimeout(()=>win.requestAnimationFrame(frame),700);}else win.requestAnimationFrame(frame);
 }
 // The ring follows the cat, kept inside the window, with the cat in its middle.
 const cap=menu.querySelector('.tcr-cap');let capHold='';
 function paintMenu(){menu.dataset.set=menu.dataset.set||'act';
  for(const m of menu.querySelectorAll('[data-cat-mood]')){const on=m.dataset.catMood===s.mood;m.setAttribute('aria-pressed',String(on));m.classList.toggle('on',on);}
  for(const a of menu.querySelectorAll('[data-cat-act],[data-cat-touch]'))a.classList.toggle('on',(a.dataset.catAct||a.dataset.catTouch)===s.act?.name);
  for(const k of menu.querySelectorAll('[data-cat-set]'))k.classList.toggle('on',k.dataset.catSet===menu.dataset.set);
  const snd=menu.querySelector('[data-cat-sound]');snd.setAttribute('aria-pressed',String(voice.on));snd.dataset.label=voice.on?'Sound on':'Sound off';snd.querySelector('span').textContent=voice.on?'\u{1F50A}':'\u{1F507}';
  const all=menu.querySelector('[data-cat-all]');all.dataset.label=playing?'Stop':'Play every animation';all.classList.toggle('on',Boolean(playing));
  if(!capHold)cap.textContent=menu.querySelector(`[data-cat-set="${menu.dataset.set}"]`)?.dataset.label||'';}
 function placeMenu(){if(menu.hidden||!sc)return;const m=150,x=Math.max(m,Math.min(win.innerWidth-m,sc.box.left+b.x)),y=Math.max(m,Math.min(win.innerHeight-m,sc.box.top+b.y-CAT_H/2));
  menu.style.transform=`translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;}
 function openMenu(){if(!sc)return;menu.hidden=false;paintMenu();placeMenu();menu.querySelector('.tcr-set')?.focus({preventScroll:true});}
 function closeMenu(){menu.hidden=true;}
 menu.addEventListener('pointerover',e=>{const t=e.target.closest('.tcr-b');if(t){capHold=t.dataset.label;cap.textContent=capHold;}});
 menu.addEventListener('pointerout',e=>{if(e.target.closest('.tcr-b')){capHold='';paintMenu();}});
 function touch(name){
  if(name==='poke')return poke();
  if(name==='say'){const l=line(sc?.id);act('say',2400);const text=l&&Math.random()<.5?l:LINES[Math.floor(Math.random()*LINES.length)];say(text,2600);voice.speak(text);return;}
  if(name==='shake'){act('dizzy',2600);return;}
  if(name==='drag'){act('beg',1400);say('Grab me and drag me',2000);}
 }
 function stopAll(){if(playing){playing.stop=true;playing=null;}}
 async function playAll(){
  if(playing){stopAll();paintMenu();return;}
  const run=playing={stop:false};paintMenu();if(s.mood)mood(null);
  const wait=ms=>new Promise(r=>win.setTimeout(r,ms)),ready=async()=>{for(let i=0;i<80&&!run.stop&&s.mode!=='idle';i++)await wait(100);};
  for(const [name,,ms] of REACTIONS){if(run.stop)break;await ready();act(name,ms);paintMenu();await wait(ms+350);}
  for(const [name] of MOODS){if(run.stop)break;await ready();mood(name);await wait(2600);if(s.mood===name)mood(null);await wait(300);}
  for(const [name] of TOUCH){if(run.stop)break;await ready();touch(name);await wait(2700);}
  if(playing===run)playing=null;paintMenu();
 }
 menu.addEventListener('click',e=>{const t=e.target.closest('button');if(!t)return;e.stopPropagation();
  if(t.dataset.catSet){menu.dataset.set=t.dataset.catSet;return paintMenu();}
  if('catClose' in t.dataset)return closeMenu();if('catSound' in t.dataset){voice.setOn(!voice.on);if(voice.on)voice.call('mew');return paintMenu();}if('catAll' in t.dataset)return playAll();
  stopAll();if(t.dataset.catAct){if(s.mood)mood(null);const r=REACTIONS.find(x=>x[0]===t.dataset.catAct);act(r[0],r[2]);}
  else if(t.dataset.catMood)mood(t.dataset.catMood);else if(t.dataset.catTouch)touch(t.dataset.catTouch);paintMenu();});
 doc.addEventListener('keydown',e=>{if(e.key==='Escape'&&!menu.hidden)closeMenu();});
 doc.addEventListener('pointerdown',e=>{if(!menu.hidden&&!menu.contains(e.target)&&!el.contains(e.target)&&e.target!==tricks)closeMenu();},true);
 // Touch: a tap pokes, two taps tickle, a press and hold opens the menu, and a drag carries it by the scruff.
 const meter=shakeMeter();let hold=0;
 doc.addEventListener('pointermove',e=>{if(!sc)return;const prev=pointer;pointer={x:e.clientX-sc.box.left,y:e.clientY-sc.box.top};
  if(s.down&&s.mode!=='carry'&&Math.hypot(e.clientX-s.down.x,e.clientY-s.down.y)>5){win.clearTimeout(hold);s.down.moved=true;clearTimers();endAct();if(s.mood)mood(null);s.route=null;s.walk=null;s.mode='carry';s.surf=null;s.carry=pointer;s.shakes=0;pose('dangle');voice.call('protest');}
  if(s.mode==='carry'){const t=now(),vx=prev?(pointer.x-prev.x)/Math.max(1,(t-(s.lastMove||t)))*1000:0;s.lastMove=t;s.shakes=Math.max(s.shakes,meter(vx,t));s.carry=pointer;}});
 el.addEventListener('pointerdown',e=>{if(e.button!==0||s.mode==='peek')return;e.preventDefault();e.stopPropagation();s.down={x:e.clientX,y:e.clientY};el.setPointerCapture?.(e.pointerId);
  hold=win.setTimeout(()=>{if(s.down&&!s.down.moved){s.down.held=true;openMenu();}},550);});
 el.addEventListener('pointerup',e=>{win.clearTimeout(hold);const d=s.down;s.down=null;e.stopPropagation();if(!d)return;
  if(s.mode==='carry'){capSpeed(b);s.mode='air';pose('jump');if(s.shakes>=4)s.after=()=>act('dizzy',2600);return;}
  if(d.held)return;
  // A tap plays its next trick; it wakes up first if it is asleep, and a tap ends a mood.
  if(s.mood){mood(null);return;}if(el.dataset.pose==='sleep'){endAct();act('stretch',1500);return;}
  if(!['idle','walk','land'].includes(s.mode))return;const [name,,ms]=REACTIONS[cycle%REACTIONS.length];cycle++;s.quest=null;act(name,ms);if(!menu.hidden)paintMenu();});
 doc.addEventListener('click',e=>{const seg=e.target.closest?.('.jl-tl-seg');if(!seg||el.hidden||!sc||['carry','peek'].includes(s.mode))return;
  const r=seg.getBoundingClientRect(),x=e.clientX-sc.box.left,y=r.top-sc.box.top,t=all.find(p=>!p.floor&&Math.abs(p.y-y)<4&&x>=p.l-4&&x<=p.r+4);if(!t)return;
  if(s.mood)mood(null);endAct();s.route=null;s.goal=null;if(s.mode==='walk')s.mode='idle';s.walk=null;
  s.quest={key:t.key,y:t.y,x:Math.max(t.l+10,Math.min(t.r-10,x)),detours:Math.random()<.8?1+(Math.random()<.45?1:0):0};
  s.face=x>=b.x?1:-1;glyph('head','!');voice.call('chirp');s.nextThink=now()+380;});
 el.addEventListener('contextmenu',e=>{e.preventDefault();e.stopPropagation();openMenu();});
 el.addEventListener('click',e=>e.stopPropagation());
 win.requestAnimationFrame(frame);
 win.pulsarCat={voice,paws:()=>r3d?.paws(),turn:()=>{s.face=-s.face;},show:(on=true)=>{force=on;},replay:()=>{el.hidden=true;hide();},act:name=>{const r=REACTIONS.find(x=>x[0]===name);return r?act(r[0],r[2]):act(name,2400);},mood,touch,menu:()=>openMenu(),
  goTo:i=>{const t=all[i];return t&&s.surf?goTo(t):false;},state:()=>({...s,...b,hidden:el.hidden,pose:el.dataset.pose,surfaces:all.length})};
 return win.pulsarCat;
}
