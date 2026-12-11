// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

// Halloween's idle touches on the brand's jack-o'-lantern O: now and then its candle flickers, and every 10 to 20 s a
// small bat flies out of it, circles it and leaves. Both are skipped under reduced motion, in the other styles and while
// the tab is hidden; a flight in progress pauses with the tab. The flicker is a root attribute and the bat lives on
// <body>, so neither is lost when the app re-renders the top bar.

// Drawn behind the O's glyph, which stays text so the brand still reads "Warp Speed". Hidden outside Halloween.
export const JACK_SVG='<svg class="bl-jack" viewBox="0 0 40 36" aria-hidden="true" focusable="false"><path class="jk-leaf" d="M18.8 8.6c-2.6-3.3-6.2-2.8-7.5-.5 2.7 2.3 5.4 2.3 7.5.5z"/><path class="jk-stem" d="M18.4 10c-.4-3.2.6-6 3-8l2.6 1.4c-1.8 1.7-2.5 3.8-2.2 6.6z"/><g class="jk-edge"><ellipse cx="11.5" cy="22" rx="9.5" ry="11.4"/><ellipse cx="28.5" cy="22" rx="9.5" ry="11.4"/><ellipse cx="20" cy="21.6" rx="8.2" ry="12.6"/></g><g class="jk-body"><ellipse class="jk-side" cx="11.5" cy="22" rx="9.5" ry="11.4"/><ellipse class="jk-side" cx="28.5" cy="22" rx="9.5" ry="11.4"/><ellipse class="jk-mid" cx="20" cy="21.6" rx="8.2" ry="12.6"/></g><ellipse class="jk-stitch" cx="20" cy="22" rx="16" ry="9.6"/></svg>';
// The Live journey's orb in Halloween: a witch on her broom, facing right; the journey mirrors her when she flies back.
export const WITCH_SVG='<svg viewBox="0 0 52 40" aria-hidden="true" focusable="false"><g class="wt-broom"><path class="wt-bristles" d="M3 25.5c2.6-.9 5.6-.9 8.6.2l.4 4.6c-3 1.4-6.4 1.7-10 .9 1.2-1 1.9-2.1 2-3.3-1-.5-1.4-1.3-1-2.4z"/><path class="wt-bind" d="M10.6 25.4l1.6 5"/><path class="wt-stick" d="M11.5 28l38-6.6"/></g><path class="wt-cape" d="M27.5 14.5c-4.6 1.4-9.6 4.4-15.5 4 2.6 3.6 7.6 5.8 13 6.4z"/><path class="wt-dress" d="M24.5 15c3.4-1.6 7.6-.6 8.6 3.4l1.4 7.4-11.6 1.4z"/><path class="wt-arm" d="M31 18.5l6.5 3"/><circle class="wt-hand" cx="38.3" cy="21.6" r="1.5"/><path class="wt-leg" d="M30 26l5.6 3.4 3-.3"/><circle class="wt-face" cx="30.4" cy="12" r="3.4"/><path class="wt-hair" d="M27.2 11.4c-1.6 1.6-2.2 4-1.4 6.4 1-1.6 1.6-3.4 2-5.2z"/><path class="wt-hat" d="M26 9.6l9-.6-4.4-8.4c-2 1.8-4.2 3.2-6.8 3.6 1.4 1.4 2 3.2 2.2 5.4z"/><path class="wt-brim" d="M23.4 10.4c4.2-1.6 8.6-2 13.4-1.2"/><path class="wt-band" d="M26.4 8.2l8-.6"/></svg>';
export const RABBIT_SVG='<svg viewBox="0 0 36 24" aria-hidden="true" focusable="false"><ellipse cx="23.6" cy="4.2" rx="1.7" ry="4.6" transform="rotate(-14 23.6 4.2)"/><ellipse cx="27" cy="4.6" rx="1.5" ry="4.2" transform="rotate(16 27 4.6)"/><circle cx="25.4" cy="10.6" r="4.6"/><ellipse cx="15" cy="15.2" rx="9.4" ry="6"/><ellipse cx="11" cy="20.4" rx="5.2" ry="2.3"/><ellipse cx="22.4" cy="20.8" rx="2.3" ry="1.5"/><circle class="rb-tail" cx="5.4" cy="13.2" r="2.8"/><circle class="rb-eye" cx="27" cy="9.8" r=".9"/></svg>';
export const BAT_SVG='<svg viewBox="0 0 40 20" aria-hidden="true" focusable="false"><path d="M20 7c1-2 2-2.5 2.5-4 .4 1.3 0 2.3.2 3 1.3-2.2 4-3.8 7.6-4.3-1.2 1.4-1.5 2.8-1.1 4 1.6-1 3.6-1.2 5.8-.5-1.8.7-2.9 2-3.2 3.8-1.4-1-3.4-1-4.8.1-1.1-.9-2.6-1-3.6-.3-.7 1.5-1.8 3.2-3.4 5-1.6-1.8-2.7-3.5-3.4-5-1-.7-2.5-.6-3.6.3-1.4-1.1-3.4-1.1-4.8-.1-.3-1.8-1.4-3.1-3.2-3.8 2.2-.7 4.2-.5 5.8.5.4-1.2.1-2.6-1.1-4 3.6.5 6.3 2.1 7.6 4.3.2-.7-.2-1.7.2-3 .5 1.5 1.5 2 2.5 4z"/></svg>';
export const BAT_MS=4200,FLICKER_MS=1400;

const tf=(x,y,s,r=0)=>`translate(${x.toFixed(1)}px,${y.toFixed(1)}px) rotate(${r.toFixed(1)}deg) scale(${s.toFixed(3)})`;
// Out of the lantern, up over the stem, one and a quarter loops around it, then up and off the top of the page.
export function batFrames({cx,cy,w,h},dir=1){
 const k=Math.max(.6,Math.min(1.2,w/28)),rx=w*.9+12*k,ry=h*.62+7*k,f=[];
 f.push({offset:0,opacity:0,transform:tf(cx,cy+h*.12,.1*k)});
 f.push({offset:.08,opacity:1,transform:tf(cx,cy,.4*k)});
 f.push({offset:.18,transform:tf(cx+dir*4,cy-ry,.8*k,-dir*8)});
 const n=24,turn=Math.PI*2.5;
 for(let i=1;i<=n;i++){
  const t=i/n,a=-Math.PI/2+dir*turn*t;
  f.push({offset:.18+.6*t,transform:tf(cx+rx*Math.cos(a),cy+ry*Math.sin(a),(.9+.15*Math.sin(a))*k,dir*Math.cos(a)*14)});
 }
 f.push({offset:.9,opacity:.9,transform:tf(cx+dir*rx*1.6,cy-ry*1.1,.7*k,-dir*12)});
 f.push({offset:1,opacity:0,transform:tf(cx+dir*rx*3,-24,.35*k,-dir*18)});
 return f;
}

export function startHalloween({doc=document,win=window,reducedMotion=()=>false,active=()=>false,letter=()=>doc.querySelector('.brand .bl-1')}={}){
 const root=doc.documentElement,flights=new Set();
 const bat=doc.createElement('i');
 bat.className='warpspeed-bat';bat.setAttribute('aria-hidden','true');bat.innerHTML=BAT_SVG;
 doc.body.append(bat);
 const spooky=()=>!doc.hidden&&!reducedMotion()&&active();
 function flicker(force=false){
  if(!(force?active():spooky())||'flicker' in root.dataset)return false;
  root.dataset.flicker='';
  win.setTimeout(()=>delete root.dataset.flicker,FLICKER_MS+100);
  return true;
 }
 function stage(){
  const r=letter()?.getBoundingClientRect();
  return r&&r.width?{cx:r.left+r.width/2,cy:r.top+r.height/2,w:r.width,h:r.height}:null;
 }
 function flyBat(force=false){
  if(flights.size||!(force?active():spooky()))return null;
  const g=stage();if(!g)return null;
  bat.classList.add('is-flying');
  const anim=bat.animate(batFrames(g,g.cx<win.innerWidth/2?1:-1),{duration:BAT_MS,fill:'both',easing:'linear'});
  flights.add(anim);
  const done=()=>{flights.delete(anim);anim.cancel();bat.classList.remove('is-flying');};
  anim.finished.then(done,done);
  return anim;
 }
 const flickers=()=>win.setTimeout(()=>{flicker();flickers();},4000+Math.random()*5000);
 const bats=(wait=10000+Math.random()*10000)=>win.setTimeout(()=>{flyBat();bats();},wait);
 flickers();bats(3000+Math.random()*3000);
 doc.addEventListener('visibilitychange',()=>{for(const a of flights)doc.hidden?a.pause():a.play();});
 win.warpspeedHalloween={
  bat:()=>Boolean(flyBat(true)),
  flicker:()=>flicker(true),
  seek:ms=>{for(const a of flights){a.pause();a.currentTime=ms;}return flights.size;},
  play:()=>{for(const a of flights)a.play();},
  flights:()=>flights.size
 };
 return win.warpspeedHalloween;
}
