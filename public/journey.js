// A single animation clock drives the card, connector, state and landing particles.
export function createJourney(canvas,frames,mode,{reduced=false,onStep=()=>{}}={}){
 const ctx=canvas.getContext('2d');let frame=0,start=performance.now(),paused=reduced,pausedAt=start,raf,disposed=false,lastStep=-1;
 const duration=2900,travel=950,hold=frames.length*duration;
 const labels=['Your agent','Review','Repair','Checks','Queue','main'];
 const icons=['›_','◎','⌁','✓','≡','✧'];
 const palette=()=>{const s=getComputedStyle(document.documentElement);return {bg:s.getPropertyValue('--surface').trim(),ink:s.getPropertyValue('--ink').trim(),muted:s.getPropertyValue('--muted').trim(),line:s.getPropertyValue('--line').trim(),accent:s.getPropertyValue('--accent').trim(),card:s.getPropertyValue('--surface-2').trim(),green:'#24b88a',red:'#ef7180'};};
 function box(x,y,w,h,r,fill,stroke){ctx.beginPath();ctx.roundRect(x,y,w,h,r);if(fill){ctx.fillStyle=fill;ctx.fill();}if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=1;ctx.stroke();}}
 function text(str,x,y,size,color,align='left',weight=400){ctx.font=`${weight} ${size}px Inter, system-ui, sans-serif`;ctx.fillStyle=color;ctx.textAlign=align;ctx.fillText(str,x,y);}
 function shorten(str,max){while(ctx.measureText(str).width>max&&str.length>4)str=str.slice(0,-2);return str;}
 function draw(now){if(disposed)return;const rect=canvas.getBoundingClientRect(),w=rect.width,h=rect.height,dpr=devicePixelRatio||1;if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)){canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);}ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);const p=palette(),mobile=w<600;const elapsed=Math.min((paused?pausedAt:now)-start,hold-1);frame=Math.max(0,Math.min(frames.length-1,Math.floor(elapsed/duration)));const local=elapsed-frame*duration;const current=frames[frame],previous=frames[Math.max(0,frame-1)];const u=reduced?1:Math.min(1,local/travel),ease=u*u*(3-2*u);const currentNode=current[0],from=previous[0],position=from+(currentNode-from)*ease;const landed=frame===frames.length-1&&local>travel;const failed=current[1].includes('failed');const tint=failed?p.red:currentNode===5?p.green:p.accent;
 if(frame!==lastStep){lastStep=frame;onStep(frame,current,frame===frames.length-1);}
 const xs=Array.from({length:6},(_,i)=>mobile?32:44+i*(w-88)/5),ys=Array.from({length:6},(_,i)=>mobile?100+i*65:214);
 const point=n=>({x:mobile?32:44+n*(w-88)/5,y:mobile?100+n*65:214});
 // One quiet base rail and a precise, continuously advancing signal.
 ctx.lineWidth=1.5;ctx.strokeStyle=p.line;ctx.beginPath();ctx.moveTo(xs[0],ys[0]);ctx.lineTo(xs[5],ys[5]);ctx.stroke();ctx.strokeStyle=tint;ctx.beginPath();ctx.moveTo(xs[0],ys[0]);const at=point(position);ctx.lineTo(at.x,at.y);ctx.stroke();
 if(!mobile){const returnTo=mode==='loop'?0:2;const a=point(1),b=point(returnTo);ctx.strokeStyle=(currentNode===1||currentNode===returnTo)&&frame>1?tint:p.line;ctx.globalAlpha=.7;ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.bezierCurveTo(a.x,142,b.x,142,b.x,b.y);ctx.stroke();ctx.globalAlpha=1;if(currentNode>=3){ctx.strokeStyle=p.green;ctx.beginPath();ctx.moveTo(xs[1],ys[1]);ctx.bezierCurveTo(xs[1]+80,115,xs[3]-80,115,xs[3],ys[3]);ctx.stroke();}}
 // Stations do not jump or change layout as state changes.
 for(let i=0;i<6;i++){const active=i===currentNode,off=mode==='loop'&&i===2;ctx.globalAlpha=off?.28:1;const x=xs[i],y=ys[i];if(active){ctx.shadowColor=tint;ctx.shadowBlur=reduced?0:14+4*Math.sin((paused?pausedAt:now)/500);}box(x-21,y-21,42,42,10,p.bg,active?tint:p.line);ctx.shadowBlur=0;text(icons[i],x,y+6,22,active?tint:p.muted,'center',500);text(labels[i],mobile?65:x,mobile?y+5:y+47,13,active?p.ink:p.muted,mobile?'left':'center',active?600:450);if(!mobile)text(off?'off':i===5&&landed?(mode==='chain'?'5 landed':'1 landed'):'',x,y+66,10,p.muted,'center');ctx.globalAlpha=1;}
 // Card carries the work, rather than merely highlighting the next station.
 const cw=mobile?Math.max(155,w-154):218,ch=94;const cx=mobile?142:Math.max(0,Math.min(w-cw,at.x-cw/2));const cy=mobile?Math.max(28,Math.min(h-ch-12,at.y-ch/2)):52-Math.sin(Math.PI*u)*(from>currentNode?18:5);
 if(mode==='chain')for(let layer=4;layer>0;layer--){if(currentNode===5&&layer<current[6])continue;box(cx+layer*3,cy-layer*4,cw,ch,9,p.card,p.line);}
 ctx.shadowColor='#00000016';ctx.shadowBlur=20;ctx.shadowOffsetY=5;box(cx,cy,cw,ch,9,p.card,p.line);ctx.shadowBlur=0;ctx.shadowOffsetY=0;ctx.fillStyle=tint;ctx.fillRect(cx,cy+12,2,ch-24);text(mode==='chain'?'#201–205':'#201',cx+13,cy+22,11,p.muted);text(current[1],cx+cw-12,cy+22,10,tint,'right');ctx.font='500 13px Inter, system-ui';text(shorten(mode==='chain'?'Streaming gateway':'Resilient streaming',cw-26),cx+13,cy+46,13,p.ink,'left',550);
 for(let i=0;i<Math.max(1,current[4]);i++)box(cx+13+i*9,cy+66,5,5,1,current[4]?p.red:p.green);text(current[5]?`+${current[5]} commits`:'New revision',cx+48,cy+72,10,p.muted);
 if(mode==='chain')for(let i=0;i<5;i++){ctx.beginPath();ctx.arc(cx+cw-49+i*8,cy+69,2.3,0,Math.PI*2);ctx.fillStyle=failed&&i===2?p.red:i<current[6]?p.green:p.line;ctx.fill();}
 if(!mobile){ctx.setLineDash([2,4]);ctx.strokeStyle=p.line;ctx.beginPath();ctx.moveTo(cx+cw/2,cy+ch+5);ctx.lineTo(at.x,ys[0]-26);ctx.stroke();ctx.setLineDash([]);}
 if(landed&&!reduced){const age=(local-travel)/1500;if(age<1)for(let i=0;i<40;i++){const angle=i*2.39996,speed=30+(i%7)*13;const x=xs[5]+Math.cos(angle)*speed*age,y=ys[5]+Math.sin(angle)*speed*age+70*age*age;ctx.globalAlpha=1-age;ctx.fillStyle=[p.green,p.accent,'#eabf6a'][i%3];ctx.fillRect(x,y,3,4);}ctx.globalAlpha=1;}
 raf=requestAnimationFrame(draw);
 }
 raf=requestAnimationFrame(draw);
 return {toggle(){const now=performance.now();if((paused?pausedAt:now)-start>=hold-duration){start=now;pausedAt=now;lastStep=-1;paused=false;}else if(paused){start+=now-pausedAt;paused=false;}else{pausedAt=now;paused=true;}return paused;},next(){const now=performance.now();const next=Math.min(frames.length-1,frame+1);start=now-next*duration-(reduced?travel:0);pausedAt=now;lastStep=-1;},get paused(){return paused;},destroy(){disposed=true;cancelAnimationFrame(raf);}};
}
