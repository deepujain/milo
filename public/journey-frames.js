// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

// Worker for journey-record.js: crops each captured tab frame into the output under the title bar, off the main
// thread, so the recording keeps the capture's own cadence while the page is busy. The page sends the crop.
// Frames are dropped until the page says the file has begun, so nothing from before then is queued into it.
// While the encoder is still taking the previous frame the new one is skipped: waiting would stop reading the capture
// and freeze the video for seconds whenever the page gets busy.
let canvas=null,ctx=null,W=0,H=0,BAR=0,crop=null,bg='#0b0d12',bar=null,live=false;
onmessage=async({data})=>{
  if(data.live)live=true;
  if(data.crop)crop=data.crop;
  if(data.bg)bg=data.bg;
  if(data.bar){bar?.close?.();bar=data.bar;}
  if(!data.readable)return;
  ({W,H,BAR}=data);
  canvas=new OffscreenCanvas(W,H);ctx=canvas.getContext('2d',{alpha:false});ctx.imageSmoothingQuality='high';
  const reader=data.readable.getReader(),writer=data.writable.getWriter();
  let busy=false,closed=false;
  for(;;){
    const {value:frame,done}=await reader.read();if(done||closed){frame?.close();break;}
    if(!crop||!live||busy){frame.close();continue;}
    let out=null;
    try{
      ctx.fillStyle=bg;ctx.fillRect(0,BAR,W,H-BAR);
      // A tall card makes the crop wider than the tab; frames reject a source rect outside them, so draw only the part
      // that exists and leave the page background around it.
      const fw=frame.displayWidth,fh=frame.displayHeight,k=W/crop.w,kh=(H-BAR)/crop.h;
      const x0=Math.max(0,crop.x),y0=Math.max(0,crop.y),x1=Math.min(fw,crop.x+crop.w),y1=Math.min(fh,crop.y+crop.h);
      if(x1>x0&&y1>y0)ctx.drawImage(frame,x0,y0,x1-x0,y1-y0,(x0-crop.x)*k,BAR+(y0-crop.y)*kh,(x1-x0)*k,(y1-y0)*kh);
      if(bar)ctx.drawImage(bar,0,0);
      out=new VideoFrame(canvas,{timestamp:frame.timestamp});
    }catch{}
    frame.close();
    if(!out)continue;
    busy=true;
    writer.write(out).then(()=>{busy=false;},()=>{try{out.close();}catch{}closed=true;});
  }
  try{await writer.close();}catch{}
};
