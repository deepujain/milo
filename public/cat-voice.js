// The timeline cat's voice, synthesized with Web Audio: no sound files. A meow is a buzzy source whose pitch rises and falls
// while a resonant filter opens and closes, which is what turns "m" into "ee" into "ow". Browsers keep audio silent until
// the page has had a click or key press, so sounds before that are dropped.

const KEY='pulsar.cat.voice';
// Pitch (Hz) and filter (Hz) at points through the sound, as fractions of its length.
export const CALLS={
 meow:{ms:620,f0:[[0,520],[.35,780],[1,470]],fc:[[0,650],[.3,2600],[.75,1500],[1,700]],vol:.5},
 mew:{ms:260,f0:[[0,820],[.4,980],[1,760]],fc:[[0,900],[.4,3000],[1,1200]],vol:.4},
 sad:{ms:900,f0:[[0,640],[.25,700],[1,380]],fc:[[0,800],[.3,2000],[1,600]],vol:.38,wobble:9},
 trill:{ms:420,f0:[[0,560],[1,840]],fc:[[0,1400],[1,2600]],vol:.36,trill:26},
 chirp:{ms:140,f0:[[0,900],[1,1350]],fc:[[0,1800],[1,3200]],vol:.32},
 mrrp:{ms:300,f0:[[0,380],[.5,520],[1,440]],fc:[[0,700],[1,1500]],vol:.34,trill:22},
 grumble:{ms:700,f0:[[0,260],[1,220]],fc:[[0,500],[1,420]],vol:.3,trill:18},
 protest:{ms:760,f0:[[0,600],[.3,900],[.7,860],[1,520]],fc:[[0,900],[.3,3000],[1,900]],vol:.48,wobble:7},
 yawn:{ms:900,f0:[[0,520],[.3,640],[1,300]],fc:[[0,600],[.35,2200],[1,500]],vol:.28}
};
// Where a value is at fraction u through a list of [fraction, value] points.
export function along(points,u){
 if(u<=points[0][0])return points[0][1];
 for(let i=1;i<points.length;i++){const [a,va]=points[i-1],[c,vc]=points[i];if(u<=c)return va+(vc-va)*((u-a)/(c-a||1));}
 return points.at(-1)[1];
}

export function catVoice({win=window,doc=document,store=win.localStorage}={}){
 let ctx=null,purr=null,on=(()=>{try{return store?.getItem(KEY)!=='off';}catch{return true;}})();
 const AC=win.AudioContext||win.webkitAudioContext;
 const wake=()=>{if(!AC)return;if(!ctx)try{ctx=new AC();}catch{return;}if(ctx.state==='suspended')ctx.resume().catch(()=>{});};
 for(const e of ['pointerdown','keydown'])doc.addEventListener(e,wake,{capture:true,passive:true});
 const ready=()=>on&&ctx&&ctx.state==='running';
 function noise(sec){const n=ctx.createBuffer(1,Math.ceil(ctx.sampleRate*sec),ctx.sampleRate),d=n.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;const src=ctx.createBufferSource();src.buffer=n;return src;}
 function envelope(g,t,ms,vol){const end=t+ms/1000;g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(vol,t+Math.min(.05,ms/4000));g.gain.setValueAtTime(vol,Math.max(t+.05,end-.12));g.gain.linearRampToValueAtTime(0,end);return end;}

 function call(name,{pitch=1}={}){
  const c=CALLS[name];if(!c||!ready())return;
  const t=ctx.currentTime+.01,ms=c.ms*(0.92+Math.random()*.16),p=pitch*(0.94+Math.random()*.12),steps=24;
  const osc=ctx.createOscillator(),sub=ctx.createOscillator(),f=ctx.createBiquadFilter(),air=ctx.createBiquadFilter(),g=ctx.createGain(),out=ctx.createGain();
  osc.type='sawtooth';sub.type='triangle';f.type='lowpass';f.Q.value=7;air.type='peaking';air.frequency.value=3200;air.gain.value=5;
  for(let i=0;i<=steps;i++){const u=i/steps,at=t+u*ms/1000,f0=along(c.f0,u)*p;osc.frequency.linearRampToValueAtTime(f0,at);sub.frequency.linearRampToValueAtTime(f0,at);f.frequency.linearRampToValueAtTime(along(c.fc,u),at);}
  const end=envelope(g,t,ms,c.vol);
  if(c.wobble||c.trill){const lfo=ctx.createOscillator(),depth=ctx.createGain();lfo.frequency.value=c.trill||c.wobble;
   if(c.trill){lfo.type='square';depth.gain.value=c.vol*.45;lfo.connect(depth).connect(g.gain);}else{depth.gain.value=c.wobble*3;lfo.connect(depth).connect(osc.frequency);}
   lfo.start(t);lfo.stop(end);}
  const mix=ctx.createGain();mix.gain.value=.35;
  osc.connect(f);sub.connect(mix).connect(f);f.connect(air).connect(g).connect(out);out.gain.value=.5;out.connect(ctx.destination);
  for(const o of [osc,sub]){o.start(t);o.stop(end+.02);}
 }
 function hiss(ms=650){if(!ready())return;const t=ctx.currentTime+.01,src=noise(ms/1000+.05),f=ctx.createBiquadFilter(),g=ctx.createGain();f.type='highpass';f.frequency.value=3200;
  const end=envelope(g,t,ms,.16);src.connect(f).connect(g).connect(ctx.destination);src.start(t);src.stop(end);}
 function sneeze(){if(!ready())return;call('chirp',{pitch:1.15});const t=ctx.currentTime+.18,src=noise(.2),f=ctx.createBiquadFilter(),g=ctx.createGain();f.type='bandpass';f.frequency.value=2400;f.Q.value=.8;
  const end=envelope(g,t,160,.3);src.connect(f).connect(g).connect(ctx.destination);src.start(t);src.stop(end);}
 // A purr is a low rumble pulsing about 25 times a second, swelling as it breathes in and out.
 function purrOn(){if(purr||!ready())return;const t=ctx.currentTime,src=ctx.createOscillator(),f=ctx.createBiquadFilter(),g=ctx.createGain(),breath=ctx.createOscillator(),depth=ctx.createGain(),out=ctx.createGain();
  src.type='sawtooth';src.frequency.value=26;f.type='lowpass';f.frequency.value=320;f.Q.value=1.2;g.gain.value=.1;breath.frequency.value=.42;depth.gain.value=.06;out.gain.setValueAtTime(0,t);out.gain.linearRampToValueAtTime(.9,t+.6);
  breath.connect(depth).connect(g.gain);src.connect(f).connect(g).connect(out).connect(ctx.destination);src.start(t);breath.start(t);purr={src,breath,out};}
 function purrOff(){if(!purr)return;const {src,breath,out}=purr;purr=null;if(!ctx)return;const t=ctx.currentTime;out.gain.cancelScheduledValues(t);out.gain.setValueAtTime(out.gain.value,t);out.gain.linearRampToValueAtTime(0,t+.4);src.stop(t+.45);breath.stop(t+.45);}
 // Lines are spoken in a small, high voice after a little chirp, when the browser can speak.
 function speak(text){const sy=win.speechSynthesis;if(!on||!sy||!win.SpeechSynthesisUtterance)return;call('chirp');sy.cancel();
  const u=new win.SpeechSynthesisUtterance(text);u.pitch=1.9;u.rate=1.08;u.volume=.8;const v=sy.getVoices().find(x=>/^en/i.test(x.lang)&&/female|samantha|karen|moira|tessa|zira/i.test(x.name));if(v)u.voice=v;win.setTimeout(()=>sy.speak(u),160);}
 function setOn(v){on=Boolean(v);try{store?.setItem(KEY,on?'on':'off');}catch{}if(!on){purrOff();win.speechSynthesis?.cancel();}else wake();return on;}
 return {call,hiss,sneeze,purrOn,purrOff,speak,get on(){return on;},setOn,get ready(){return ready();}};
}
