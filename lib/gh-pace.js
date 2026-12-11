// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

// GitHub's secondary limit trips on bursts of concurrent requests, and on writes sent back to back. Every gh call
// goes through one gate: at most `reads` at once (four made a project sync wait minutes behind background reads), and writes one at a time with a gap between them.
export function createGhPace({reads=8,writeGapMs=1000,now=Date.now,sleep=ms=>new Promise(r=>setTimeout(r,ms))}={}){
  let active=0,lastWrite=-Infinity,writing=Promise.resolve();const waiting=[];
  const acquire=()=>active<reads?(active++,Promise.resolve()):new Promise(r=>waiting.push(r));
  const release=()=>{const next=waiting.shift();if(next)next();else active--;};
  async function run(task,{write=false}={}){
    if(write){
      const turn=writing.then(async()=>{const wait=lastWrite+writeGapMs-now();if(wait>0)await sleep(wait);});
      let done;writing=turn.then(()=>new Promise(r=>{done=r;}));
      await turn;
      try{await acquire();try{return await task();}finally{release();}}
      finally{lastWrite=now();done();}
    }
    await acquire();
    try{return await task();}finally{release();}
  }
  return {run,stats:()=>({active,waiting:waiting.length})};
}

const READ_VERBS=new Set(['view','list','status','checks','diff','clone','watch','download']);
export function ghWrite(args=[]){
  const [group,verb]=args;
  if(group==='api'){
    const i=args.findIndex(a=>a==='-X'||a==='--method');
    if(i>=0)return String(args[i+1]||'').toUpperCase()!=='GET';
    return args.some(a=>a==='-f'||a==='-F'||a==='--field'||a==='--raw-field'||a==='--input')&&!args.includes('graphql')||args.includes('graphql')&&args.some(a=>/^query=\s*mutation\b/.test(a));
  }
  return ['pr','issue','repo','run','release','label','workflow'].includes(group)&&!READ_VERBS.has(verb);
}
