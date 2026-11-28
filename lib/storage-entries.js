import {readdir} from 'node:fs/promises';
import {join} from 'node:path';

const kind=e=>e.isDirectory()?'directory':e.isFile()?'file':e.isSymbolicLink()?'link':'other';
// HFS+ decomposes Unicode names while APFS preserves their spelling. Compare
// names canonically, without changing paths or following symbolic links.
// Byte verification remains rsync's responsibility; this replaces only its
// deletion scan, which incorrectly calls decomposed HFS+ names extra files.
export async function verifyStorageEntries(source,destination){
 const entries=async path=>{
  const map=new Map();
  for(const e of await readdir(path,{withFileTypes:true})){
   if(e.isSocket()||e.isFIFO())continue;
   const key=e.name.normalize('NFC');
   if(map.has(key))throw Error(`Copy verification found ambiguous Unicode names in ${path}. The original project was kept.`);
   map.set(key,e);
  }
  return map;
 };
 const walk=async(a,b,relative='')=>{
  const [left,right]=await Promise.all([entries(a),entries(b)]);
  for(const [name,e] of left){
   const other=right.get(name),path=relative+e.name;
   if(!other||kind(e)!==kind(other))throw Error(`Copy verification found a missing or changed entry: ${path}. The original project was kept.`);
   if(e.isDirectory())await walk(join(a,e.name),join(b,other.name),path+'/');
   right.delete(name);
  }
  if(right.size)throw Error(`Copy verification found an extra entry: ${relative+right.values().next().value.name}. The original project was kept.`);
 };
 await walk(source,destination);
}
