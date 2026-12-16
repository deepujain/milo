// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import {mkdirSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';

const FIELDS=['output','report','progress','diagnostics','agentReport','stageManifest','statusLog','direction'],INLINE=8192,CACHE_BYTES=16*1024*1024,OLD_RUN_MS=7*864e5;
const terminal=run=>!['running','queued'].includes(run.status);
// These reports contain the structured findings and outcomes used by the Self-improve controls.
const structuredReport=run=>['self-improve','self-apply'].includes(run.intent);
const preview=text=>typeof text==='string'&&text.length>600?text.slice(0,600)+'\n…':text;
const isOldRun=run=>Boolean(run?.startedAt&&Date.now()-Date.parse(run.startedAt)>OLD_RUN_MS);
const compactProgress=(list,run)=>{
 const p=progressPreviews(list);
 return Array.isArray(p)&&isOldRun(run)&&p.length>4?p.slice(-4):p;
};
const previewBody=(body,run)=>{
 const out={};
 if(body.output!==undefined)out.output=preview(body.output);
 if(body.report!==undefined)out.report=structuredReport(run)?body.report:preview(body.report);
 if(body.progress!==undefined)out.progress=compactProgress(body.progress,run);
 if(body.diagnostics!==undefined)out.diagnostics=preview(body.diagnostics);
 if(body.direction!==undefined)out.direction=preview(body.direction);
 return out;
};
// The page reads a finished command by its first line and exit code; the output stays in the run's file.
export function progressPreview(e){
 const text=String(e.text||''),line=text.split('\n',1)[0],command=e.kind==='command';
 if(/--stat\b|--name-only\b|--name-status\b/.test(line))return e;
 const facts=command?[...(text.match(/^HEAD is now at .*$/gm)||[]),...(text.match(/^Exit:.*$/gm)||[]).slice(-1)]:[];
 const cut=[line.slice(0,240),'…',...facts].join('\n');
 if(command?cut.length>=text.length:text.length<=300)return e;
 return {...e,text:command?cut:[line.slice(0,240),'…'].join('\n'),slim:e.slim||text.length,preview:true};
}
/* A finished run's preview keeps every stage, message and note but only its last few commands: a long Goal logs up to
   250, and six thousand finished runs held in memory and rewritten on every save slow the whole Mac. The run's view
   reads every command back from its file. */
export const PREVIEW_COMMANDS=10;
export function progressPreviews(list){
 if(!Array.isArray(list))return list;
 let drop=list.filter(e=>e?.kind==='command').length-PREVIEW_COMMANDS;
 return list.filter(e=>e?.kind!=='command'||drop--<=0).map(progressPreview);
}

/* Historical bodies stay in per-run files. The engine sees the original fields through lazy accessors; checkpoints
   and the page receive previews. Active runs stay inline, so an interrupted checkpoint never depends on an old body.
   A bounded cache avoids keeping every old report in memory after a sweep reads its history. */
export function createRunDetails(dir,{write}){
 const records=new WeakMap(),cache=new Map();let cachedBytes=0;
 const path=(run,version=run.detailsVersion)=>join(dir,`${String(run.id).replace(/[^\w-]/g,'')}${/^[a-f0-9]{64}$/.test(version||'')?'-'+version:''}.json`);
 function keep(key,body,bytes){
  const old=cache.get(key);if(old){cachedBytes-=old.bytes;cache.delete(key);}
  if(bytes>CACHE_BYTES)return;
  cache.set(key,{body,bytes});cachedBytes+=bytes;
  while(cachedBytes>CACHE_BYTES){const key=cache.keys().next().value;cachedBytes-=cache.get(key).bytes;cache.delete(key);}
 }
 function load(run,r){
  if(r.active)return r.active;
  const key=path(run),hit=cache.get(key);let body;
  if(hit){cache.delete(key);cache.set(key,hit);body=hit.body;}
  else{const text=readFileSync(key,'utf8');body=JSON.parse(text);keep(key,body,text.length);}
  Object.assign(body,r.changes);
  if(!terminal(run))r.active=body;
  return body;
 }
 function attach(run){
  if(!run.detailsFile||records.has(run))return;
  const migrated={};let needsMigrate=false;
  for(const k of ['agentReport','stageManifest','statusLog'])if(run[k]!==undefined){migrated[k]=run[k];needsMigrate=true;}
  // A preview includes the newline and ellipsis after its first 600
  // characters. Migrating it again would load every such archive at startup
  // and replace the original text with its own shortened preview.
  for(const k of ['diagnostics','direction']){
   const text=run[k];
   if(typeof text==='string'&&text.length>600&&preview(text)!==text){
    migrated[k]=text;needsMigrate=true;
   }
  }
  // Age only changes the inline preview. The full archived body stays unchanged.
  const previews=previewBody(run,run);
  const r={previews,changes:migrated,dirty:needsMigrate,active:null};records.set(run,r);
  for(const k of FIELDS)Object.defineProperty(run,k,{enumerable:true,configurable:true,
   get(){const body=load(run,r);if(k==='progress'&&body[k]){r.dirty=true;r.active=body;}return body[k];},set(value){r.changes[k]=value;r.dirty=true;if(r.active)r.active[k]=value;}});
  Object.defineProperty(run,'toJSON',{configurable:true,value(){
   const full=!terminal(run)||r.dirty||Boolean(r.active),out={};
   for(const k of Object.keys(run)){const v=FIELDS.includes(k)&&!full?r.previews[k]:run[k];if(v!==undefined)out[k]=v;}
   if(full)delete out.detailsFile;
   return out;
  }});
  if(structuredReport(run)&&(r.previews.report==null||String(r.previews.report).endsWith('…')))r.previews.report=load(run,r).report;
 }
 function settled(run){const r=records.get(run);return Boolean(r&&run.detailsVersion&&terminal(run)&&!r.dirty&&!r.active);}
 function settle(run){
  if(!run.id||!terminal(run)||settled(run))return;
  const record=records.get(run),source=record?load(run,record):run;
  const body=Object.fromEntries(FIELDS.filter(k=>source[k]!==undefined).map(k=>[k,source[k]])),text=JSON.stringify(body);
  if(!run.detailsFile&&text.length<INLINE)return;
  const version=createHash('sha256').update(text).digest('hex');
  try{if(version!==run.detailsVersion){mkdirSync(dir,{recursive:true,mode:0o700});write(path(run,version),text);}}
  catch(e){if(['ENOSPC','EDQUOT'].includes(e.code))return;throw e;}
  const previews=previewBody(body,run);
  run.detailsVersion=version;run.detailsProgressCount=body.progress?.length||0;
  if(!records.has(run)){for(const k of FIELDS)run[k]=previews[k];run.detailsFile=true;attach(run);}
  const r=records.get(run);r.previews=previews;r.previewText=JSON.stringify(previews);r.changes={};r.dirty=false;r.active=null;keep(path(run),body,text.length);
 }
 function stringify(run){
  const r=records.get(run);if(!r||!settled(run))return JSON.stringify(run);
  const meta={};for(const k of Object.keys(run))if(!FIELDS.includes(k))meta[k]=run[k];
  const text=JSON.stringify(meta);
  if(r.metaText===text&&r.jsonVersion===run.detailsVersion)return r.json;
  r.previewText??=JSON.stringify(r.previews);r.metaText=text;r.jsonVersion=run.detailsVersion;
  return r.json=r.previewText==='{}'?text:`${text.slice(0,-1)},${r.previewText.slice(1)}`;
 }
 const full=run=>Object.fromEntries(FIELDS.filter(k=>run[k]!==undefined).map(k=>[k,run[k]]));
 // History maintenance must not synchronously load every archived body or
 // mark an unchanged progress array dirty just to measure its length.
 async function longHistory(run,min){
  if(!settled(run))return run.progress?.length>=min?run.progress:null;
  if(run.detailsProgressCount<min)return null;
  const version=run.detailsVersion;
  const body=cache.get(path(run))?.body||JSON.parse(await readFile(path(run),'utf8'));
  if(run.detailsVersion!==version||!settled(run))return null;
  run.detailsProgressCount=body.progress?.length||0;
  return run.detailsProgressCount>=min?body.progress:null;
 }
 return {attach,settle,settled,full,stringify,longHistory};
}
