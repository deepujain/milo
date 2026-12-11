// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

// The Record button's menu: film this page with its narration, or the overview of the whole product. Like the T menu
// it lives on <body>, outside #app, so re-renders never close it; it wears the T menu's look.
import {nextFocus} from './style-menu.js';

export const RECORD_CHOICES=[
 ['page','This page','Narrates the page you are on'],
 ['overview','Whole product','A tour of every page, then back here']
];
export function recordMenuMarkup(icons={}){
 return RECORD_CHOICES.map(([id,name,hint],i)=>`<button type="button" class="sm-item rm-item" role="menuitem" data-choice="${id}" tabindex="-1" style="--sm-i:${i}">${icons[id]||''}<span class="sm-name">${name}<small>${hint}</small></span></button>`).join('');
}

export function createRecordMenu({doc=document,win=window,icons={},onPick,reducedMotion=()=>false,button=()=>doc.getElementById('page-record')}){
 const menu=doc.createElement('div');
 menu.id='record-menu';menu.className='style-menu record-menu';menu.hidden=true;
 menu.setAttribute('role','menu');menu.setAttribute('aria-label','Record');
 menu.innerHTML=recordMenuMarkup(icons);
 doc.body.append(menu);
 const items=()=>[...menu.querySelectorAll('[role="menuitem"]')];
 const isOpen=()=>!menu.hidden;
 const expanded=()=>button()?.setAttribute('aria-expanded',String(isOpen()));
 function place(){
  const b=button();if(!b||!isOpen())return;
  const r=b.getBoundingClientRect(),w=menu.offsetWidth||232;
  const left=Math.max(8,Math.min(r.right-w,win.innerWidth-w-8));
  menu.style.left=`${left}px`;menu.style.top=`${Math.round(r.bottom+8)}px`;
  menu.style.setProperty('--sm-origin',`${Math.round(r.left+r.width/2-left)}px`);
 }
 function open(at=0){
  if(isOpen())return;
  menu.hidden=false;expanded();place();
  menu.classList.remove('is-in');
  if(!reducedMotion()){void menu.offsetWidth;menu.classList.add('is-in');}
  items()[at]?.focus();
 }
 function close(focus=true){
  if(!isOpen())return;
  menu.hidden=true;menu.classList.remove('is-in');expanded();
  if(focus)button()?.focus({preventScroll:true});
 }
 const toggle=()=>isOpen()?close():open();
 menu.addEventListener('keydown',e=>{
  const list=items(),i=list.indexOf(doc.activeElement),to=nextFocus(e.key,i<0?0:i,list.length);
  if(to!==null){e.preventDefault();list[to].focus();}
  else if(e.key==='Escape'){e.preventDefault();close();}
  else if(e.key==='Tab')close(false);
 });
 // Enter and Space reach here as a click on the focused item.
 menu.addEventListener('click',e=>{const it=e.target.closest('[role="menuitem"]');if(!it)return;close(false);onPick(it.dataset.choice);});
 doc.addEventListener('keydown',e=>{
  if(!e.target.closest?.('#page-record'))return;
  if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();open(e.key==='ArrowUp'?RECORD_CHOICES.length-1:0);}
  else if(e.key==='Escape'&&isOpen()){e.preventDefault();close();}
 });
 doc.addEventListener('pointerdown',e=>{if(isOpen()&&!menu.contains(e.target)&&!e.target.closest?.('#page-record'))close(false);},true);
 win.addEventListener('resize',place);
 win.addEventListener('scroll',place,{passive:true});
 return {isOpen,open,close,toggle,mounted:place};
}
