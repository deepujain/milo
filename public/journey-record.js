// Records the Live journey card from this tab. The browser asks once to share the tab. Tab capture only sees what
// is inside the window, so while recording the card shrinks until its title, track and any open island fit on
// screen (it pulls back when an island opens and settles again when it closes). Each frame is cropped to that
// area under a drawn window title bar. Nothing leaves the browser; the file downloads when the replay ends.
import {createRecorder,opaqueColor,recordingClock} from './receipt-recorder.js';

const W=1920,H=1080,BAR=64,PAD=28,EASE=.1,MARGIN=12,SETTLE_MS=900,QUIET_FRAMES=50;
let active=null;

export const journeyRecording=()=>active?{elapsed:active.rec.elapsed(),clock:recordingClock(active.rec.elapsed())}:null;
export function stopJourneyRecording(){active?.rec.stop('stop');}

// The bottom of any sticky or fixed bar across the top of the page, so the card's own title stays out from under it.
function coveredTop(){
  let y=0;
  for(const el of document.querySelectorAll('body > *, body > * > *, body > * > * > *')){
    const cs=getComputedStyle(el);if(cs.position!=='sticky'&&cs.position!=='fixed')continue;
    const r=el.getBoundingClientRect();if(r.top<=1&&r.height<200&&r.width>innerWidth/2)y=Math.max(y,r.bottom);
  }
  return y;
}
function titleBar(ctx,text,dark){
  ctx.fillStyle=dark?'#18181b':'#e7e5e4';ctx.fillRect(0,0,W,BAR);
  ctx.fillStyle=dark?'#27272a':'#d6d3d1';ctx.fillRect(0,BAR-1,W,1);
  ['#ff5f57','#febc2e','#28c840'].forEach((c,i)=>{ctx.beginPath();ctx.arc(34+i*30,BAR/2,8,0,Math.PI*2);ctx.fillStyle=c;ctx.fill();});
  ctx.font='600 24px system-ui,-apple-system,"Segoe UI",sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';
  ctx.fillStyle=dark?'#e4e4e7':'#292524';
  let t=text;while(t.length>8&&ctx.measureText(t).width>W-320)t=`${t.slice(0,-2).trimEnd()}…`;
  ctx.fillText(t,W/2,BAR/2+1);
}

// target: the card. bounds: the area to frame now. heading: the window title. play: starts the replay.
// done: true once nothing is moving.
export async function recordJourney({target,bounds,heading,play,done,title,onChange=()=>{},onError=()=>{}}){
  if(active){stopJourneyRecording();return;}
  if(!navigator.mediaDevices?.getDisplayMedia){onError('This browser cannot record the tab. Use a current Chrome or Edge.');return;}
  let stream;
  try{stream=await navigator.mediaDevices.getDisplayMedia({video:{displaySurface:'browser',frameRate:60},audio:false,preferCurrentTab:true,selfBrowserSurface:'include',surfaceSwitching:'exclude'});}
  catch(e){if(e?.name!=='NotAllowedError')onError(`Could not start recording: ${e?.message||e}`);return;}
  const video=document.createElement('video');video.muted=true;video.playsInline=true;video.srcObject=stream;
  try{await video.play();}catch{}
  const canvas=Object.assign(document.createElement('canvas'),{width:W,height:H}),ctx=canvas.getContext('2d');
  const out=canvas.captureStream(60).getVideoTracks()[0];
  let raf=0,cur=null,quiet=0,started=false,scale=1,cover=coveredTop(),n=0;
  const unfit=()=>{const el=target();if(el){el.style.transform='';el.style.transformOrigin='';}};
  const cleanup=()=>{cancelAnimationFrame(raf);unfit();stream.getTracks().forEach(t=>t.stop());active=null;onChange();};
  const rec=createRecorder({env:{MediaRecorder,MediaStream,Blob},
    onChange:()=>onChange(),
    onDone:({blob,name})=>{cleanup();const a=Object.assign(document.createElement('a'),{href:URL.createObjectURL(blob),download:name});document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000);},
    onError:(_,message)=>{cleanup();onError(message);}});
  stream.getVideoTracks()[0].addEventListener('ended',()=>rec.stop('ended'),{once:true});
  // Keeps the card's top just under the window edge and scales it so everything to frame ends above the bottom.
  // Live refreshes rebuild the card, so the scale is reapplied to whichever copy is current.
  const fit=()=>{
    const el=target(),b=bounds();if(!el||!b)return b;
    if(++n%60===0)cover=coveredTop();
    const top=el.getBoundingClientRect().top,pin=cover+MARGIN;
    if(Math.abs(top-pin)>1)scrollBy(0,top-pin);
    const at=el.getBoundingClientRect().top,need=(b.bottom-at)/scale,want=Math.min(1,(innerHeight-MARGIN-at)/Math.max(1,need));
    scale+=(want-scale)*EASE;
    el.style.transformOrigin='50% 0';el.style.transform=scale<.999?`scale(${scale.toFixed(4)})`:'';
    return bounds();
  };
  const frame=()=>{
    const b=fit();
    if(b&&video.videoWidth){
      const k=video.videoWidth/innerWidth,top=Math.max(0,b.top),bottom=Math.min(innerHeight,b.bottom),A=W/(H-BAR);
      let w=b.width+PAD*2,h=bottom-top+PAD*2;
      if(w/h<A)w=h*A;else h=w/A;
      const want={x:b.left+b.width/2-w/2,y:Math.max(0,Math.min(innerHeight-h,(top+bottom)/2-h/2)),w,h};
      cur=cur?{x:cur.x+(want.x-cur.x)*EASE,y:cur.y+(want.y-cur.y)*EASE,w:cur.w+(want.w-cur.w)*EASE,h:cur.h+(want.h-cur.h)*EASE}:want;
      const bg=opaqueColor(getComputedStyle(document.body).backgroundColor);
      ctx.fillStyle=bg;ctx.fillRect(0,BAR,W,H-BAR);
      ctx.drawImage(video,cur.x*k,cur.y*k,cur.w*k,cur.h*k,0,BAR,W,H-BAR);
      titleBar(ctx,heading(),document.documentElement.dataset.theme==='dark'||matchMedia('(prefers-color-scheme: dark)').matches&&document.documentElement.dataset.theme!=='light');
    }
    if(started&&done()){if(++quiet>QUIET_FRAMES){rec.stop('done');return;}}else quiet=0;
    raf=requestAnimationFrame(frame);
  };
  if(!rec.start({video:out,size:{width:W,height:H},title})){stream.getTracks().forEach(t=>t.stop());return;}
  active={rec};onChange();
  raf=requestAnimationFrame(frame);
  setTimeout(()=>{if(active?.rec!==rec)return;play();started=true;},SETTLE_MS);
}
