// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

// Background music: one short seamless loop per page style, made on the fly with WebAudio. Nothing is downloaded.
// Notes are scheduled a quarter second ahead on the audio clock by a light timer, so no oscillator runs per frame and
// a slow main thread never drifts the beat. Off by default; the on/off choice is remembered, and a saved "on" waits for
// the first user gesture because browsers block autoplay. The engine lives outside the render tree: app.js makes it
// once with pageMusic() and the top bar only repaints its button.

export const MUSIC_KEY='warpspeed-music';
const LOOKAHEAD=0.25,TICK_MS=70,FADE=1.2;

const bars=(pattern,n)=>pattern.repeat(n);
const at=(bar,step)=>bar*16+step;

// Each loop: tempo, length in 16th steps, swing (share of a step the off 16ths lag), a warmth filter, and tracks.
// A track is either drum hits (a pattern string, one character per step, "." is a rest) or notes as
// [step, midi, length in steps].
export const LOOPS={
  halloween:{title:'Haunted harpsichord',bpm:108,steps:64,swing:.18,filter:5200,tracks:[
    {voice:'kick',gain:.55,hits:bars('x.......x.......',4)},
    {voice:'bone',gain:.3,hits:bars('....x..x....x...',4)},
    {voice:'pluck',gain:.6,notes:[[0,45,2],[6,57,1],[8,45,2],[12,52,2],[16,41,2],[22,53,1],[24,41,2],[28,48,2],
      [32,38,2],[38,50,1],[40,38,2],[44,45,2],[48,40,2],[54,52,1],[56,40,2],[60,44,2]]},
    {voice:'harpsi',gain:.26,notes:[
      [at(0,0),69,2],[at(0,2),72,2],[at(0,4),76,2],[at(0,6),81,2],[at(0,8),80,2],[at(0,10),76,2],[at(0,12),72,2],[at(0,14),76,2],
      [at(1,0),65,2],[at(1,2),69,2],[at(1,4),72,2],[at(1,6),77,2],[at(1,8),76,2],[at(1,10),72,2],[at(1,12),69,2],[at(1,14),72,2],
      [at(2,0),62,2],[at(2,2),65,2],[at(2,4),69,2],[at(2,6),74,2],[at(2,8),77,2],[at(2,10),74,2],[at(2,12),69,2],[at(2,14),65,2],
      [at(3,0),64,2],[at(3,2),68,2],[at(3,4),71,2],[at(3,6),76,2],[at(3,8),74,2],[at(3,10),71,2],[at(3,12),68,2],[at(3,14),71,2]]},
    {voice:'theremin',gain:.12,notes:[[0,76,14],[16,77,14],[32,74,14],[48,80,12]]}
  ]},
  crayon:{title:'Toy piano',bpm:112,steps:64,swing:.12,filter:6200,tracks:[
    {voice:'kick',gain:.32,hits:bars('x.......x.......',4)},
    {voice:'block',gain:.2,hits:bars('..x...x...x..xx.',4)},
    {voice:'pluck',gain:.5,notes:[[0,48,2],[4,55,2],[8,48,2],[12,55,2],[16,53,2],[20,60,2],[24,53,2],[28,60,2],
      [32,55,2],[36,62,2],[40,55,2],[44,62,2],[48,48,2],[52,55,2],[56,48,2],[60,43,2]]},
    {voice:'toy',gain:.22,notes:[
      [at(0,0),72,2],[at(0,2),76,2],[at(0,4),79,2],[at(0,6),76,2],[at(0,8),77,2],[at(0,10),76,2],[at(0,12),74,2],[at(0,14),72,2],
      [at(1,0),69,2],[at(1,2),72,2],[at(1,4),77,2],[at(1,6),72,2],[at(1,8),76,2],[at(1,10),74,2],[at(1,12),72,4],
      [at(2,0),71,2],[at(2,2),74,2],[at(2,4),79,2],[at(2,6),74,2],[at(2,8),77,2],[at(2,10),76,2],[at(2,12),74,2],[at(2,14),71,2],
      [at(3,0),72,2],[at(3,2),76,2],[at(3,4),79,2],[at(3,6),84,4],[at(3,10),79,2],[at(3,12),72,4]]},
    {voice:'toy',gain:.08,notes:[[at(0,7),91,1],[at(1,15),89,1],[at(2,7),91,1],[at(3,9),96,1]]}
  ]},
  game:{title:'Arcade bounce',bpm:132,steps:64,swing:0,filter:7000,tracks:[
    {voice:'kick',gain:.45,hits:bars('x...x...x...x...',4)},
    {voice:'hat',gain:.12,hits:bars('..x...x...x...x.',4)},
    {voice:'block',gain:.16,hits:bars('....x.......x..x',4)},
    {voice:'pluck',gain:.5,notes:[[0,48,2],[4,48,2],[8,55,2],[12,55,2],[16,53,2],[20,53,2],[24,52,2],[28,50,2],
      [32,45,2],[36,45,2],[40,52,2],[44,52,2],[48,50,2],[52,50,2],[56,55,2],[60,43,2]]},
    {voice:'toy',gain:.2,notes:[
      [at(0,0),72,1],[at(0,2),76,1],[at(0,4),79,1],[at(0,6),84,2],[at(0,10),79,1],[at(0,12),76,2],
      [at(1,0),77,1],[at(1,2),76,1],[at(1,4),74,1],[at(1,6),72,2],[at(1,10),74,1],[at(1,12),76,2],
      [at(2,0),69,1],[at(2,2),72,1],[at(2,4),76,1],[at(2,6),81,2],[at(2,10),79,1],[at(2,12),76,2],
      [at(3,0),74,1],[at(3,2),77,1],[at(3,4),79,1],[at(3,6),83,2],[at(3,10),84,4]]}
  ]},
  normal:{title:'Chill keys',bpm:76,steps:64,swing:.22,filter:2600,tracks:[
    {voice:'kick',gain:.5,hits:bars('x......x..x.....',4)},
    {voice:'brush',gain:.3,hits:bars('....x.......x...',4)},
    {voice:'hat',gain:.1,hits:bars('..x...x...x...x.',4)},
    {voice:'sub',gain:.5,notes:[[0,41,8],[10,41,4],[16,40,8],[26,40,4],[32,38,8],[42,38,4],[48,36,8],[58,43,4]]},
    ...[[53,57,60,64],[52,55,59,62],[50,53,57,60],[48,52,55,59]].flatMap((chord,bar)=>chord.map(m=>(
      {voice:'keys',gain:.16,notes:[[at(bar,0),m,12],[at(bar,10),m,5]]}))),
    {voice:'keys',gain:.14,notes:[[4,76,3],[7,74,3],[20,72,4],[36,74,3],[39,72,3],[42,69,4],[54,71,3],[58,67,5]]}
  ]}
};

// Aura is Normal's calm keys, a touch brighter, under its glass.
LOOPS.aura={...LOOPS.normal,title:'Glass keys',bpm:80,filter:3400};
// Factory: steady 120 BPM mechanical assembly-line pulse.
LOOPS.factory={title:'Assembly line',bpm:120,steps:64,swing:0,filter:4800,tracks:[
  {voice:'kick',gain:.5,hits:bars('x...x...x...x...',4)},
  {voice:'block',gain:.22,hits:bars('....x.......x...',4)},
  {voice:'hat',gain:.14,hits:bars('..x...x...x..xx.',4)},
  {voice:'sub',gain:.52,notes:[[0,45,3],[4,45,3],[8,48,3],[12,43,3],[16,41,3],[20,41,3],[24,43,3],[28,45,3],
    [32,45,3],[36,45,3],[40,50,3],[44,48,3],[48,43,3],[52,43,3],[56,45,3],[60,40,3]]},
  {voice:'pluck',gain:.24,notes:[
    [at(0,0),57,2],[at(0,4),60,2],[at(0,8),64,2],[at(0,12),60,2],
    [at(1,0),53,2],[at(1,4),57,2],[at(1,8),60,2],[at(1,12),57,2],
    [at(2,0),55,2],[at(2,4),59,2],[at(2,8),62,2],[at(2,12),59,2],
    [at(3,0),57,2],[at(3,4),60,2],[at(3,8),64,2],[at(3,12),67,2]]}
]};
export const MUSIC_STYLES=Object.keys(LOOPS);
// The cat's sounds are part of the music: short phrases on the playing style's own lead and tap voices, in its scale,
// starting on the next sixteenth of the beat, and kept light. They only sound while the music plays.
export const CUES={
  game:{lead:'toy',tap:'block',scale:[72,74,76,79,81,84,86,88]},
  crayon:{lead:'toy',tap:'block',scale:[72,74,76,79,81,84,86,88]},
  halloween:{lead:'harpsi',tap:'bone',scale:[69,72,74,76,79,81,84,86]},
  normal:{lead:'keys',tap:'brush',scale:[65,69,72,74,76,77,81,84]},
  aura:{lead:'keys',tap:'brush',scale:[65,69,72,74,76,77,81,84]},
  factory:{lead:'pluck',tap:'block',scale:[57,60,62,64,67,69,72,76]}
};
// [sixteenths after the first, scale degree ('h' picks it from the height asked for, 'tap' is the tap voice), length in
// sixteenths, gain].
export const PHRASES={
  hop:[[0,'h',1,.18]],
  note:[[0,'h',1,.1]],
  bite:[[0,'tap',1,.2],[0,0,1,.07]],
  swat:[[0,'tap',1,.14]],
  trick:[[0,2,1,.13],[1,3,1,.13],[2,4,1,.14],[3,6,2,.15]],
  tada:[[0,4,1,.14],[2,7,3,.16]],
  line:[[0,5,1,.1],[1,4,1,.1],[2,2,2,.1]],
  down:[[0,3,1,.11],[1,1,2,.1]]
};
const CUE_GAP=.09;
// The loop is a bed under the cat's cues, which play at full level so its hops, bites and tricks stay clear.
export const BED=.2;
// The loop that plays for a page style. Normal is the default page style, so anything unknown plays its loop.
export const loopFor=style=>Object.hasOwn(LOOPS,style)?style:'normal';
export function savedMusic(storage){try{return storage?.getItem(MUSIC_KEY)==='on';}catch{return false;}}

// One AudioContext for the whole page: the music and the receipt machine's sounds both ask this factory, so a
// recording can take both from the same graph. A closed context is replaced on the next ask.
export function sharedContext(win=globalThis){
  let ctx=null;
  return ()=>{
    if(!ctx||ctx.state==='closed'){const A=win.AudioContext||win.webkitAudioContext;try{ctx=A?new A():null;}catch{ctx=null;}}
    return ctx;
  };
}

// Step events, indexed once per loop so the scheduler only looks up what starts on each step.
export function compileLoop(loop){
  const events=Array.from({length:loop.steps},()=>[]);
  for(const track of loop.tracks){
    if(track.hits)for(let i=0;i<loop.steps;i++){if(track.hits[i%track.hits.length]!=='.')events[i].push({voice:track.voice,gain:track.gain,len:1});}
    for(const [step,midi,len] of track.notes||[])events[Math.floor(step)%loop.steps].push({voice:track.voice,gain:track.gain,midi,len});
  }
  return events;
}
const COMPILED=Object.fromEntries(MUSIC_STYLES.map(k=>[k,compileLoop(LOOPS[k])]));
const hz=m=>440*2**((m-69)/12);

export function createMusic({makeContext,storage=null,hidden=()=>false,theme='normal',volume=0.06,onChange=()=>{},timers=globalThis}={}){
  let on=savedMusic(storage),ctx=null,master=null,filter=null,noise=null,timer=0,players=[],style=loopFor(theme),live=0,notes=0,rec=null,link=null,contexts=0;
  const changed=()=>{try{onChange();}catch{}};
  const running=()=>ctx?.state==='running';
  function context(){
    if(ctx?.state==='closed'){ctx=null;master=null;filter=null;noise=null;players=[];link=null;}
    if(!ctx&&makeContext){
      try{ctx=makeContext()||null;}catch{ctx=null;}
      // A listener, not onstatechange: the receipt machine may own that property on the shared context.
      if(ctx){contexts++;try{ctx.addEventListener?.('statechange',changed);}catch{}}
    }
    if(ctx&&!master){
      filter=ctx.createBiquadFilter();filter.type='lowpass';filter.frequency.value=LOOPS[style].filter;filter.Q.value=.3;
      master=ctx.createGain();master.gain.value=volume;filter.connect(master);master.connect(ctx.destination);
      if(rec)wire();
    }
    return ctx;
  }
  function noiseBuffer(){
    if(!noise){const len=Math.floor(ctx.sampleRate*.5);noise=ctx.createBuffer(1,len,ctx.sampleRate);const d=noise.getChannelData(0);for(let i=0;i<len;i++)d[i]=Math.random()*2-1;}
    return noise;
  }
  // One short graph per note; the last source cleans the graph up when it ends.
  function note(out,nodes,sources,end){
    live++;notes++;
    const last=sources[sources.length-1];
    last.onended=()=>{live--;for(const n of nodes)try{n.disconnect();}catch{}};
    for(const s of sources){s.start(sources.startAt);s.stop(end);}
  }
  function env(g,t,peak,attack,hold,release){
    g.gain.setValueAtTime(0.0001,t);g.gain.exponentialRampToValueAtTime(peak,t+attack);
    g.gain.setValueAtTime(peak,t+attack+hold);g.gain.exponentialRampToValueAtTime(0.0001,t+attack+hold+release);
    return t+attack+hold+release+.02;
  }
  const VOICES={
    kick(out,t,e){const o=ctx.createOscillator(),g=ctx.createGain();o.frequency.setValueAtTime(115,t);o.frequency.exponentialRampToValueAtTime(42,t+.13);
      o.connect(g).connect(out);const end=env(g,t,e.gain,.003,.02,.22);const s=[o];s.startAt=t;note(out,[o,g],s,end);},
    snare(out,t,e){const n=ctx.createBufferSource(),f=ctx.createBiquadFilter(),g=ctx.createGain(),o=ctx.createOscillator(),og=ctx.createGain();
      n.buffer=noiseBuffer();f.type='bandpass';f.frequency.value=1900;f.Q.value=.8;n.connect(f).connect(g).connect(out);
      o.type='triangle';o.frequency.value=190;o.connect(og).connect(out);env(og,t,e.gain*.6,.002,.01,.06);
      const end=env(g,t,e.gain,.002,.02,.13);const s=[o,n];s.startAt=t;note(out,[n,f,g,o,og],s,end);},
    brush(out,t,e){const n=ctx.createBufferSource(),f=ctx.createBiquadFilter(),g=ctx.createGain();n.buffer=noiseBuffer();f.type='bandpass';f.frequency.value=2600;f.Q.value=.5;
      n.connect(f).connect(g).connect(out);const end=env(g,t,e.gain,.03,.02,.18);const s=[n];s.startAt=t;note(out,[n,f,g],s,end);},
    hat(out,t,e){const n=ctx.createBufferSource(),f=ctx.createBiquadFilter(),g=ctx.createGain();n.buffer=noiseBuffer();f.type='highpass';f.frequency.value=7200;
      n.connect(f).connect(g).connect(out);const end=env(g,t,e.gain,.001,.005,.04);const s=[n];s.startAt=t;note(out,[n,f,g],s,end);},
    bone(out,t,e){const o=ctx.createOscillator(),g=ctx.createGain();o.frequency.setValueAtTime(1350,t);o.frequency.exponentialRampToValueAtTime(820,t+.05);
      o.connect(g).connect(out);const end=env(g,t,e.gain,.001,.004,.06);const s=[o];s.startAt=t;note(out,[o,g],s,end);},
    tuba(out,t,e,d){const o=ctx.createOscillator(),f=ctx.createBiquadFilter(),g=ctx.createGain();o.type='sawtooth';o.frequency.value=hz(e.midi);f.type='lowpass';f.frequency.value=620;
      o.connect(f).connect(g).connect(out);const end=env(g,t,e.gain,.012,d*.35,.09);const s=[o];s.startAt=t;note(out,[o,f,g],s,end);},
    organ(out,t,e,d){const g=ctx.createGain(),nodes=[g],s=[];s.startAt=t;
      for(const [k,v] of [[1,.6],[2,.28],[4,.14]]){const o=ctx.createOscillator(),og=ctx.createGain();o.frequency.value=hz(e.midi)*k;og.gain.value=v;o.connect(og).connect(g);nodes.push(o,og);s.push(o);}
      g.connect(out);const end=env(g,t,e.gain,.012,Math.max(.02,d-.06),.1);note(out,nodes,s,end);},
    harpsi(out,t,e){const a=ctx.createOscillator(),b=ctx.createOscillator(),f=ctx.createBiquadFilter(),g=ctx.createGain();
      a.type='sawtooth';b.type='square';a.frequency.value=hz(e.midi);b.frequency.value=hz(e.midi);b.detune.value=7;f.type='bandpass';f.frequency.value=2400;f.Q.value=.6;
      a.connect(f);b.connect(f);f.connect(g).connect(out);const end=env(g,t,e.gain,.002,.01,.42);const s=[a,b];s.startAt=t;note(out,[a,b,f,g],s,end);},
    pluck(out,t,e){const o=ctx.createOscillator(),f=ctx.createBiquadFilter(),g=ctx.createGain();o.type='triangle';o.frequency.value=hz(e.midi);
      f.type='lowpass';f.frequency.setValueAtTime(1800,t);f.frequency.exponentialRampToValueAtTime(400,t+.2);
      o.connect(f).connect(g).connect(out);const end=env(g,t,e.gain,.003,.01,.24);const s=[o];s.startAt=t;note(out,[o,f,g],s,end);},
    theremin(out,t,e,d,prev){const o=ctx.createOscillator(),lfo=ctx.createOscillator(),depth=ctx.createGain(),g=ctx.createGain();
      o.frequency.setValueAtTime(hz(prev??e.midi),t);o.frequency.exponentialRampToValueAtTime(hz(e.midi),t+.45);
      lfo.frequency.value=5.4;depth.gain.value=hz(e.midi)*.012;lfo.connect(depth).connect(o.frequency);
      o.connect(g).connect(out);const end=env(g,t,e.gain,.3,Math.max(.1,d-.7),.4);const s=[lfo,o];s.startAt=t;note(out,[o,lfo,depth,g],s,end);},
    keys(out,t,e,d){const a=ctx.createOscillator(),b=ctx.createOscillator(),bg=ctx.createGain(),g=ctx.createGain();a.frequency.value=hz(e.midi);
      b.frequency.value=hz(e.midi)*2;b.detune.value=4;bg.gain.value=.18;b.connect(bg).connect(g);a.connect(g);g.connect(out);
      const end=env(g,t,e.gain,.008,Math.min(d*.4,.5),Math.min(1.6,d*.5+.4));const s=[b,a];s.startAt=t;note(out,[a,b,bg,g],s,end);},
    // A toy piano: a bright sine with a clangy fourth harmonic that dies away first.
    toy(out,t,e){const a=ctx.createOscillator(),b=ctx.createOscillator(),bg=ctx.createGain(),g=ctx.createGain();a.frequency.value=hz(e.midi);
      b.frequency.value=hz(e.midi)*4.02;bg.gain.setValueAtTime(.35,t);bg.gain.exponentialRampToValueAtTime(.001,t+.12);b.connect(bg).connect(g);a.connect(g);g.connect(out);
      const end=env(g,t,e.gain,.002,.01,.5);const s=[b,a];s.startAt=t;note(out,[a,b,bg,g],s,end);},
    block(out,t,e){const o=ctx.createOscillator(),f=ctx.createBiquadFilter(),g=ctx.createGain();o.type='triangle';o.frequency.setValueAtTime(900,t);o.frequency.exponentialRampToValueAtTime(620,t+.03);
      f.type='bandpass';f.frequency.value=1100;f.Q.value=4;o.connect(f).connect(g).connect(out);const end=env(g,t,e.gain,.001,.003,.05);const s=[o];s.startAt=t;note(out,[o,f,g],s,end);},
    sub(out,t,e,d){const o=ctx.createOscillator(),g=ctx.createGain();o.frequency.value=hz(e.midi);o.connect(g).connect(out);
      const end=env(g,t,e.gain,.02,d*.5,.3);const s=[o];s.startAt=t;note(out,[o,g],s,end);}
  };
  function addPlayer(name,start,fade){
    const bus=ctx.createGain();bus.gain.setValueAtTime(fade?0.0001:BED,start);if(fade)bus.gain.exponentialRampToValueAtTime(BED,start+fade);bus.connect(filter);
    const p={name,loop:LOOPS[name],events:COMPILED[name],bus,step:0,time:start,stopAt:Infinity,prev:{}};players.push(p);
    filter.frequency.setTargetAtTime(p.loop.filter,start,.4);
    return p;
  }
  function fadeOut(p,from,len){
    if(p.stopAt!==Infinity)return;
    p.bus.gain.cancelScheduledValues(from);p.bus.gain.setValueAtTime(Math.max(.0001,p.bus.gain.value),from);p.bus.gain.exponentialRampToValueAtTime(.0001,from+len);p.stopAt=from+len;
  }
  function tick(){
    timer=0;
    if(!ctx||!players.length)return;
    const now=ctx.currentTime,until=now+LOOKAHEAD;
    for(const p of players){
      const step=60/p.loop.bpm/4;
      if(p.time<now-.5)p.time=now+.02;
      while(p.time<until&&p.time<p.stopAt){
        const t=p.time+(p.step%2?p.loop.swing*step:0);
        for(const e of p.events[p.step]){try{VOICES[e.voice](p.bus,t,e,e.len*step,p.prev[e.voice]);}catch{}if(e.midi)p.prev[e.voice]=e.midi;}
        p.step=(p.step+1)%p.loop.steps;p.time+=step;
      }
    }
    for(const p of players.filter(p=>p.stopAt<=now)){try{p.bus.disconnect();}catch{}}
    players=players.filter(p=>p.stopAt>now);
    if(players.length&&!hidden())timer=timers.setTimeout(tick,TICK_MS);
    else if(!players.length)changed();
  }
  const kick=()=>{if(!timer&&players.length&&running()&&!hidden())tick();};
  function start(){
    const c=context();if(!c){changed();return false;}
    if(!players.some(p=>p.stopAt===Infinity))addPlayer(style,c.currentTime+.05,.8);
    Promise.resolve(c.state==='running'||hidden()?null:c.resume?.()).catch(()=>{}).then(()=>{kick();changed();});
    kick();changed();return true;
  }
  function stop(){
    if(ctx)for(const p of players)fadeOut(p,ctx.currentTime,.35);
    changed();
  }
  function setOn(value){
    on=Boolean(value);
    try{storage?.setItem(MUSIC_KEY,on?'on':'off');}catch{}
    if(on)start();else stop();
    return on;
  }
  // The first pointer or key press on the page starts a saved "on".
  function gesture(){if(on&&!playing())start();}
  function setTheme(next){
    const name=loopFor(next);if(name===style)return style;
    style=name;
    if(on&&ctx&&players.length){const t=ctx.currentTime+.05;for(const p of players)fadeOut(p,t,FADE);addPlayer(name,t,FADE);kick();}
    changed();return style;
  }
  // Only a playing loop suspends the context: the receipt machine shares it and keeps its own hidden-tab rule.
  function visibility(){
    if(!ctx)return;
    if(hidden()){timers.clearTimeout(timer);timer=0;if(on&&players.length)try{ctx.suspend?.();}catch{}}
    else if(on&&players.length)Promise.resolve(ctx.resume?.()).catch(()=>{}).then(()=>{kick();changed();});
    changed();
  }
  // Mixes the music into a recording at the level it plays here. The recorder's context is normally this one; when it
  // is not, the music reaches it through a stream. Returns a function that unlinks it.
  function wire(){
    if(!rec||!master||link)return;
    try{
      if(rec.context===ctx){master.connect(rec.destination);link={nodes:[],direct:true};}
      else{const out=ctx.createMediaStreamDestination(),src=rec.context.createMediaStreamSource(out.stream);master.connect(out);src.connect(rec.destination);link={nodes:[out,src],out};}
    }catch{link=null;}
  }
  function attach({context:c,destination}={}){
    if(!c||!destination)return ()=>{};
    const mine={context:c,destination};rec=mine;
    if(on)context();
    wire();changed();
    return ()=>{
      if(rec!==mine)return;
      try{if(link?.direct)master.disconnect(rec.destination);else if(link){master.disconnect(link.out);for(const n of link.nodes)n.disconnect();}}catch{}
      rec=null;link=null;changed();
    };
  }
  const playing=()=>on&&running()&&players.some(p=>p.stopAt===Infinity);
  /* A toy's own sound, now and not on the beat, with or without the music: the bell ball's jingle is a few quick
     strikes of a small cast bell, each a cluster of bright inharmonic partials with a rattle of noise under them.
     It goes through the same graph, so a recording hears it. */
  const lastRing={};
  function ring(name='bell',{gain=1}={}){
    if(name!=='bell')return false;const c=context();if(!c||!filter)return false;
    if(c.state!=='running'){try{c.resume?.();}catch{}if(c.state!=='running')return false;}
    const now=c.currentTime;if(now-(lastRing[name]??-1)<.12)return false;lastRing[name]=now;
    const strikes=2+Math.floor(Math.random()*3),out=c.createGain();out.gain.value=Math.max(0,Math.min(2,gain))*3.2;out.connect(master);
    let end=now;
    for(let k=0;k<strikes;k++){const t=now+k*(.035+Math.random()*.03),a=1-k*.22,base=2300+Math.random()*500;
     for(const [ratio,amp,decay] of [[1,.5,.32],[1.51,.3,.22],[2.13,.22,.16],[2.86,.14,.1]]){const o=c.createOscillator(),g=c.createGain();o.type='sine';o.frequency.value=base*ratio;
      o.connect(g).connect(out);end=Math.max(end,env(g,t,amp*a*.4,.001,.004,decay));const s=[o];s.startAt=t;note(out,[o,g],s,t+.006+decay+.02);}
     const n=c.createBufferSource(),f=c.createBiquadFilter(),ng=c.createGain();n.buffer=noiseBuffer();f.type='bandpass';f.frequency.value=6500;f.Q.value=2.5;
     n.connect(f).connect(ng).connect(out);env(ng,t,.12*a,.001,.002,.03);const s=[n];s.startAt=t;note(out,[n,f,ng],s,t+.06);}
    timers.setTimeout(()=>{try{out.disconnect();}catch{}},Math.ceil((end-now+.2)*1000));
    return true;
  }
  // A cue from the cat, on the beat; the same cue twice within a moment plays once.
  const lastCue={},cues={};
  function cue(name,{height=.5}={}){
    const ph=PHRASES[name],p=players.find(q=>q.stopAt===Infinity);if(!ph||!p||!playing()||!filter)return false;
    const now=ctx.currentTime;if(now-(lastCue[name]??-1)<CUE_GAP)return false;lastCue[name]=now;cues[name]=(cues[name]||0)+1;
    const c=CUES[style]||CUES.normal,step=60/p.loop.bpm/4,top=c.scale.length-1;
    let t0=p.time-Math.floor((p.time-now)/step)*step;if(t0<now+.01)t0+=step;
    for(const [at,deg,len,gain] of ph){const tap=deg==='tap',i=deg==='h'?Math.round(Math.max(0,Math.min(1,height))*top):tap?0:Math.min(top,deg);
      try{VOICES[tap?c.tap:c.lead](filter,t0+at*step,{midi:c.scale[i],gain},len*step);}catch{}}
    return true;
  }
  function debug(){
    return {on,playing:playing(),state:ctx?.state||'none',style,loop:LOOPS[style].title,currentTime:ctx?.currentTime??null,
      players:players.map(p=>({name:p.name,step:p.step,fading:p.stopAt!==Infinity})),liveNotes:live,notesScheduled:notes,cues:{...cues},
      recording:Boolean(link),recordingDirect:Boolean(link?.direct),contextsMade:contexts,volume};
  }
  return {setOn,toggle:()=>setOn(!on),gesture,setTheme,visibility,attach,debug,cue,ring,
    get on(){return on;},get playing(){return playing();},get style(){return style;},get waiting(){return on&&!playing();},get loop(){return LOOPS[style].title;}};
}

// The page's one music engine. Later calls, from a re-render or a second import, get the same engine back.
export function pageMusic(host,options){
  if(!host.warpspeedMusicEngine)host.warpspeedMusicEngine=createMusic(options);
  return host.warpspeedMusicEngine;
}

// The top bar's music toggle: a note, slashed when off; equalizer bars bounce while music plays.
const NOTE='<path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/>';
const svg=(cls,body)=>`<svg class="icon ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
export function musicState(m){
  const on=Boolean(m?.on),playing=Boolean(m?.playing);
  return {on,playing,label:on?'Music on':'Music off',
    title:!on?'Music off. Select to play music for this style, with the cat\'s sounds.':playing?`Music on: ${m.loop}, with the cat's sounds. Select to turn off.`:'Music on. It starts with your next click.'};
}
export function musicButton(m,{still=false}={}){
  const s=musicState(m);
  return `<button type="button" class="icon-button music-toggle" id="music-toggle" data-do="music" aria-pressed="${s.on}" aria-label="${s.label}" title="${s.title}"${s.playing?' data-playing':''}${still?' data-still':''}>${svg('music-on',NOTE)}${svg('music-off',`<g opacity=".55">${NOTE}</g><path d="M3 3l18 18"/>`)}<span class="music-eq" aria-hidden="true"><i></i><i></i><i></i></span></button>`;
}
export function paintMusicButton(el,m,{still=false}={}){
  if(!el)return;
  const s=musicState(m);
  el.setAttribute('aria-pressed',String(s.on));el.setAttribute('aria-label',s.label);el.title=s.title;
  el.toggleAttribute('data-playing',s.playing);el.toggleAttribute('data-still',still);
}
