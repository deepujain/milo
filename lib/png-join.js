// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import {deflateSync,inflateSync} from 'node:zlib';

const SIGNATURE=Buffer.from([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a]);
const CHANNELS={0:1,2:3,3:1,4:2,6:4};

// 8-bit, non-interlaced PNGs only (what a headless browser screenshot writes); anything else returns null.
export function decodePng(buf){
 if(!Buffer.isBuffer(buf)||buf.length<33||!buf.subarray(0,8).equals(SIGNATURE))return null;
 let width=0,height=0,depth=0,type=0,interlace=0,palette=null,alpha=null;const idat=[];
 for(let at=8;at+8<=buf.length;){
  const len=buf.readUInt32BE(at),name=buf.toString('latin1',at+4,at+8),body=buf.subarray(at+8,at+8+len);at+=12+len;
  if(name==='IHDR'){width=body.readUInt32BE(0);height=body.readUInt32BE(4);depth=body[8];type=body[9];interlace=body[12];}
  else if(name==='PLTE')palette=body;
  else if(name==='tRNS')alpha=body;
  else if(name==='IDAT')idat.push(body);
  else if(name==='IEND')break;
 }
 const ch=CHANNELS[type];
 if(!width||!height||depth!==8||interlace||!ch||(type===3&&!palette))return null;
 let raw;try{raw=inflateSync(Buffer.concat(idat));}catch{return null;}
 const stride=width*ch;if(raw.length<(stride+1)*height)return null;
 const px=Buffer.alloc(stride*height),out=Buffer.alloc(width*height*4);
 for(let y=0;y<height;y++){
  const f=raw[y*(stride+1)],src=y*(stride+1)+1,row=y*stride,up=row-stride;
  for(let x=0;x<stride;x++){
   const a=x>=ch?px[row+x-ch]:0,b=y?px[up+x]:0,c=y&&x>=ch?px[up+x-ch]:0;let p=raw[src+x];
   if(f===1)p+=a;else if(f===2)p+=b;else if(f===3)p+=(a+b)>>1;
   else if(f===4){const q=a+b-c,pa=Math.abs(q-a),pb=Math.abs(q-b),pc=Math.abs(q-c);p+=pa<=pb&&pa<=pc?a:pb<=pc?b:c;}
   px[row+x]=p&255;
  }
 }
 for(let i=0,o=0;i<width*height;i++,o+=4){
  const s=i*ch;
  if(type===6){out[o]=px[s];out[o+1]=px[s+1];out[o+2]=px[s+2];out[o+3]=px[s+3];}
  else if(type===2){out[o]=px[s];out[o+1]=px[s+1];out[o+2]=px[s+2];out[o+3]=255;}
  else if(type===0){out[o]=out[o+1]=out[o+2]=px[s];out[o+3]=255;}
  else if(type===4){out[o]=out[o+1]=out[o+2]=px[s];out[o+3]=px[s+1];}
  else{const k=px[s];out[o]=palette[k*3]??0;out[o+1]=palette[k*3+1]??0;out[o+2]=palette[k*3+2]??0;out[o+3]=alpha?.[k]??255;}
 }
 return {width,height,data:out};
}

const CRC=new Int32Array(256).map((_,n)=>{let c=n;for(let k=0;k<8;k++)c=c&1?0xedb88320^(c>>>1):c>>>1;return c;});
function chunk(name,body){
 const head=Buffer.alloc(8);head.writeUInt32BE(body.length,0);head.write(name,4,'latin1');
 let c=-1;for(const b of [head.subarray(4),body])for(const x of b)c=CRC[(c^x)&255]^(c>>>8);
 const tail=Buffer.alloc(4);tail.writeInt32BE(~c,0);
 return Buffer.concat([head,body,tail]);
}
export function encodePng({width,height,data}){
 const ihdr=Buffer.alloc(13);ihdr.writeUInt32BE(width,0);ihdr.writeUInt32BE(height,4);ihdr[8]=8;ihdr[9]=6;
 const stride=width*4,raw=Buffer.alloc((stride+1)*height);
 for(let y=0;y<height;y++)data.copy(raw,y*(stride+1)+1,y*stride,(y+1)*stride);
 return Buffer.concat([SIGNATURE,chunk('IHDR',ihdr),chunk('IDAT',deflateSync(raw)),chunk('IEND',Buffer.alloc(0))]);
}

/* One picture from before and after pairs: each pair is a row, before on the left and after on the right, on a white
   page, so the test evidence goes on GitHub as a single upload. Returns null when a picture cannot be read. */
export function joinSides(pairs,{gap=32,pad=24}={}){
 const rows=pairs.map(p=>p.map(b=>b&&decodePng(b)));
 if(!rows.length||rows.some(r=>r.some(i=>!i)))return null;
 const left=Math.max(...rows.map(r=>r[0].width)),right=Math.max(...rows.map(r=>r[1].width));
 const width=pad*2+left+gap+right,heights=rows.map(r=>Math.max(r[0].height,r[1].height));
 const height=pad*2+heights.reduce((a,b)=>a+b,0)+gap*(rows.length-1);
 const data=Buffer.alloc(width*height*4,255);
 const put=(img,x0,y0)=>{for(let y=0;y<img.height;y++)img.data.copy(data,((y0+y)*width+x0)*4,y*img.width*4,(y+1)*img.width*4);};
 let y=pad;
 rows.forEach((r,i)=>{put(r[0],pad,y);put(r[1],pad+left+gap,y);y+=heights[i]+gap;});
 return encodePng({width,height,data});
}
