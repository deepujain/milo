// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import {realpath} from 'node:fs/promises';

export const REQUIREMENT_TIMEOUT=15000;
const output=e=>String(e.stdout||'')+'\n'+String(e.stderr||e.message||'');
const noTests=text=>/(?:^|\n)\s*(?:No test files found|no tests ran|collected 0 items)/im.test(text);
const unavailable=e=>e.killed||e.code==='ENOENT'||e.code===127||e.signal||noTests(output(e))||/command not found|Cannot find module|ERR_MODULE_NOT_FOUND|Missing script:|Reached heap limit|out of memory|ModuleNotFoundError: No module named|No module named pytest|ERROR: file or directory not found:|no test target named|failed to (?:download|resolve|fetch)|could not resolve host|No matching distribution found/i.test(output(e));
export function requirementsFor(checks,item={}){
 const all=checks?.requirements||[],ids=item.requires??all.filter(r=>!r.optional).map(r=>r.id);
 return ids.map(id=>all.find(r=>r.id===id)||{id,name:id,invalid:`Unknown verification prerequisite: ${id}`});
}
export async function verifyRequirements({dir,requirements=[],exec,env={},cache=new Map()}){
 const results=[];
 for(const r of requirements){
  const key=JSON.stringify([dir,r.id,r.run]);
  if(!cache.has(key))cache.set(key,(async()=>{
   if(r.invalid||!r.run)return {id:r.id,name:r.name||r.id,state:'unavailable',reason:r.invalid||'Missing prerequisite command.'};
   try{await exec('sh',['-c',r.run],{cwd:dir,env:{...process.env,RUSTUP_AUTO_INSTALL:'0',...env},timeout:REQUIREMENT_TIMEOUT,maxBuffer:64*1024});return {id:r.id,name:r.name,state:'passed'};}
   catch(e){return {id:r.id,name:r.name,state:'unavailable',reason:r.hint||`The ${r.name||r.id} prerequisite is unavailable.`,output:output(e).trim().slice(-2000)};}
  })());
  results.push(await cache.get(key));
 }
 return {results,unavailable:results.filter(r=>r.state!=='passed')};
}

// The same declared recipe runs on both revisions. Missing tools and failed
// setup never count as the bug reproducing, and two passing runs prove no fix.
export async function runComparison({before,after,plan,exec,env={},timeout=15*60000,provenance=null}){
 if(!plan?.command)throw Error('Choose a declared verification recipe.');
 if(await realpath(before)===await realpath(after))throw Error('Before and after must be different physical checkouts.');
 const revision=async dir=>({head:(await exec('git',['-C',dir,'rev-parse','HEAD'],{timeout:15000})).stdout.trim(),dirty:Boolean((await exec('git',['-C',dir,'status','--porcelain','--untracked-files=normal'],{timeout:15000})).stdout.trim())});
 const side=async dir=>{
  const started=Date.now();let head='',dirty=true;
  try{
   ({head,dirty}=await revision(dir));
  }catch{}
  const prerequisites=await verifyRequirements({dir,requirements:plan.requirements,exec,env});
  if(prerequisites.unavailable.length)return {head,dirty,state:'unavailable',prerequisites:prerequisites.results,reason:prerequisites.unavailable.map(r=>r.reason).join(' ')};
  let result;
  try{const out=await exec('sh',['-c',plan.command],{cwd:dir,env:{...process.env,...env},timeout,maxBuffer:4*1024*1024}),text=String(out.stdout||'')+'\n'+String(out.stderr||'');result={state:noTests(text)?'unavailable':'passed',exitCode:0,output:text.slice(-12000)};}
  catch(e){result={state:unavailable(e)?'unavailable':'failed',exitCode:Number.isInteger(e.code)?e.code:null,output:output(e).slice(-12000)};}
  // A formatter, generated source or a concurrent branch change invalidates
  // commit proof even when the command itself exits successfully.
  const end=await revision(dir).catch(()=>({head:'',dirty:true}));
  return {head,dirty:dirty||end.dirty||end.head!==head,...result,durationMs:Date.now()-started};
 };
 const first=await side(before),second=await side(after);
 const outcome=[first,second].some(r=>r.state==='unavailable')?'unavailable':first.state==='failed'?(second.state==='passed'?'fixed':'both-fail'):(second.state==='passed'?'both-pass':'regressed');
 const exactHeads=[first,second].every(r=>/^[a-f\d]{40,64}$/i.test(r.head)&&!r.dirty)&&first.head!==second.head;
 return {version:1,recipe:{name:plan.name,command:plan.command,provenance},before:first,after:second,outcome,exactHeads,demonstrated:outcome==='fixed'&&exactHeads,at:new Date().toISOString()};
}
