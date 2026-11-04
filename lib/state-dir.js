import {existsSync} from 'node:fs';
import {join} from 'node:path';

/* Where Warp Speed keeps its runtime state under root. An install from before the rename keeps using .kokoro: its
   worktrees are registered with git under that path, so moving it would orphan them. */
export function stateDir(root){
 const now=join(root,'.warpspeed'),before=join(root,'.kokoro');
 return !existsSync(now)&&existsSync(before)?before:now;
}

// Settings still exported under their names from before the rename are read under the new ones.
export function legacyEnv(source=process.env){
 for(const [k,v] of Object.entries(source))if(k.startsWith('KOKORO_')){const now=`WARPSPEED_${k.slice(7)}`;if(source[now]===undefined)source[now]=v;}
 return source;
}
