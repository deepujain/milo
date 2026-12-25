#!/usr/bin/env node
// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

// node scripts/testing-card.js --side before --title "BEFORE · PR #1 base abc1234" --setup "..." --verdict "Kept: no · no" \
//   --good "phrase" --bad "phrase" transcript.txt > before.html
// A transcript line ![caption](page.png) embeds that screenshot, read relative to the transcript.
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {dirname,extname,resolve} from 'node:path';
import {parseArgs} from 'node:util';
import {testingCard} from '../lib/testing-card.js';
import {pngSize} from '../lib/testing.js';
const {values:v,positionals:[file]}=parseArgs({allowPositionals:true,options:{png:{type:'boolean'},side:{type:'string',default:'before'},title:{type:'string',default:''},setup:{type:'string',default:''},verdict:{type:'string',default:''},good:{type:'string',multiple:true,default:[]},bad:{type:'string',multiple:true,default:[]}}});
if(!file){console.error('usage: testing-card.js [--png] --side before|after --title T [--setup S] [--verdict V] [--good P]... [--bad P]... transcript.txt');process.exit(2);}
const image=src=>{const p=resolve(dirname(file),src),type={'.jpg':'jpeg','.jpeg':'jpeg','.webp':'webp'}[extname(p).toLowerCase()]||'png',buf=readFileSync(p);return {src:`data:image/${type};base64,${buf.toString('base64')}`,width:pngSize(buf)?.width};};
const transcript=readFileSync(file,'utf8');
if(v.png){
 if(process.platform!=='darwin'||!['before','after'].includes(v.side)||!transcript.trim()||/^!\[.*\]\(/m.test(transcript))
  throw Error('--png requires a plain terminal transcript on macOS. Capture actual product screenshots separately.');
 // A new worker builds the SDK module cache on its first card.
 process.stdout.write(execFileSync('/usr/bin/swift',['-module-cache-path',resolve(tmpdir(),'milo-card-cache'),fileURLToPath(new URL('./testing-card.swift',import.meta.url))],
  {input:JSON.stringify({...v,transcript}),timeout:240000,maxBuffer:10*1024*1024}));
}else process.stdout.write(testingCard({...v,transcript,image}));
