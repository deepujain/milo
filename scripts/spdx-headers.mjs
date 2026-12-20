// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

// Checks or adds the SPDX license header on tracked source files.
// Usage: node scripts/spdx-headers.mjs [--write]
import {execFileSync} from 'node:child_process';
import {readFileSync,writeFileSync} from 'node:fs';
import {join,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';

const LICENSE='SPDX-License-Identifier: Apache-2.0';
const PRESENT=/(?:^|\n)\s*(?:\/\/|#|\*|<!--)?\s*SPDX-License-Identifier: Apache-2\.0\s*(?:-->|\*\/)?(?:\n|$)/;
const STYLE={js:'line',mjs:'line',cjs:'line',ts:'line',swift:'line',py:'hash',sh:'hash',css:'block',html:'markup'};
// Third-party code keeps its own notices and never takes the project license header.
const THIRD_PARTY=['library/skills/humanizer/','public/orbit/'];

export const styleFor=path=>STYLE[path.split('.').pop()]||null;
export const needsHeader=path=>Boolean(styleFor(path))&&!THIRD_PARTY.some(p=>path.startsWith(p));
export const hasHeader=text=>PRESENT.test(text.slice(0,600));

export function header(style){
 const lines=[LICENSE];
 if(style==='line')return lines.map(l=>`// ${l}`).join('\n');
 if(style==='hash')return lines.map(l=>`# ${l}`).join('\n');
 if(style==='block')return ['/*',...lines.map(l=>` * ${l}`),' */'].join('\n');
 return ['<!--',...lines.map(l=>`  ${l}`),'-->'].join('\n');
}

export function withHeader(path,text){
 if(!needsHeader(path)||hasHeader(text))return text;
 if(/SPDX-License-Identifier:/.test(text.slice(0,600)))throw new Error(`Review the existing license in ${path} before adding a header.`);
 const style=styleFor(path),block=header(style);
 // A shebang, doctype or Swift tools-version line must stay first.
 const keep=style==='markup'?/^<!doctype[^>]*>\n/i:/^(?:#!|\/\/ swift-tools-version)[^\n]*\n/;
 const lead=text.match(keep)?.[0]||'';
 const rest=text.slice(lead.length);
 return `${lead}${block}\n${rest.startsWith('\n')||!rest?'':'\n'}${rest}`;
}

export function missingHeaders(repo){
 const files=execFileSync('git',['ls-files','-z','--cached','--others','--exclude-standard'],{cwd:repo,encoding:'utf8'}).split('\0').filter(f=>f&&needsHeader(f));
 return files.filter(f=>{try{return !hasHeader(readFileSync(join(repo,f),'utf8'));}catch{return false;}});
}

if(process.argv[1]===fileURLToPath(import.meta.url)){
 const repo=join(dirname(fileURLToPath(import.meta.url)),'..'),missing=missingHeaders(repo);
 if(process.argv.includes('--write')){
  for(const f of missing)writeFileSync(join(repo,f),withHeader(f,readFileSync(join(repo,f),'utf8')));
  console.log(`Added the project license header to ${missing.length} file${missing.length===1?'':'s'}.`);
 }else if(missing.length){
  console.error(`${missing.length} source file${missing.length===1?' lacks':'s lack'} the SPDX license header. Run node scripts/spdx-headers.mjs --write.\n${missing.join('\n')}`);
  process.exitCode=1;
 }else console.log('Every Milo source file carries the SPDX license header.');
}
