// SPDX-License-Identifier: Apache-2.0
// Seed on the first snapshot. Historical backfills should not ring the phone.
export function mergeTracker(){
 let seen=null,latest=0;
 return rows=>{
  const key=row=>row.repo+'#'+row.number;
  const fresh=seen?rows.filter(row=>row.at>=latest&&!seen.has(key(row))):[];
  seen=new Set(rows.map(key));
  latest=Math.max(latest,...rows.map(row=>row.at));
  return fresh;
 };
}
