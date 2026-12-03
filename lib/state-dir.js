import {join} from 'node:path';

// Where Starfighter keeps its runtime state under root.
export const stateDir=root=>join(root,'.starfighter');

// Records written while the app was named Pulsar read with the current name.
export const currentName=text=>String(text??'').replace(/\bPulsar\b/g,'Starfighter');
