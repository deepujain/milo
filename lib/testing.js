import {readdir,readFile,stat} from 'node:fs/promises';
import {join} from 'node:path';
import {prArchiveDir} from './run-archive.js';

// Before and after pictures and the comment that goes with them live in the PR's archive, under testing/, named
// <pr>-before.png and <pr>-after.png, so a download keeps a name that says which PR and which side it is.
export const TESTING_IMAGE=/^[\w.-]+\.(?:png|jpe?g|webp|gif)$/i;
export const TESTING_COMMENT='comment.md';
const TYPES={png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',webp:'image/webp',gif:'image/gif'};
export const testingDir=(dataDir,pr,projects)=>join(prArchiveDir(dataDir,pr,projects),'testing');
export const testingType=name=>TYPES[String(name).split('.').pop().toLowerCase()]||'application/octet-stream';

const SIDE=['before','after'];
const sideOf=name=>SIDE.find(s=>new RegExp(`(?:^|[-_.])${s}(?:[-_.]|$)`,'i').test(name))||'';
const order=f=>{const i=SIDE.indexOf(f.side);return i<0?SIDE.length:i;};

export async function readTesting(dir){
 const names=await readdir(dir).catch(()=>[]);
 const images=(await Promise.all(names.filter(n=>TESTING_IMAGE.test(n)).map(async name=>{const s=await stat(join(dir,name));return {name,side:sideOf(name),size:s.size,at:s.mtime.toISOString()};})))
  .sort((a,b)=>order(a)-order(b)||a.name.localeCompare(b.name));
 const comment=names.includes(TESTING_COMMENT)?(await readFile(join(dir,TESTING_COMMENT),'utf8')).trim():'';
 const at=[...images.map(f=>f.at),comment&&(await stat(join(dir,TESTING_COMMENT))).mtime.toISOString()].filter(Boolean).sort().at(-1)||null;
 return {dir,images,comment,at};
}
