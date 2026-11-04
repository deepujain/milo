#!/usr/bin/env node
// Copies the playskin files Warp Speed uses from a clean playskin checkout into public/playskin, and records the
// commit and each file's hash in public/playskin/SOURCE.json. Warp Speed has no build step or packages, so this pinned
// copy is how it uses the library; edit playskin, commit there, then run this.
//   node scripts/sync-playskin.mjs <playskin checkout>
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {copyFileSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';

export const FILES={'record.js':'src/record.js','record.css':'themes/record.css'};
const from=resolve(process.argv[2]||'');
const git=(...a)=>execFileSync('git',['-C',from,...a],{encoding:'utf8'}).trim();
if(!process.argv[2]){console.error('usage: node scripts/sync-playskin.mjs <playskin checkout>');process.exit(2);}
if(git('status','--porcelain',...Object.values(FILES))){console.error('playskin has uncommitted changes to the files Warp Speed uses; commit them first.');process.exit(1);}
const to=join(import.meta.dirname,'..','public','playskin');mkdirSync(to,{recursive:true});
const files={};
for(const [name,src] of Object.entries(FILES)){copyFileSync(join(from,src),join(to,name));files[name]=createHash('sha256').update(readFileSync(join(to,name))).digest('hex');}
const source={repo:'https://github.com/deepujain/playskin',commit:git('rev-parse','HEAD'),files};
writeFileSync(join(to,'SOURCE.json'),`${JSON.stringify(source,null,1)}\n`);
console.log(`playskin ${source.commit.slice(0,7)}: ${Object.keys(files).join(', ')}`);
