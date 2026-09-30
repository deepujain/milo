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

export const DISPLAY_OPTIONS={video:{displaySurface:'browser',frameRate:30},audio:false,preferCurrentTab:true,selfBrowserSurface:'include',surfaceSwitching:'exclude',monitorTypeSurfaces:'exclude'};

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
  async function start({element=null,title:name='MergeOMatic',audio=null,onPress=null}={}){
    if(state!=='idle')return false;
    if(!env.getDisplayMedia||!env.MediaRecorder||!env.MediaStream)return fail('unsupported','This browser cannot record a tab. Use Chrome or Edge.');
    title=name;cancelled=false;reason='';set('asking');
    try{display=await env.getDisplayMedia(DISPLAY_OPTIONS);}
    catch(e){return fail(e?.name==='NotAllowedError'?'denied':'failed',e?.name==='NotAllowedError'?'Sharing was cancelled, so nothing was recorded. Press Record & Print and choose this tab to try again.':`Could not start recording: ${e?.message||e}`);}
    if(cancelled)return fail('cancelled','');
    const video=display.getVideoTracks?.()[0];
    if(!video)return fail('failed','The capture has no video.');
    mode=await narrow(video,element);
    if(cancelled)return fail('cancelled','');
    let out=video;
    if(env.compose){try{composer=env.compose(video);out=composer.track;}catch{composer=null;}}
    const sound=(audio?.getAudioTracks?.()||[]).map(t=>t.clone?.()||t);
    tracks=[...(out===video?[]:[out]),...sound];
    mime=pickMime(t=>env.MediaRecorder.isTypeSupported?.(t));
    try{
      recorder=new env.MediaRecorder(new env.MediaStream([out,...sound]),mime?{mimeType:mime,videoBitsPerSecond:6e6,audioBitsPerSecond:128e3}:{});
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

// Redraws the narrowed capture onto a fixed-size canvas so the file keeps one resolution while the visible
// part of the machine grows and scrolls. Frames sit top-left on the page background.
export function canvasCompositor(doc,{width,height,background='#111',fps=30}){
  return track=>{
    const video=doc.createElement('video'),canvas=doc.createElement('canvas'),g=canvas.getContext('2d');
    canvas.width=width;canvas.height=height;
    video.muted=true;video.playsInline=true;video.srcObject=new MediaStream([track]);video.play().catch(()=>{});
    let live=true,handle=0;
    const draw=()=>{
      if(!live)return;
      g.fillStyle=background;g.fillRect(0,0,width,height);
      if(video.videoWidth){const s=Math.min(1,width/video.videoWidth,height/video.videoHeight);g.drawImage(video,(width-video.videoWidth*s)/2,0,video.videoWidth*s,video.videoHeight*s);}
      handle=video.requestVideoFrameCallback?video.requestVideoFrameCallback(draw):requestAnimationFrame(draw);
    };
    draw();
    const out=canvas.captureStream(fps).getVideoTracks()[0];
    return {track:out,stop(){live=false;try{video.cancelVideoFrameCallback?.(handle);}catch{}video.srcObject=null;out.stop();}};
  };
}
