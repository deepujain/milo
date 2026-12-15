// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

// Crayon's places in Warp Speed. The page is a kid's drawing: paper and crayon in light, a chalkboard in dark. Bunting
// and two clouds hang under the top bar, chalk doodles sit in the bottom corners, a snail crawls along the bottom of the
// page, and every 14 to 26 s orbit's paper plane takes off from the brand, loops once and glides away. The drawings
// come from orbit/crayon; the plane and snail are skipped under reduced motion, in the other styles and while the tab
// is hidden. Both live on <body>, so app re-renders never restart them.
import {SNAIL_SVG,startCrayonPlane} from './orbit/src/crayon.js';

const FLAGS=['#e63946','#f4a261','#ffd60a','#52b788','#4895ef','#9d4edd'];
const CLOUD=`<svg viewBox="0 0 70 34" aria-hidden="true" focusable="false"><path d="M14 30.5c-6.4 0-10.5-3.4-10.5-8 0-4.4 3.6-7.6 8.4-7.6.6-6 5.6-10.4 11.8-10.4 4.8 0 8.8 2.6 10.8 6.6 1.6-1 3.4-1.6 5.6-1.6 5.6 0 10 4 10.6 9.2 6.4-.4 11.4 3.2 11.4 6.6 0 3.6-4.4 5.2-10.4 5.2z"/></svg>`;
// One 600px swag of string with twelve flags; the row repeats it across the page so the flags never stretch.
const sag=x=>3+5.5*Math.sin(Math.PI*(x%300)/300);
const SWAG=`<svg viewBox="0 0 600 34" aria-hidden="true" focusable="false"><path class="cr-string" d="M0 3Q150 14 300 3T600 3"/>${Array.from({length:12},(_,i)=>{const x=i*50+6;return `<path class="cr-flag" style="--i:${i%4}" d="M${x} ${sag(x).toFixed(1)}L${x+38} ${sag(x+38).toFixed(1)}L${x+19} ${(sag(x+19)+22+(i%3)*2).toFixed(1)}z" fill="${FLAGS[i%FLAGS.length]}"/>`;}).join('')}</svg>`;
// Under the top bar, like Halloween's spiders. Decorative only.
export const CRAYON_SKY=`<div class="cr-sky" aria-hidden="true"><div class="cr-bunting">${SWAG.repeat(4)}</div><span class="cr-cloud c1">${CLOUD}</span><span class="cr-cloud c2">${CLOUD}</span></div>`;
// Chalk (or crayon) doodles in the bottom corners of the page, behind everything. A rough filter wobbles the lines.
const ROUGH='<filter id="cr-rough"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" seed="4"/><feDisplacementMap in="SourceGraphic" scale="2.6"/></filter>';
const DOODLE_LEFT=`<svg class="cr-doodle left" viewBox="0 0 300 220" aria-hidden="true" focusable="false"><defs>${ROUGH}</defs><g filter="url(#cr-rough)">
<path class="d1" d="M40 190c0-14 12-22 22-16 9 6 4 20-6 18-8-2-6-12 0-12"/>
<path class="d3" d="M120 70l9 19 21 3-15 15 4 21-19-10-19 10 4-21-15-15 21-3z"/>
<path class="d5" d="M30 120h44v34H30zM74 120h44v34H74zM52 86h44v34H52zM52 52h44v34H52z"/>
<path class="d2" d="M190 196c-6-10 0-22 12-22 6 0 10 4 12 8 2-4 6-8 12-8 12 0 18 12 12 22-6 10-24 20-24 20s-18-10-24-20z"/>
<path class="d6" d="M200 40q12-16 24 0t24 0t24 0"/></g></svg>`;
const DOODLE_RIGHT=`<svg class="cr-doodle right" viewBox="0 0 300 220" aria-hidden="true" focusable="false"><g filter="url(#cr-rough)">
<path class="d1" d="M40 200a110 110 0 0 1 220 0"/><path class="d2" d="M56 200a94 94 0 0 1 188 0"/><path class="d3" d="M72 200a78 78 0 0 1 156 0"/><path class="d4" d="M88 200a62 62 0 0 1 124 0"/><path class="d5" d="M104 200a46 46 0 0 1 92 0"/>
<path class="d6" d="M250 60c-8-8-8-20 0-24 8-4 14 4 12 10 6-6 16-2 14 8-2 10-14 10-18 6 2 8-6 14-12 10s-4-12 4-10z"/><circle class="d3" cx="262" cy="50" r="4"/>
<path class="d4" d="M40 70l6 6M60 40l-2 8M30 40l8 4"/></g></svg>`;
export const CRAYON_DOODLES=`<div class="cr-doodles" aria-hidden="true">${DOODLE_LEFT}${DOODLE_RIGHT}</div>`;

export function startCrayon({doc=document,win=window,reducedMotion=()=>false,active=()=>false,brand=()=>doc.querySelector('.brand .brand-word')}={}){
 const snail=doc.createElement('i');snail.className='cr-snail';snail.setAttribute('aria-hidden','true');snail.innerHTML=SNAIL_SVG;
 const doodles=doc.createElement('div');doodles.innerHTML=CRAYON_DOODLES;
 doc.body.append(doodles.firstElementChild,snail);
 const plane=startCrayonPlane({doc,win,anchor:brand,active,reducedMotion});
 win.warpspeedCrayon={fly:()=>plane.fly(),flights:plane.flights};
 return win.warpspeedCrayon;
}
