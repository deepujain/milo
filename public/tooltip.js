// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

// Browser title tooltips ignore the page style, so every title moves to data-tip and one themed bubble shows it.
// The bubble is a manual popover so it also sits above an open modal dialog.
const DELAY=350,GAP=8;
const tip=document.createElement('div');
tip.className='ptip';tip.setAttribute('role','tooltip');
const popover='popover' in tip;
if(popover)tip.popover='manual';else tip.hidden=true;
let cur=null,timer=0;

function adopt(el){
 const t=el.getAttribute?.('title');
 if(t==null)return;
 el.removeAttribute('title');
 if(t){el.dataset.tip=t;if(el.dataset.tipLabel||!el.hasAttribute('aria-label')&&!el.textContent.trim()){el.setAttribute('aria-label',t);el.dataset.tipLabel='1';}}
 else{delete el.dataset.tip;if(el.dataset.tipLabel){el.removeAttribute('aria-label');delete el.dataset.tipLabel;}}
 if(el===cur){if(t){tip.textContent=t;place();}else hide();}
}

function place(){
 if(!cur?.isConnected)return hide();
 const r=cur.getBoundingClientRect(),w=tip.offsetWidth,h=tip.offsetHeight;
 const x=Math.max(GAP,Math.min(innerWidth-w-GAP,r.left+r.width/2-w/2));
 const below=r.bottom+GAP+h<=innerHeight-GAP||r.top-GAP-h<GAP;
 tip.style.transform=`translate(${Math.round(x)}px,${Math.round(below?r.bottom+GAP:r.top-GAP-h)}px)`;
 tip.dataset.side=below?'below':'above';
}

function show(el){
 cur=el;tip.textContent=el.dataset.tip;
 if(!tip.isConnected)document.body.append(tip);
 if(popover){if(tip.matches(':popover-open'))tip.hidePopover();tip.showPopover();}else tip.hidden=false;
 place();
}

function hide(){
 clearTimeout(timer);cur=null;
 if(popover){if(tip.matches(':popover-open'))tip.hidePopover();}else tip.hidden=true;
}

function hover(el){
 if(el===cur)return;
 clearTimeout(timer);
 if(!el)return hide();
 if(cur)show(el);else timer=setTimeout(()=>show(el),DELAY);
}

document.querySelectorAll('[title]').forEach(adopt);
new MutationObserver(list=>{
 for(const m of list){
  if(m.type==='attributes'){adopt(m.target);continue;}
  for(const n of m.addedNodes)if(n.nodeType===1){adopt(n);n.querySelectorAll('[title]').forEach(adopt);}
 }
 if(cur&&!cur.isConnected)hide();
}).observe(document.documentElement,{subtree:true,childList:true,attributes:true,attributeFilter:['title']});

document.addEventListener('pointerover',e=>hover(e.target.closest?.('[data-tip]')||null),true);
document.addEventListener('pointerout',e=>{if(!e.relatedTarget)hover(null);},true);
document.addEventListener('focusin',e=>{const el=e.target.closest?.('[data-tip]');if(el&&e.target.matches(':focus-visible'))show(el);},true);
document.addEventListener('focusout',()=>hover(null),true);
for(const ev of ['pointerdown','scroll','wheel'])addEventListener(ev,hide,{capture:true,passive:true});
addEventListener('keydown',e=>{if(e.key==='Escape')hide();},true);
addEventListener('resize',hide);
