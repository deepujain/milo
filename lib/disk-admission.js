import fs from 'node:fs/promises';
import {dirname,resolve} from 'node:path';

const GiB=2**30;
export const DISK_RESERVE_BYTES=20*GiB;
const WRITE_BYTES=12*GiB,UNKNOWN_BYTES=24*GiB,READ_BYTES=GiB/4;
const size=n=>`${(n/GiB).toFixed(1)} GiB`;

// A previous build's full footprint is more useful than source size alone. Keep extra room for a larger build,
// and count each selected worktree. Screening also needs room for the work it would pick.
export function diskWorkBytes(spec={},measurement={}){
 if(spec.readOnly&&!spec.reviewTask&&!spec.issueTask)return READ_BYTES;
 const scopes=spec.scope?.length?spec.scope:[{repo:String(spec.repository||'').replace(/^https:\/\/github.com\//,'')}];
 return scopes.reduce((sum,p)=>{
  const row=measurement?.projects?.find(r=>r.repo.toLowerCase()===String(p.repo||'').toLowerCase());
  const measured=Math.max(Number(row?.checkout)||0,...(row?.trees||[]).map(t=>Number(t.bytes)||0));
  const floor=spec.testing||spec.issueTask||['bootstrap','launch','train'].includes(spec.command)?UNKNOWN_BYTES:WRITE_BYTES;
  const bytes=Math.max(row?floor:UNKNOWN_BYTES,Math.ceil(measured*1.25));
  const prs=(spec.prs||[]).filter(pr=>String(pr.repo||'').toLowerCase()===String(p.repo||'').toLowerCase()).length;
  const count=Math.max(1,prs,spec.issueTask==='implement'?(spec.issueUrls||[]).length:0,
   ['launch','train'].includes(spec.command)&&spec.next===false&&!spec.issueTask?Number(p.contributionLimit)||1:0);
  return sum+bytes*count;
 },0);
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

export function createDiskAdmission({probe=availableDisk,measurements=async()=>null,paths=()=>[],onChange=()=>{}}={}){
 const claims=new Map();let status=null,waitingBytes=0;
 const reserved=()=>[...claims.values()].reduce((a,b)=>a+b,0);
 const publish=(free,error=false)=>{
  const used=reserved();
  if(!error&&free-used>=DISK_RESERVE_BYTES+waitingBytes)waitingBytes=0;
  const blocked=error||free-used<DISK_RESERVE_BYTES+(waitingBytes||WRITE_BYTES);
  status={at:new Date().toISOString(),freeBytes:free,reservedBytes:used,reserveBytes:DISK_RESERVE_BYTES,waitingBytes,blocked,
   message:!blocked?'':error?'Disk space could not be checked. New work waits until storage can be checked.':
    `${size(free)} free; ${size(used)} reserved for active work. ${waitingBytes?`The deferred job needs about ${size(waitingBytes)}, plus`:'New work keeps'} a ${size(DISK_RESERVE_BYTES)} system reserve. Automatic work retries when space is available.`};
  onChange(status);return status;
 };
 const read=async(spec={},id)=>{
  let free;
  try{free=await probe([...paths(),...(spec.paths||[])]);}catch{
   const hold=publish(null,true);throw Object.assign(new Error(hold.message),{busy:true,diskHold:true,status:507});
  }
  const need=diskWorkBytes(spec,await Promise.resolve().then(measurements).catch(()=>null));
  // Read claims after all awaits, and claim before returning: concurrent starts cannot spend the same free bytes.
  const used=reserved()-(claims.get(id)||0);
  if(free-used<DISK_RESERVE_BYTES+need){
   waitingBytes=Math.max(waitingBytes,need);const hold=publish(free);
   throw Object.assign(new Error(`Disk space: ${hold.message}`),{busy:true,diskHold:true,status:507});
  }
  if(id)claims.set(id,need);
  publish(free);return need;
 };
 return {get status(){return status;},check:spec=>read(spec),reserve:(id,spec)=>read(spec,id),
  release(id){claims.delete(id);if(status)publish(status.freeBytes,status.freeBytes===null);},
  async refresh(){try{return publish(await probe(paths()));}catch{return publish(null,true);}}};
}
