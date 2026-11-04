import {watch} from 'node:fs';
import {basename} from 'node:path';

// Editor swap, backup, and atomic-save files must never trigger a reload.
export function editorTemp(file){
  const name=basename(String(file||''));
  return !name||name.startsWith('.')||name.endsWith('~')||/\.(swp|swo|swx|tmp|bak|orig)$/i.test(name)||/^\d+$/.test(name)||/\.crswap$/.test(name);
}
const ignoredDirs=/(^|[\\/])(\.warpspeed|\.kokoro|\.git|test|node_modules|artifacts)([\\/]|$)/;
export function ignoredPath(file){return !file||ignoredDirs.test(file)||editorTemp(file);}

export function busyCount(status){return Math.max(Number(status?.runs)||0,status?.batch?1:0);}

// Watches the frontend directory and reports debounced batches of changed files.
export function watchPublic({dir,onChange,debounceMs=150,watchFn=watch}){
  const changed=new Set();let timer;
  const watcher=watchFn(dir,{recursive:true},(_,file)=>{
    if(!file)return;const rel=String(file).split('\\').join('/');
    // macOS can report the watched directory itself; only real files have an extension here.
    if(ignoredPath(rel)||!/\.[a-z0-9]+$/i.test(rel))return;
    changed.add(rel);clearTimeout(timer);
    timer=setTimeout(()=>{const files=[...changed];changed.clear();onChange(files);},debounceMs);
  });
  watcher.on?.('error',()=>{});
  return {close(){clearTimeout(timer);watcher.close();}};
}

export function reloadEvent(files){return `event: dev-reload\ndata: ${JSON.stringify({files,css:files.length>0&&files.every(f=>f.endsWith('.css'))})}\n\n`;}
