import { readFileSync, writeFileSync, mkdirSync, renameSync } from 'node:fs';
import { join } from 'node:path';
export function createStore(dir) {
  mkdirSync(dir, { recursive: true });
  const file = join(dir, 'state.json');
  let state = { projects: [], catalog: {}, prs: [], runs: [], events: [], celebrations: [], settings: { workspace: '', reducedMotion: false } };
  try { state = { ...state, ...JSON.parse(readFileSync(file, 'utf8')) }; } catch(e) { if(e.code !== 'ENOENT') throw e; }
  for (const project of state.projects) project.syncing = false;
  // A restart cannot resume an orphaned process or claim it completed.
  for (const run of state.runs) if (run.status === 'running') { run.status = 'interrupted'; run.error = 'Pulsar restarted. Start a new run to continue.'; }
  for(const batch of state.batches||[])if(batch.status==='running'){batch.status='interrupted';for(const p of batch.projects)if(['queued','running'].includes(p.status))p.status='interrupted';}
  function save() { writeFileSync(file+'.tmp', JSON.stringify(state, null, 2), { mode: 0o600 }); renameSync(file+'.tmp', file); }
  save();
  return { state, save, event(type, message, prId = null, extra = {}) { const event = { ...extra, id: crypto.randomUUID(), type, message, prId, at: new Date().toISOString() }; state.events.unshift(event); state.events = state.events.slice(0, 200); save(); return event; } };
}
