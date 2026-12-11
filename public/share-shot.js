// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

/* A picture of the whole page, top bar to footer, without a library: the page is cloned into an SVG foreignObject with
   its styles, fonts and images inlined as data URLs, drawn onto a canvas and saved as a PNG. */
const XHTML='http://www.w3.org/1999/xhtml';

const toDataURL=blob=>new Promise((ok,fail)=>{const r=new FileReader();r.onload=()=>ok(r.result);r.onerror=fail;r.readAsDataURL(blob);});
async function inline(url){
  const abs=new URL(url,location.href);
  const res=await fetch(abs.origin===location.origin?abs.href:`/api/share/image?url=${encodeURIComponent(abs.href)}`);
  if(!res.ok)throw new Error(`Could not load ${abs.href}`);
  return toDataURL(await res.blob());
}

// The clone lives in a div, so rules written for html, :root or body are moved onto stand-ins.
const scope=sel=>sel.replace(/(^|[\s,>+~(])(?:html|:root)(?=$|[\s.\[:#>+~,)])/g,'$1.shot-root').replace(/(^|[\s,>+~(])body(?=$|[\s.\[:#>+~,)])/g,'$1.shot-body');
async function cssText(rules,fonts){
  let out='';
  for(const rule of rules){
    if(rule instanceof CSSStyleRule)out+=`${scope(rule.selectorText)}{${rule.style.cssText}}`;
    else if(rule instanceof CSSMediaRule)out+=`@media ${rule.conditionText}{${await cssText(rule.cssRules,fonts)}}`;
    else if(rule instanceof CSSSupportsRule)out+=`@supports ${rule.conditionText}{${await cssText(rule.cssRules,fonts)}}`;
    else if(rule instanceof CSSFontFaceRule){
      let text=rule.cssText;
      for(const [,u] of text.matchAll(/url\(["']?([^"')]+)["']?\)/g)){if(!fonts.has(u))fonts.set(u,await inline(u).catch(()=>u));text=text.replace(u,fonts.get(u));}
      out+=text;
    }
    else out+=rule.cssText;
  }
  return out;
}

// A clone starts unscrolled, so a scrolled box shifts its content back by hand and its sticky children with it.
function keepScroll(body,marked){
  for(const [i,box] of marked.entries()){
    const twin=body.querySelector(`[data-shot-scroll="${i}"]`);if(!twin)continue;
    const x=box.scrollLeft,y=box.scrollTop;twin.style.overflow='hidden';
    for(const child of twin.children)child.style.transform=`translate(${-x}px,${-y}px)`;
    twin.querySelectorAll('*').forEach(el=>{const pin=el.dataset.shotSticky;if(pin)el.style.transform=`translate(${pin.includes('x')?x:0}px,${pin.includes('y')?y:0}px)`;});
  }
}

export async function pageSVG({hide='[data-shot-hide]',clip}={}){
  // Measured before any wait: a live page can replace the element while fonts and styles load.
  const box=clip?.getBoundingClientRect(),at=box&&{left:box.left+scrollX,top:box.top+scrollY,width:box.width,height:box.height};
  await document.fonts?.ready;
  const marked=[...(clip?[clip,...clip.querySelectorAll('*')]:[])].filter(el=>el.scrollLeft||el.scrollTop);
  marked.forEach((el,i)=>{el.dataset.shotScroll=i;el.querySelectorAll('*').forEach(c=>{const s=getComputedStyle(c);if(s.position==='sticky')c.dataset.shotSticky=`${s.left!=='auto'?'x':''}${s.top!=='auto'?'y':''}`;});});
  try{return await draw({hide,clip:at,marked});}
  finally{document.querySelectorAll('[data-shot-scroll],[data-shot-sticky]').forEach(el=>{delete el.dataset.shotScroll;delete el.dataset.shotSticky;});}
}

async function draw({hide,clip,marked}){
  const fonts=new Map();let css='';
  for(const sheet of document.styleSheets){try{css+=await cssText(sheet.cssRules,fonts);}catch{}}
  css+='.shot-root *,.shot-root *::before,.shot-root *::after{animation:none!important;transition:none!important}';
  const width=document.documentElement.clientWidth,height=Math.max(document.documentElement.scrollHeight,document.body.scrollHeight);
  const root=document.createElement('div');root.className='shot-root';
  for(const a of document.documentElement.attributes)if(a.name.startsWith('data-'))root.setAttribute(a.name,a.value);
  const body=document.createElement('div');body.className=`shot-body ${document.body.className}`;body.style.cssText=`width:${width}px;min-height:${height}px;margin:0`;
  const originals=[...document.body.querySelectorAll('img')];
  for(const child of document.body.children){if(child.matches('script,dialog,template'))continue;body.appendChild(child.cloneNode(true));}
  body.querySelectorAll(`${hide},script,dialog`).forEach(el=>el.remove());
  keepScroll(body,marked);
  const pairs=[...body.querySelectorAll('img')];
  await Promise.all(pairs.map(async img=>{const src=originals.find(o=>o.getAttribute('src')===img.getAttribute('src'))?.currentSrc||img.src;try{img.src=await inline(src);}catch{img.removeAttribute('src');}img.removeAttribute('srcset');img.removeAttribute('loading');}));
  document.querySelectorAll('input,textarea,select').forEach(el=>{const twin=el.id&&body.querySelector(`#${CSS.escape(el.id)}`);if(!twin)return;if(el.tagName==='SELECT')twin.querySelectorAll('option').forEach(o=>o.toggleAttribute('selected',o.value===el.value));else if(el.type==='checkbox'||el.type==='radio')twin.toggleAttribute('checked',el.checked);else twin.setAttribute('value',el.value);});
  const style=document.createElement('style');style.textContent=css;
  root.append(style,body);root.style.cssText=`width:${width}px;height:${height}px;overflow:hidden`;
  const xhtml=new XMLSerializer().serializeToString(root).replace(/^<div (?![^>]*\bxmlns=)/,`<div xmlns="${XHTML}" `);
  // The picture keeps the page's width, so its media queries match the page; the element is cut out when it is drawn.
  const crop=clip?{x:Math.round(clip.left),y:Math.round(clip.top),width:Math.ceil(clip.width),height:Math.ceil(clip.height)}:{x:0,y:0,width,height};
  return {width,height,crop,svg:`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><foreignObject x="0" y="0" width="${width}" height="${height}">${xhtml}</foreignObject></svg>`};
}

// clip: an element on the page; the picture is just that element, as it looks now.
export async function capturePage({scale=2,hide,clip}={}){
  const {width,height,crop,svg}=await pageSVG({hide,clip});
  const img=new Image();img.decoding='sync';
  await new Promise((ok,fail)=>{img.onload=ok;img.onerror=()=>fail(new Error('The page picture could not be drawn.'));img.src=`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;});
  const canvas=document.createElement('canvas');canvas.width=Math.round(crop.width*scale);canvas.height=Math.round(crop.height*scale);
  const ctx=canvas.getContext('2d');ctx.fillStyle=getComputedStyle(document.body).backgroundColor||'#000';ctx.fillRect(0,0,canvas.width,canvas.height);
  ctx.scale(scale,scale);ctx.drawImage(img,crop.x,crop.y,crop.width,crop.height,0,0,crop.width,crop.height);
  return new Promise((ok,fail)=>canvas.toBlob(b=>b?ok(b):fail(new Error('The page picture could not be saved.')),'image/png'));
}
