// Records the Live journey card from this tab. The browser asks once to share the tab; each frame is cropped to
// the card (title included) and eased toward its current size, so the shot pulls back when an island opens below
// the track and closes in again after. Nothing leaves the browser; the file downloads when the replay ends.
import {createRecorder,opaqueColor,recordingClock} from './receipt-recorder.js';

const W=1920,H=1080,PAD=28,EASE=.1,SETTLE_MS=700,QUIET_FRAMES=50;
let active=null;

export const journeyRecording=()=>active?{elapsed:active.rec.elapsed(),clock:recordingClock(active.rec.elapsed())}:null;
export function stopJourneyRecording(){active?.rec.stop('stop');}

// target: the card to scroll into view. bounds: the area to frame now. play: starts the replay. done: true once nothing is moving.
export async function recordJourney({target,bounds,play,done,title,onChange=()=>{},onError=()=>{}}){
  if(active){stopJourneyRecording();return;}
  if(!navigator.mediaDevices?.getDisplayMedia){onError('This browser cannot record the tab. Use a current Chrome or Edge.');return;}
  let stream;
  try{stream=await navigator.mediaDevices.getDisplayMedia({video:{displaySurface:'browser',frameRate:60},audio:false,preferCurrentTab:true,selfBrowserSurface:'include',surfaceSwitching:'exclude'});}
  catch(e){if(e?.name!=='NotAllowedError')onError(`Could not start recording: ${e?.message||e}`);return;}
  const video=document.createElement('video');video.muted=true;video.playsInline=true;video.srcObject=stream;
  try{await video.play();}catch{}
  const canvas=Object.assign(document.createElement('canvas'),{width:W,height:H}),ctx=canvas.getContext('2d');
  const out=canvas.captureStream(60).getVideoTracks()[0];
  let raf=0,cur=null,quiet=0,started=false;
  const cleanup=()=>{cancelAnimationFrame(raf);stream.getTracks().forEach(t=>t.stop());active=null;onChange();};
  const rec=createRecorder({env:{MediaRecorder,MediaStream,Blob},
    onChange:()=>onChange(),
    onDone:({blob,name})=>{cleanup();const a=Object.assign(document.createElement('a'),{href:URL.createObjectURL(blob),download:name});document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000);},
    onError:(_,message)=>{cleanup();onError(message);}});
  stream.getVideoTracks()[0].addEventListener('ended',()=>rec.stop('ended'),{once:true});
  const frame=()=>{
    const b=bounds();
    if(b&&video.videoWidth){
      // Only what is on screen can be captured, so the frame stays inside the viewport.
      const k=video.videoWidth/innerWidth,r={left:b.left,top:Math.max(0,b.top),width:b.width,height:Math.min(innerHeight,b.bottom)-Math.max(0,b.top)};
      let w=r.width+PAD*2,h=r.height+PAD*2;
      if(w/h<W/H)w=h*W/H;else h=w*H/W;
      const want={x:r.left+r.width/2-w/2,y:Math.max(0,Math.min(innerHeight-h,r.top+r.height/2-h/2)),w,h};
      cur=cur?{x:cur.x+(want.x-cur.x)*EASE,y:cur.y+(want.y-cur.y)*EASE,w:cur.w+(want.w-cur.w)*EASE,h:cur.h+(want.h-cur.h)*EASE}:want;
      ctx.fillStyle=opaqueColor(getComputedStyle(document.body).backgroundColor);ctx.fillRect(0,0,W,H);
      ctx.drawImage(video,cur.x*k,cur.y*k,cur.w*k,cur.h*k,0,0,W,H);
    }
    if(started&&done()){if(++quiet>QUIET_FRAMES){rec.stop('done');return;}}else quiet=0;
    raf=requestAnimationFrame(frame);
  };
  if(!rec.start({video:out,size:{width:W,height:H},title})){stream.getTracks().forEach(t=>t.stop());return;}
  active={rec};onChange();
  target()?.scrollIntoView({block:'start'});
  raf=requestAnimationFrame(frame);
  setTimeout(()=>{if(active?.rec!==rec)return;play();started=true;},SETTLE_MS);
}
