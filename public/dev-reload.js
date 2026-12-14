// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

// Live reload for `npm run dev`. The server only emits dev-hello and dev-reload events in dev mode,
// so outside dev mode these listeners never fire.
const KEY='warpspeed-dev-scroll';

const RESUMES_KEY='warpspeed-pending-resumes';
const reloadHold=error=>error?.data?.reloading===true||/^Warp Speed is waiting for active runs to finish before reloading\./.test(error?.message||'');

// Only an explicit Resume goes here. Keep its identity across a page/server reload,
// including a lost response after the server has already accepted the request.
export function createResumeQueue({storage,send,checkReload,ready=()=>true,onStarted=()=>{},onQueued=()=>{},onError=()=>{},onChange=()=>{},makeId=()=>crypto.randomUUID(),schedule=setTimeout,cancel=clearTimeout,delayMs=10000}){
 const pending=new Map();let timer=null,flushing=false;
 const valid=r=>r?.command==='launch'&&r.resumeConversation===true&&['target','resumeRunId','resumeRequestId'].every(k=>typeof r[k]==='string'&&r[k].length>0);
 const request=r=>({command:'launch',target:r.target,resumeRunId:r.resumeRunId,resumeConversation:true,resumeRequestId:r.resumeRequestId});
 try{for(const saved of JSON.parse(storage?.getItem(RESUMES_KEY)||'[]'))if(valid(saved))pending.set(saved.resumeRunId,{request:request(saved),waiting:true,announced:true});}catch{}
 const save=()=>{try{if(pending.size)storage?.setItem(RESUMES_KEY,JSON.stringify([...pending.values()].map(e=>e.request)));else storage?.removeItem(RESUMES_KEY);}catch{}};
 function later(delay=delayMs){if(timer!==null||!pending.size)return;timer=schedule(()=>{timer=null;void flush();},delay);}
 function queued(entry,reason='reload'){entry.waiting=reason==='reload';if(!entry.announced){entry.announced=true;onQueued(entry.request,reason);}onChange();}
 async function flush(){
  if(flushing||!pending.size)return;
  if(!ready()){later();return;}
  flushing=true;
  try{
   for(const [id,entry] of pending){
    if(entry.waiting){try{if(await checkReload())continue;}catch{continue;}}
    let run;
    try{run=await send(entry.request);if(typeof run?.id!=='string'||!run.id)throw new TypeError('The Resume response was interrupted.');}
    catch(error){
     if(error?.data?.workerCapacity){queued(entry,'capacity');continue;}
     // A transport failure can hide a successful POST. Retry with the same key.
     if(reloadHold(error)||error instanceof TypeError&&!error.status){queued(entry);continue;}
     pending.delete(id);save();onChange();onError(error,entry.request);continue;
    }
    pending.delete(id);save();onChange();
    await onStarted(run,entry.request);
   }
  }finally{flushing=false;later();}
 }
 return {
  has:id=>pending.has(id),
  enqueue({target,resumeRunId}){
   if(!pending.has(resumeRunId)){
    const entry={request:request({target,resumeRunId,resumeRequestId:makeId()}),waiting:false};
    pending.set(resumeRunId,entry);save();onChange();
   }
   return flush();
  },
  wake(){if(timer!==null){cancel(timer);timer=null;}later(0);},
 };
}

function reload(){
 try{sessionStorage.setItem(KEY,JSON.stringify({url:location.href,y:window.scrollY}));}catch{}
 location.reload();
}
function swapStyles(files){
 const links=[...document.querySelectorAll('link[rel="stylesheet"]')];
 const targets=files.map(f=>links.find(l=>new URL(l.href).pathname==='/'+f));
 if(!targets.length||targets.some(l=>!l))return false;
 for(const link of targets){const u=new URL(link.href);u.searchParams.set('v',Date.now());link.href=u.pathname+u.search;}
 return true;
}
function restoreScroll(){
 let saved;
 try{saved=JSON.parse(sessionStorage.getItem(KEY)||'null');sessionStorage.removeItem(KEY);}catch{return;}
 if(!saved||saved.url!==location.href||!(saved.y>0))return;
 // The app renders after its first state fetch, so retry until the page is tall enough.
 const until=Date.now()+3000;
 const step=()=>{window.scrollTo(0,saved.y);if(Math.abs(window.scrollY-saved.y)>2&&Date.now()<until)requestAnimationFrame(step);};
 requestAnimationFrame(step);
}
// Returns a handler for dev-hello and dev-reload SSE events. A new boot id means the server restarted.
export function devReload(){
 restoreScroll();
 let boot='';
 return e=>{
  let data={};try{data=JSON.parse(e.data);}catch{}
  if(e.type==='dev-hello'){
   if(boot&&data.boot&&boot!==data.boot)return reload();
   boot=data.boot||boot;return;
  }
  if(e.type==='dev-reload'){if(data.css&&swapStyles(data.files||[]))return;reload();}
 };
}
