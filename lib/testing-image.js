// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import {createHash} from 'node:crypto';
import {constants} from 'node:fs';
import {mkdtemp,open,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {joinSides} from './png-join.js';

const slug=/^[a-z0-9][a-z0-9-]*\/[a-z0-9_.-]+$/i;
const branch='pr-evidence';
const digest=png=>createHash('sha256').update(png).digest('hex');

// Only the two screenshots produced during this test may leave the machine.
// Never walk the archive for extra files or follow links outside the run.
export async function reportPng(dir,number,run){
 const start=Date.parse(run.startedAt),end=Date.parse(run.finishedAt);
 const pair=await Promise.all(['before','after'].map(async side=>{
  const f=await open(join(dir,number+'-'+side+'.png'),constants.O_RDONLY|constants.O_NOFOLLOW);
  try{
   const s=await f.stat();
   if(!s.isFile()||s.nlink!==1||s.size>10*1024*1024||!(s.mtimeMs>=start-1&&s.mtimeMs<end+1))
    throw Error('The testing image does not belong to this run.');
   const b=await f.readFile();
   if(b.length<33||b.readUInt32BE(16)*b.readUInt32BE(20)>24000000)throw Error('Invalid testing image size.');
   return b;
  }finally{await f.close();}
 }));
 const png=joinSides([pair]);
 if(!png||png.length>10*1024*1024)throw Error('Cannot publish a valid comparison PNG under 10 MiB.');
 return png;
}

// The GitHub contents API creates a file atomically without a prior blob SHA.
// A lost response or racing publisher can only reuse the same immutable path.
export async function uploadTestingImage({pr,head,me,target,gh,allowed,render,download=fetch}){
 const repo=pr.repo;
 if(!slug.test(repo)||!slug.test(target)||target.split('/')[0].toLowerCase()!==me.toLowerCase()||
    !/^[a-f0-9]{40}$/i.test(head)||!Number.isSafeInteger(pr.number)||pr.url!=='https://github.com/'+repo+'/pull/'+pr.number)
  throw Error('Invalid testing image source or destination.');
 const get=async path=>JSON.parse(await gh(['api','--hostname','github.com',path]));
 const live=await get('repos/'+repo+'/pulls/'+pr.number);
 if(live.state!=='open'||live.draft!==Boolean(pr.isDraft)||live.head?.sha!==head||live.user?.login?.toLowerCase()!==me.toLowerCase()||
    live.base?.repo?.full_name?.toLowerCase()!==repo.toLowerCase()||!allowed())throw Error('Testing image publication paused or PR changed.');
 if(live.base.repo.visibility!=='public'||live.head.repo?.visibility!=='public')return null;
 const tracker=await get('repos/'+target);
 if(tracker.full_name!==target||tracker.visibility!=='public'||tracker.default_branch===branch||!tracker.permissions?.push)
  throw Error('Testing image destination unavailable.');
 const png=await render(),hash=digest(png);
 const path=repo+'/'+pr.number+'/'+head+'-'+hash+'.png';
 const api='repos/'+target+'/contents/'+path;
 const url='https://raw.githubusercontent.com/'+target+'/'+branch+'/'+path;
 const exists=async()=>{
  try{
   const file=await get(api+'?ref='+branch);
   const sha=createHash('sha1').update('blob '+png.length+'\0').update(png).digest('hex');
   if(file.type!=='file'||file.sha!==sha)throw Error('Unexpected file on the testing image branch.');
   return true;
  }catch(e){
   if(/HTTP 404/.test(e.stderr||e.message))return false;
   throw e;
  }
 };
 if(!await exists()){
  const dir=await mkdtemp(join(tmpdir(),'warp-image-'));
  try{
   const file=join(dir,'request.json');
   await writeFile(file,JSON.stringify({branch,message:'Add test image for '+repo+' #'+pr.number+' at '+head.slice(0,8),content:png.toString('base64')}),{mode:0o600});
   if(!allowed())throw Error('Testing image publication paused.');
   try{await gh(['api','--hostname','github.com','-X','PUT',api,'--input',file]);}
   catch(e){if(!await exists())throw e;}
  }finally{await rm(dir,{recursive:true,force:true});}
 }
 // A machine that cannot reach the raw host at all checks the hosted blob hash through the API instead.
 const served=await download(url,{redirect:'error',signal:AbortSignal.timeout(15000)}).then(async r=>r.ok&&png.equals(Buffer.from(await r.arrayBuffer())),
  e=>{if(e?.name==='TypeError')return null;throw e;});
 if(served===false||served===null&&!await exists())throw Error('Waiting for GitHub to serve the verified comparison image.');
 return url;
}
