// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {BED,CUES,PHRASES,LOOPS,MUSIC_KEY,MUSIC_STYLES,loopFor,savedMusic,compileLoop,createMusic,pageMusic,sharedContext,musicButton,musicState} from '../public/music.js';
import {STYLES} from '../public/style-menu.js';

function memory(){const m=new Map();return {getItem:k=>m.has(k)?m.get(k):null,setItem:(k,v)=>m.set(k,String(v)),map:m};}

// A stand-in AudioContext that records what the music schedules.
function fakeContext(){
  const started=[],links=[];let state='suspended';
  const param=()=>({value:0,setValueAtTime(){},exponentialRampToValueAtTime(){},setTargetAtTime(){},cancelScheduledValues(){}});
  const node=extra=>({connect(n){links.push(n);return n;},disconnect(){},...extra});
  const source=kind=>node({kind,frequency:param(),detune:param(),start(t){started.push({kind,t});},stop(){},onended:null});
  const ctx={currentTime:0,sampleRate:8000,destination:node(),get state(){return state;},
    addEventListener(){},resume(){state='running';return Promise.resolve();},suspend(){state='suspended';return Promise.resolve();},close(){state='closed';},
    createGain:()=>node({gain:param()}),createBiquadFilter:()=>node({type:'',frequency:param(),Q:param()}),
    createOscillator:()=>source('osc'),createBufferSource:()=>source('noise'),
    createBuffer:(c,len)=>({getChannelData:()=>new Float32Array(len)}),
    createMediaStreamDestination:()=>node({stream:{}}),createMediaStreamSource:()=>node()};
  return {ctx,started,links};
}
const noTimers={setTimeout:()=>1,clearTimeout(){}};
const settle=async()=>{await Promise.resolve();await Promise.resolve();};

test('each page style has its own loop, Record plays its look\'s, and an unknown style plays Normal',()=>{
  for(const s of STYLES)assert.ok(MUSIC_STYLES.includes(s),`a loop for ${s}`);
  assert.ok(MUSIC_STYLES.includes('halloween'),'Halloween keeps its loop for next season');
  for(const s of STYLES)assert.equal(loopFor(s),s);
  assert.equal(loopFor('classic'),'normal');assert.equal(loopFor(undefined),'normal');
  const voices=name=>new Set(LOOPS[name].tracks.map(t=>t.voice));
  assert.ok(voices('halloween').has('harpsi')&&voices('halloween').has('theremin'),'a spooky harpsichord with a theremin');
  assert.ok(voices('normal').has('keys')&&voices('normal').has('brush'),'calm keys');
  assert.ok(voices('crayon').has('toy')&&voices('crayon').has('block'),'a toy piano with a woodblock');
  assert.ok(voices('game').has('toy')&&voices('game').has('kick'),'an arcade bounce');
  for(const name of MUSIC_STYLES){
    const loop=LOOPS[name],events=compileLoop(loop);
    assert.equal(events.length,loop.steps);
    for(const t of loop.tracks){
      if(t.hits)assert.equal(loop.steps%t.hits.length,0,`${name} ${t.voice} drums repeat evenly`);
      for(const [step,,len] of t.notes||[])assert.ok(step>=0&&step+len<=loop.steps+.001,`${name} ${t.voice} notes stay inside the loop, so it is seamless`);
    }
    assert.ok(events[0].length>0,`${name} starts on the downbeat`);
  }
});

test('music is off by default, the choice is saved, and a saved on waits for a gesture',async()=>{
  const store=memory();
  assert.equal(savedMusic(store),false);
  let made=0;const {ctx}=fakeContext();
  const first=createMusic({makeContext:()=>{made++;return ctx;},storage:store,timers:noTimers});
  assert.equal(first.on,false);assert.equal(made,0,'no audio until asked');
  first.gesture();assert.equal(made,0,'a gesture does nothing while off');
  first.setOn(true);assert.equal(store.map.get(MUSIC_KEY),'on');
  first.setOn(false);assert.equal(store.map.get(MUSIC_KEY),'off');
  store.setItem(MUSIC_KEY,'on');
  const fresh=fakeContext();let made2=0;
  const again=createMusic({makeContext:()=>{made2++;return fresh.ctx;},storage:store,timers:noTimers});
  assert.equal(again.on,true,'a reload remembers on');assert.equal(made2,0,'but never autoplays');
  again.gesture();await settle();
  assert.equal(made2,1,'the first gesture starts it');assert.equal(again.playing,true);
  assert.ok(fresh.started.length>0,'notes are scheduled ahead on the audio clock');
  assert.ok(fresh.started.every(s=>s.t>=0&&s.t<=0.05+0.25+0.2),'only a short lookahead is queued');
  const broken={getItem(){throw new Error('denied');},setItem(){throw new Error('denied');}};
  assert.equal(savedMusic(broken),false);assert.doesNotThrow(()=>createMusic({storage:broken,timers:noTimers}).setOn(true));
});

test('a style change crossfades, a hidden tab pauses, and a recording takes the mix',async()=>{
  const {ctx,links}=fakeContext();let hidden=false;
  const m=createMusic({makeContext:()=>ctx,storage:memory(),hidden:()=>hidden,theme:'normal',timers:noTimers});
  m.setOn(true);await settle();
  assert.equal(m.debug().style,'normal');
  m.setTheme('halloween');
  assert.deepEqual(m.debug().players.map(p=>[p.name,p.fading]),[['normal',true],['halloween',false]],'the old loop fades as the new one comes in');
  hidden=true;m.visibility();assert.equal(ctx.state,'suspended','paused while hidden');
  hidden=false;m.visibility();await settle();assert.equal(ctx.state,'running','and back');
  const tap={};
  const off=m.attach({context:ctx,destination:tap});
  assert.equal(m.debug().recordingDirect,true,'the shared context connects straight into the recording');
  assert.ok(links.includes(tap));off();assert.equal(m.debug().recording,false,'unlinks when the recording ends');
  const other=fakeContext().ctx,off2=m.attach({context:other,destination:other.destination});
  assert.equal(m.debug().recordingDirect,false);assert.equal(m.debug().recording,true,'another context gets it through a stream');off2();
  m.setOn(false);assert.ok(m.debug().players.every(p=>p.fading),'off fades out');
});

test('music off leaves a shared context alone when the tab hides',()=>{
  const {ctx}=fakeContext();ctx.resume();
  const m=createMusic({makeContext:()=>ctx,storage:memory(),hidden:()=>true,timers:noTimers});
  m.setOn(true);m.setOn(false);m.visibility();
  assert.equal(ctx.state,'running','the receipt machine keeps its own hidden-tab rule');
});

test('the page keeps one engine and one context across re-renders',()=>{
  const host={};let made=0;
  const {ctx}=fakeContext();
  const opts={makeContext:()=>{made++;return ctx;},storage:memory(),timers:noTimers};
  const a=pageMusic(host,opts);
  for(let i=0;i<20;i++){assert.equal(pageMusic(host,opts),a,'a re-render gets the same engine');musicButton(a);}
  a.setOn(true);for(let i=0;i<20;i++)musicButton(pageMusic(host,opts));
  assert.equal(made,1);assert.equal(a.debug().contextsMade,1,'drawing the button never makes audio');
  let n=0;const win={AudioContext:class{constructor(){n++;this.state='running';}}},get=sharedContext(win);
  assert.equal(get(),get());assert.equal(n,1,'the music and the receipt machine share one context');
  get().state='closed';get();assert.equal(n,2,'a closed context is replaced');
});

test('the top bar button reports its state and the app wires it outside render',async()=>{
  const off=musicButton({on:false,playing:false,loop:'Chill keys'});
  assert.match(off,/id="music-toggle" data-do="music" aria-pressed="false" aria-label="Music off" title="[^"]+"/);
  assert.match(off,/music-off/);
  const on=musicButton({on:true,playing:true,loop:'Stadium march'},{still:true});
  assert.match(on,/aria-pressed="true" aria-label="Music on" title="Music on: Stadium march, with the cat's sounds\. Select to turn off\." data-playing data-still/);
  assert.equal(musicState({on:true,playing:false}).label,'Music on');
  const [app,css,src]=await Promise.all(['../public/app.js','../public/styles.css','../public/music.js'].map(p=>readFile(new URL(p,import.meta.url),'utf8')));
  const shell=app.slice(app.indexOf('function shell('),app.indexOf('function brandMark('));
  assert.match(shell,/style-toggle[\s\S]*musicButton\(music/,'the button sits next to T');
  assert.doesNotMatch(shell,/pageMusic|createMusic/,'render only draws the button');
  assert.match(app,/^const music=pageMusic\(window,/m,'the engine is made once at module scope');
  assert.match(app,/music\.setTheme\(next\)/,'the loop follows the T style');
  assert.match(app,/recordAudio:target=>music\.attach\(target\)/,'Record & Print mixes the music in');
  assert.match(app,/makeContext:audioContext/,'the receipt machine shares the context');
  assert.match(app,/visibilitychange',\(\)=>music\.visibility\(\)/);
  assert.match(css,/@media \(prefers-reduced-motion:no-preference\)\{\n \.music-toggle\[data-playing\]:not\(\[data-still\]\) \.music-eq i\{animation/,'the bars only move with motion allowed');
  assert.doesNotMatch(src,/fetch\(|\.mp3|\.ogg|new Audio\(|requestAnimationFrame|setInterval/,'made on the fly, scheduled on the audio clock');
});

test('the cat sounds are the theme: light phrases on the style\'s own voices, on the beat, only while the music plays',async()=>{
  for(const name of MUSIC_STYLES){const c=CUES[name],voices=new Set(LOOPS[name].tracks.map(t=>t.voice));assert.ok(c,`${name} has cues`);
    assert.ok(voices.has(c.lead),`${name} cues play its lead, ${c.lead}`);}
  for(const [name,ph] of Object.entries(PHRASES))for(const [,,,gain] of ph)assert.ok(gain<=.2,`${name} stays light`);
  assert.ok(BED>0&&BED<=.5,'the loop plays quietly under the cues');
  const src=await readFile(new URL('../public/music.js',import.meta.url),'utf8');
  assert.match(src,/bus\.gain\.setValueAtTime\(fade\?0\.0001:BED,start\);if\(fade\)bus\.gain\.exponentialRampToValueAtTime\(BED,start\+fade\);bus\.connect\(filter\);/,'the loop goes through its own quiet bus, the cues straight to the filter');
  const f=fakeContext(),m=createMusic({makeContext:()=>f.ctx,storage:memory(),theme:'game',timers:noTimers});
  assert.equal(m.cue('hop'),false,'silent while the music is off');
  m.setOn(true);await settle();f.ctx.currentTime=1.03;
  const before=f.started.length;assert.equal(m.cue('trick'),true);
  const notes=f.started.slice(before),step=60/LOOPS.game.bpm/4;
  assert.equal(notes.filter(n=>n.kind==='osc').length,PHRASES.trick.length*2,'one toy note per step of the phrase (two partials each)');
  const first=Math.min(...notes.map(n=>n.t));assert.ok(first>1.03&&first<=1.03+step+.011,'it starts on the next sixteenth');
  assert.ok(Math.abs(((first-.05)/step)-Math.round((first-.05)/step))<1e-6,'on the beat grid');
  assert.equal(m.cue('trick'),false,'the same cue at once plays once');
  m.setOn(false);assert.equal(m.cue('bite'),false);
});
