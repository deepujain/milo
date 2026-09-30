// Records the receipt machine as a video: a capture of this tab narrowed to one element, plus the machine's own
// synthesized audio (never the microphone or system sound). Nothing leaves the browser; onDone gets the file.
// Browser APIs come in through `env` so the state machine runs under test with fakes.
export const REC_CAP_MS=90000,REC_TAIL_MS=2000,REC_PRESS_MS=2000;
// Chrome only accepts the MP4 pair with an explicit AAC profile (mp4a.40.2).
export const REC_TYPES=['video/mp4;codecs=avc1,mp4a','video/mp4;codecs=avc1,mp4a.40.2','video/webm;codecs=vp9,opus','video/webm;codecs=vp8,opus','video/webm'];

export function pickMime(isTypeSupported){
  for(const type of REC_TYPES){try{if(isTypeSupported?.(type))return type;}catch{}}
  return '';
}
export const recordingExt=mime=>/^video\/mp4/.test(mime)?'mp4':'webm';
export const recordingName=(title,mime)=>`${title}.${recordingExt(mime)}`;
export function recordingClock(ms){const s=Math.max(0,Math.floor(ms/1000));return `${Math.floor(s/60)}:${String(s%60).padStart(2,'0')}`;}
export function recordingSize(bytes){
  if(!(bytes>0))return '0 KB';
  return bytes<1e6?`${Math.max(1,Math.round(bytes/1e3))} KB`:`${(bytes/1e6).toFixed(1)} MB`;
}
// The preview line under the video: file name, length and size.
export const clipSummary=({name,size,duration})=>[name,recordingClock(duration||0),recordingSize(size)].join(' · ');

export const REC_FPS=60,REC_MIN_BPS=8e6,REC_MAX_BPS=12e6,REC_AUDIO_BPS=128e3;
// Asks for the tab at its full device-pixel size, so text on the receipt stays sharp on Retina screens.
export function displayOptions({width=0,height=0,dpr=1}={}){
  const video={displaySurface:'browser',frameRate:{ideal:REC_FPS,max:REC_FPS}};
  if(width>0&&height>0){video.width={ideal:Math.round(width*dpr)};video.height={ideal:Math.round(height*dpr)};}
  return {video,audio:false,preferCurrentTab:true,selfBrowserSurface:'include',surfaceSwitching:'exclude',monitorTypeSurfaces:'exclude'};
}
export const DISPLAY_OPTIONS=displayOptions();
// About 0.1 bits per pixel per frame for crisp text, kept between 8 and 12 Mbps.
export function recordingBitrate({width=0,height=0,fps=REC_FPS}={}){
  return Math.round(Math.min(REC_MAX_BPS,Math.max(REC_MIN_BPS,width*height*fps*0.1)));
}

// state: idle, asking (the share prompt is open), armed (recording, waiting for PRINT), rolling (printing),
// ending (torn off; stops REC_TAIL_MS later) and saving. mode: element, region or tab (what the video shows).
export function createRecorder({env,now=()=>Date.now(),timers=globalThis,onChange=()=>{},onDone=()=>{},onError=()=>{}}){
  let state='idle',mode='',mime='',title='',startedAt=0,cancelled=false;
  let display=null,composer=null,tracks=[],recorder=null,chunks=[],cap=0,tail=0,press=0,reason='';
  const changed=()=>{try{onChange(state);}catch{}};
  const set=next=>{state=next;changed();};
  const release=()=>{
    timers.clearTimeout(cap);timers.clearTimeout(tail);timers.clearTimeout(press);cap=tail=press=0;
    try{composer?.stop();}catch{}
    for(const t of [...(display?.getTracks?.()||[]),...tracks]){try{t.stop();}catch{}}
    display=composer=recorder=null;tracks=[];
  };
  function fail(kind,message){release();set('idle');try{onError(kind,message);}catch{}return false;}
  async function narrow(video,element){
    if(!element)return 'tab';
    if(env.RestrictionTarget?.fromElement&&video.restrictTo){try{await video.restrictTo(await env.RestrictionTarget.fromElement(element));return 'element';}catch{}}
    if(env.CropTarget?.fromElement&&video.cropTo){try{await video.cropTo(await env.CropTarget.fromElement(element));return 'region';}catch{}}
    return 'tab';
  }
  function finish(){
    const type=(mime||'video/webm').split(';')[0],blob=new (env.Blob||Blob)(chunks,{type}),took=now()-startedAt,why=reason;
    chunks=[];release();set('idle');
    try{onDone({blob,name:recordingName(title,mime||'video/webm'),mime:type,reason:why,mode,duration:took});}catch{}
  }
  // audio: a MediaStream with the machine's sound, or null. onPress: called REC_PRESS_MS after recording starts
  // unless printing already began. Resolves to the mode, or false when it could not start.
  // view: the tab's CSS size and devicePixelRatio, used to ask for a full-resolution capture.
  async function start({element=null,title:name='MergeOMatic',audio=null,onPress=null,view=null}={}){
    if(state!=='idle')return false;
    if(!env.getDisplayMedia||!env.MediaRecorder||!env.MediaStream)return fail('unsupported','This browser cannot record a tab. Use Chrome or Edge.');
    title=name;cancelled=false;reason='';set('asking');
    try{display=await env.getDisplayMedia(displayOptions(view||{}));}
    catch(e){return fail(e?.name==='NotAllowedError'?'denied':'failed',e?.name==='NotAllowedError'?'Sharing was cancelled, so nothing was recorded. Press Record & Print and choose this tab to try again.':`Could not start recording: ${e?.message||e}`);}
    if(cancelled)return fail('cancelled','');
    const video=display.getVideoTracks?.()[0];
    if(!video)return fail('failed','The capture has no video.');
    // Text and hairlines matter more than motion smoothness on a receipt.
    try{video.contentHint='detail';}catch{}
    mode=await narrow(video,element);
    if(cancelled)return fail('cancelled','');
    let out=video;
    if(env.compose){try{composer=env.compose(video,mode);out=composer.track;try{out.contentHint='detail';}catch{}}catch{composer=null;}}
    const size=composer||video.getSettings?.()||{};
    const sound=(audio?.getAudioTracks?.()||[]).map(t=>t.clone?.()||t);
    tracks=[...(out===video?[]:[out]),...sound];
    mime=pickMime(t=>env.MediaRecorder.isTypeSupported?.(t));
    try{
      recorder=new env.MediaRecorder(new env.MediaStream([out,...sound]),{...(mime?{mimeType:mime}:{}),videoBitsPerSecond:recordingBitrate(size),audioBitsPerSecond:REC_AUDIO_BPS});
      mime=recorder.mimeType||mime;
      chunks=[];
      recorder.ondataavailable=e=>{if(e.data?.size)chunks.push(e.data);};
      recorder.onstop=finish;
      recorder.start(1000);
    }catch(e){return fail('failed',`Could not start recording: ${e?.message||e}`);}
    video.addEventListener?.('ended',()=>stop('ended'),{once:true});
    startedAt=now();cap=timers.setTimeout(()=>stop('cap'),REC_CAP_MS);
    if(onPress)press=timers.setTimeout(()=>{press=0;if(state==='armed')try{onPress();}catch{}},REC_PRESS_MS);
    set('armed');
    return mode;
  }
  function printed(){timers.clearTimeout(press);press=0;if(state==='armed')set('rolling');}
  // after: ms until the tear-off animation finishes; the recording ends REC_TAIL_MS after that.
  function torn(after=0){if(state!=='armed'&&state!=='rolling')return;tail=timers.setTimeout(()=>stop('torn'),Math.max(0,after)+REC_TAIL_MS);set('ending');}
  function stop(why='stop'){
    if(state==='asking'){cancelled=true;return;}
    if(state!=='armed'&&state!=='rolling'&&state!=='ending')return;
    reason=why;set('saving');
    timers.clearTimeout(cap);timers.clearTimeout(tail);timers.clearTimeout(press);
    try{if(recorder&&recorder.state!=='inactive')recorder.stop();else finish();}catch{finish();}
  }
  return {start,printed,torn,stop,
    get state(){return state;},get mode(){return mode;},get mime(){return mime;},
    get active(){return state==='armed'||state==='rolling'||state==='ending';},
    elapsed:()=>state==='idle'||state==='asking'?0:now()-startedAt};
}

// A CSS color, or the fallback when it is missing or not fully opaque. The stage must be opaque: captured frames
// carry alpha, and encoders that drop it turn faint shadows into bright colored bands.
export function opaqueColor(color,fallback='#0b0d12'){
  const c=String(color||'').trim();
  if(!c||c==='transparent')return fallback;
  const m=c.match(/^rgba?\(([^)]+)\)$/i);
  if(m){const parts=m[1].split(/[\s,/]+/).filter(Boolean);if(parts.length>3&&parseFloat(parts[3])<1)return fallback;}
  if(/^#([0-9a-f]{4}|[0-9a-f]{8})$/i.test(c)){const hex=c.slice(1),a=hex.length===4?hex[3]+hex[3]:hex.slice(6);if(a.toLowerCase()!=='ff')return fallback;}
  return c;
}
// Where a captured frame lands on the stage: at 1:1 when it fits, scaled down otherwise, centered on whole pixels
// so text is never resampled at a half-pixel offset. top skips source rows the viewer cannot see (under the app
// bar); inset drops edge pixels the capture blends with whatever sits next to the element.
export function stagePlacement(stage,frame,{top=0,inset=0}={}){
  top=Math.max(0,Math.round(top));
  const fw=frame.width,fh=frame.height-top;
  if(!fw||fh<=0)return null;
  const s=Math.min(1,stage.width/fw,stage.height/fh),x=Math.floor((stage.width-Math.round(fw*s))/2),d=Math.round(inset*s);
  const sw=fw-2*inset,sh=fh-2*inset;
  if(sw<=0||sh<=0)return null;
  return {sx:inset,sy:top+inset,sw,sh,x:x+d,y:d,width:Math.round(sw*s),height:Math.round(sh*s)};
}
// Redraws the narrowed capture onto a fixed-size opaque canvas so the file keeps one resolution while the
// visible part of the machine grows and scrolls. hidden(frame) returns how many source rows at the top are
// covered for the viewer; it only applies when the capture follows the element.
export function canvasCompositor(doc,{width,height,background,fps=REC_FPS,inset=2,hidden=null}){
  const fill=opaqueColor(background);
  return (track,mode='element')=>{
    const follows=mode==='element'||mode==='region';
    const video=doc.createElement('video'),canvas=doc.createElement('canvas'),g=canvas.getContext('2d',{alpha:false});
    canvas.width=width;canvas.height=height;g.imageSmoothingQuality='high';
    video.muted=true;video.playsInline=true;video.srcObject=new MediaStream([track]);video.play().catch(()=>{});
    let live=true,handle=0;
    const draw=()=>{
      if(!live)return;
      g.fillStyle=fill;g.fillRect(0,0,width,height);
      const frame={width:video.videoWidth,height:video.videoHeight};
      let top=0;if(follows&&hidden&&frame.width){try{top=+hidden(frame)||0;}catch{}}
      const at=stagePlacement({width,height},frame,{top,inset:follows?inset:0});
      if(at)g.drawImage(video,at.sx,at.sy,at.sw,at.sh,at.x,at.y,at.width,at.height);
      handle=video.requestVideoFrameCallback?video.requestVideoFrameCallback(draw):requestAnimationFrame(draw);
    };
    draw();
    const out=canvas.captureStream(fps).getVideoTracks()[0];
    return {track:out,width,height,stop(){live=false;try{video.cancelVideoFrameCallback?.(handle);}catch{}video.srcObject=null;out.stop();}};
  };
}
