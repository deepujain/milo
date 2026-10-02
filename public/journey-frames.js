// Worker for journey-record.js: crops each captured tab frame into the output under the title bar, off the main
// thread, so the recording keeps the capture's own cadence while the page is busy. The page sends the crop.
// Frames are dropped until the page says the file has begun, so nothing from before then is queued into it.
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
  for(;;){
    const {value:frame,done}=await reader.read();if(done)break;
    if(!crop||!live){frame.close();continue;}
    ctx.fillStyle=bg;ctx.fillRect(0,BAR,W,H-BAR);
    ctx.drawImage(frame,crop.x,crop.y,crop.w,crop.h,0,BAR,W,H-BAR);
    if(bar)ctx.drawImage(bar,0,0);
    const out=new VideoFrame(canvas,{timestamp:frame.timestamp});frame.close();
    try{await writer.write(out);}catch{out.close();break;}
  }
  try{await writer.close();}catch{}
};
