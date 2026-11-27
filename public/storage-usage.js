// Apply completed deletions to the same measurements in the server and both interfaces.
export function forgetStorage(disk,removed){
 if(!disk?.projects)return disk;
 const items=removed.map(r=>typeof r==='string'?{path:r}:r),gone=new Set(items.map(r=>r.path));
 return {...disk,projects:disk.projects.map(p=>{
  const out=(p.trees||[]).filter(t=>gone.has(t.path)),row={...p,trees:(p.trees||[]).filter(t=>!gone.has(t.path))};
  for(const t of out){const g=t.kind==='open'||t.kind==='busy'?'active':'older';row[g]=Math.max(0,row[g]-t.bytes);row[`${g}Trees`]=Math.max(0,row[`${g}Trees`]-1);row.cache=Math.max(0,row.cache-(t.cache||0));}
  for(const r of items.filter(r=>r.repo?.toLowerCase()===p.repo.toLowerCase())){
   if(r.kind==='checkout'){row.checkout=0;if(!row.trees.length)row.cache=0;}
   if(r.kind==='cache'){row.checkout=Math.max(0,row.checkout-r.bytes);row.cache=Math.max(0,row.cache-r.bytes);}
  }
  return row;
 })};
}
