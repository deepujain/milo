#!/usr/bin/env node
// SPDX-FileCopyrightText: Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

/* Builds the public Milo tree from committed HEAD: excluded paths go, templates replace private files, the
   canonical repository is rewritten, and nothing ships while any line still names a person, machine or internal host.
   The result is one fresh signed commit in a new repository; this repository and its history stay private. */
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {existsSync,lstatSync,mkdirSync,readFileSync,readdirSync,rmSync,writeFileSync} from 'node:fs';
import {dirname,join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
export const config=JSON.parse(readFileSync(join(root,'release/config.json'),'utf8'));
const binary=buf=>buf.subarray(0,8192).includes(0);

export const bundleFor=repo=>`com.${repo.split('/')[0].toLowerCase().replace(/[^a-z0-9]/g,'')}.milo.mac`;
export const publicPath=(path,cfg=config)=>!cfg.exclude.some(p=>p.endsWith('/')?path.startsWith(p):path===p)&&!(path in cfg.replace)&&path!==cfg.registry.path;
// Each shipped project keeps its name and public upstream cap, and starts paused; this machine's own decisions stay here.
export function publicRegistry(registry,template,cfg=config){
 const drop=new Set(cfg.registry.dropRepos.map(r=>r.toLowerCase()));
 const rows=String(registry).split('\n').map(l=>l.split('|').map(c=>c.trim())).filter(c=>c.length>=7&&/^[\w.-]+\/[\w.-]+$/.test(c[2])&&!drop.has(c[2].toLowerCase()));
 return String(template).replace('{rows}',rows.map(c=>`| ${c[1]} | ${c[2]} | untracked | ${c[4]} | Dashboard visible. Contributions paused until you turn them on. |`).join('\n'));
}
export function rewrite(text,repo,cfg=config){
 for(const [from,to] of Object.entries(cfg.rewrite))text=text.split(from).join(to.replace('{repo}',repo).replace('{bundle}',bundleFor(repo)));
 return text;
}
// Orbit's published MIT notice is mandatory. Permit only that exact file,
// never the author's name elsewhere or extra content appended to the notice.
const orbitLicense='public/orbit/LICENSE';
const bundledLicenses={Orbit:orbitLicense,Lucide:'public/lucide-LICENSE.txt',Inter:'public/fonts/OFL.txt',humanizer:'library/skills/humanizer/LICENSE'};
const bundled=Object.keys(bundledLicenses);
const requiredNotices=['LICENSE','NOTICE','THIRD-PARTY-NOTICES.md',...Object.values(bundledLicenses)];
const orbitDigest='507f0216d2c0d75204280770e2b92ed9209bcbe428e9b3ff50c186ef14e03c78';
export function problems(path,text,cfg=config){
 if(path===orbitLicense)return createHash('sha256').update(text).digest('hex')===orbitDigest?[]:[path+': original MIT notice missing or modified'];
 const forbid=cfg.forbid.map(p=>new RegExp(p,'i')),hosts=new Set(cfg.allowHosts),emails=new Set(cfg.allowEmails),out=[];
 for(const [i,line] of text.split('\n').entries()){
  const why=[...forbid.filter(r=>r.test(line)).map(r=>r.source),
   ...[...line.matchAll(/[\w.-]+\.nvidia\.com/gi)].map(m=>m[0].toLowerCase()).filter(h=>!hosts.has(h)),
   ...[...line.matchAll(/[\w.%+-]+@nvidia\.com/gi)].map(m=>m[0].toLowerCase()).filter(e=>!emails.has(e))];
  if(why.length)out.push(`${path}:${i+1}: ${[...new Set(why)].join(', ')}`);
 }
 return out;
}

// Check both installed dependencies and third-party material kept directly in the tree.
export const unnoticed=(pkg,notices,bundled=[])=>[...new Set([...bundled,...Object.keys({...pkg.dependencies,...pkg.optionalDependencies,...pkg.peerDependencies})])].filter(name=>!new RegExp(`^## ${name.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')}\\s*$`,'m').test(notices));

// Allow the existing owner only in the two configured substitutions. Keep
// checking the chosen repo name and any other mention of the same login.
function scanTarget(repo){
 if(!/^[a-z0-9][a-z0-9-]*\/[a-z0-9][a-z0-9_.-]*$/i.test(repo))throw Error('Invalid public repository name');
 const [owner,name]=repo.split('/');
 return Object.keys(config.rewrite).some(k=>k.startsWith(owner+'/'))?'OWNER/'+name:repo;
}

// The working tree's tracked files, as they would ship, so a leak is caught before it is committed.
export function checkTree(repo='OWNER/milo'){
 const target=scanTarget(repo);
 const files=execFileSync('git',['-C',root,'ls-files','-z'],{encoding:'utf8'}).split('\0').filter(f=>f&&publicPath(f));
 const hits=[];
 for(const path of requiredNotices)if(!files.includes(path))hits.push(path+': missing from Git');
 const read=f=>readFileSync(join(root,f),'utf8');
 if(files.includes('THIRD-PARTY-NOTICES.md'))for(const dep of unnoticed(JSON.parse(read('package.json')),read('THIRD-PARTY-NOTICES.md'),bundled))hits.push('Missing third-party notice: '+dep);
 for(const f of files){
  const buf=readFileSync(join(root,f));
  if(f===orbitLicense||!binary(buf))hits.push(...problems(f,rewrite(buf.toString('utf8'),target)));
 }
 for(const [to,from] of Object.entries(config.replace))hits.push(...problems(to,rewrite(read(from),target)));
 const {path,template}=config.registry;
 hits.push(...problems(path,rewrite(publicRegistry(read(path),read(template)),target)));
 return hits;
}

export function exportTree(out,repo,{ref='HEAD',commit=true}={}){
 const target=scanTarget(repo);
 if(existsSync(out)&&readdirSync(out).length)throw new Error(`${out} is not empty.`);
 mkdirSync(out,{recursive:true});
 execFileSync('tar',['-x','-C',out],{input:execFileSync('git',['-C',root,'archive','--format=tar',ref],{maxBuffer:1<<30})});
 const {path:registry,template}=config.registry;
 const replacements=[...Object.entries(config.replace).map(([to,from])=>[to,readFileSync(join(out,from))]),
  [registry,publicRegistry(readFileSync(join(out,registry),'utf8'),readFileSync(join(out,template),'utf8'))]];
 for(const p of config.exclude)rmSync(join(out,p),{recursive:true,force:true});
 for(const [to,text] of replacements){mkdirSync(dirname(join(out,to)),{recursive:true});writeFileSync(join(out,to),text);}
 const pkg=JSON.parse(readFileSync(join(out,'package.json'),'utf8'));
 const missing=unnoticed(pkg,existsSync(join(out,'THIRD-PARTY-NOTICES.md'))?readFileSync(join(out,'THIRD-PARTY-NOTICES.md'),'utf8'):'',bundled);
 if(missing.length)throw new Error(`THIRD-PARTY-NOTICES.md does not attribute: ${missing.join(', ')}.`);
 for(const name of Object.keys(pkg.scripts||{}))if(name.startsWith('release:'))delete pkg.scripts[name];
 writeFileSync(join(out,'package.json'),JSON.stringify(pkg,null,2)+'\n');
 const hits=[];let files=0;
 for(const path of requiredNotices)if(!existsSync(join(out,path)))hits.push(path+': missing from export');
 for(const f of readdirSync(out,{recursive:true})){
  const path=join(out,f);if(!lstatSync(path).isFile())continue;files++;
  const buf=readFileSync(path);if(f!==orbitLicense&&binary(buf))continue;
  const original=buf.toString('utf8');
  const text=rewrite(original,repo);
  hits.push(...problems(f,target===repo?text:rewrite(original,target)));
  if(text!==original)writeFileSync(path,text);
 }
 if(hits.length)throw new Error(`The public tree still names private details:\n${hits.join('\n')}`);
 if(commit){
  const git=args=>execFileSync('git',['-C',out,...args],{stdio:'inherit'});
  git(['init','-q','-b','main']);git(['add','-A']);git(['commit','-q','-S','-s','-m','Initial public release of Milo']);
 }
 return {files};
}

if(process.argv[1]===fileURLToPath(import.meta.url)){
 const [cmd,...rest]=process.argv.slice(2),arg=k=>rest.includes(k)?rest[rest.indexOf(k)+1]:undefined;
 if(cmd==='check'){const hits=checkTree(arg('--repo'));console.log(hits.join('\n')||'Release text and attribution checks passed.');process.exit(hits.length?1:0);}
 if(cmd==='export'&&/^[\w.-]+\/[\w.-]+$/.test(arg('--repo')||'')&&arg('--out')){
  const {files}=exportTree(resolve(arg('--out')),arg('--repo'),{ref:arg('--ref')||'HEAD',commit:!rest.includes('--no-commit')});
  console.log(`Wrote ${files} files to ${resolve(arg('--out'))}${rest.includes('--no-commit')?'':' as one signed commit'}. Nothing was pushed.`);process.exit(0);
 }
 console.error('Usage: node release/public-tree.mjs check\n       node release/public-tree.mjs export --repo OWNER/NAME --out DIR [--ref COMMIT] [--no-commit]');process.exit(2);
}
