// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

/* Squarified treemap: boxes whose areas match their values inside a w by h frame, kept close to square so small
   ones stay readable. Returns {x,y,w,h,item} in the frame's units. */
export function treemap(items,w,h){
 const total=items.reduce((n,i)=>n+i.value,0);if(!total||!w||!h)return [];
 const scale=w*h/total,queue=items.filter(i=>i.value>0).sort((a,b)=>b.value-a.value).map(item=>({item,area:item.value*scale}));
 const out=[];let x=0,y=0,W=w,H=h;
 const worst=(row,side)=>{const s=row.reduce((n,r)=>n+r.area,0),max=Math.max(...row.map(r=>r.area)),min=Math.min(...row.map(r=>r.area));return Math.max(side*side*max/(s*s),s*s/(side*side*min));};
 while(queue.length){
  const side=Math.min(W,H),row=[queue.shift()];
  while(queue.length&&worst([...row,queue[0]],side)<=worst(row,side))row.push(queue.shift());
  const s=row.reduce((n,r)=>n+r.area,0);
  if(W>=H){const cw=s/H;let cy=y;for(const r of row){const ch=r.area/cw;out.push({x,y:cy,w:cw,h:ch,item:r.item});cy+=ch;}x+=cw;W-=cw;}
  else{const ch=s/W;let cx=x;for(const r of row){const rw=r.area/ch;out.push({x:cx,y,w:rw,h:ch,item:r.item});cx+=rw;}y+=ch;H-=ch;}
 }
 return out;
}
