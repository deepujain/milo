// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

// The T button's page style menu: Normal, Aura, Crayon or Whiskers. The menu lives on <body>, outside #app, so the
// frequent app re-renders never close it or steal its focus; only the T button is re-rendered, and it reads isOpen().
import {CRAYON_ICON} from 'orbit/crayon';
import {FACTORY_ICON} from './factory.js';
// Halloween is out of season: its art stays, but it is not offered and a saved choice reads as Normal.
// Record is not a style: it is the button beside T, and films the page in whichever style is on.
export const STYLES=['normal','aura','crayon','game','factory'];
export const STYLE_NAMES={normal:'Normal',aura:'Aura',crayon:'Crayon',game:'Whiskers',factory:'Factory'};

const CHECK='<svg class="sm-check" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>';
const ICONS={
 normal:'<span class="sm-icon is-normal" aria-hidden="true">Aa</span>',
 halloween:'<span class="sm-icon is-halloween" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M12.2 6.6c-.3-1.6.2-3 1.8-3.8" fill="none" stroke="#4d7c0f" stroke-width="2.2" stroke-linecap="round"/><ellipse cx="7.6" cy="14.2" rx="5.2" ry="6.6" fill="#ea580c"/><ellipse cx="16.4" cy="14.2" rx="5.2" ry="6.6" fill="#ea580c"/><ellipse cx="12" cy="14.2" rx="4.8" ry="7.1" fill="#f97316"/><path d="M7.6 12.6 9.6 10l1.3 2.6zM13.1 12.6 14.4 10l2 2.6z" fill="#1c1917"/><path d="M7.8 15.6c1.1 1.8 2.5 2.6 4.2 2.6s3.1-.8 4.2-2.6l-1.5.5-.8 1-.9-1-1 1-1-1-.9 1-.8-1z" fill="#1c1917"/></svg></span>',
 aura:'<span class="sm-icon is-aura" aria-hidden="true"></span>',
 crayon:`<span class="sm-icon is-crayon" aria-hidden="true">${CRAYON_ICON}</span>`,
 game:'<span class="sm-icon is-game" aria-hidden="true">\u{1F43E}</span>',
 factory:`<span class="sm-icon is-factory" aria-hidden="true">${FACTORY_ICON}</span>`
};

export const normalizeStyle=value=>STYLES.includes(value)?value:'normal';
export const toggleLabel=style=>`Page style: ${STYLE_NAMES[normalizeStyle(style)]}. Choose a style`;
export function menuMarkup(current){
 const cur=normalizeStyle(current);
 return STYLES.map((s,i)=>`<button type="button" class="sm-item" role="menuitemradio" aria-checked="${s===cur}" data-choice="${s}" tabindex="-1" style="--sm-i:${i}">${ICONS[s]}<span class="sm-name">${STYLE_NAMES[s]}</span>${CHECK}</button>`).join('');
}
// The item a key moves focus to, or null when the key is not a menu navigation key. Focus wraps.
export function nextFocus(key,index,count){
 if(key==='ArrowDown')return (index+1+count)%count;
 if(key==='ArrowUp')return (index-1+count)%count;
 if(key==='Home')return 0;
 if(key==='End')return count-1;
 return null;
}
// Opening puts focus on the checked item, or on the last one when opened with ArrowUp.
export const openFocus=(current,at='current')=>at==='last'?STYLES.length-1:Math.max(0,STYLES.indexOf(normalizeStyle(current)));

export function createStyleMenu({doc=document,win=window,getStyle,setStyle,reducedMotion=()=>false,button=()=>doc.getElementById('style-toggle')}){
 const menu=doc.createElement('div');
 menu.id='style-menu';menu.className='style-menu';menu.hidden=true;
 menu.setAttribute('role','menu');menu.setAttribute('aria-label','Page style');
 doc.body.append(menu);
 const items=()=>[...menu.querySelectorAll('[role="menuitemradio"]')];
 const isOpen=()=>!menu.hidden;
 const expanded=()=>button()?.setAttribute('aria-expanded',String(isOpen()));
 function paint(){
  menu.innerHTML=menuMarkup(getStyle());
  const b=button();if(b)b.setAttribute('aria-label',toggleLabel(getStyle()));
 }
 function place(){
  const b=button();if(!b||!isOpen())return;
  const r=b.getBoundingClientRect(),w=menu.offsetWidth||208;
  const left=Math.max(8,Math.min(r.right-w,win.innerWidth-w-8));
  menu.style.left=`${left}px`;menu.style.top=`${Math.round(r.bottom+8)}px`;
  menu.style.setProperty('--sm-origin',`${Math.round(r.left+r.width/2-left)}px`);
 }
 function open(at='current'){
  if(isOpen())return;
  paint();menu.hidden=false;expanded();place();
  menu.classList.remove('is-in');
  if(!reducedMotion()){void menu.offsetWidth;menu.classList.add('is-in');}
  items()[openFocus(getStyle(),at)]?.focus();
 }
 function close(focus=true){
  if(!isOpen())return;
  menu.hidden=true;menu.classList.remove('is-in');expanded();
  if(focus)button()?.focus({preventScroll:true});
 }
 const toggle=()=>isOpen()?close():open();
 function choose(style){
  setStyle(normalizeStyle(style));
  close();
 }
 menu.addEventListener('keydown',e=>{
  const list=items(),i=list.indexOf(doc.activeElement),to=nextFocus(e.key,i<0?0:i,list.length);
  if(to!==null){e.preventDefault();list[to].focus();}
  else if(e.key==='Escape'){e.preventDefault();close();}
  else if(e.key==='Tab')close(false);
 });
 // Enter and Space reach here as a click on the focused item.
 menu.addEventListener('click',e=>{const it=e.target.closest('[role="menuitemradio"]');if(it)choose(it.dataset.choice);});
 doc.addEventListener('keydown',e=>{
  if(!e.target.closest?.('#style-toggle'))return;
  if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();open(e.key==='ArrowUp'?'last':'current');}
  else if(e.key==='Escape'&&isOpen()){e.preventDefault();close();}
 });
 doc.addEventListener('pointerdown',e=>{if(isOpen()&&!menu.contains(e.target)&&!e.target.closest?.('#style-toggle'))close(false);},true);
 win.addEventListener('resize',place);
 win.addEventListener('scroll',place,{passive:true});
 paint();
 return {isOpen,open,close,toggle,choose,paint,mounted:place};
}
