// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import {existsSync,readdirSync,readFileSync,writeFileSync,renameSync,rmdirSync,rmSync,statSync,lstatSync} from 'node:fs';
import {join} from 'node:path';
import {BRAND,touches} from './brand.js';

/* An install from before a rename kept its state in a folder under an earlier name (brand.json's "former") and wrote
   that name into its records. Once, at startup, the folder becomes the current one, every git link to a checkout or
   worktree inside it is rewritten to the new path, and saved records read with the current name. */
const TEXT=/\.(?:json|jsonl|log|md|txt)$/;
const TEXT_MAX=200*1024*1024;
const esc=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');

// The Kokoro text-to-speech model is a separate project and keeps its own name and file names.
const VOICE='(?!-v\\d+\\.\\d+\\.onnx|[-_]onnx| TTS| model|\\()';
const renames=(BRAND.former||[]).map(f=>{
 const to=new Map([[`${f.upper} GOAL`,`${BRAND.upper} GOAL`],[f.name,BRAND.name],[f.pascal,BRAND.pascal],[f.upper,BRAND.upper],[f.env,BRAND.env],[f.slug,BRAND.slug]]);
 const keys=[...to.keys()].sort((a,b)=>b.length-a.length).map(esc).join('|');
 // A one-word former name touching a letter, digit or underscore ("theKokoroApp", "KOKORO_STAGE") is code and takes
 // the unspaced form, as npm run rebrand writes it; standing alone it is prose and takes the spaced name.
 const word=f.name===f.title;
 // A name inside a path ("/Volumes/Drive/Milo/x", "/repo/.warpspeed") names a folder that keeps its name on disk.
 return {re:new RegExp(`(?<![/\\\\]\\.?)(${keys})${VOICE}`,'g'),pick:(m,glued)=>word&&m===f.name?(glued?BRAND.pascal:BRAND.name):word&&m===f.upper?(glued?BRAND.env:BRAND.upper):to.get(m)};
});
export function currentText(text,{from,to}={}){
 let s=String(text??'');
 if(from&&to)s=s.split(from).join(to);
 for(const r of renames)s=s.replace(r.re,(m,hit,at,all)=>r.pick(hit,touches(all,at,hit.length)));
 return s;
}

const isDir=p=>{try{return lstatSync(p).isDirectory();}catch{return false;}};
const has=p=>{try{lstatSync(p);return true;}catch{return false;}};
// Folders merge child by child; a name both hold keeps the old install's copy and the other is renamed beside it.
function mergeInto(src,dest){
 for(const name of readdirSync(src)){
  const a=join(src,name),b=join(dest,name);
  if(!existsSync(b))renameSync(a,b);
  else if(isDir(a)&&isDir(b))mergeInto(a,b);
  else{let n=1;while(existsSync(`${b}-${n}`))n++;renameSync(a,`${b}-${n}`);}
 }
 rmdirSync(src);
}
// Every .git file (a linked worktree) and .git folder (a checkout) under dir, without walking into dependency folders.
function gitEntries(dir,depth=0,out=[]){
 if(depth>7)return out;
 let entries;try{entries=readdirSync(dir,{withFileTypes:true});}catch{return out;}
 for(const e of entries){
  const p=join(dir,e.name);
  if(e.name==='.git')out.push({path:p,file:e.isFile()});
  else if(e.isDirectory()&&!['node_modules','.venv','venv'].includes(e.name))gitEntries(p,depth+1,out);
 }
 return out;
}
function rewrite(file,from,to){
 try{const s=readFileSync(file,'utf8');if(!s.includes(from))return false;writeFileSync(file,s.split(from).join(to));return true;}catch{return false;}
}
/* git links both ways: a worktree's .git file names its checkout's .git/worktrees/<name>, whose gitdir file names the
   worktree back. Either end may have moved, so both ends are rewritten. */
export function relinkGit(dir,from,to){
 let n=0;
 for(const e of gitEntries(dir)){
  if(e.file){
   if(rewrite(e.path,from,to))n++;
   const back=/^gitdir:\s*(.+)$/m.exec(readFileSync(e.path,'utf8'))?.[1]?.trim();
   if(back&&rewrite(join(back,'gitdir'),from,to))n++;
  }else{
   // A clone made with --reference reads its objects through the checkout named here.
   if(rewrite(join(e.path,'objects','info','alternates'),from,to))n++;
   let names=[];try{names=readdirSync(join(e.path,'worktrees'));}catch{}
   for(const name of names){
    const link=join(e.path,'worktrees',name,'gitdir');
    if(rewrite(link,from,to))n++;
    const tree=(()=>{try{return readFileSync(link,'utf8').trim();}catch{return '';}})();
    if(tree&&rewrite(tree,from,to))n++;
   }
  }
 }
 return n;
}
// Saved records outside any git repository: state, logs, archives, progress and receipts.
function rewriteRecords(dir,opts,depth=0){
 let n=0,entries;try{entries=readdirSync(dir,{withFileTypes:true});}catch{return 0;}
 if(depth>0&&entries.some(e=>e.name==='.git'))return 0;
 for(const e of entries){
  const p=join(dir,e.name);
  if(e.isDirectory()){if(!['node_modules','voice','cat-voice'].includes(e.name)&&depth<6)n+=rewriteRecords(p,opts,depth+1);continue;}
  if(!e.isFile()||!TEXT.test(e.name)||(depth===0&&e.name==='state.json'))continue;
  try{if(statSync(p).size>TEXT_MAX)continue;const s=readFileSync(p,'utf8'),t=currentText(s,opts);if(t!==s){writeFileSync(`${p}.tmp`,t);renameSync(`${p}.tmp`,p);n++;}}catch{}
 }
 return n;
}

/* Links from checkouts outside the folder are reached through the worktrees inside it, and the other way round.
   Every step is safe to repeat, so a restart part way through (the dev server restarts on edits) picks up where it
   stopped: the marker file stays until the last step, and saved state that still has the old folder's path resumes it.
   Agents still mention the old name in their output, so the name alone in saved state is not a reason to resume. */
export function migrateOldInstall(root,{log=()=>{}}={}){
 let moved=false;
 for(const f of BRAND.former||[])if(f.slug!==BRAND.slug&&migrateFrom(root,f.slug,log))moved=true;
 return moved;
}
function migrateFrom(root,OLD,log){
 const before=join(root,`.${OLD}`),now=join(root,`.${BRAND.slug}`),marker=join(now,'.renaming'),state=join(now,'state.json');
 const fresh=existsSync(join(before,'state.json'))&&!existsSync(state);
 // Kokoro's own folder inside the old install held the voice model of the same name.
 const renamed=n=>n===OLD&&OLD==='kokoro'?'voice':currentText(n);
 const oldNames=()=>{try{return readdirSync(now).filter(n=>renamed(n)!==n&&!has(join(now,renamed(n))));}catch{return [];}};
 // The marker names the folder being moved, so an interrupted move resumes as that move and not another former name's.
 const marked=(()=>{try{return (readFileSync(marker,'utf8').trim()||'kokoro')===OLD;}catch{return false;}})();
 const resume=!fresh&&(marked||oldNames().length>0||(()=>{try{return readFileSync(state,'utf8').includes(before);}catch{return false;}})());
 if(!fresh&&!resume)return false;
 log(`${fresh?'Moving':'Finishing the move of'} ${BRAND.name}'s data from ${before} to ${now}…`);
 if(fresh){if(existsSync(now))mergeInto(now,before);renameSync(before,now);}
 writeFileSync(marker,OLD);
 for(const name of oldNames())renameSync(join(now,name),join(now,renamed(name)));
 const links=relinkGit(now,before,now);
 const opts={from:before,to:now},s=readFileSync(state,'utf8');writeFileSync(`${state}.tmp`,currentText(s,opts));renameSync(`${state}.tmp`,state);
 const records=rewriteRecords(now,opts);
 rmSync(marker,{force:true});
 log(`${BRAND.name}'s data now lives in ${now}: ${links} git links and ${records+1} records updated.`);
 return true;
}
