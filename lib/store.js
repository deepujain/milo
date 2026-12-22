// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import { readFileSync, writeFileSync, mkdirSync, renameSync, existsSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';
import { slimProgress, launchOwnsPR } from '../public/run-progress.js';
import { rememberJobs } from '../public/pr-status.js';
import { dropStaleSourceGaps, keepScreened } from './issue-shortlist.js';
import {createRunDetails} from './run-details.js';
import {interruptDispatch} from './worker-checkpoint.js';
import {recoverRestartDirection} from './steer.js';

// Saves coalesce: many mutations a second during a run become one write. A store reopened in the same process, and
// the process exiting, flush what is pending first.
// A checkpoint runs to hundreds of megabytes and encodes on the event loop, so the page reads the text in memory
// and only the save timer writes it.
const SAVE_DELAY=1000,SAVE_MAX=5000,SAVE_GAP_FACTOR=20,SAVE_GAP_MAX=15000,STORAGE_RETRY=15000;
const pending=new Map();
process.on('exit',()=>{for(const flush of [...pending.values()])flush(false);});

const storageFull=error=>error.code==='ENOSPC'||error.code==='EDQUOT';
function writeAtomically(file,text){
  const temp=file+'.tmp';
  try{writeFileSync(temp,text,{mode:0o600});renameSync(temp,file);}
  catch(error){
    if(storageFull(error))try{unlinkSync(temp);}catch{}
    throw error;
  }
}

// A launch that named an earlier merged or closed PR on its issue recorded it as its own; recomputed on every load.
export function dropPriorPRs(run, prs) {
  if (run.issueTask !== 'implement' || !run.openedPRs?.length) return;
  const repos = new Set((run.scope || []).map(s => String(s).toLowerCase()));
  const prior = prs.filter(p => repos.has(String(p.repo).toLowerCase()) && run.openedPRs.includes(p.number) && !launchOwnsPR(run, p));
  if (!prior.length) return;
  run.openedPRs = run.openedPRs.filter(n => !prior.some(p => p.number === n));
  if (run.prIds) run.prIds = run.prIds.filter(id => !prior.some(p => p.id === id));
}

/* One PR is one record. A Launch that fetched its new PR while a sync added the same one kept two, and each half of
   the PR (the Launch's runs, the sync's checks) then pointed at a different record. The first record by URL stays;
   later ones fold into it and every run that named them names it. */
export function dedupePRs(state) {
  const keep = new Map(), moved = new Map();
  for (const pr of state.prs || []) {
    const key = String(pr.url || '').toLowerCase(), first = key && keep.get(key);
    if (!first) { if (key) keep.set(key, pr); continue; }
    for (const [k, v] of Object.entries(pr)) if (first[k] == null && v != null) first[k] = v;
    moved.set(pr.id, first.id);
  }
  if (!moved.size) return 0;
  state.prs = state.prs.filter(p => !moved.has(p.id));
  const to = id => moved.get(id) || id;
  for (const run of state.runs || []) {
    if (run.prId) run.prId = to(run.prId);
    if (run.prIds) run.prIds = [...new Set(run.prIds.map(to))];
    for (const k of ['prSize', 'prTrouble', 'prHeads']) if (run[k]) for (const [id, v] of Object.entries(run[k])) if (moved.has(id)) { run[k][to(id)] ??= v; delete run[k][id]; }
  }
  for (const item of state.prQueue?.items || []) if (item.prId) item.prId = to(item.prId);
  return moved.size;
}

// Runs, PRs and queued work saved under the old command id 'loop' read as Goal.
export function renameLoop(state) {
  const move = (o, from, to) => { if (o && from in o) { o[to] ??= o[from]; delete o[from]; } };
  for (const run of state.runs || []) {
    if (run.action === 'loop') run.action = 'goal';
    move(run, 'loop', 'goal'); move(run, 'loopStage', 'goalStage'); move(run, 'resumeLoop', 'resumeGoal');
  }
  for (const pr of state.prs || []) { if (pr.mode === 'loop') pr.mode = 'goal'; if (pr.repairPush?.action === 'loop') pr.repairPush.action = 'goal'; }
  for (const item of state.prQueue?.items || []) if (item.command === 'loop') item.command = 'goal';
  for (const batch of state.batches || []) if (batch.command === 'loop') batch.command = 'goal';
}

export function createStore(dir,{onStorageChange=()=>{}}={}) {
  mkdirSync(dir, { recursive: true });
  const file = join(dir, 'state.json'),sidecars=join(dir,'progress');
  if(pending.get(file)?.()===false)throw new Error('Milo still has unsaved changes for this store.');
  let state = { projects: [], catalog: {}, prs: [], runs: [], events: [], celebrations: [], settings: { workspace: '', reducedMotion: false } };
  try { state = { ...state, ...JSON.parse(readFileSync(file, 'utf8')) }; } catch(e) { if(e.code !== 'ENOENT') throw e; if(process.env.MILO_SETUP !== 'off') state.setup = { needed: true }; }
  const details=createRunDetails(join(dir,'run-details'),{write:writeAtomically}),progressHeld=new WeakSet();
  for(const run of state.runs)details.attach(run);
  renameLoop(state);
  dedupePRs(state);
  // Retire saved verifier holds without changing the run history.
  for(const pr of state.prs)delete pr.qualityGate;
  dropStaleSourceGaps(state);
  for (const project of state.projects) project.syncing = false;
  // A restart cannot resume an orphaned process or claim it completed.
  for (const run of state.runs) if (run.status === 'running') { run.status = 'interrupted'; run.error = 'Milo restarted. Start a new run to continue.'; run.restartedAt = new Date().toISOString(); interruptDispatch(run); }
  for (const run of state.runs) recoverRestartDirection(run,state.runs);
  // A finished discover run has merged its skipped issues into the shortlist; the pool's copy only served the live view.
  for (const run of state.runs) if (run.issuePool?.skipped) delete run.issuePool.skipped;
  for (const run of state.runs) keepScreened(run);
  // A finished run kept a Codex stream-retry notice as its error before those were treated as progress.
  for (const run of state.runs) if (run.status === 'completed' && /^\s*Reconnecting\.\.\.\s*\d+\/\d+/i.test(String(run.error || ''))) run.error = undefined;
  for (const run of state.runs) dropPriorPRs(run, state.prs);
  // Keep full triage shortlists and raw GitHub blobs only for recent runs and active PRs so state.json and /api/state stay fast.
  const compactCut = Date.now() - 7 * 864e5;
  for (const run of state.runs) {
    if (run.issueShortlist?.issues && !['running', 'queued'].includes(run.status) && Date.parse(run.startedAt || 0) < compactCut) {
      // Old launch reports still drive commit handovers and PR ownership.
      // Keep their small structured fields when trimming triage detail.
      run.issueShortlist = { summary: run.issueShortlist.summary, issues: run.issueShortlist.issues.map(i => ({
        url: i.url, number: i.number, title: i.title, status: i.status, ...(i.quick ? { quick: true } : {}),
        ...(run.issueTask === 'implement' && { handover: i.handover, pr: i.pr, reason: typeof i.reason === 'string' ? i.reason.slice(0, 600) : undefined })
      })) };
    }
  }
  for (const pr of state.prs) {
    if (pr.state !== 'OPEN' && Date.parse(pr.mergedAt || pr.closedAt || pr.updatedAt || 0) < compactCut) {
      delete pr.statusCheckRollup; delete pr.comments; delete pr.reviews; delete pr.body; delete pr.evidence;
    }
  }
  for(const bench of state.benchmarks||[])if(bench.status==='running')bench.status='interrupted';
  for(const batch of state.batches||[])if(batch.status==='running'){batch.status='interrupted';for(const p of batch.projects)if(['queued','running'].includes(p.status))p.status='interrupted';}
  let version=0,timer=null,first=0,text='',textVersion=-1,dirty=false,lastWrite=0,writeGap=0;
  let storageWarning=null,storageRev=0;
  /* The file is assembled from one serialization per top-level key and per run and PR. A piece whose text changed
     takes the new revision, so a reader holding revision n can be sent only what is newer. */
  const epoch=crypto.randomUUID(),ITEMS=['runs','prs'];
  // `shape` is the last revision that removed a piece or reordered runs or PRs.
  let rev=0,shape=0,pieces=new Map(),revs=new Map(),order={};
  function build(){
    rev++;
    const next=new Map(),parts=[],ids={};
    const piece=(key,t)=>{next.set(key,t);if(pieces.get(key)!==t)revs.set(key,rev);};
    for(const [k,v] of Object.entries(state)){
      if(ITEMS.includes(k)&&Array.isArray(v)){
        ids[k]=[];
        const items=v.map(x=>{if(k==='runs'&&!progressHeld.has(x))details.settle(x);const t=(k==='runs'?details.stringify(x):JSON.stringify(x))??'null';if(x&&x.id!=null){ids[k].push(x.id);piece(`${k}:${x.id}`,t);}return t;});
        parts.push(`${JSON.stringify(k)}:[${items.join(',')}]`);
        continue;
      }
      const t=JSON.stringify(v);if(t===undefined)continue;
      piece(k,t);parts.push(`${JSON.stringify(k)}:${t}`);
    }
    for(const key of revs.keys())if(!next.has(key)){revs.delete(key);shape=rev;}
    if(ITEMS.some(k=>String(ids[k])!==String(order[k])))shape=rev;
    pieces=next;order=ids;
    return `{${parts.join(',')}}`;
  }
  function delta(since,extra){
    const top=[],items={};
    for(const [key,r] of revs){
      if(r<=since)continue;
      const at=key.indexOf(':'),kind=at>0?key.slice(0,at):'';
      if(ITEMS.includes(kind)&&order[kind])(items[kind]||=[]).push(pieces.get(key));else top.push(key);
    }
    if(!top.length&&!Object.keys(items).length&&shape<=since&&storageRev<=since)return null;
    const lists=Object.keys(order).map(k=>`${JSON.stringify(k)}:{"ids":${JSON.stringify(order[k])},"items":[${(items[k]||[]).join(',')}]}`);
    const keys=[...pieces.keys()].filter(k=>!ITEMS.some(i=>k.startsWith(`${i}:`))).concat(Object.keys(order));
    return `{"rev":${rev},"keys":${JSON.stringify(keys)},"set":{${[extra,...top.map(k=>`${JSON.stringify(k)}:${pieces.get(k)}`)].filter(Boolean).join(',')}},${lists.join(',')}}`;
  }
  function reportStorage(warning){
    if(storageWarning===warning)return;
    storageWarning=warning;
    storageRev=++rev;
    onStorageChange(warning);
  }
  function rebuild(refresh=false){
    if(!refresh&&textVersion===version)return;
    for(const pr of state.prs||[])rememberJobs(pr);
    const next=build();
    dirty||=next!==text;
    text=next;textVersion=version;
  }
  function write({force=false,refresh=false,retry=true}={}){
    const started=Date.now();
    rebuild(refresh);
    if(dirty&&storageWarning&&!force)return false;
    clearTimeout(timer);timer=null;first=0;pending.delete(file);
    if(!dirty)return true;
    try{writeAtomically(file,text);}
    catch(error){
      if(!storageFull(error))throw error;
      const reason=error.code==='EDQUOT'?'The disk quota was reached.':'Milo’s storage volume is full.';
      reportStorage(reason+' Recent changes are in memory. Milo retries saving automatically.');
      if(retry){
        timer=setTimeout(flush,STORAGE_RETRY);
        timer.unref();
        pending.set(file,flush);
      }
      return false;
    }
    dirty=false;lastWrite=Date.now();writeGap=Math.min(SAVE_GAP_MAX,(lastWrite-started)*SAVE_GAP_FACTOR);reportStorage(null);
    return true;
  }
  function flush(retry=true){return write({force:true,retry});}
  function save() {
    version++;
    schedule();
  }
  function schedule() {
    if(storageWarning)return;
    const now=Date.now();first||=now;
    // A write blocks the server for as long as it takes, so the next one waits in proportion: a large state saves less often.
    clearTimeout(timer);timer=setTimeout(write,Math.max(0,Math.min(SAVE_DELAY,first+SAVE_MAX-now),lastWrite+writeGap-now));
    pending.set(file,flush);
  }
  const sidecar=id=>join(sidecars,`${String(id).replace(/[^\w-]/g,'')}.json`);
  function readProgress(run){ try{return JSON.parse(readFileSync(sidecar(run.id),'utf8'));}catch{return run.progress||[];} }
  /* A finished run keeps each command's first line and exit code in state; the full progress moves to its own file.
     Entries already slimmed take their full text back from the earlier file. */
  function settleProgress(run){
    if(details.settled(run))return false;
    if(!run.progress?.some(e=>e.kind==='command'&&!e.slim))return false;
    const slim=slimProgress(run.progress);if(slim===run.progress)return false;
    const old=run.progressFile&&existsSync(sidecar(run.id))?readProgress(run):[];
    const full=run.progress.map(e=>e.slim?old.find(o=>o.at===e.at&&o.stage===e.stage&&o.kind===e.kind)||e:e);
    try{
      mkdirSync(sidecars,{recursive:true,mode:0o700});
      writeAtomically(sidecar(run.id),JSON.stringify(full));
    }catch(error){
      if(!storageFull(error))throw error;
      progressHeld.add(run);
      return false; // The inline progress remains part of the main checkpoint.
    }
    progressHeld.delete(run);run.progress=slim;run.progressFile=true;return true;
  }
  for(const run of state.runs)settleProgress(run);
  write();
  return { state, save, flush, get version(){return version;}, get storageWarning(){return storageWarning;},
    // Readers get current state even when the disk is waiting for space.
    serialized(){ rebuild(); return text; },
    // Rebuilds from the live state, catching changes made without save().
    refresh(){ rebuild(true); if(dirty&&!timer)schedule(); return text; },
    get rev(){return rev;}, epoch,
    /* Pieces newer than revision `since` with the current run and PR order, or null when nothing is newer. `extra` is
       serialized members added to the changed keys. */
    delta(since,extra=''){ rebuild(); return delta(since,extra); }, settleProgress(run){ if(settleProgress(run))save(); }, fullProgress:readProgress,fullRun:details.full,longHistory:details.longHistory,
    event(type, message, prId = null, extra = {}) { const event = { ...extra, id: crypto.randomUUID(), type, message, prId, at: new Date().toISOString() }; state.events.unshift(event); state.events = state.events.slice(0, 200); save(); return event; } };
}
