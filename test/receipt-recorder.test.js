import test from 'node:test';
import assert from 'node:assert/strict';
import {createRecorder,pickMime,displayOptions,recordingBitrate,opaqueColor,stagePlacement,canvasCompositor,REC_MIN_BPS,REC_MAX_BPS,recordingName,recordingClock,recordingSize,clipSummary,REC_CAP_MS,REC_TAIL_MS,REC_PRESS_MS,REC_TYPES,DISPLAY_OPTIONS} from '../public/receipt-recorder.js';

function clock(){
  let t=0,id=0;const due=new Map();
  return {now:()=>t,timers:{setTimeout:(fn,ms)=>{due.set(++id,{fn,at:t+ms});return id;},clearTimeout:k=>due.delete(k)},
    advance(ms){const end=t+ms;for(;;){const next=[...due.entries()].sort((a,b)=>a[1].at-b[1].at)[0];if(!next||next[1].at>end)break;due.delete(next[0]);t=next[1].at;next[1].fn();}t=end;},
    pending:()=>due.size};
}
function fakeTrack(kind){const l={};return {kind,stopped:false,stop(){this.stopped=true;},clone(){const c=fakeTrack(kind);this.clones.push(c);return c;},clones:[],
  addEventListener:(t,fn)=>{l[t]=fn;},fire:t=>l[t]?.(),cropTo:null,restrictTo:null};}
function fakeEnv({supported=REC_TYPES,deny=false,crop=true,restrict=true}={}){
  const video=fakeTrack('video'),recorders=[],asked=[];
  if(restrict)video.restrictTo=async target=>{video.restricted=target;};
  if(crop)video.cropTo=async target=>{video.cropped=target;};
  class MediaRecorder{
    static isTypeSupported(t){return supported.includes(t);}
    constructor(stream,opts){this.stream=stream;this.opts=opts;this.mimeType=opts.mimeType||'';this.state='inactive';recorders.push(this);}
    start(slice){this.slice=slice;this.state='recording';}
    stop(){this.state='inactive';this.ondataavailable?.({data:{size:3,bytes:'abc'}});this.onstop?.();}
  }
  class MediaStream{constructor(tracks){this.tracks=tracks;}}
  class Blob{constructor(parts,{type}){this.parts=parts;this.type=type;this.size=parts.reduce((n,p)=>n+p.size,0);}}
  return {video,recorders,asked,env:{
    getDisplayMedia:async opts=>{asked.push(opts);if(deny)throw Object.assign(new Error('Permission denied'),{name:'NotAllowedError'});return {getVideoTracks:()=>[video],getTracks:()=>[video]};},
    MediaRecorder,MediaStream,Blob,
    RestrictionTarget:{fromElement:async el=>({restrict:el})},CropTarget:{fromElement:async el=>({crop:el})}}};
}

test('mime selection prefers MP4, then VP9, then VP8, and names the file to match',()=>{
  assert.equal(pickMime(t=>true),'video/mp4;codecs=avc1,mp4a');
  assert.equal(pickMime(t=>t!=='video/mp4;codecs=avc1,mp4a'),'video/mp4;codecs=avc1,mp4a.40.2','Chrome wants the AAC profile spelled out');
  assert.equal(pickMime(t=>t.startsWith('video/webm')),'video/webm;codecs=vp9,opus');
  assert.equal(pickMime(t=>t.includes('vp8')),'video/webm;codecs=vp8,opus');
  assert.equal(pickMime(()=>false),'');
  assert.equal(pickMime(()=>{throw new Error('no');}),'','a throwing isTypeSupported is not fatal');
  assert.equal(recordingName('NemoclawMergeOMatic','video/mp4;codecs=avc1,mp4a'),'NemoclawMergeOMatic.mp4');
  assert.equal(recordingName('NemoclawMergeOMatic-All','video/webm;codecs=vp9,opus'),'NemoclawMergeOMatic-All.webm');
  assert.equal(recordingClock(3400),'0:03');assert.equal(recordingClock(75000),'1:15');
});

test('the preview names the file, its length and its size',()=>{
  assert.equal(recordingSize(11570244),'11.6 MB');assert.equal(recordingSize(420),'1 KB');assert.equal(recordingSize(0),'0 KB');
  assert.equal(clipSummary({name:'NemoclawMergeOMatic.mp4',size:4.4e6,duration:19700}),'NemoclawMergeOMatic.mp4 · 0:19 · 4.4 MB');
});

test('Record & Print: record, press PRINT 2 s later, tear, stop 2 s after the cut, hand over the file',async()=>{
  const c=clock(),f=fakeEnv(),seen=[],done=[],presses=[];
  const audio={getAudioTracks:()=>[tapTrack]},tapTrack=fakeTrack('audio');
  const rec=createRecorder({env:f.env,now:c.now,timers:c.timers,onChange:s=>seen.push(s),onDone:d=>done.push(d)});
  const el={id:'machine'};
  const mode=await rec.start({element:el,title:'NemoclawMergeOMatic',audio,onPress:()=>{presses.push(c.now());rec.printed();}});
  assert.equal(REC_PRESS_MS,2000);assert.equal(REC_TAIL_MS,2000);
  c.advance(REC_PRESS_MS-1);assert.deepEqual(presses,[],'PRINT waits 2 s so the video opens on the ready machine');
  c.advance(1);assert.deepEqual(presses,[2000]);assert.equal(rec.state,'rolling');
  c.advance(12000);
  rec.torn(1000);assert.equal(rec.state,'ending');
  c.advance(1000+REC_TAIL_MS-1);assert.equal(done.length,0,'still rolling until 2 s after the cut animation');
  c.advance(1);
  assert.equal(done[0].name,'NemoclawMergeOMatic.mp4');assert.equal(done[0].reason,'torn');
  assert.deepEqual(seen,['asking','armed','rolling','ending','saving','idle']);assert.equal(c.pending(),0);
  assert.equal(mode,'element');
});

test('pressing PRINT by hand first cancels the automatic press; Stop cancels it too',async()=>{
  const c=clock(),f=fakeEnv(),presses=[];
  const rec=createRecorder({env:f.env,now:c.now,timers:c.timers});
  await rec.start({element:{},onPress:()=>presses.push('auto')});
  c.advance(500);rec.printed();c.advance(5000);assert.deepEqual(presses,[]);rec.stop();
  const again=createRecorder({env:fakeEnv().env,now:c.now,timers:c.timers});
  await again.start({element:{},onPress:()=>presses.push('auto')});
  again.stop();c.advance(5000);assert.deepEqual(presses,[]);assert.equal(c.pending(),0);
});

test('arm, print, tear, then stop on its own after the tear-off and hand over the file',async()=>{
  const c=clock(),f=fakeEnv(),seen=[],done=[];
  const audio={getAudioTracks:()=>[tapTrack]},tapTrack=fakeTrack('audio');
  const rec=createRecorder({env:f.env,now:c.now,timers:c.timers,onChange:s=>seen.push(s),onDone:d=>done.push(d)});
  const el={id:'machine'};
  const mode=await rec.start({element:el,title:'NemoclawMergeOMatic',audio});
  assert.equal(mode,'element','Element Capture is preferred');assert.deepEqual(f.video.restricted,{restrict:el});assert.equal(f.video.cropped,undefined);
  assert.deepEqual(f.asked[0],DISPLAY_OPTIONS);assert.equal(f.asked[0].audio,false,'no system or tab audio');assert.equal(f.asked[0].preferCurrentTab,true);
  const r=f.recorders[0];
  assert.equal(r.opts.mimeType,'video/mp4;codecs=avc1,mp4a');
  assert.deepEqual(r.stream.tracks.map(t=>t.kind),['video','audio'],'the machine audio rides along');
  assert.notEqual(r.stream.tracks[1],tapTrack,'a clone, so stopping it leaves the sound tap alive');
  assert.equal(rec.state,'armed');
  c.advance(4000);assert.equal(rec.elapsed(),4000);
  rec.printed();assert.equal(rec.state,'rolling');
  c.advance(12000);
  rec.torn(1000);rec.torn(1000);assert.equal(rec.state,'ending','a second tear is ignored');
  c.advance(1000+REC_TAIL_MS-1);assert.equal(done.length,0);
  c.advance(1);
  assert.equal(done.length,1);
  assert.equal(done[0].name,'NemoclawMergeOMatic.mp4');assert.equal(done[0].mime,'video/mp4');assert.equal(done[0].reason,'torn');assert.equal(done[0].blob.size,3);
  assert.equal(rec.state,'idle');assert.deepEqual(seen,['asking','armed','rolling','ending','saving','idle']);
  assert.ok(f.video.stopped,'the capture track is stopped');assert.ok(r.stream.tracks[1].stopped,'the recorded audio clone is stopped');assert.equal(tapTrack.stopped,false);
  assert.equal(c.pending(),0,'no timers left behind');
});

test('Stop, the 90 s cap, and ending the share all save what was recorded',async()=>{
  for(const [how,expect] of [['stop','stop'],['cap','cap'],['ended','ended']]){
    const c=clock(),f=fakeEnv({supported:['video/webm;codecs=vp8,opus']}),done=[];
    const rec=createRecorder({env:f.env,now:c.now,timers:c.timers,onDone:d=>done.push(d)});
    await rec.start({element:{},title:'AllProjectsMergeOMatic-ThisWeek'});
    if(how==='stop')rec.stop();else if(how==='cap')c.advance(REC_CAP_MS);else f.video.fire('ended');
    assert.equal(done.length,1,how);assert.equal(done[0].reason,expect);assert.equal(done[0].name,'AllProjectsMergeOMatic-ThisWeek.webm');
    assert.ok(f.video.stopped);assert.equal(c.pending(),0);assert.equal(rec.state,'idle');
    rec.stop();assert.equal(done.length,1,'stopping again does nothing');
  }
});

test('Region Capture is the fallback, then the whole tab',async()=>{
  const a=fakeEnv({restrict:false}),b=fakeEnv({restrict:false,crop:false});
  const q=createRecorder({env:a.env});assert.equal(await q.start({element:{}}),'region');assert.deepEqual(a.video.cropped,{crop:{}});q.stop();
  const r=createRecorder({env:b.env});assert.equal(await r.start({element:{}}),'tab');r.stop();
});

test('denied permission and unsupported browsers explain themselves and leave nothing running',async()=>{
  const errors=[],f=fakeEnv({deny:true});
  const rec=createRecorder({env:f.env,onError:(k,m)=>errors.push([k,m])});
  assert.equal(await rec.start({element:{}}),false);assert.equal(rec.state,'idle');
  assert.equal(errors[0][0],'denied');assert.match(errors[0][1],/cancelled.*Record & Print/,'a cancelled share says how to try again');
  const none=createRecorder({env:{},onError:(k,m)=>errors.push([k,m])});
  assert.equal(await none.start({element:{}}),false);assert.equal(errors[1][0],'unsupported');assert.match(errors[1][1],/Chrome/);
});

test('Stop while the share prompt is open cancels the recording and releases the capture',async()=>{
  const f=fakeEnv(),done=[];let release;
  f.env.getDisplayMedia=()=>new Promise(r=>{release=()=>r({getVideoTracks:()=>[f.video],getTracks:()=>[f.video]});});
  const rec=createRecorder({env:f.env,onDone:d=>done.push(d)});
  const started=rec.start({element:{}});assert.equal(rec.state,'asking');
  rec.stop();release();
  assert.equal(await started,false);assert.equal(rec.state,'idle');assert.ok(f.video.stopped);assert.equal(done.length,0);assert.equal(f.recorders.length,0);
});

test('capture asks for full device resolution at 60 fps, and the bitrate stays between 8 and 12 Mbps',async()=>{
  const o=displayOptions({width:1280,height:900,dpr:2});
  assert.deepEqual(o.video,{displaySurface:'browser',frameRate:{ideal:60,max:60},width:{ideal:2560},height:{ideal:1800}});
  assert.equal(o.audio,false);assert.equal(o.preferCurrentTab,true);
  assert.deepEqual(displayOptions().video,{displaySurface:'browser',frameRate:{ideal:60,max:60}},'no size hint without a view');
  assert.equal(recordingBitrate({width:936,height:1800}),10108800);
  assert.equal(recordingBitrate({width:320,height:240}),REC_MIN_BPS);assert.equal(recordingBitrate({width:3840,height:2160}),REC_MAX_BPS);
  assert.equal(recordingBitrate(),REC_MIN_BPS);
  const f=fakeEnv();f.video.getSettings=()=>({width:984,height:1800});
  const rec=createRecorder({env:f.env});
  await rec.start({element:{},view:{width:1280,height:900,dpr:2}});
  assert.deepEqual(f.asked[0].video.width,{ideal:2560});
  assert.equal(f.video.contentHint,'detail','text stays crisp');
  const r=f.recorders[0];assert.equal(r.opts.videoBitsPerSecond,recordingBitrate({width:984,height:1800}));assert.equal(r.opts.audioBitsPerSecond,128e3);
  rec.stop();
});

test('the stage is always opaque and frames land on whole pixels',()=>{
  assert.equal(opaqueColor('rgb(11, 13, 20)'),'rgb(11, 13, 20)');
  assert.equal(opaqueColor('rgba(0, 0, 0, 0)'),'#0b0d12','a transparent body background would leak alpha into the video');
  assert.equal(opaqueColor('rgba(11, 13, 20, 0.5)','#123'),'#123');assert.equal(opaqueColor(''),'#0b0d12');assert.equal(opaqueColor('transparent'),'#0b0d12');
  assert.equal(opaqueColor('#0b0d1480'),'#0b0d12');assert.equal(opaqueColor('#0b0d14'),'#0b0d14');
  const full=(w,h,x=0)=>({sx:0,sy:0,sw:w,sh:h,x,y:0,width:w,height:h});
  assert.deepEqual(stagePlacement({width:984,height:1800},{width:984,height:1300}),full(984,1300),'1:1 when it fits');
  assert.deepEqual(stagePlacement({width:984,height:1800},{width:983,height:1300}),full(983,1300),'odd sizes are not nudged half a pixel');
  assert.deepEqual(stagePlacement({width:984,height:1800},{width:1968,height:1800}),{sx:0,sy:0,sw:1968,sh:1800,x:0,y:0,width:984,height:900});
  assert.equal(stagePlacement({width:10,height:10},{width:0,height:0}),null);
  assert.deepEqual(stagePlacement({width:984,height:1800},{width:984,height:1672},{top:126,inset:2}),{sx:2,sy:128,sw:980,sh:1542,x:2,y:2,width:980,height:1542},
    'rows under the app bar are skipped and blended edge pixels are dropped, so the machine keeps its place');
  assert.equal(stagePlacement({width:984,height:1800},{width:984,height:100},{top:100}),null,'nothing visible below the bar');
});
test('compositor trims hidden rows only when the capture follows the element',()=>{
  const calls=[];let cb=null;
  const g={fillRect(){},drawImage:(...a)=>calls.push(a.slice(1))};
  const doc={createElement:t=>t==='canvas'
    ?{getContext:()=>g,captureStream:()=>({getVideoTracks:()=>[{stop(){}}]})}
    :{videoWidth:984,videoHeight:1672,play:()=>Promise.resolve(),requestVideoFrameCallback:f=>{cb=f;return 1;},cancelVideoFrameCallback(){}}};
  globalThis.MediaStream??=class{constructor(t){this.t=t;}};
  const make=canvasCompositor(doc,{width:984,height:1800,background:'rgb(11, 13, 20)',hidden:()=>126});
  make({},'element');assert.deepEqual(calls.at(-1),[2,128,980,1542,2,2,980,1542]);
  make({},'tab');assert.deepEqual(calls.at(-1),[0,0,984,1672,0,0,984,1672],'a whole-tab capture is drawn untouched');
  assert.ok(cb);
});
