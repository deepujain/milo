// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {deflateSync} from 'node:zlib';
import {decodePng,encodePng,joinSides} from '../lib/png-join.js';
import {combinedName,combinedTesting,testingPairs} from '../lib/testing.js';

const solid=(width,height,rgba)=>{const data=Buffer.alloc(width*height*4);for(let i=0;i<width*height;i++)data.set(rgba,i*4);return encodePng({width,height,data});};
const at=(img,x,y)=>[...img.data.subarray((y*img.width+x)*4,(y*img.width+x)*4+4)];

test('a PNG round-trips through encode and decode',()=>{
 const img=decodePng(solid(3,2,[10,20,30,255]));
 assert.deepEqual([img.width,img.height],[3,2]);
 assert.deepEqual(at(img,2,1),[10,20,30,255]);
});

test('an RGB PNG with Sub and Paeth filters decodes to the same pixels',()=>{
 const ihdr=Buffer.alloc(13);ihdr.writeUInt32BE(2,0);ihdr.writeUInt32BE(2,4);ihdr[8]=8;ihdr[9]=2;
 // Row 0 Sub filter: (5,6,7),(5,6,7) is stored as (5,6,7),(0,0,0); row 1 Paeth over identical pixels stores zeros.
 const raw=Buffer.from([1,5,6,7,0,0,0,4,0,0,0,0,0,0]);
 const png=Buffer.concat([solid(1,1,[0,0,0,0]).subarray(0,8),chunk('IHDR',ihdr),chunk('IDAT',deflateSync(raw)),chunk('IEND',Buffer.alloc(0))]);
 const img=decodePng(png);
 for(const [x,y] of [[0,0],[1,0],[0,1],[1,1]])assert.deepEqual(at(img,x,y),[5,6,7,255]);
});

test('pairs join side by side, before on the left and after on the right, one row per scenario',()=>{
 const red=solid(4,3,[255,0,0,255]),green=solid(5,2,[0,255,0,255]);
 const img=decodePng(joinSides([[red,green],[red,green]],{gap:2,pad:1}));
 assert.deepEqual([img.width,img.height],[1+4+2+5+1,1+3+2+3+1]);
 assert.deepEqual(at(img,1,1),[255,0,0,255]);
 assert.deepEqual(at(img,7,1),[0,255,0,255]);
 assert.deepEqual(at(img,7,3),[255,255,255,255],'the shorter side leaves page white below it');
 assert.deepEqual(at(img,1,6),[255,0,0,255],'the second scenario starts below the first');
 assert.equal(joinSides([[red,Buffer.from('not a png')]]),null);
});

test('testing pictures pair by scenario, and the joined picture is never one of its own inputs',()=>{
 assert.deepEqual(testingPairs(['41-after.png','41-before.png','problem.md','41-before-after.png']),[['41-before.png','41-after.png']]);
 assert.deepEqual(testingPairs(['7-before-2.png','7-after-2.png','7-before.png','7-after.png','7-before-3.png']),[['7-before-2.png','7-after-2.png'],['7-before.png','7-after.png']]);
 assert.equal(combinedName(41),'41-before-after.png');
});

test('the saved before and after pictures join into one PNG',async()=>{
 const dir=await mkdtemp(join(process.cwd(),'.ws-tmp-png-'));
 try{
  await writeFile(join(dir,'9-before.png'),solid(2,2,[255,0,0,255]));await writeFile(join(dir,'9-after.png'),solid(2,2,[0,0,255,255]));
  const img=decodePng(await combinedTesting(dir));
  assert.ok(img.width>4&&img.height>=2);
  assert.equal(await combinedTesting(join(dir,'missing')),null);
 }finally{await rm(dir,{recursive:true,force:true});}
});

function chunk(name,body){
 const crc=(()=>{let c=-1;for(const x of Buffer.concat([Buffer.from(name,'latin1'),body])){c^=x;for(let k=0;k<8;k++)c=c&1?0xedb88320^(c>>>1):c>>>1;}return ~c;})();
 const head=Buffer.alloc(8);head.writeUInt32BE(body.length,0);head.write(name,4,'latin1');
 const tail=Buffer.alloc(4);tail.writeInt32BE(crc,0);
 return Buffer.concat([head,body,tail]);
}
