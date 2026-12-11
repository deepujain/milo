#!/usr/bin/env node
// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

/* Renames the product everywhere from one edit. Change "name" and "slug" in brand.json, then run npm run rebrand.
   Every tracked file has each spelling of the name it last applied ("applied") replaced in one pass, so a new name
   that contains the old one is not replaced twice; strings listed under "keep" stay. The GitHub repository is renamed
   separately (gh repo rename), and the macOS bundle id follows the name, so macOS asks for the app's permissions
   again after a rename. Paths are renamed with git mv. The old name joins "former", which the data folder, environment variables
   and browser settings are carried over from. npm run rebrand -- --check only reports what it would change. */
import {readFileSync,writeFileSync,mkdirSync,readdirSync,rmdirSync,statSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {dirname,join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {forms,readBrand,brandScript,touches} from '../lib/brand.js';

const SPELLINGS=['upper','name','sentence','lower','pascal','camel','env','title','kebab','snake','slug'];
const esc=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
const MAX=5*1024*1024;

/* A one-word name spells several forms the same way ("Kokoro" is its name and its PascalCase), and a two-word
   name spells them apart. Lower case, or touching a letter, digit or underscore, is code, a path or a variable, so it
   takes the unspaced form ("WarpSpeedMac", "WARPSPEED_DIR", ".warpspeed"); anything else is prose ("Warp Speed").
   The letter of an escape before it ("\nKokoro GOAL", /\bKokoro/) does not make it code. */
const COMPACT=['slug','env','pascal','camel','title','kebab','snake'];
export function renamer(from,to,keep=[]){
 const kinds=new Map();
 for(const k of SPELLINGS)if(from[k])kinds.set(from[k],[...(kinds.get(from[k])||[]),k]);
 const pairs=new Map([...kinds].map(([s,ks])=>[s,{prose:to[ks[0]],code:to[COMPACT.find(k=>ks.includes(k))||ks[0]],lower:s===s.toLowerCase()}]));
 const find=new RegExp([...pairs.keys()].sort((a,b)=>b.length-a.length).map(esc).join('|'),'g');
 const held=new RegExp(keep.map(esc).join('|')||'(?!)','g');
 return text=>{
  const kept=[];
  const s=String(text).replace(held,m=>`\u0000${kept.push(m)-1}\u0000`).replace(find,(m,at,all)=>{const p=pairs.get(m);return p.lower||touches(all,at,m.length)?p.code:p.prose;});
  return s.replace(/\u0000(\d+)\u0000/g,(_,i)=>kept[i]);
 };
}

const tracked=root=>execFileSync('git',['ls-files','-z'],{cwd:root,encoding:'utf8',maxBuffer:64*1024*1024}).split('\0').filter(Boolean);
const textFile=p=>{try{if(statSync(p).size>MAX)return null;const b=readFileSync(p);return b.subarray(0,8000).includes(0)?null:b.toString('utf8');}catch{return null;}};
function pruneEmpty(dir,stop){
 while(dir.startsWith(stop)&&dir!==stop){try{if(readdirSync(dir).length)return;rmdirSync(dir);}catch{return;}dir=dirname(dir);}
}

export function rebrand(root,{check=false,log=()=>{}}={}){
 const file=join(root,'brand.json'),raw=JSON.parse(readFileSync(file,'utf8')),brand=readBrand(file);
 const applied=raw.applied||{name:raw.name,slug:raw.slug},from=forms(applied.name,applied.slug),to=forms(raw.name,raw.slug);
 const same=from.name===to.name&&from.slug===to.slug,rename=renamer(from,to,brand.keep);
 const out={files:[],paths:[],script:false,from:from.name,to:to.name};
 if(!same)for(const rel of tracked(root)){
  if(rel==='brand.json'||rel==='public/brand.js')continue;
  const p=join(root,rel),s=textFile(p);
  if(s!=null){const t=rename(s);if(t!==s){out.files.push(rel);if(!check)writeFileSync(p,t);}}
  const next=rename(rel);
  if(next!==rel){out.paths.push([rel,next]);if(!check){mkdirSync(dirname(join(root,next)),{recursive:true});execFileSync('git',['mv',rel,next],{cwd:root});pruneEmpty(dirname(p),root);}}
 }
 const nextBrand=same?raw:{...raw,applied:{name:to.name,slug:to.slug},former:[...(raw.former||[]).filter(f=>f.slug!==from.slug&&f.slug!==to.slug),{name:from.name,slug:from.slug}]};
 const script=join(root,'public','brand.js'),want=brandScript(readBrandFrom(nextBrand));
 out.script=(()=>{try{return readFileSync(script,'utf8')!==want;}catch{return true;}})();
 if(!check){
  if(!same)writeFileSync(file,JSON.stringify(nextBrand,null,2)+'\n');
  if(out.script){mkdirSync(dirname(script),{recursive:true});writeFileSync(script,want);}
 }
 out.pending=out.files.length+out.paths.length+(out.script?1:0);
 log(same&&!out.script?`Every file already reads ${to.name}.`:`${check?'Would change':'Changed'} ${out.files.length} files and ${out.paths.length} paths from ${from.name} to ${to.name}${out.script?', and public/brand.js':''}.`);
 return out;
}
const readBrandFrom=raw=>({...raw,...forms(raw.name,raw.slug),former:(raw.former||[]).map(f=>forms(f.name,f.slug))});

if(resolve(process.argv[1]||'')===fileURLToPath(import.meta.url)){
 const root=resolve(dirname(fileURLToPath(import.meta.url)),'..'),check=process.argv.includes('--check');
 const r=rebrand(root,{check,log:console.log});
 for(const [a,b] of r.paths)console.log(`  ${a} -> ${b}`);
 if(check&&r.pending)process.exitCode=1;
}
