// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

/* One before or after picture of a real terminal run, as a page to screenshot. The transcript is plain text:
     ## A. Title           a scenario heading, lettered in the same order on both sides
     $ command             a command as typed
     $ # note              a note between commands
     [exit=1] [took 2s]    the result line of a command
     ![caption](page.png)  a screenshot of a page in the product, framed red before and green after
   Lines that hold a --good phrase are tinted green and lines that hold a --bad phrase red, so the line that changed
   stands out. Everything else is output. A page screenshot gets the same title, verdict and setup as a terminal run, so
   every picture reads the same way; image turns its path into what the page can load. */
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
export const CARD_WIDTH=1100;
// Page screenshots are taken at deviceScaleFactor 2, so one CSS pixel is two image pixels; shown at that size, their text
// matches the terminal text beside them instead of filling the card.
export const SHOT_SCALE=2;
export function testingCard({side='before',title='',setup='',verdict='',good=[],bad=[],transcript='',image=src=>src}){
 const tone=side==='after'?'good':'bad',has=(line,keys)=>keys.some(k=>k&&line.includes(k));
 const rows=String(transcript).split(/\r?\n/).map(line=>{
  const e=esc(line),shot=/^!\[(.*)\]\((.+)\)\s*$/.exec(line);
  if(shot){const i=image(shot[2]),{src,width}=typeof i==='string'?{src:i}:i||{};
   return `<figure class="shot ${tone}"><img src="${esc(src||'')}" alt="${esc(shot[1])}"${width>0?` style="width:${Math.round(width/SHOT_SCALE)}px"`:''}>${shot[1]?`<figcaption>${esc(shot[1])}</figcaption>`:''}</figure>`;}
  if(line.startsWith('## '))return `<div class="q">${esc(line.slice(3))}</div>`;
  if(line.startsWith('$ #'))return `<div class="note">${e.slice(2)}</div>`;
  if(line.startsWith('$ '))return `<div class="cmd">${e}</div>`;
  if(/^\[(exit=|took )/.test(line))return `<div class="meta">${e}</div>`;
  if(has(line,good))return `<div class="out good">${e}</div>`;
  if(has(line,bad))return `<div class="out bad">${e}</div>`;
  return line.trim()?`<div class="out">${e}</div>`:'';
 }).join('');
 return `<!doctype html><meta charset="utf-8"><style>
body{margin:0;background:#0d1117;color:#c9d1d9;font:15px/1.5 -apple-system,"Segoe UI",sans-serif;width:${CARD_WIDTH}px}
.h{display:flex;justify-content:space-between;align-items:flex-start;gap:16px;padding:18px 22px 6px}
.t{font-weight:700;font-size:18px;color:#f0f6fc}.s{color:#8b949e;font-size:13px;margin:2px 22px 14px}
.b{flex:none;border:1px solid;border-radius:14px;padding:3px 12px;font-size:13px}
.b.good{color:#3fb950;border-color:#2ea043;background:#0f2a17}.b.bad{color:#f85149;border-color:#da3633;background:#2d1215}
.body{border-top:1px solid #30363d;padding:10px 22px 20px;font:14px/1.55 ui-monospace,SFMono-Regular,Menlo,monospace}
.q{color:#d2a8ff;font-weight:700;margin-top:14px}.cmd{color:#7ee787}.note{color:#8b949e}
.meta{color:#8b949e;padding-left:12px}.out{padding-left:12px;white-space:pre-wrap;word-break:break-word}
.out.good{background:#12261b}.out.bad{background:#3a1d1d;color:#ffb4ab}
.shot{margin:8px 0 4px 12px;border:2px solid;border-radius:10px;overflow:hidden;font-family:-apple-system,"Segoe UI",sans-serif}
.shot{width:fit-content;max-width:calc(100% - 12px)}
.shot.good{border-color:#2ea043}.shot.bad{border-color:#da3633}.shot img{display:block;max-width:100%;height:auto}
.shot figcaption{padding:6px 12px;font-size:13px}.shot.good figcaption{background:#12261b;color:#7ee787}.shot.bad figcaption{background:#3a1d1d;color:#ffb4ab}
</style><div class="h"><div class="t">${esc(title)}</div>${verdict?`<div class="b ${tone}">${esc(verdict)}</div>`:''}</div>
${setup?`<div class="s">${esc(setup)}</div>`:''}<div class="body">${rows}</div>`;
}
