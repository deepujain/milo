// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

// The timeline cat's speaking voice: Kokoro, a local neural voice (kokoro-onnx in a Python venv, with kokoro-v1.0.onnx
// and voices-v1.0.bin beside it), kept loaded in one worker so a line takes a second or two. Each line is cached as a WAV
// by its text. Without Kokoro, speak() resolves null and the page falls back to the browser's own voice.
import {spawn} from 'node:child_process';
import {existsSync,mkdirSync,readFileSync,readdirSync,statSync,unlinkSync} from 'node:fs';
import {join} from 'node:path';
import {createHash} from 'node:crypto';

const WORKER=`
import sys,json,soundfile as sf
from kokoro_onnx import Kokoro
k=Kokoro(sys.argv[1]+'/kokoro-v1.0.onnx',sys.argv[1]+'/voices-v1.0.bin')
for line in sys.stdin:
  q=json.loads(line)
  try:
    s,r=k.create(q['text'],voice=q['voice'],speed=q['speed'],lang='en-us');sf.write(q['out'],s,r,format='WAV');print(json.dumps({'id':q['id']}),flush=True)
  except Exception as e:
    print(json.dumps({'id':q['id'],'error':str(e)}),flush=True)
`;
export const KEEP=200;
export const cleanLine=text=>String(text||'').replace(/[\u0000-\u001f]+/g,' ').replace(/\s+/g,' ').trim().slice(0,240);

export function catSpeech({dir,cache,voice='af_bella',speed=1.05,run=spawn}){
 const python=join(dir,'venv/bin/python');
 const usable=()=>existsSync(python)&&existsSync(join(dir,'kokoro-v1.0.onnx'))&&existsSync(join(dir,'voices-v1.0.bin'));
 let proc=null,buf='',n=0;const waiting=new Map();
 function start(){
  proc=run(python,['-c',WORKER,dir],{stdio:['pipe','pipe','ignore']});
  proc.stdout.on('data',d=>{buf+=d;let i;while((i=buf.indexOf('\n'))>=0){const line=buf.slice(0,i);buf=buf.slice(i+1);let m;try{m=JSON.parse(line);}catch{continue;}
   const done=waiting.get(m.id);if(done){waiting.delete(m.id);done(m);}}});
  proc.on('exit',()=>{proc=null;buf='';for(const done of waiting.values())done({error:'the voice stopped'});waiting.clear();});
  proc.stdin.on('error',()=>{});
 }
 function prune(){try{const files=readdirSync(cache).filter(f=>f.endsWith('.wav')).map(f=>({f,t:statSync(join(cache,f)).mtimeMs})).sort((a,b)=>b.t-a.t);
  for(const {f} of files.slice(KEEP))unlinkSync(join(cache,f));}catch{}}
 async function speak(raw){
  const text=cleanLine(raw);if(!text||!usable())return null;
  mkdirSync(cache,{recursive:true});
  const out=join(cache,`${createHash('sha1').update(`${voice}:${speed}:${text}`).digest('hex').slice(0,16)}.wav`);
  if(existsSync(out))return readFileSync(out);
  if(!proc)start();
  const id=++n;
  const r=await new Promise(resolve=>{waiting.set(id,resolve);proc.stdin.write(`${JSON.stringify({id,text,voice,speed,out})}\n`);
   setTimeout(()=>{if(waiting.delete(id))resolve({error:'timed out'});},20000).unref?.();});
  if(r.error||!existsSync(out))return null;
  prune();return readFileSync(out);
 }
 return {speak,usable,stop:()=>proc?.kill()};
}
