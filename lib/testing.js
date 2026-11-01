import {readdir,readFile,stat} from 'node:fs/promises';
import {join} from 'node:path';
import {prArchiveDir} from './run-archive.js';

// Before and after pictures, the problem the PR solves in plain words, and the comment that goes with them live in the PR's archive, under testing/, named
// <pr>-before.png and <pr>-after.png, so a download keeps a name that says which PR and which side it is.
export const TESTING_IMAGE=/^[\w.-]+\.(?:png|jpe?g|webp|gif)$/i;
export const TESTING_COMMENT='comment.md',TESTING_PROBLEM='problem.md';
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
 const text=async name=>names.includes(name)?{body:(await readFile(join(dir,name),'utf8')).trim(),at:(await stat(join(dir,name))).mtime.toISOString()}:{body:'',at:null};
 const [comment,problem]=await Promise.all([text(TESTING_COMMENT),text(TESTING_PROBLEM)]);
 const at=[...images.map(f=>f.at),comment.at,problem.at].filter(Boolean).sort().at(-1)||null;
 return {dir,images,problem:problem.body,comment:comment.body,at};
}
