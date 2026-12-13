// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

// Factory style's live assembly line: a sleek conveyor belt along the bottom edge carrying PR crates through
// Build -> CI -> Test -> Ready -> Merge stamps, plus an industrial robotic cart SVG for PR Journey.
// Mounted on <body> outside #app so frequent app re-renders never reset the belt; removed immediately on leaving Factory.

export const FACTORY_ICON='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 20V9l6 4V9l6 4V4h6v16H2z"/><path d="M17 10h.01M17 14h.01M11 16h.01M6 16h.01"/></svg>';

// Robotic PR assembly cart on wheels for the PR Journey conveyor track.
export const CART_SVG='<svg viewBox="0 0 56 38" aria-hidden="true" focusable="false"><g class="fc-crate"><rect x="12" y="5" width="32" height="17" rx="3" class="fc-box"/><path d="M12 11h32" class="fc-strap"/><rect x="23" y="8" width="10" height="6" rx="1.2" class="fc-tag"/><path d="M26 11h4" class="fc-tag-line"/></g><rect x="6" y="21" width="44" height="6" rx="2" class="fc-chassis"/><rect x="8" y="23" width="6" height="2" rx="1" class="fc-led"/><circle cx="15" cy="30.5" r="5" class="fc-wheel"/><circle cx="15" cy="30.5" r="1.8" class="fc-hub"/><circle cx="41" cy="30.5" r="5" class="fc-wheel"/><circle cx="41" cy="30.5" r="1.8" class="fc-hub"/></svg>';

const CRATES=[
 {code:'PR',tone:'amber'},
 {code:'CI',tone:'cyan'},
 {code:'FIX',tone:'amber'},
 {code:'TEST',tone:'purple'},
 {code:'RFR',tone:'green'},
 {code:'PR',tone:'amber'},
 {code:'CI',tone:'cyan'},
 {code:'OK',tone:'green'}
];

const GEAR_SVG='<svg class="fc-roller-gear" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7zm9.4 2.4-1.8-.3a7.6 7.6 0 0 0-.7-1.7l1.1-1.5a.8.8 0 0 0-.1-1l-1.3-1.3a.8.8 0 0 0-1-.1l-1.5 1.1a7.6 7.6 0 0 0-1.7-.7l-.3-1.8a.8.8 0 0 0-.8-.6h-1.8a.8.8 0 0 0-.8.6l-.3 1.8a7.6 7.6 0 0 0-1.7.7L6.4 5a.8.8 0 0 0-1 .1L4.1 6.4a.8.8 0 0 0-.1 1l1.1 1.5a7.6 7.6 0 0 0-.7 1.7l-1.8.3a.8.8 0 0 0-.6.8v1.8a.8.8 0 0 0 .6.8l1.8.3c.2.6.4 1.2.7 1.7L4 17.8a.8.8 0 0 0 .1 1l1.3 1.3a.8.8 0 0 0 1 .1l1.5-1.1c.5.3 1.1.5 1.7.7l.3 1.8a.8.8 0 0 0 .8.6h1.8a.8.8 0 0 0 .8-.6l.3-1.8c.6-.2 1.2-.4 1.7-.7l1.5 1.1a.8.8 0 0 0 1-.1l1.3-1.3a.8.8 0 0 0 .1-1l-1.1-1.5c.3-.5.5-1.1.7-1.7l1.8-.3a.8.8 0 0 0 .6-.8v-1.8a.8.8 0 0 0-.6-.8z"/></svg>';

function beltMarkup(){
 const items=[...CRATES,...CRATES].map((c,i)=>
  `<span class="fc-item is-${c.tone}" style="--fc-i:${i}"><i class="fc-item-led"></i><b>${c.code}</b></span>`
 ).join('');
 return `<span class="fc-roller is-left">${GEAR_SVG}</span><div class="fc-track"><div class="fc-tread"></div><div class="fc-belt">${items}</div></div><span class="fc-gantry" aria-hidden="true"><i class="fc-arm"></i><i class="fc-spark"></i></span><span class="fc-roller is-right">${GEAR_SVG}</span>`;
}

export function startFactory({doc=document,reducedMotion=()=>false}={}){
 const bar=doc.createElement('div');
 bar.className='ws-conveyor';
 bar.setAttribute('aria-hidden','true');
 bar.innerHTML=beltMarkup();
 const syncMotion=()=>bar.classList.toggle('is-still',Boolean(doc.hidden||reducedMotion()));
 syncMotion();
 doc.body.append(bar);
 const onVis=()=>syncMotion();
 doc.addEventListener('visibilitychange',onVis);
 return {
  stop(){
   doc.removeEventListener('visibilitychange',onVis);
   bar.remove();
  }
 };
}
