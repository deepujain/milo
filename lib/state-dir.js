import {existsSync} from 'node:fs';
import {join} from 'node:path';

/* Where Warp Speed keeps its runtime state under root. An install from before the rename keeps using .kokoro: its
   worktrees are registered with git under that path, so moving it would orphan them. A .warpspeed folder an agent
   made for scratch files holds no state, so it does not take over. */
export function stateDir(root){
 const now=join(root,'.warpspeed'),before=join(root,'.kokoro');
 return !existsSync(join(now,'state.json'))&&existsSync(before)?before:now;
}

// Settings still exported under their names from before the rename are read under the new ones.
export function legacyEnv(source=process.env){
 for(const [k,v] of Object.entries(source))if(k.startsWith('KOKORO_')){const now=`WARPSPEED_${k.slice(7)}`;if(source[now]===undefined)source[now]=v;}
 return source;
}

// Records written under the app's earlier names read with the current one. The Kokoro TTS model keeps its name.
export const currentName=text=>String(text??'').replace(/\bPulsar\b/g,'Warp Speed').replace(/\bKokoro\b(?! TTS)/g,'Warp Speed');
