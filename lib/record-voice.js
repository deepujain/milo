// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {mkdtemp,readFile,rm,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {catSpeech,cleanLine} from './cat-speech.js';

const exec=promisify(execFile);

// A browser speechSynthesis voice plays through the speakers but cannot feed
// MediaRecorder. Render a WAV locally so playback and export use the same clip.
export async function macVoice(text,{platform=process.platform,run=exec}={}){
 if(platform!=='darwin'||!text)return null;
 const dir=await mkdtemp(join(tmpdir(),'warp-voice-'));
 try{
  const out=join(dir,'speech.wav'),input=join(dir,'script.txt');
  await writeFile(input,text.replace(/\[\[/g,''));
  await run('/usr/bin/say',['-v','Samantha','-r','165','--file-format=WAVE','--data-format=LEI16@48000','-o',out,'-f',input],
   {timeout:15000});
  return await readFile(out);
 }finally{await rm(dir,{recursive:true,force:true});}
}

export const spokenLine=line=>cleanLine(line)
 .replace(/\bPRs\b/g,'pull requests').replace(/\bPR\b/g,'pull request')
 .replace(/\bCI\b/g,'C I').replace(/\bCPU\b/g,'C P U').replace(/\bAI\b/g,'A I');

export function recordVoice({dataDir,dir,system=macVoice,neural}){
 const options={cache:join(dataDir,'record-voice'),voice:'af_heart',speed:1};
 // The managed installation is outside temporary worktrees and cleanup areas.
 const local=neural||catSpeech({...options,dir:dir||join(dataDir,'narrator')});
 const legacy=!dir&&!neural&&catSpeech({...options,dir:join(dataDir,'voice')});
 return {
  async speak(raw,mode){
   const text=spokenLine(raw);
   if(!text)return null;
   if(mode==='system')return system(text);
   const engine=local.usable()?local:legacy;
   return engine?engine.speak(text):null;
  },
  stop(){local.stop();legacy?.stop();}
 };
}
