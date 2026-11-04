// The Record style: a Record button on every page that has a script in page-scripts.js. Pressing it reads each line
// with the local voice first, then asks once to share this tab and records it while the page walks itself through
// the script: it scrolls to each step's heading, rings that section, shows the line as a caption and plays the voice,
// which is mixed straight into the video and played aloud. Esc or the browser's Stop sharing ends it early. The page
// re-renders often, so the ring is an overlay that finds its section again on every frame. Nothing leaves the browser;
// the file downloads when the script ends.
import {createRecorder,REC_TYPES,recordingClock} from './receipt-recorder.js';
import {scriptFor} from './page-scripts.js';

const GAP_MS=450,LEAD_MS=900,TAIL_MS=1400,SCROLL_MS=900,TOP=88,CAP_MS=6*60e3,BPS=14e6;
const sleep=ms=>new Promise(ok=>setTimeout(ok,ms));
// Without a voice clip a line lasts as long as reading it aloud would, about 2.6 words a second.
export const readMs=text=>Math.max(1800,Math.round(String(text).split(/\s+/).filter(Boolean).length/2.6*1000));
export const locate=(step,doc=document)=>step?.target?doc.querySelector(step.target):step?.heading?findHeading(step.heading,doc):null;
export function findHeading(text,doc=document){
 for(const h of doc.querySelectorAll('#main h1,#main h3'))if(h.textContent.trim()===text)return h.closest('section')||h.closest('.page-header,header')||h;
 return null;
}

export function createPageRecord({getPage,active,toast=()=>{}}){
 const button=document.createElement('button');
 button.type='button';button.id='page-record';button.className='page-record';button.hidden=true;
 const ring=Object.assign(document.createElement('div'),{className:'page-record-ring',hidden:true});
 const caption=Object.assign(document.createElement('div'),{className:'page-record-caption',hidden:true});
 caption.setAttribute('aria-live','polite');
 document.body.append(button,ring,caption);
 let run=null;

 function paint(){
  const script=active()?scriptFor(getPage()):null;
  button.hidden=!script&&!run;
  button.classList.toggle('is-busy',Boolean(run));
  button.innerHTML=run?`<i class="page-record-dot"></i>${run.recording?'Recording':'Getting the voice ready'}`:`<i class="page-record-dot"></i>Record`;
  button.title=run?'Press Esc to stop':`Record this page with its narration (${script?.steps.length||0} steps)`;
  document.documentElement.classList.toggle('is-page-recording',Boolean(run?.recording));
 }
 function follow(){
  if(!run)return;
  const el=locate(run.step),r=el?.getBoundingClientRect();
  ring.hidden=!r;
  if(r)Object.assign(ring.style,{left:`${r.left-8}px`,top:`${r.top-8}px`,width:`${r.width+16}px`,height:`${r.height+16}px`});
  run.raf=requestAnimationFrame(follow);
 }
 function glide(y){
  const from=scrollY,to=Math.max(0,Math.min(y,document.documentElement.scrollHeight-innerHeight)),t0=performance.now();
  return new Promise(ok=>{const step=now=>{if(!run||run.stopped)return ok();const t=Math.min(1,(now-t0)/SCROLL_MS),e=t<.5?2*t*t:1-(-2*t+2)**2/2;
   scrollTo({top:from+(to-from)*e,behavior:'instant'});if(t<1)requestAnimationFrame(step);else ok();};requestAnimationFrame(step);});
 }
 async function until(test,ms){const end=Date.now()+ms;while(run&&!run.stopped&&!test()&&Date.now()<end)await sleep(120);return test();}
 async function voice(ctx,text){
  try{const r=await fetch('/api/cat/say',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({text})});
   return r.ok?await ctx.decodeAudioData(await r.arrayBuffer()):null;}catch{return null;}
 }
 function play(buffer){
  return new Promise(ok=>{const src=run.ctx.createBufferSource();src.buffer=buffer;src.connect(run.out);src.connect(run.ctx.destination);
   src.onended=()=>{run.src=null;ok();};run.src=src;run.wake=ok;src.start();});
 }
 function stop(){if(!run||run.stopped)return;run.stopped=true;try{run.src?.stop();}catch{}run.wake?.();}
 addEventListener('keydown',e=>{if(e.key==='Escape'&&run)stop();});

 async function start(){
  if(run)return stop();
  const script=scriptFor(getPage());if(!script)return;
  if(!navigator.mediaDevices?.getDisplayMedia){toast('This browser cannot record the tab. Use a current Chrome or Edge.','error');return;}
  const ctx=new AudioContext();
  run={ctx,out:ctx.createMediaStreamDestination(),stopped:false,recording:false,step:null,pressed:[]};paint();
  const clips=await Promise.all(script.steps.map(s=>voice(ctx,s.say)));
  if(clips.some(c=>!c))toast('The local voice is not installed, so lines show as captions with no sound.','error');
  let stream;
  const dpr=devicePixelRatio||1;
  try{stream=await navigator.mediaDevices.getDisplayMedia({video:{displaySurface:'browser',frameRate:{ideal:60,max:60},width:{ideal:Math.round(innerWidth*dpr)},height:{ideal:Math.round(innerHeight*dpr)}},audio:false,preferCurrentTab:true,selfBrowserSurface:'include',surfaceSwitching:'exclude'});}
  catch(e){if(e?.name!=='NotAllowedError')toast(`Could not start recording: ${e?.message||e}`,'error');ctx.close();run=null;paint();return;}
  const track=stream.getVideoTracks()[0],{width=0,height=0}=track.getSettings?.()||{};
  const done=new Promise(ok=>{run.finished=ok;});
  const rec=createRecorder({env:{MediaRecorder,MediaStream,Blob},
   onDone:({blob,name})=>{const a=Object.assign(document.createElement('a'),{href:URL.createObjectURL(blob),download:name});document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000);run.finished();},
   onError:(_,message)=>{toast(message,'error');run.finished();}});
  track.addEventListener('ended',stop,{once:true});
  const stamp=new Date().toISOString().slice(0,16).replace('T',' ').replace(':','.');
  if(!rec.start({video:track,size:{width,height},title:`${script.title} ${stamp}`,audio:run.out.stream,types:REC_TYPES,bitrate:BPS,hint:'detail',capMs:CAP_MS})){ctx.close();run=null;paint();return;}
  run.recording=true;paint();follow();
  await sleep(LEAD_MS);
  for(const [i,step] of script.steps.entries()){
   if(run.stopped)break;
   const want=step.press&&document.querySelector(step.press);
   if(want){want.click();run.pressed.push(step.press.replace(/\[aria-pressed="false"\]/,''));}
   const el=await until(()=>locate(step),want?6000:2500)?locate(step):null;
   run.step=el?step:null;
   if(el&&!el.closest('.topbar'))await glide(scrollY+el.getBoundingClientRect().top-TOP);
   caption.textContent=step.say;caption.hidden=false;
   if(clips[i])await play(clips[i]);else await sleep(readMs(step.say));
   if(!run.stopped)await sleep(GAP_MS);
  }
  caption.hidden=true;run.step=null;ring.hidden=true;
  for(const sel of run.pressed.reverse())document.querySelector(sel)?.click();
  if(!run.stopped){await glide(0);await sleep(TAIL_MS);}
  const took=recordingClock(rec.elapsed());
  rec.stop('done');await done;
  cancelAnimationFrame(run.raf);stream.getTracks().forEach(t=>t.stop());ctx.close();
  run=null;paint();toast(`Recorded ${took}.`);
 }
 button.addEventListener('click',start);
 return {paint,start,stop,get running(){return Boolean(run);}};
}
