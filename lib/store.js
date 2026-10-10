import { readFileSync, writeFileSync, mkdirSync, renameSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { slimProgress } from '../public/run-progress.js';

// Saves coalesce: many mutations a second during a run become one write. A store reopened in the same process, and
// the process exiting, flush what is pending first.
const SAVE_DELAY=250,SAVE_MAX=1000;
const pending=new Map();
process.on('exit',()=>{for(const flush of [...pending.values()])flush();});

export function createStore(dir) {
  mkdirSync(dir, { recursive: true });
  const file = join(dir, 'state.json'),sidecars=join(dir,'progress');
  pending.get(file)?.();
  let state = { projects: [], catalog: {}, prs: [], runs: [], events: [], celebrations: [], settings: { workspace: '', reducedMotion: false } };
  try { state = { ...state, ...JSON.parse(readFileSync(file, 'utf8')) }; } catch(e) { if(e.code !== 'ENOENT') throw e; }
  for (const project of state.projects) project.syncing = false;
  // A restart cannot resume an orphaned process or claim it completed.
  for (const run of state.runs) if (run.status === 'running') { run.status = 'interrupted'; run.error = 'Pulsar restarted. Start a new run to continue.'; }
  for(const batch of state.batches||[])if(batch.status==='running'){batch.status='interrupted';for(const p of batch.projects)if(['queued','running'].includes(p.status))p.status='interrupted';}
  let version=0,timer=null,first=0,text='',textVersion=-1;
  function write(){ clearTimeout(timer);timer=null;first=0;pending.delete(file); text=JSON.stringify(state);textVersion=version; writeFileSync(file+'.tmp', text, { mode: 0o600 }); renameSync(file+'.tmp', file); }
  function save() {
    version++;
    const now=Date.now();first||=now;
    clearTimeout(timer);timer=setTimeout(write,Math.max(0,Math.min(SAVE_DELAY,first+SAVE_MAX-now)));
    pending.set(file,write);
  }
  const sidecar=id=>join(sidecars,`${String(id).replace(/[^\w-]/g,'')}.json`);
  function readProgress(run){ try{return JSON.parse(readFileSync(sidecar(run.id),'utf8'));}catch{return run.progress||[];} }
  /* A finished run keeps each command's first line and exit code in state; the full progress moves to its own file.
     Entries already slimmed take their full text back from the earlier file. */
  function settleProgress(run){
    if(!run.progress?.some(e=>e.kind==='command'&&!e.slim))return false;
    const slim=slimProgress(run.progress);if(slim===run.progress)return false;
    const old=run.progressFile&&existsSync(sidecar(run.id))?readProgress(run):[];
    const full=run.progress.map(e=>e.slim?old.find(o=>o.at===e.at&&o.stage===e.stage&&o.kind===e.kind)||e:e);
    mkdirSync(sidecars,{recursive:true,mode:0o700});
    writeFileSync(sidecar(run.id)+'.tmp',JSON.stringify(full),{mode:0o600});renameSync(sidecar(run.id)+'.tmp',sidecar(run.id));
    run.progress=slim;run.progressFile=true;return true;
  }
  for(const run of state.runs)settleProgress(run);
  write();
  return { state, save, flush(){ if(timer)write(); }, get version(){return version;},
    // The state as last saved, writing a pending save first, so readers share one serialization with the file.
    serialized(){ if(timer||textVersion!==version)write(); return text; }, settleProgress(run){ if(settleProgress(run))save(); }, fullProgress:readProgress,
    event(type, message, prId = null, extra = {}) { const event = { ...extra, id: crypto.randomUUID(), type, message, prId, at: new Date().toISOString() }; state.events.unshift(event); state.events = state.events.slice(0, 200); save(); return event; } };
}
