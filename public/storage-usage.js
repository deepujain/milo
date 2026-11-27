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
