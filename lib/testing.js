import {open,readdir,readFile,rename,rm,stat} from 'node:fs/promises';
import {join} from 'node:path';
import {prArchiveDir} from './run-archive.js';

// Before and after pictures, the problem the PR solves in plain words, and the comment that goes with them live in the PR's archive, under testing/, named
// <pr>-before.png and <pr>-after.png, so a download keeps a name that says which PR and which side it is.
export const TESTING_IMAGE=/^[\w.-]+\.(?:png|jpe?g|webp|gif)$/i;
export const TESTING_COMMENT='comment.md',TESTING_PROBLEM='problem.md';
const TYPES={png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',webp:'image/webp',gif:'image/gif'};
export const testingDir=(dataDir,pr,projects)=>join(prArchiveDir(dataDir,pr,projects),'testing');
export const testingType=name=>TYPES[String(name).split('.').pop().toLowerCase()]||'application/octet-stream';
export const testingNextDir=(dataDir,pr,projects)=>join(prArchiveDir(dataDir,pr,projects),'testing-next');

// A run writes into testing-next; a run that ends without pictures must not wipe pictures an earlier run saved.
export async function settleTesting(next,dir){
 const pics=d=>readdir(d).then(n=>n.some(x=>TESTING_IMAGE.test(x)),()=>false),files=await readdir(next).catch(()=>[]);
 if(files.length&&(await pics(next)||!await pics(dir))){await rm(dir,{recursive:true,force:true});await rename(next,dir);return true;}
 await rm(next,{recursive:true,force:true});return false;
}

// The agent's sandbox cannot write brev's sign-in, so Warp Speed creates the instance, waits for it and deletes it; the agent only uses ssh.
export const brevName=(n,now=Date.now())=>`ws-${n}-test-${now.toString(36)}`;
export function brevReady(ls,name){
 const row=String(ls).split('\n').map(l=>l.trim().split(/\s+/)).find(c=>c[0]===name);
 return row?{running:row[1]==='RUNNING',ready:row[1]==='RUNNING'&&row[3]==='READY',status:row[1]}:null;
}

/* The agent's sandbox cannot reach Brev either, so Warp Speed reads `brev search gpu --json` for it: the cheapest type of each
   GPU shape under the hourly cap, one line each, cheapest first. */
export function brevCatalog(json,max,limit=40){
 let rows;try{rows=JSON.parse(String(json||'[]'));}catch{return [];}
 if(!Array.isArray(rows))return [];
 const best=new Map();
 for(const r of rows){
  const price=Number(r?.price_per_hour);if(!r?.type||!/^[\w.:-]+$/.test(r.type)||!(price>0&&price<=max))continue;
  const key=[r.gpu_name,r.gpu_count,r.vram_per_gpu_gb,r.arch].join('|');
  if(!best.has(key)||price<best.get(key).price)best.set(key,{...r,price});
 }
 return [...best.values()].sort((a,b)=>a.price-b.price).slice(0,limit).map(r=>`${r.type}: ${r.gpu_count}x ${r.gpu_name}, ${r.vram_per_gpu_gb} GB each${r.capability?`, compute ${Number(r.capability).toFixed(1)}`:''}, ${r.arch||'x86_64'}, $${r.price.toFixed(2)}/hr`);
}

/* One provider can be out of the approved type for a long time, so the create also tries up to two types with the same GPU
   count, memory and architecture, no lower compute capability, under the same hourly cap, cheapest first. */
export function brevFallbacks(json,type,max,limit=2,known=[]){
 let rows;try{rows=JSON.parse(String(json||'[]'));}catch{return [type];}
 if(!Array.isArray(rows))return [type];
 // A type with no capacity drops out of the catalog, so its shape comes from the last time it was listed.
 const base=rows.find(r=>r?.type===type)||known.find(r=>r?.type===type);if(!base)return [type];
 const cap=r=>Number(r.capability)||0;
 const same=rows.filter(r=>r?.type!==type&&/^[\w.:-]+$/.test(r?.type||'')&&r.gpu_count===base.gpu_count&&r.vram_per_gpu_gb===base.vram_per_gpu_gb&&(r.arch||'x86_64')===(base.arch||'x86_64')&&!(cap(r)&&cap(base)&&cap(r)<cap(base))&&Number(r.price_per_hour)>0&&Number(r.price_per_hour)<=max)
  .sort((a,b)=>a.price_per_hour-b.price_per_hour).slice(0,limit).map(r=>r.type);
 return [type,...same];
}

const SIDE=['before','after'];
const sideOf=name=>SIDE.find(s=>new RegExp(`(?:^|[-_.])${s}(?:[-_.]|$)`,'i').test(name))||'';
const order=f=>{const i=SIDE.indexOf(f.side);return i<0?SIDE.length:i;};

// A PNG's width and height from its header, so the window can lay the pictures out before they load.
export function pngSize(buf){
 if(buf.length<24||buf.readUInt32BE(0)!==0x89504e47||buf.toString('latin1',12,16)!=='IHDR')return null;
 return {width:buf.readUInt32BE(16),height:buf.readUInt32BE(20)};
}
async function sizeOf(path){
 const f=await open(path,'r').catch(()=>null);if(!f)return null;
 try{const buf=Buffer.alloc(24);await f.read(buf,0,24,0);return pngSize(buf);}finally{await f.close();}
}
export async function readTesting(dir){
 const names=await readdir(dir).catch(()=>[]);
 const images=(await Promise.all(names.filter(n=>TESTING_IMAGE.test(n)).map(async name=>{const s=await stat(join(dir,name)),px=await sizeOf(join(dir,name));return {name,side:sideOf(name),size:s.size,...(px&&{width:px.width,height:px.height}),at:s.mtime.toISOString()};})))
  .sort((a,b)=>order(a)-order(b)||a.name.localeCompare(b.name));
 const text=async name=>names.includes(name)?{body:(await readFile(join(dir,name),'utf8')).trim(),at:(await stat(join(dir,name))).mtime.toISOString()}:{body:'',at:null};
 const [comment,problem]=await Promise.all([text(TESTING_COMMENT),text(TESTING_PROBLEM)]);
 const at=[...images.map(f=>f.at),comment.at,problem.at].filter(Boolean).sort().at(-1)||null;
 return {dir,images,problem:problem.body,comment:comment.body,at};
}
