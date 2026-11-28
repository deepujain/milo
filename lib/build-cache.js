import {readFile} from 'node:fs/promises';
import {join} from 'node:path';

export const CACHE_DIRS=new Set(['target','node_modules','.venv','venv','.tox','.gradle','.next','.repair','.repair-tools','.pulsar','.mypy_cache','.pytest_cache','.ruff_cache','__pycache__','.cache']);
// Agent scratch and repair tools may hold saved work; only rebuildable dependency/cache folders are automatic.
export const REBUILDABLE_DIRS=new Set([...CACHE_DIRS].filter(n=>!['.repair','.repair-tools','.pulsar'].includes(n)).concat(['.ws-tmp/target','.ws-tmp/webtarget']));
// Cargo explicitly marks these generated outputs as disposable. Never offer
// the surrounding scratch folder, which also holds source, VMs and evidence.
export const cacheTagMatches=async(path,name)=>!name.startsWith('.ws-tmp/')||readFile(join(path,'CACHEDIR.TAG'),'utf8').then(t=>t.startsWith('Signature: 8a477f597d28d172789f06886806bc55'),()=>false);
