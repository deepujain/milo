// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

// Completed placements keep old checkout paths usable through symlinks. Their
// measured bytes belong to the destination drive, not to the path's spelling.
export const storageLocation=(project,placements={})=>placements[String(project.repo).toLowerCase()]?.location==='external'?'external':'internal';
export function storageTotals(disk,placements={}){
 return (disk?.projects||[]).reduce((totals,p)=>{
  const bytes=(p.checkout||0)+(p.active||0)+(p.older||0);
  totals[storageLocation(p,placements)]+=bytes;totals.total+=bytes;
  return totals;
 },{internal:0,external:0,total:0});
}

export function storageMoveStatus(move){
 if(!move||move.phase==='completed')return {label:'',detail:''};
 if(move.phase==='cancelled')return {label:'',detail:move.error?'Move stopped. '+String(move.error).split('\n')[0].slice(0,160):''};
 if(move.phase==='queued'&&!move.error)return {label:move.location==='external'?'Queued for external drive':'Queued for internal disk',detail:''};
 if(move.error){
  const error=String(move.error);
  const detail=/permission denied|operation not permitted|EACCES|EPERM/i.test(error)?'File permissions interrupted the move. Retrying automatically.':
   /no space|20 GiB reserve|destination needs room/i.test(error)?'Waiting for space on the destination drive.':
   /not mounted|disconnected|unavailable|different.*drive/i.test(error)?'Reconnect the external drive to continue.':'The move will retry automatically.';
  return {label:'Move paused',detail};
 }
 return {label:{copying:move.location==='internal'?'Moving to Mac':'Moving to drive',verifying:'Verifying move',prepared:'Verifying move',switched:'Verifying move',verified:move.location==='internal'?'Freeing external space':'Freeing internal space'}[move.phase]||'Moving',detail:''};
}

// Apply completed deletions to the same measurements in the server and both interfaces.
export function forgetStorage(disk,removed){
 if(!disk?.projects)return disk;
 const items=removed.map(r=>typeof r==='string'?{path:r}:r),gone=new Set(items.map(r=>r.path));
 return {...disk,projects:disk.projects.map(p=>{
  const out=(p.trees||[]).filter(t=>gone.has(t.path)),row={...p,trees:(p.trees||[]).filter(t=>!gone.has(t.path))};
  for(const t of out){const g=t.kind==='open'||t.kind==='busy'?'active':'older';row[g]=Math.max(0,row[g]-t.bytes);row[`${g}Trees`]=Math.max(0,row[`${g}Trees`]-1);row.cache=Math.max(0,row.cache-(t.cache||0));}
  for(const r of items.filter(r=>r.repo?.toLowerCase()===p.repo.toLowerCase())){
   if(r.kind==='checkout'){row.checkout=r.retainedBytes||0;row.cache=row.trees.reduce((n,t)=>n+(t.cache||0),0);}
   if(r.kind==='cache'){
    const tree=row.trees.find(t=>t.path===r.checkout);
    if(tree){const group=tree.kind==='open'||tree.kind==='busy'?'active':'older';row[group]=Math.max(0,row[group]-r.bytes);row.trees=row.trees.map(t=>t===tree?{...t,bytes:Math.max(0,t.bytes-r.bytes),cache:Math.max(0,(t.cache||0)-r.bytes)}:t);}
    else row.checkout=Math.max(0,row.checkout-r.bytes);
    row.cache=Math.max(0,row.cache-r.bytes);
   }
  }
  return row;
 })};
}
