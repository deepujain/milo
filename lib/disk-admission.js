// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import fs from 'node:fs/promises';
import {dirname,resolve} from 'node:path';
import {inProject} from '../public/project-lines.js';

const GiB=2**30;
// Below the floor nothing new starts and the sweep runs; below the stop line heavy steps in flight are stopped too.
// A smaller machine, like a cloud box with a 20 GB disk, sets its own lines in GB; a bad value keeps the default.
export const diskLine=(value,fallback)=>{const n=Number(value);return value!==undefined&&value!==''&&Number.isFinite(n)&&n>0?n*GiB:fallback;};
export const DISK_RESERVE_BYTES=diskLine(process.env.WARPSPEED_DISK_FLOOR_GB,50*GiB),DISK_STOP_BYTES=Math.min(diskLine(process.env.WARPSPEED_DISK_STOP_GB,20*GiB),DISK_RESERVE_BYTES);
const size=n=>`${(n/GiB).toFixed(1)} GiB`;

// The host routes TMPDIR/TMP/TEMP to the project only for one external scope.
// An override or a mixed project run retains conservative internal temp space.
export function diskRequest(state,spec={},data={},root=''){
 if(spec.selfImprove||spec.selfApply)return {...spec,scope:[{repo:'warpspeed/engine'}],prs:[],paths:[root],volume:'internal',workPaths:[],tempOnWorkVolume:false};
 const scope=spec.scope||[],settings=state.settings||{};
 const external=settings.externalStorage?.id&&settings.externalStorage?.root&&scope.length&&scope.every(p=>settings.projectStorage?.[p.repo?.toLowerCase()]?.location==='external');
 return {...spec,
  prs:spec.prs?.length?spec.prs:!spec.readOnly&&!spec.issueTask?(state.prs||[]).filter(pr=>pr.state==='OPEN'&&scope.some(p=>inProject(pr,p,state.projects||[],state.prs||[]))):[],
  volume:external?settings.externalStorage.id:'internal',workPaths:external?[settings.externalStorage.root]:[],tempOnWorkVolume:Boolean(external&&scope.length===1&&!spec.readOnly&&!data.workspace),
  paths:[data.workspace,...scope.map(p=>settings.workspaces?.[p.repo?.toLowerCase()])].filter(Boolean)};
}

export function setDiskHold(pr,entry,error=null){
 if(!error){delete entry.diskHold;if(pr.executionHold?.kind==='disk')delete pr.executionHold;return;}
 entry.diskHold=error.message;entry.state='held';entry.reason=error.message;entry.owner='warpspeed';
 pr.executionHold={kind:'disk',head:pr.headRefOid,owner:'warpspeed',reason:error.message};
}

// bavail excludes filesystem-reserved blocks. Every write destination must have room, including the data/log volume.
export async function availableDisk(paths,{statfs=path=>fs.statfs(path)}={}){
 let free=Infinity;
 for(const target of new Set(paths.map(p=>resolve(p)))){
  let path=target,info;
  for(;;){try{info=await statfs(path);break;}catch(e){const parent=dirname(path);if(e.code!=='ENOENT'||parent===path)throw e;path=parent;}}
  const bytes=Number(info.bavail)*Number(info.bsize);
  if(!Number.isFinite(bytes)||bytes<0)throw new Error('Invalid available disk space.');
  free=Math.min(free,bytes);
 }
 if(!Number.isFinite(free))throw new Error('No storage volume to check.');
 return free;
}

// Work uses what it needs: nothing is reserved per job. A start is refused only when a
// drive it writes to is already below the system reserve.
export function createDiskAdmission({probe=availableDisk,paths=()=>[],onChange=()=>{},onShort=()=>{}}={}){
 const claims=new Map(),waiting=new Map(),spaces=new Map();let status=null;
 const job=spec=>({command:spec.command||'read',volume:spec.volume||'internal',projects:(spec.scope||[]).map(p=>p.id||p.repo),prs:(spec.prs||[]).map(p=>({repo:p.repo,number:p.number}))});
 const key=spec=>JSON.stringify(job(spec));
 const short=(volume,free)=>(spaces.get('internal')??free)<DISK_RESERVE_BYTES||(spaces.get(volume)??free)<DISK_RESERVE_BYTES;
 const publish=(free,error=false)=>{
  if(!error)for(const [k,w] of waiting)if(!short(w.volume,free))waiting.delete(k);
  const blocked=error||free<DISK_RESERVE_BYTES;
  status={at:new Date().toISOString(),freeBytes:free,reservedBytes:0,reserveBytes:DISK_RESERVE_BYTES,waitingBytes:0,blocked,
   deferred:[...waiting.values()],reservations:[...claims].map(([id,c])=>({id,...c})),
   message:!blocked?'':error?'Disk space could not be checked. New work waits until storage can be checked.':
    `Internal drive: ${size(free)} free, below the ${size(DISK_RESERVE_BYTES)} floor. Warp Speed starts nothing new and runs its cleanup sweep; if that cannot restore the floor, free up space.`};
  onChange(status);if(blocked&&!error)onShort(free);return status;
 };
 const read=async(spec={},id)=>{
  let free,localFree;const volume=spec.volume||'internal';
  try{localFree=await probe(paths());free=spec.workPaths?.length?await probe([...spec.workPaths,...(spec.paths||[])]):await probe([...paths(),...(spec.paths||[])]);spaces.set('internal',localFree);spaces.set(volume,free);}catch{
   const hold=publish(null,true);throw Object.assign(new Error(hold.message),{busy:true,diskHold:true,status:507});
  }
  const k=key(spec),drive=volume!=='internal'&&localFree<DISK_RESERVE_BYTES?'internal':free<DISK_RESERVE_BYTES?(volume==='internal'?'internal':'external'):'';
  if(drive){
   waiting.set(k,job(spec));publish(localFree);onShort(drive==='internal'?localFree:free);
   throw Object.assign(new Error(`Disk space: the ${drive} drive has ${size(drive==='internal'?localFree:free)} free, below the ${size(DISK_RESERVE_BYTES)} floor. Warp Speed runs its cleanup sweep and starts this when space is back.`),{busy:true,diskHold:true,status:507});
  }
  waiting.delete(k);
  if(id)claims.set(id,job(spec));
  publish(localFree);return 0;
 };
 return {get status(){return status;},check:spec=>read(spec),reserve:(id,spec)=>read(spec,id),
  release(id){claims.delete(id);if(status)publish(status.freeBytes,status.freeBytes===null);},
  async refresh(){try{const free=await probe(paths());spaces.set('internal',free);return publish(free);}catch{return publish(null,true);}}};
}
