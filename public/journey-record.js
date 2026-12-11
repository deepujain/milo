// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

// Records the Live journey from this tab. The browser asks once to share the tab. Tab capture only sees what is
// inside the window, so while recording the page stays at the top and the card shrinks until everything from the
// app bar down to the card's bottom fits (it pulls back when an island opens and settles when it closes). Each
// frame is cropped to that area under a drawn window title bar. The replay starts first; the file begins once the
// orb is back at the first station. Page music is mixed in from the page's own audio graph. Nothing leaves the
// browser; the file downloads when the replay ends.
import {createRecorder,opaqueColor,recordingClock,REC_TYPES} from './receipt-recorder.js';

const W=2560,H=1440,S=W/1920,BAR=Math.round(64*S),PAD=28,MARGIN=12;
// TAU: the crop's easing time constant. The card's scale is a compositor transition so the page never re-lays out
// per frame; it shrinks on any overflow and only grows back past GROW.
const TAU=120,SCALE_MS=650,GROW=.015,WARM_MS=400,QUIET_MS=850,CAP_MS=10*60e3,BPS=24e6;
// H.264 High profile, level 5.1, covers 1440p at 60 fps.
const TYPES=['video/mp4;codecs=avc1.640033,mp4a.40.2','video/mp4;codecs=avc1.640033',...REC_TYPES];
let active=null;

export const journeyRecording=()=>active?{elapsed:active.rec.elapsed(),clock:recordingClock(active.rec.elapsed())}:null;
export function stopJourneyRecording(){active?.stop('stop');}

function titleBar(text,dark){
  const c=Object.assign(document.createElement('canvas'),{width:W,height:BAR}),ctx=c.getContext('2d');
  ctx.fillStyle=dark?'#18181b':'#e7e5e4';ctx.fillRect(0,0,W,BAR);
  ctx.fillStyle=dark?'#27272a':'#d6d3d1';ctx.fillRect(0,BAR-Math.round(S),W,Math.round(S));
  ['#ff5f57','#febc2e','#28c840'].forEach((col,i)=>{ctx.beginPath();ctx.arc((34+i*30)*S,BAR/2,8*S,0,Math.PI*2);ctx.fillStyle=col;ctx.fill();});
  ctx.font=`600 ${Math.round(24*S)}px system-ui,-apple-system,"Segoe UI",sans-serif`;ctx.textAlign='center';ctx.textBaseline='middle';
  ctx.fillStyle=dark?'#e4e4e7':'#292524';
  let t=text;while(t.length>8&&ctx.measureText(t).width>W-320*S)t=`${t.slice(0,-2).trimEnd()}…`;
  ctx.fillText(t,W/2,BAR/2+S);
  return c;
}
const isDark=()=>document.documentElement.dataset.theme==='dark'||matchMedia('(prefers-color-scheme: dark)').matches&&document.documentElement.dataset.theme!=='light';

// target: the card that may shrink. bounds: the area to frame now; its top is pinned to the top of the window. heading: the window title.
// play: starts the replay. ready: true once the replay is at its first station. done: true once nothing is moving.
// audio: returns {stream,off} with the page music, or null.
export async function recordJourney({target,bounds,heading,play,ready=()=>true,done,title,audio=()=>null,onChange=()=>{},onError=()=>{}}){
  if(active){active.stop('stop');return;}
  if(!navigator.mediaDevices?.getDisplayMedia){onError('This browser cannot record the tab. Use a current Chrome or Edge.');return;}
  const dpr=devicePixelRatio||1;
  let stream;
  try{stream=await navigator.mediaDevices.getDisplayMedia({video:{displaySurface:'browser',frameRate:{ideal:60,max:60},width:{ideal:Math.round(innerWidth*dpr)},height:{ideal:Math.round(innerHeight*dpr)}},audio:false,preferCurrentTab:true,selfBrowserSurface:'include',surfaceSwitching:'exclude'});}
  catch(e){if(e?.name!=='NotAllowedError')onError(`Could not start recording: ${e?.message||e}`);return;}
  const src=stream.getVideoTracks()[0];
  // Chrome and Edge composite in a worker straight from the capture; elsewhere the page draws each frame itself.
  let worker=null,out=null,video=null,ctx=null;
  if(typeof MediaStreamTrackProcessor==='function'&&typeof MediaStreamTrackGenerator==='function'&&typeof OffscreenCanvas==='function'){
    try{
      const proc=new MediaStreamTrackProcessor({track:src}),gen=new MediaStreamTrackGenerator({kind:'video'});
      worker=new Worker(new URL('./journey-frames.js',import.meta.url));
      worker.postMessage({readable:proc.readable,writable:gen.writable,W,H,BAR},[proc.readable,gen.writable]);
      out=gen;
    }catch{worker?.terminate();worker=null;out=null;}
  }
  if(!worker){
    video=document.createElement('video');video.muted=true;video.playsInline=true;video.srcObject=stream;
    try{await video.play();}catch{}
    const canvas=Object.assign(document.createElement('canvas'),{width:W,height:H});ctx=canvas.getContext('2d',{alpha:false});
    ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';
    out=canvas.captureStream(0).getVideoTracks()[0];
  }
  const sourceWidth=()=>src.getSettings?.().width||video?.videoWidth||0;
  let raf=0,cur=null,goal=1,fitted=null,last=0,quietSince=0,began=false,look=null,lookAt=-1e9,unhook=null;
  const t0=performance.now();
  const unfit=()=>{const el=target();if(el)Object.assign(el.style,{transform:'',transformOrigin:'',transition:'',willChange:''});};
  const cleanup=()=>{cancelAnimationFrame(raf);raf=0;unfit();try{unhook?.();}catch{}unhook=null;stream.getTracks().forEach(t=>t.stop());try{out.stop();}catch{}worker?.terminate();if(active?.rec===rec)active=null;onChange();};
  const rec=createRecorder({env:{MediaRecorder,MediaStream,Blob},
    onChange:()=>onChange(),
    onDone:({blob,name})=>{cleanup();const a=Object.assign(document.createElement('a'),{href:URL.createObjectURL(blob),download:name});document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000);},
    onError:(_,message)=>{cleanup();onError(message);}});
  const stop=why=>{if(rec.active)rec.stop(why);else if(rec.state==='idle')cleanup();};
  stream.getVideoTracks()[0].addEventListener('ended',()=>stop('ended'),{once:true});
  const scaleTo=(el,s,ms)=>{el.style.transition=ms?`transform ${ms}ms cubic-bezier(.2,.7,.2,1)`:'none';el.style.transform=s<.999?`scale(${s.toFixed(4)})`:'';};
  // Pins the framed area's top to the window and scales the card so the area ends above the bottom.
  // Live refreshes rebuild the card, so the scale is reapplied, without animating, to whichever copy is current.
  const fit=()=>{
    const el=target(),first=bounds();if(!el||!first)return first;
    if(Math.abs(first.top)>1)scrollBy(0,first.top);
    if(el!==fitted){fitted=el;el.style.transformOrigin='50% 0';el.style.willChange='transform';scaleTo(el,goal,0);}
    const at=el.getBoundingClientRect().top,want=Math.min(1,(innerHeight-MARGIN-at)/Math.max(1,el.offsetHeight));
    if(want<goal-.002||want>goal+GROW||want===1&&goal<1){goal=want;scaleTo(el,goal,SCALE_MS);}
    return bounds();
  };
  const begin=()=>{
    began=true;
    const sound=(()=>{try{return audio();}catch{return null;}})();unhook=sound?.off||null;
    if(!rec.start({video:out,size:{width:W,height:H},title,audio:sound?.stream||null,types:TYPES,bitrate:BPS,hint:'motion',capMs:CAP_MS}))return false;
    worker?.postMessage({live:true});
    onChange();return true;
  };
  const frame=now=>{
    raf=0;
    const dt=last?Math.min(100,now-last):16.7;last=now;
    const b=fit();
    const sw=sourceWidth();
    if(b&&sw){
      const k=sw/innerWidth,top=Math.max(0,b.top),bottom=Math.min(innerHeight,b.bottom),A=W/(H-BAR);
      let w=b.width>=innerWidth-1?b.width:b.width+PAD*2,h=bottom-top+PAD;
      if(w/h<A)w=h*A;else h=w/A;
      const want={x:b.left+b.width/2-w/2,y:Math.max(0,Math.min(innerHeight-h,(top+bottom)/2-h/2)),w,h};
      const a=cur?1-Math.exp(-dt/TAU):1;
      cur=cur?{x:cur.x+(want.x-cur.x)*a,y:cur.y+(want.y-cur.y)*a,w:cur.w+(want.w-cur.w)*a,h:cur.h+(want.h-cur.h)*a}:want;
      if(now-lookAt>500){
        const text=heading(),dark=isDark(),bg=opaqueColor(getComputedStyle(document.body).backgroundColor);lookAt=now;
        if(!look||look.text!==text||look.dark!==dark){look={text,dark,bar:titleBar(text,dark)};if(worker)createImageBitmap(look.bar).then(bar=>worker?.postMessage({bar},[bar])).catch(()=>{});}
        if(look.bg!==bg){look.bg=bg;worker?.postMessage({bg});}
      }
      const crop={x:cur.x*k,y:cur.y*k,w:cur.w*k,h:cur.h*k};
      if(worker)worker.postMessage({crop});
      else{
        // One output frame per animation frame keeps the cadence even; sampling the canvas on a separate clock judders.
        ctx.fillStyle=look.bg;ctx.fillRect(0,BAR,W,H-BAR);
        ctx.drawImage(video,crop.x,crop.y,crop.w,crop.h,0,BAR,W,H-BAR);
        ctx.drawImage(look.bar,0,0);
        out.requestFrame?.();
      }
    }
    if(!began&&cur&&now-t0>WARM_MS&&ready()){if(!begin())return;}
    if(began){if(done()){if(!quietSince)quietSince=now;else if(now-quietSince>QUIET_MS){rec.stop('done');return;}}else quietSince=0;}
    if(active?.rec===rec)raf=requestAnimationFrame(frame);
  };
  active={rec,stop};onChange();
  play();
  raf=requestAnimationFrame(frame);
}
