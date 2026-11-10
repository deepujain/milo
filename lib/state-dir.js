import {join} from 'node:path';

// Where Warp Speed keeps its runtime state under root.
export const stateDir=root=>join(root,'.warpspeed');

// Records written while the app was named Pulsar read with the current name.
export const currentName=text=>String(text??'').replace(/\bPulsar\b/g,'Warp Speed');
