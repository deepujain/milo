import fs from 'node:fs/promises';
import {dirname,resolve} from 'node:path';
import {inProject} from '../public/project-lines.js';

const GiB=2**30;
export const DISK_RESERVE_BYTES=20*GiB;
const WRITE_BYTES=12*GiB,UNKNOWN_BYTES=24*GiB,READ_BYTES=GiB/4,EXTERNAL_LOG_BYTES=GiB;
const size=n=>`${(n/GiB).toFixed(1)} GiB`;

// The host routes TMPDIR/TMP/TEMP to the project only for one external scope.
// An override or a mixed project run retains conservative internal temp space.
export function diskRequest(state,spec={},data={},root=''){
 if(spec.selfImprove||spec.selfApply)return {...spec,scope:[{repo:'starfighter/engine'}],prs:[],paths:[root],volume:'internal',workPaths:[],tempOnWorkVolume:false};
 const scope=spec.scope||[],settings=state.settings||{};
 const external=settings.externalStorage?.id&&settings.externalStorage?.root&&scope.length&&scope.every(p=>settings.projectStorage?.[p.repo?.toLowerCase()]?.location==='external');
 return {...spec,
  prs:spec.prs?.length?spec.prs:!spec.readOnly&&!spec.issueTask?(state.prs||[]).filter(pr=>pr.state==='OPEN'&&scope.some(p=>inProject(pr,p,state.projects||[],state.prs||[]))):[],
  volume:external?settings.externalStorage.id:'internal',workPaths:external?[settings.externalStorage.root]:[],tempOnWorkVolume:Boolean(external&&scope.length===1&&!spec.readOnly&&!data.workspace),
  paths:[data.workspace,...scope.map(p=>settings.workspaces?.[p.repo?.toLowerCase()])].filter(Boolean)};
}

export function setDiskHold(pr,entry,error=null){
 if(!error){delete entry.diskHold;if(pr.executionHold?.kind==='disk')delete pr.executionHold;return;}
 entry.diskHold=error.message;entry.state='held';entry.reason=error.message;entry.owner='starfighter';
 pr.executionHold={kind:'disk',head:pr.headRefOid,owner:'starfighter',reason:error.message};
}

// New work needs room for a full build. Existing PR repairs need additional growth: their
// checkout and build already occupy disk. Never borrow a different PR's footprint for a repair.
export function diskWorkBytes(spec={},measurement={}){
 // Local engine/skill maintenance edits Starfighter and tests its small Node package,
 // without cloning or building the downstream project that supplied the finding.
 if(spec.selfApply)return 2*GiB;
 // Triage and research only read. The launch that follows them is admitted on its own, with room for its build.
 if(spec.readOnly&&!spec.reviewTask&&(!spec.issueTask||['discover','assess'].includes(spec.issueTask)))return READ_BYTES;
 const scopes=spec.scope?.length?spec.scope:[{repo:String(spec.repository||'').replace(/^https:\/\/github.com\//,'')}];
 return scopes.reduce((sum,p)=>{
  const row=measurement?.projects?.find(r=>r.repo.toLowerCase()===String(p.repo||'').toLowerCase());
  // Finished PRs' leftover builds are cleanup candidates, not a forecast for new work.
  const live=(row?.trees||[]).filter(t=>!['done','copy','loose'].includes(t.kind));
  const measured=Math.max(Number(row?.checkout)||0,...live.map(t=>Number(t.bytes)||0));
  const floor=live.length?WRITE_BYTES:spec.testing||spec.issueTask||['bootstrap','launch','train'].includes(spec.command)?UNKNOWN_BYTES:WRITE_BYTES;
  const bytes=Math.max(row?floor:UNKNOWN_BYTES,Math.ceil(measured*1.25));
  const prs=(spec.prs||[]).filter(pr=>String(pr.repo||'').toLowerCase()===String(p.repo||'').toLowerCase());
  if(!spec.testing&&!spec.issueTask&&['repair','goal','autopilot','chain'].includes(spec.command)&&prs.length){
   return sum+prs.reduce((total,pr)=>{
    const trees=(row?.trees||[]).filter(t=>t.number&&Number(t.number)===Number(pr.number));
    const footprint=Math.max(0,...trees.map(t=>Number(t.bytes)||0));
    return total+(trees.length?Math.max(WRITE_BYTES,Math.ceil(footprint*.25)):bytes);
   },0);
  }
  const count=Math.max(1,prs.length,spec.issueTask==='implement'?(spec.issueUrls||[]).length:0,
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
 const claims=new Map(),waiting=new Map(),spaces=new Map();let status=null;
 const reserved=(volume='internal',except)=>[...claims].reduce((a,[id,c])=>a+(id===except?0:c.volume===volume?c.bytes:volume==='internal'?c.internalBytes:0),0);
 const job=spec=>({command:spec.command||'read',volume:spec.volume||'internal',projects:(spec.scope||[]).map(p=>p.id||p.repo),prs:(spec.prs||[]).map(p=>({repo:p.repo,number:p.number}))});
 const key=spec=>JSON.stringify(job(spec));
 const publish=(free,error=false)=>{
  const used=reserved();
  if(!error)for(const [k,w] of waiting)if((spaces.get(w.volume)??free)-reserved(w.volume)>=DISK_RESERVE_BYTES+w.bytes&&(w.volume==='internal'||free-used>=DISK_RESERVE_BYTES+w.internalBytes))waiting.delete(k);
  const deferred=[...waiting.values()],waitingBytes=Math.min(...deferred.map(w=>w.bytes),Infinity);
  const blocked=error||free-used<DISK_RESERVE_BYTES+WRITE_BYTES;
  status={at:new Date().toISOString(),freeBytes:free,reservedBytes:used,reserveBytes:DISK_RESERVE_BYTES,waitingBytes:Number.isFinite(waitingBytes)?waitingBytes:0,blocked,
   deferred,reservations:[...claims].map(([id,c])=>({id,...c})),
   message:!blocked?'':error?'Disk space could not be checked. New work waits until storage can be checked.':
    `Internal drive: ${size(free)} free; ${size(used)} reserved for active work. Warp keeps a ${size(DISK_RESERVE_BYTES)} system reserve and retries deferred work automatically.`};
  onChange(status);return status;
 };
 const read=async(spec={},id)=>{
  let free,localFree;const volume=spec.volume||'internal';
  try{localFree=await probe(paths());free=spec.workPaths?.length?await probe([...spec.workPaths,...(spec.paths||[])]):await probe([...paths(),...(spec.paths||[])]);spaces.set('internal',localFree);spaces.set(volume,free);}catch{
   const hold=publish(null,true);throw Object.assign(new Error(hold.message),{busy:true,diskHold:true,status:507});
  }
  const need=diskWorkBytes(spec,await Promise.resolve().then(measurements).catch(()=>null));
  // Build growth stays on the external work volume. Only logs and shared host
  // state grow internally when the host has also moved this run's temp files.
  const externalTemp=spec.tempOnWorkVolume===true&&spec.scope?.length===1&&spec.workPaths?.length;
  const internalNeed=volume==='internal'?need:Math.min(need,externalTemp?EXTERNAL_LOG_BYTES:WRITE_BYTES);
  // Read claims after all awaits, and claim before returning: concurrent starts cannot spend the same free bytes.
  const used=reserved(volume,id),k=key(spec);
  if(volume!=='internal'&&localFree-reserved('internal',id)<DISK_RESERVE_BYTES+internalNeed){waiting.set(k,{...job(spec),bytes:need,internalBytes:internalNeed});publish(localFree);throw Object.assign(new Error(`Disk space: the internal disk needs its 20 GiB reserve and ${size(internalNeed)} for ${externalTemp?'logs and shared state':'temporary files and logs'} before external work starts.`),{busy:true,diskHold:true,status:507});}
  if(free-used<DISK_RESERVE_BYTES+need){
   waiting.set(k,{...job(spec),bytes:need,internalBytes:internalNeed});publish(localFree);
   throw Object.assign(new Error(`Disk space: ${volume==='internal'?'the internal':'the external'} drive job needs about ${size(need)} of additional headroom plus a ${size(DISK_RESERVE_BYTES)} reserve; ${size(free)} is free and ${size(used)} is reserved.`),{busy:true,diskHold:true,status:507});
  }
  waiting.delete(k);
  if(id)claims.set(id,{...job(spec),bytes:need,internalBytes:internalNeed});
  publish(localFree);return need;
 };
 return {get status(){return status;},check:spec=>read(spec),reserve:(id,spec)=>read(spec,id),
  release(id){claims.delete(id);if(status)publish(status.freeBytes,status.freeBytes===null);},
  async refresh(){try{const free=await probe(paths());spaces.set('internal',free);return publish(free);}catch{return publish(null,true);}}};
}
